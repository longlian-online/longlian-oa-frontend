import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { normalizeFileExtension, trackEvent, type PreviewFailReason } from "@/lib/analytics";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";

import FileTypeIcon from "./FileTypeIcon";
import { openLibarchiveFile } from "./libarchiveReader";
import NonArchivePreviewStage from "./NonArchivePreviewStage";
import { PreviewLoadingState, PreviewMessageState } from "./PreviewStates";
import {
  ARCHIVE_PREVIEW_LIMIT,
  PreviewReadError,
  isZipFile,
  previewRejectionMessage,
  readPreviewFile,
  type PreviewLoadProgress,
} from "./previewable";
import {
  ZipUnsupportedCompressionError,
  openZipArchive,
  type ArchiveEntryItem,
  type OpenedArchiveHandle,
} from "./zipArchive";

interface ArchivePreviewRendererProps {
  sourceKey: string;
  fileName: string;
  fileSize?: number;
  file?: File;
  url?: string;
  viewerTheme: "light" | "dark";
  onDownloadArchive?: () => void;
  onLoadError?: (reason: PreviewFailReason) => void;
}

type ArchiveDirectoryState =
  | { phase: "loading"; progress: PreviewLoadProgress | null }
  | { phase: "ready"; entries: ArchiveEntryItem[]; hasEncryptedEntries: boolean }
  | { phase: "error"; message: string };

type EntryContentState =
  | { phase: "idle" }
  | { phase: "loading"; entry: ArchiveEntryItem }
  | { phase: "ready"; entry: ArchiveEntryItem; file: File }
  | { phase: "message"; entry: ArchiveEntryItem; message: string };

