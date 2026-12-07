import type { ReactElement } from "react";
import { AlertCircle, Download, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { formatBytes } from "@/lib/format";

import type { PreviewLoadProgress } from "./previewable";

interface PreviewLoadingStateProps {
  label?: string;
  progress?: PreviewLoadProgress | null;
}

export function PreviewLoadingState({
  label = "正在读取…",
  progress,
}: PreviewLoadingStateProps): ReactElement {
  const percent =
    progress && progress.totalBytes && progress.totalBytes > 0
      ? Math.min(100, Math.round((progress.loadedBytes / progress.totalBytes) * 100))
      : null;

  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-sm text-muted-foreground">
      <span className="inline-flex items-center gap-2">
        <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
        <span>{label}</span>
      </span>
      {progress && progress.loadedBytes > 0 && (
        <div className="flex w-full max-w-64 flex-col items-center gap-1.5">
          {percent !== null && (
            <Progress value={percent} aria-label="文件读取进度" className="h-1.5 w-full" />
          )}
          <span className="text-xs tabular-nums text-muted-foreground">
            {progress.totalBytes
              ? `${formatBytes(progress.loadedBytes)} / ${formatBytes(progress.totalBytes)} (${percent}%)`
              : `已读取 ${formatBytes(progress.loadedBytes)}`}
          </span>
        </div>
      )}
    </div>
  );
}

interface PreviewMessageStateProps {
  message: string;
  onDownload?: () => void;
  downloadLabel?: string;
}

export function PreviewMessageState({
  message,
  onDownload,
  downloadLabel = "下载文件",
}: PreviewMessageStateProps): ReactElement {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="flex max-w-md flex-col items-center gap-2.5">
        <span className="flex size-10 items-center justify-center rounded-full bg-secondary text-muted-foreground ring-1 ring-foreground/8">
          <AlertCircle className="size-4" />
        </span>
        <p className="text-sm leading-6 text-muted-foreground">{message}</p>
      </div>
      {onDownload && (
        <Button type="button" variant="outline" size="sm" onClick={onDownload}>
          <Download data-icon="inline-start" />
          {downloadLabel}
        </Button>
      )}
    </div>
  );
}
