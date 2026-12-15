import { lazy, Suspense, useEffect, useRef, useState, type ReactElement } from "react";

import { normalizeFileExtension, trackEvent, type PreviewFailReason } from "@/lib/analytics";

import CsvPreviewRenderer from "./CsvPreviewRenderer";
import ImagePreviewRenderer from "./ImagePreviewRenderer";
import MediaPreviewRenderer from "./MediaPreviewRenderer";
import { PreviewLoadingState, PreviewMessageState } from "./PreviewStates";
import {
  PreviewReadError,
  previewCategoryOf,
  readPreviewBytes,
  readPreviewFile,
  type PreviewCategory,
  type PreviewLoadProgress,
} from "./previewable";
import TextPreviewRenderer from "./TextPreviewRenderer";

const AttachmentFileViewer = lazy(() => import("./AttachmentFileViewer"));

export interface NonArchivePreviewStageProps {
  sourceKey: string;
  fileName: string;
  fileSize?: number;
  file?: File;
  url?: string;
  viewerTheme: "light" | "dark";
  onDownload?: () => void;
  onLoadError?: (reason: PreviewFailReason) => void;
  onRenderError?: () => void;
}

type BufferState =
  | { phase: "loading"; progress: PreviewLoadProgress | null }
  | { phase: "bytes"; bytes: Uint8Array }
  | { phase: "file"; file: File }
  | { phase: "error"; message: string };

function isDirectStreamCategory(category: PreviewCategory): boolean {
  return category === "image" || category === "video" || category === "audio";
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export default function NonArchivePreviewStage({
  sourceKey,
  fileName,
  fileSize,
  file,
  url,
  viewerTheme,
  onDownload,
  onLoadError,
  onRenderError,
}: NonArchivePreviewStageProps): ReactElement {
  const category = previewCategoryOf(fileName);
  const [bufferState, setBufferState] = useState<BufferState>({
    phase: "loading",
    progress: null,
  });
  const onLoadErrorRef = useRef(onLoadError);
  onLoadErrorRef.current = onLoadError;

  useEffect(() => {
    if (!category || isDirectStreamCategory(category)) {
      return;
    }

    const controller = new AbortController();
    let active = true;
    setBufferState({ phase: "loading", progress: null });

    async function load(): Promise<void> {
      try {
        if (category === "text" || category === "csv") {
          if (file) {
            const buf = await file.arrayBuffer();
            if (!active || controller.signal.aborted) return;
            setBufferState({ phase: "bytes", bytes: new Uint8Array(buf) });
            return;
          }
          if (!url) throw new PreviewReadError("无法读取文件，请稍后重试。");
          const { bytes } = await readPreviewBytes(fileName, url, controller.signal, {
            onProgress: (progress) => {
              if (active) setBufferState({ phase: "loading", progress });
            },
          });
          if (!active || controller.signal.aborted) return;
          setBufferState({ phase: "bytes", bytes });
          return;
        }

        if (file) {
          setBufferState({ phase: "file", file });
          return;
        }
        if (!url) throw new PreviewReadError("无法读取文件，请稍后重试。");
        const loadedFile = await readPreviewFile(fileName, url, controller.signal, {
          onProgress: (progress) => {
            if (active) setBufferState({ phase: "loading", progress });
          },
        });
        if (!active || controller.signal.aborted) return;
        setBufferState({ phase: "file", file: loadedFile });
      } catch (error) {
        if (!active || controller.signal.aborted || isAbortError(error)) return;
        onLoadErrorRef.current?.(error instanceof PreviewReadError ? error.reason : "unknown");
        setBufferState({
          phase: "error",
          message:
            error instanceof Error && error.message ? error.message : "无法读取文件，请稍后重试。",
        });
      }
    }

    void load();
    return () => {
      active = false;
      controller.abort();
    };
  }, [category, file, fileName, sourceKey, url]);

  if (!category || category === "archive") {
    return (
      <PreviewMessageState
        message="这个类型不能在页面内预览，请下载后查看。"
        onDownload={onDownload}
      />
    );
  }

  if (category === "image") {
    return (
      <ImagePreviewRenderer
        key={sourceKey}
        fileName={fileName}
        file={file}
        url={url}
        onDownload={onDownload}
        onRenderError={onRenderError}
      />
    );
  }

  if (category === "video" || category === "audio") {
    return (
      <MediaPreviewRenderer
        key={sourceKey}
        kind={category}
        fileName={fileName}
        fileSize={fileSize}
        file={file}
        url={url}
        onDownload={onDownload}
        onRenderError={onRenderError}
      />
    );
  }

  if (bufferState.phase === "loading") {
    return <PreviewLoadingState progress={bufferState.progress} />;
  }

  if (bufferState.phase === "error") {
    return <PreviewMessageState message={bufferState.message} onDownload={onDownload} />;
  }

  if (category === "text" && bufferState.phase === "bytes") {
    return (
      <TextPreviewRenderer
        key={sourceKey}
        bytes={bufferState.bytes}
        onEncodingChange={() =>
          trackEvent("attachment_preview_action", {
            action: "switch_encoding",
            file_ext: normalizeFileExtension(fileName),
          })
        }
      />
    );
  }

  if (category === "csv" && bufferState.phase === "bytes") {
    return (
      <CsvPreviewRenderer
        key={sourceKey}
        bytes={bufferState.bytes}
        onEncodingChange={() =>
          trackEvent("attachment_preview_action", {
            action: "switch_encoding",
            file_ext: normalizeFileExtension(fileName),
          })
        }
      />
    );
  }

  if ((category === "pdf" || category === "office") && bufferState.phase === "file") {
    return (
      <Suspense fallback={<PreviewLoadingState label="正在准备文档视图…" />}>
        <AttachmentFileViewer
          sourceKey={sourceKey}
          fileName={fileName}
          file={bufferState.file}
          viewerTheme={viewerTheme}
          onRenderError={onRenderError}
        />
      </Suspense>
    );
  }

  return <PreviewLoadingState />;
}