const INDENT_CLASSES = ["pl-2.5", "pl-5", "pl-7", "pl-9", "pl-11", "pl-13"] as const;

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export default function ArchivePreviewRenderer({
  sourceKey,
  fileName,
  fileSize,
  file,
  url,
  viewerTheme,
  onDownloadArchive,
  onLoadError,
}: ArchivePreviewRendererProps): ReactElement {
  const handleRef = useRef<OpenedArchiveHandle | null>(null);
  const fallbackFileRef = useRef<File | undefined>(undefined);
  const entryAbortRef = useRef<AbortController | null>(null);
  const onLoadErrorRef = useRef(onLoadError);
  onLoadErrorRef.current = onLoadError;

  const [dirState, setDirState] = useState<ArchiveDirectoryState>({
    phase: "loading",
    progress: null,
  });
  const [entryState, setEntryState] = useState<EntryContentState>({ phase: "idle" });
  const [filterText, setFilterText] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    entryAbortRef.current?.abort();
    handleRef.current?.dispose();
    handleRef.current = null;
    fallbackFileRef.current = undefined;
    setDirState({ phase: "loading", progress: null });
    setEntryState({ phase: "idle" });
    setFilterText("");

    async function loadDirectory(): Promise<void> {
      try {
        if (isZipFile(fileName)) {
          const { handle, fallbackFile } = await openZipArchive({
            fileName,
            file,
            url,
            knownSize: file?.size ?? fileSize,
            signal: controller.signal,
            onProgress: (progress) => {
              if (active) setDirState({ phase: "loading", progress });
            },
          });
          if (!active || controller.signal.aborted) {
            handle.dispose();
            return;
          }
          handleRef.current = handle;
          fallbackFileRef.current = fallbackFile;
          setDirState({
            phase: "ready",
            entries: handle.entries,
            hasEncryptedEntries: handle.hasEncryptedEntries,
          });
          return;
        }

        const archiveFile =
          file ??
          (await readPreviewFile(fileName, url ?? "", controller.signal, {
            maxBytes: ARCHIVE_PREVIEW_LIMIT,
            tooLargeMessage: previewRejectionMessage("archive-too-large"),
            onProgress: (progress) => {
              if (active) setDirState({ phase: "loading", progress });
            },
          }));
        if (!active || controller.signal.aborted) return;

        const handle = await openLibarchiveFile(archiveFile, controller.signal);
        if (!active || controller.signal.aborted) {
          handle.dispose();
          return;
        }
        handleRef.current = handle;
        setDirState({
          phase: "ready",
          entries: handle.entries,
          hasEncryptedEntries: handle.hasEncryptedEntries,
        });
      } catch (error) {
        if (!active || controller.signal.aborted || isAbortError(error)) return;
        onLoadErrorRef.current?.(error instanceof PreviewReadError ? error.reason : "unknown");
        setDirState({
          phase: "error",
          message:
            error instanceof Error && error.message
              ? error.message
              : "无法读取压缩包目录，请下载后查看。",
        });
      }
    }

    void loadDirectory();
    return () => {
      active = false;
      controller.abort();
      entryAbortRef.current?.abort();
      handleRef.current?.dispose();
      handleRef.current = null;
    };
  }, [file, fileName, fileSize, sourceKey, url]);

  const entries = dirState.phase === "ready" ? dirState.entries : [];

  const filteredEntries = useMemo(() => {
    const kw = filterText.trim().toLowerCase();
    if (!kw) return entries;
    return entries.filter((entry) => entry.path.toLowerCase().includes(kw));
  }, [entries, filterText]);

  const previewableEntries = useMemo(
    () => filteredEntries.filter((entry) => entry.previewable),
    [filteredEntries],
  );

  const selectedEntry = entryState.phase === "idle" ? null : entryState.entry;
  const activePreviewableIndex = selectedEntry
    ? previewableEntries.findIndex((item) => item.id === selectedEntry.id)
    : -1;

  async function selectEntry(entry: ArchiveEntryItem): Promise<void> {
    entryAbortRef.current?.abort();
    trackEvent("attachment_preview_action", {
      action: "open_archive_entry",
      file_ext: normalizeFileExtension(entry.name),
    });

    if (entry.encrypted) {
      setEntryState({
        phase: "message",
        entry,
        message: "该内部文件已加密，无法在页面内预览，请下载压缩包后查看。",
      });
      return;
    }

    if (!entry.previewable) {
      setEntryState({
        phase: "message",
        entry,
        message: "压缩包内的这个文件类型不支持页面内预览，请下载压缩包后查看。",
      });
      return;
    }

    const handle = handleRef.current;
    if (!handle) return;

    const controller = new AbortController();
    entryAbortRef.current = controller;
    setEntryState({ phase: "loading", entry });

    try {
      let extracted: File;
      try {
        extracted = await handle.extractEntry(entry.id, controller.signal);
      } catch (innerError) {
        if (innerError instanceof ZipUnsupportedCompressionError && fallbackFileRef.current) {
          const libHandle = await openLibarchiveFile(fallbackFileRef.current, controller.signal);
          handleRef.current?.dispose();
          handleRef.current = libHandle;
          const match = libHandle.entries.find((candidate) => candidate.path === entry.path);
          if (!match) throw innerError;
          extracted = await libHandle.extractEntry(match.id, controller.signal);
        } else {
          throw innerError;
        }
      }

      if (controller.signal.aborted) return;
      setEntryState({ phase: "ready", entry, file: extracted });
    } catch (error) {
      if (controller.signal.aborted || isAbortError(error)) return;
      setEntryState({
        phase: "message",
        entry,
        message:
          error instanceof Error && error.message
            ? error.message
            : "无法读取该内部文件，请下载压缩包后查看。",
      });
    }
  }

  if (dirState.phase === "loading") {
    return <PreviewLoadingState label="正在读取压缩包目录…" progress={dirState.progress} />;
  }

  if (dirState.phase === "error") {
    return <PreviewMessageState message={dirState.message} onDownload={onDownloadArchive} />;
  }

  const totalUncompressedSize = entries.reduce((sum, item) => sum + item.size, 0);

  return (
    <div className="flex size-full min-h-0 min-w-0 bg-background">
      {sidebarOpen && (
        <aside
          aria-label="压缩包目录"
          className="flex h-full w-60 shrink-0 flex-col border-r border-border bg-muted/20 xl:w-68"
        >
          <div className="flex flex-col gap-2 border-b border-border p-3">
            <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="truncate tabular-nums">
                共 {entries.length} 项 · {formatBytes(totalUncompressedSize)}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="收起目录栏"
                title="收起目录栏"
                onClick={() => setSidebarOpen(false)}
              >
                <PanelLeftClose />
              </Button>
            </div>

            {dirState.hasEncryptedEntries && (
              <div className="flex items-center gap-1.5 rounded-lg border border-status-warning/30 bg-status-warning-soft/60 px-2.5 py-1.5 text-xs text-status-warning">
                <Lock className="size-3.5 shrink-0" />
                <span>包含加密条目，加密文件需下载后查看</span>
              </div>
            )}

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={filterText}
                onChange={(event) => setFilterText(event.target.value)}
                placeholder="搜索包内文件名"
                aria-label="搜索包内文件名"
                className="h-7 rounded-full pr-7 pl-8 text-xs"
              />
              {filterText && (
                <button
                  type="button"
                  aria-label="清除目录搜索"
                  onClick={() => setFilterText("")}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3" />
                </button>
              )}
            </div>
          </div>

          <div
            className="min-h-0 flex-1 overflow-y-auto p-1.5"
            role="listbox"
            aria-label="包内文件列表"
          >
            {filteredEntries.length === 0 ? (
              <div className="px-3 py-8 text-center text-xs text-muted-foreground">
                {entries.length === 0 ? "压缩包内没有可展示的文件" : "没有匹配的文件"}
              </div>
            ) : (
              filteredEntries.map((entry) => {
                const active = selectedEntry?.id === entry.id;
                const indentClass =
                  INDENT_CLASSES[Math.min(entry.depth, INDENT_CLASSES.length - 1)] ?? "pl-2.5";
                const parentDir =
                  entry.depth > 0
                    ? entry.path.slice(0, Math.max(0, entry.path.length - entry.name.length - 1))
                    : "";

                return (
                  <button
                    key={entry.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => void selectEntry(entry)}
                    title={entry.path}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg py-1.5 pr-2.5 text-left transition-colors",
                      indentClass,
                      active
                        ? "bg-secondary font-medium text-foreground"
                        : "text-foreground/90 hover:bg-muted/65",
                      !entry.previewable && !active && "opacity-70",
                    )}
                  >
                    {entry.encrypted ? (
                      <Lock className="size-3.5 shrink-0 text-status-warning" />
                    ) : (
                      <FileTypeIcon
                        fileName={entry.name}
                        className="size-3.5 text-muted-foreground"
                      />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs">{entry.name}</span>
                      {parentDir && (
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {parentDir}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                      {formatBytes(entry.size)}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>
      )}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {(!sidebarOpen || selectedEntry) && (
          <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/15 px-3 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              {!sidebarOpen && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="展开目录栏"
                  title="展开目录栏"
                  onClick={() => setSidebarOpen(true)}
                >
                  <PanelLeftOpen />
                </Button>
              )}
              {selectedEntry ? (
                <>
                  <span className="truncate font-medium text-foreground" title={selectedEntry.path}>
                    {selectedEntry.path}
                  </span>
                  <Badge variant="outline" className="shrink-0 tabular-nums">
                    {formatBytes(selectedEntry.size)}
                  </Badge>
                </>
              ) : (
                <span className="text-muted-foreground">从目录选择文件查看</span>
              )}
            </div>

            {previewableEntries.length > 1 && activePreviewableIndex >= 0 && (
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="压缩包内上一个可预览文件"
                  title="上一个文件"
                  disabled={activePreviewableIndex <= 0}
                  onClick={() => {
                    const prev = previewableEntries[activePreviewableIndex - 1];
                    if (prev) void selectEntry(prev);
                  }}
                >
                  <ChevronLeft />
                </Button>
                <span className="px-1 tabular-nums text-muted-foreground">
                  {activePreviewableIndex + 1} / {previewableEntries.length}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="压缩包内下一个可预览文件"
                  title="下一个文件"
                  disabled={activePreviewableIndex >= previewableEntries.length - 1}
                  onClick={() => {
                    const next = previewableEntries[activePreviewableIndex + 1];
                    if (next) void selectEntry(next);
                  }}
                >
                  <ChevronRight />
                </Button>
              </div>
            )}
          </div>
        )}

        <div className="min-h-0 flex-1">
          {entryState.phase === "idle" ? (
            <div className="flex h-full flex-col items-center justify-center gap-1.5 px-6 text-center">
              <p className="text-sm font-medium text-foreground">从左侧目录选择文件进行预览</p>
              <p className="text-xs text-muted-foreground">
                按需读取单个文件，不会一次性解压全部内容。
              </p>
            </div>
          ) : entryState.phase === "loading" ? (
            <PreviewLoadingState label={`正在解压 ${entryState.entry.name}…`} />
          ) : entryState.phase === "message" ? (
            <PreviewMessageState
              message={entryState.message}
              onDownload={onDownloadArchive}
              downloadLabel="下载完整压缩包"
            />
          ) : (
            <NonArchivePreviewStage
              sourceKey={`${sourceKey}::entry::${entryState.entry.id}`}
              fileName={entryState.entry.name}
              fileSize={entryState.entry.size}
              file={entryState.file}
              viewerTheme={viewerTheme}
              onDownload={onDownloadArchive}
            />
          )}
        </div>
      </div>
    </div>
  );
}
