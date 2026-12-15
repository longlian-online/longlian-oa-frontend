import {
  Component,
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Maximize2,
  Minimize2,
  PanelRight,
  Square,
  XIcon,
} from "lucide-react";

import { ApiError } from "@/api/apiError";
import { $tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTheme } from "@/hooks/useTheme";
import {
  formatFileSizeBucket,
  normalizeFileExtension,
  trackEvent,
  type AttachmentPreviewBasePayload,
  type AttachmentPreviewSource,
  type PreviewFailReason,
} from "@/lib/analytics";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";

import ArchivePreviewRenderer from "./ArchivePreviewRenderer";
import FileTypeIcon from "./FileTypeIcon";
import NonArchivePreviewStage from "./NonArchivePreviewStage";
import { PreviewLoadingState, PreviewMessageState } from "./PreviewStates";
import {
  PreviewReadError,
  isArchiveFile,
  previewRejectionMessage,
  rejectPreview,
} from "./previewable";
import {
  notifyAttachmentPreviewOwner,
  registerAttachmentPreview,
  setAttachmentPreviewDocked,
  type AttachmentPreviewItem,
  type AttachmentPreviewRequest,
} from "./previewSession";

type PreviewLayoutMode = "center" | "maximized" | "docked";

interface ActiveItemResolution {
  token: number;
  phase: "resolving" | "ready" | "message";
  analyticsPayload?: AttachmentPreviewBasePayload;
  url?: string;
  file?: File;
  message?: string;
}

interface PreviewRenderErrorBoundaryProps {
  resetKey: number;
  onError: () => void;
  children: ReactNode;
}

interface PreviewRenderErrorBoundaryState {
  hasError: boolean;
}

class PreviewRenderErrorBoundary extends Component<
  PreviewRenderErrorBoundaryProps,
  PreviewRenderErrorBoundaryState
> {
  state: PreviewRenderErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): PreviewRenderErrorBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: PreviewRenderErrorBoundaryProps): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(): void {
    this.props.onError();
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
          无法渲染文件，请下载后查看。
        </div>
      );
    }
    return this.props.children;
  }
}

interface PreviewQueueSession {
  sessionId: number;
  owner: symbol;
  source: AttachmentPreviewSource;
  items: AttachmentPreviewItem[];
  index: number;
}

function buildPreviewPayload(
  item: AttachmentPreviewItem,
  source: AttachmentPreviewSource,
): AttachmentPreviewBasePayload {
  const fileSize = item.file?.size ?? item.fileSize;
  return {
    source,
    file_ext: normalizeFileExtension(item.fileName),
    size_bucket: formatFileSizeBucket(fileSize),
    origin: item.file ? "local" : "remote",
  };
}

function normalizeQueueItems(request: AttachmentPreviewRequest): {
  items: AttachmentPreviewItem[];
  index: number;
} {
  if (request.items && request.items.length > 0) {
    const clamped = Math.min(request.items.length - 1, Math.max(0, request.initialIndex ?? 0));
    return { items: request.items, index: clamped };
  }
  return {
    items: [
      {
        key: request.key,
        fileName: request.fileName,
        fileSize: request.fileSize,
        file: request.file,
        resolveUrl: request.resolveUrl,
        onDownload: request.onDownload,
      },
    ],
    index: 0,
  };
}

function isInteractiveInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    tag === "VIDEO" ||
    tag === "AUDIO" ||
    target.isContentEditable
  );
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

