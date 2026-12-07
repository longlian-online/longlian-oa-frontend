import {
  Component,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { Loader2 } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useTheme } from "@/hooks/useTheme";
import {
  formatFileSizeBucket,
  normalizeFileExtension,
  trackEvent,
  type AttachmentPreviewBasePayload,
  type PreviewFailReason,
} from "@/lib/analytics";

import {
  PreviewReadError,
  previewRejectionMessage,
  readPreviewFile,
  rejectPreview,
} from "./previewable";
import { registerAttachmentPreview, type AttachmentPreviewRequest } from "./previewSession";

const AttachmentFileViewer = lazy(() => import("./AttachmentFileViewer"));

interface PreviewSession {
  token: number;
  owner: symbol;
  fileName: string;
  phase: "loading" | "ready" | "message";
  analyticsPayload: AttachmentPreviewBasePayload;
  message?: string;
  file?: File;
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

function buildPreviewPayload(request: AttachmentPreviewRequest): AttachmentPreviewBasePayload {
  const fileSize = request.file?.size ?? request.fileSize;
  return {
    source: request.source,
    file_ext: normalizeFileExtension(request.fileName),
    size_bucket: formatFileSizeBucket(fileSize),
    origin: request.file ? "local" : "remote",
  };
}

function resolveLoadFailReason(error: unknown): PreviewFailReason {
  if (error instanceof PreviewReadError) return error.reason;
  return "unknown";
}

function PreviewLoadingState(): ReactElement {
  return (
    <div className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
      <span className="inline-flex items-center gap-2">
        <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
        正在读取…
      </span>
    </div>
  );
}

export default function AttachmentPreviewHost(): ReactElement {
  const { theme } = useTheme();
  const [session, setSession] = useState<PreviewSession | null>(null);
  const tokenRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const renderReportedTokenRef = useRef<number | null>(null);
  const viewerTheme = theme === "dark" ? "dark" : "light";

  const handleRenderError = useCallback(
    (token: number, analyticsPayload: AttachmentPreviewBasePayload): void => {
      if (tokenRef.current !== token || renderReportedTokenRef.current === token) return;
      renderReportedTokenRef.current = token;
      trackEvent("attachment_preview_fail", {
        ...analyticsPayload,
        stage: "render",
        reason: "render_error",
      });
    },
    [],
  );

  useEffect(() => {
    return registerAttachmentPreview(
      (request) => {
        abortRef.current?.abort();
        const token = ++tokenRef.current;
        const analyticsPayload = buildPreviewPayload(request);
        trackEvent("attachment_preview_click", analyticsPayload);

        const rejection = rejectPreview(request.fileName, request.file?.size ?? request.fileSize);
        if (rejection) {
          trackEvent("attachment_preview_fail", {
            ...analyticsPayload,
            stage: "precheck",
            reason: rejection === "archive-too-large" ? "archive_too_large" : "unsupported",
          });
          setSession({
            token,
            owner: request.owner,
            fileName: request.fileName,
            phase: "message",
            analyticsPayload,
            message: previewRejectionMessage(rejection),
          });
          return;
        }
        if (request.file) {
          setSession({
            token,
            owner: request.owner,
            fileName: request.fileName,
            phase: "ready",
            analyticsPayload,
            file: request.file,
          });
          return;
        }
        const controller = new AbortController();
        abortRef.current = controller;
        setSession({
          token,
          owner: request.owner,
          fileName: request.fileName,
          phase: "loading",
          analyticsPayload,
        });
        void loadRemotePreview(request, controller.signal).then(
          (file) => {
            if (tokenRef.current !== token) return;
            const resolvedPayload: AttachmentPreviewBasePayload = {
              ...analyticsPayload,
              size_bucket:
                analyticsPayload.size_bucket === "unknown"
                  ? formatFileSizeBucket(file.size)
                  : analyticsPayload.size_bucket,
            };
            setSession({
              token,
              owner: request.owner,
              fileName: request.fileName,
              phase: "ready",
              analyticsPayload: resolvedPayload,
              file,
            });
          },
          (error: unknown) => {
            if (tokenRef.current !== token || controller.signal.aborted || isAbortError(error))
              return;
            trackEvent("attachment_preview_fail", {
              ...analyticsPayload,
              stage: "load",
              reason: resolveLoadFailReason(error),
            });
            setSession({
              token,
              owner: request.owner,
              fileName: request.fileName,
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
      (owner) => {
        setSession((current) => {
          if (!current || (owner && current.owner !== owner)) return current;
          abortRef.current?.abort();
          tokenRef.current += 1;
          return null;
        });
      },
    );
  }, []);

  return (
    <Dialog
      open={session !== null}
      onOpenChange={(open) => {
        if (!open) {
          abortRef.current?.abort();
          tokenRef.current += 1;
          setSession(null);
        }
      }}
    >
      <DialogContent className="flex h-[min(40rem,calc(100vh-2rem))] w-[min(64rem,calc(100%-2rem))] max-w-none flex-col gap-0 overflow-hidden motion-reduce:animate-none motion-reduce:duration-0 sm:max-w-none">
        <DialogHeader className="border-b pr-8">
          <DialogTitle className="truncate">{session?.fileName ?? "预览"}</DialogTitle>
          <DialogDescription className="sr-only">只读预览，不提供打印和导出。</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1">
          {session?.phase === "ready" && session.file ? (
            <PreviewRenderErrorBoundary
              resetKey={session.token}
              onError={() => handleRenderError(session.token, session.analyticsPayload)}
            >
              <Suspense fallback={<PreviewLoadingState />}>
                <AttachmentFileViewer
                  file={session.file}
                  viewerTheme={viewerTheme}
                  onRenderError={() => handleRenderError(session.token, session.analyticsPayload)}
                />
              </Suspense>
            </PreviewRenderErrorBoundary>
          ) : session?.phase === "loading" ? (
            <PreviewLoadingState />
          ) : (
            <div className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
              {session?.message}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

async function loadRemotePreview(
  request: AttachmentPreviewRequest,
  signal: AbortSignal,
): Promise<File> {
  if (!request.resolveUrl) {
    throw new PreviewReadError("无法读取文件，请稍后重试。", "resolve_url_failed");
  }
  let url: string;
  try {
    url = await request.resolveUrl(signal);
  } catch (error) {
    if (signal.aborted || isAbortError(error)) throw error;
    throw new PreviewReadError(
      error instanceof Error && error.message ? error.message : "无法读取文件，请稍后重试。",
      "resolve_url_failed",
    );
  }
  if (signal.aborted) throw new DOMException("已取消", "AbortError");
  return readPreviewFile(request.fileName, url, signal);
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}