function triggerLocalFileDownload(file: File, fileName: string): void {
  const objectUrl = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export default function AttachmentPreviewHost(): ReactElement {
  const { theme } = useTheme();
  const viewerTheme = theme === "dark" ? "dark" : "light";

  const [queueSession, setQueueSession] = useState<PreviewQueueSession | null>(null);
  const [resolution, setResolution] = useState<ActiveItemResolution>({
    token: 0,
    phase: "resolving",
  });
  const [layoutMode, setLayoutMode] = useState<PreviewLayoutMode>("center");
  const [downloading, setDownloading] = useState(false);

  const sessionCounterRef = useRef(0);
  const resolveTokenRef = useRef(0);
  const failReportedTokenRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);

  const activeItem = queueSession ? (queueSession.items[queueSession.index] ?? null) : null;

  const reportPreviewFailure = useCallback(
    (
      token: number,
      analyticsPayload: AttachmentPreviewBasePayload | undefined,
      stage: "load" | "render",
      reason: PreviewFailReason,
    ): void => {
      if (
        !analyticsPayload ||
        resolveTokenRef.current !== token ||
        failReportedTokenRef.current === token
      ) {
        return;
      }
      failReportedTokenRef.current = token;
      trackEvent("attachment_preview_fail", {
        ...analyticsPayload,
        stage,
        reason,
      });
    },
    [],
  );

  const startItemResolution = useCallback(
    (item: AttachmentPreviewItem, source: AttachmentPreviewSource): void => {
      abortRef.current?.abort();
      const token = ++resolveTokenRef.current;
      const analyticsPayload = buildPreviewPayload(item, source);
      trackEvent("attachment_preview_click", analyticsPayload);

      const rejection = rejectPreview(item.fileName, item.file?.size ?? item.fileSize);
      if (rejection) {
        failReportedTokenRef.current = token;
        trackEvent("attachment_preview_fail", {
          ...analyticsPayload,
          stage: "precheck",
          reason: rejection === "archive-too-large" ? "archive_too_large" : "unsupported",
        });
        setResolution({
          token,
          phase: "message",
          analyticsPayload,
          message: previewRejectionMessage(rejection, item.fileName),
        });
        return;
      }

      if (item.file) {
        setResolution({
          token,
          phase: "ready",
          analyticsPayload,
          file: item.file,
        });
        return;
      }

      if (!item.resolveUrl) {
        reportPreviewFailure(token, analyticsPayload, "load", "resolve_url_failed");
        setResolution({
          token,
          phase: "message",
          analyticsPayload,
          message: "无法读取文件，请稍后重试。",
        });
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setResolution({ token, phase: "resolving", analyticsPayload });

      void item.resolveUrl(controller.signal).then(
        (url) => {
          if (resolveTokenRef.current !== token || controller.signal.aborted) return;
          if (!url) {
            reportPreviewFailure(token, analyticsPayload, "load", "resolve_url_failed");
            setResolution({
              token,
              phase: "message",
              analyticsPayload,
              message: new PreviewReadError("无法读取文件，请稍后重试。", "resolve_url_failed")
                .message,
            });
            return;
          }
          setResolution({
            token,
            phase: "ready",
            analyticsPayload,
            url,
          });
        },
        (error: unknown) => {
          if (error instanceof ApiError) error.silence();
          if (
            resolveTokenRef.current !== token ||
            controller.signal.aborted ||
            isAbortError(error)
          ) {
            return;
          }
          reportPreviewFailure(token, analyticsPayload, "load", "resolve_url_failed");
          setResolution({
            token,
            phase: "message",
            analyticsPayload,
            message:
              error instanceof Error && error.message
                ? error.message
                : "无法读取文件，请稍后重试。",
          });
        },
      );
    },
    [reportPreviewFailure],
  );

  const closePreview = useCallback((): void => {
    abortRef.current?.abort();
    abortRef.current = null;
    resolveTokenRef.current += 1;
    notifyAttachmentPreviewOwner(null);
    setQueueSession(null);
  }, []);

  useEffect(() => {
    return registerAttachmentPreview(
      (request) => {
        const { items, index } = normalizeQueueItems(request);
        const sessionId = ++sessionCounterRef.current;
        notifyAttachmentPreviewOwner(request.owner);
        setQueueSession({
          sessionId,
          owner: request.owner,
          source: request.source,
          items,
          index,
        });
        const target = items[index];
        if (target) startItemResolution(target, request.source);
      },
      (owner) => {
        setQueueSession((current) => {
          if (!current || (owner && current.owner !== owner)) return current;
          abortRef.current?.abort();
          abortRef.current = null;
          resolveTokenRef.current += 1;
          notifyAttachmentPreviewOwner(null);
          return null;
        });
      },
    );
  }, [startItemResolution]);

  const goToIndex = useCallback(
    (nextIndex: number): void => {
      setQueueSession((current) => {
        if (!current) return null;
        if (nextIndex < 0 || nextIndex >= current.items.length || nextIndex === current.index) {
          return current;
        }
        const nextItem = current.items[nextIndex];
        if (nextItem) startItemResolution(nextItem, current.source);
        return { ...current, index: nextIndex };
      });
    },
    [startItemResolution],
  );

  const canDownloadCurrent = Boolean(
    activeItem && (activeItem.onDownload || activeItem.file || activeItem.resolveUrl),
  );

  const handleDownloadCurrent = useCallback(
    async (isFallback = false): Promise<void> => {
      if (!activeItem || downloading) return;
      const ext = normalizeFileExtension(activeItem.fileName);
      const sizeBucket = formatFileSizeBucket(activeItem.file?.size ?? activeItem.fileSize);
      const source = queueSession?.source ?? "workflow_task";

      if (isFallback) {
        trackEvent("attachment_preview_action", {
          action: "fallback_download",
          file_ext: ext,
        });
      }

      if (activeItem.onDownload) {
        activeItem.onDownload();
        return;
      }
      if (activeItem.file) {
        triggerLocalFileDownload(activeItem.file, activeItem.fileName);
        trackEvent("attachment_download", {
          source,
          file_ext: ext,
          size_bucket: sizeBucket,
        });
        return;
      }
      if (!activeItem.resolveUrl) return;

      const tab = window.open("", "_blank");
      if (!tab) {
        $tip("浏览器阻止了附件窗口，请允许弹出窗口后重试", "error");
        return;
      }
      tab.opener = null;
      tab.document.title = "正在准备附件";
      setDownloading(true);
      try {
        const signedUrl = await activeItem.resolveUrl(new AbortController().signal);
        tab.location.replace(signedUrl);
        trackEvent("attachment_download", {
          source,
          file_ext: ext,
          size_bucket: sizeBucket,
        });
      } catch (error) {
        tab.close();
        if (error instanceof ApiError) {
          error.silence();
          $tip(error.message, "error");
        } else {
          $tip("附件打开失败，请稍后重试", "error");
        }
      } finally {
        setDownloading(false);
      }
    },
    [activeItem, downloading, queueSession?.source],
  );

  function handlePopupKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (!queueSession || queueSession.items.length <= 1) return;
    if (isInteractiveInput(event.target)) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;

    if (event.key === "ArrowLeft" && queueSession.index > 0) {
      event.preventDefault();
      goToIndex(queueSession.index - 1);
    } else if (event.key === "ArrowRight" && queueSession.index < queueSession.items.length - 1) {
      event.preventDefault();
      goToIndex(queueSession.index + 1);
    }
  }

  const isOpen = queueSession !== null && activeItem !== null;

  useEffect(() => {
    setAttachmentPreviewDocked(isOpen && layoutMode === "docked");
    return () => setAttachmentPreviewDocked(false);
  }, [isOpen, layoutMode]);

  const totalCount = queueSession?.items.length ?? 0;
  const currentIndex = queueSession?.index ?? 0;
  const displayBytes = activeItem?.file?.size ?? activeItem?.fileSize;
  const sourceKey = queueSession
    ? `${queueSession.sessionId}:${currentIndex}:${activeItem?.key ?? activeItem?.fileName ?? ""}`
    : "idle";

  return (
    <Dialog
      open={isOpen}
      modal={layoutMode !== "docked"}
      disablePointerDismissal={layoutMode === "docked"}
      onOpenChange={(open) => {
        if (!open) closePreview();
      }}
    >
      <DialogPortal>
        {layoutMode !== "docked" && <DialogOverlay />}
        <DialogPrimitive.Popup
          ref={popupRef}
          data-slot="dialog-content"
          data-layout-mode={layoutMode}
          onKeyDown={handlePopupKeyDown}
          className={cn(
            "flex flex-col gap-0 overflow-hidden bg-popover p-0 text-sm text-popover-foreground outline-none data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 motion-reduce:animate-none motion-reduce:duration-0",
            layoutMode === "center" &&
              "fixed top-1/2 left-1/2 z-50 h-[min(50rem,92vh)] w-[min(78rem,94vw)] -translate-x-1/2 -translate-y-1/2",
            layoutMode === "maximized" && "fixed inset-2.5 z-50",
            layoutMode === "docked" &&
              "fixed top-16 right-3 bottom-3 z-40 w-[min(40rem,44vw)] min-w-88",
          )}
        >
          <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border bg-popover px-3.5">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
                <FileTypeIcon fileName={activeItem?.fileName ?? ""} className="size-4" />
              </span>
              <div className="flex min-w-0 items-baseline gap-2">
                <DialogTitle
                  className="truncate text-sm font-medium text-foreground"
                  title={activeItem?.fileName}
                >
                  {activeItem?.fileName ?? "预览"}
                </DialogTitle>
                {displayBytes !== undefined && (
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {formatBytes(displayBytes)}
                  </span>
                )}
              </div>
              <DialogDescription className="sr-only">
                只读预览，不提供打印和导出。
              </DialogDescription>
            </div>

            {totalCount > 1 && (
              <div
                className="flex shrink-0 items-center gap-0.5 rounded-full border border-border bg-muted/35 p-0.5"
                role="group"
                aria-label="切换同组附件"
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="上一个文件"
                  title="上一个文件 (←)"
                  disabled={currentIndex <= 0}
                  onClick={() => goToIndex(currentIndex - 1)}
                >
                  <ChevronLeft />
                </Button>
                <span className="px-2 text-xs font-medium tabular-nums text-muted-foreground select-none">
                  {currentIndex + 1} / {totalCount}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="下一个文件"
                  title="下一个文件 (→)"
                  disabled={currentIndex >= totalCount - 1}
                  onClick={() => goToIndex(currentIndex + 1)}
                >
                  <ChevronRight />
                </Button>
              </div>
            )}

            <div className="flex shrink-0 items-center gap-1">
              {canDownloadCurrent && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  aria-label={`下载 ${activeItem?.fileName ?? "文件"}`}
                  title="下载原文件"
                  disabled={downloading}
                  onClick={() => void handleDownloadCurrent()}
                >
                  {downloading ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Download className="size-3.5" />
                  )}
                  下载
                </Button>
              )}

              <Button
                type="button"
                variant={layoutMode === "docked" ? "secondary" : "ghost"}
                size="icon-sm"
                aria-label={layoutMode === "docked" ? "切回居中弹窗" : "侧边停靠对照"}
                aria-pressed={layoutMode === "docked"}
                title={
                  layoutMode === "docked"
                    ? "切回居中弹窗"
                    : "侧边停靠（边看预览边在页面操作或填写意见）"
                }
                onClick={() => {
                  if (layoutMode !== "docked" && activeItem) {
                    trackEvent("attachment_preview_action", {
                      action: "dock_right",
                      file_ext: normalizeFileExtension(activeItem.fileName),
                    });
                  }
                  setLayoutMode((prev) => (prev === "docked" ? "center" : "docked"));
                }}
              >
                {layoutMode === "docked" ? <Square /> : <PanelRight />}
              </Button>

              <Button
                type="button"
                variant={layoutMode === "maximized" ? "secondary" : "ghost"}
                size="icon-sm"
                aria-label={layoutMode === "maximized" ? "还原窗口大小" : "最大化预览窗口"}
                aria-pressed={layoutMode === "maximized"}
                title={layoutMode === "maximized" ? "还原窗口大小" : "最大化预览窗口"}
                onClick={() => {
                  if (layoutMode !== "maximized" && activeItem) {
                    trackEvent("attachment_preview_action", {
                      action: "maximize",
                      file_ext: normalizeFileExtension(activeItem.fileName),
                    });
                  }
                  setLayoutMode((prev) => (prev === "maximized" ? "center" : "maximized"));
                }}
              >
                {layoutMode === "maximized" ? <Minimize2 /> : <Maximize2 />}
              </Button>

              <DialogClose
                data-slot="dialog-close"
                render={
                  <Button variant="ghost" size="icon-sm" aria-label="关闭" title="关闭 (Esc)" />
                }
              >
                <XIcon />
                <span className="sr-only">关闭</span>
              </DialogClose>
            </div>
          </header>

          <div className="min-h-0 flex-1 overflow-hidden">
            {!activeItem || resolution.phase === "resolving" ? (
              <PreviewLoadingState label="正在获取读取凭证…" />
            ) : resolution.phase === "message" ? (
              <PreviewMessageState
                message={resolution.message ?? "无法读取文件，请稍后重试。"}
                onDownload={canDownloadCurrent ? () => void handleDownloadCurrent(true) : undefined}
              />
            ) : (
              <PreviewRenderErrorBoundary
                resetKey={resolution.token}
                onError={() =>
                  reportPreviewFailure(
                    resolution.token,
                    resolution.analyticsPayload,
                    "render",
                    "render_error",
                  )
                }
              >
                {isArchiveFile(activeItem.fileName) ? (
                  <ArchivePreviewRenderer
                    sourceKey={sourceKey}
                    fileName={activeItem.fileName}
                    fileSize={activeItem.file?.size ?? activeItem.fileSize}
                    file={resolution.file}
                    url={resolution.url}
                    viewerTheme={viewerTheme}
                    onDownloadArchive={
                      canDownloadCurrent ? () => void handleDownloadCurrent(true) : undefined
                    }
                    onLoadError={(reason) =>
                      reportPreviewFailure(
                        resolution.token,
                        resolution.analyticsPayload,
                        "load",
                        reason,
                      )
                    }
                  />
                ) : (
                  <NonArchivePreviewStage
                    sourceKey={sourceKey}
                    fileName={activeItem.fileName}
                    fileSize={activeItem.file?.size ?? activeItem.fileSize}
                    file={resolution.file}
                    url={resolution.url}
                    viewerTheme={viewerTheme}
                    onDownload={
                      canDownloadCurrent ? () => void handleDownloadCurrent(true) : undefined
                    }
                    onLoadError={(reason) =>
                      reportPreviewFailure(
                        resolution.token,
                        resolution.analyticsPayload,
                        "load",
                        reason,
                      )
                    }
                    onRenderError={() =>
                      reportPreviewFailure(
                        resolution.token,
                        resolution.analyticsPayload,
                        "render",
                        "render_error",
                      )
                    }
                  />
                )}
              </PreviewRenderErrorBoundary>
            )}
          </div>
        </DialogPrimitive.Popup>
      </DialogPortal>
    </Dialog>
  );
}
