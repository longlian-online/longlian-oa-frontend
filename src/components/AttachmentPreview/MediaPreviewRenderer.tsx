import { useEffect, useRef, useState, type ReactElement } from "react";
import { Download, Music } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/format";

import { fileExtension } from "./previewable";

interface MediaPreviewRendererProps {
  kind: "video" | "audio";
  fileName: string;
  fileSize?: number;
  file?: File;
  url?: string;
  onDownload?: () => void;
  onRenderError?: () => void;
}

const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2] as const;

export default function MediaPreviewRenderer({
  kind,
  fileName,
  fileSize,
  file,
  url,
  onDownload,
  onRenderError,
}: MediaPreviewRendererProps): ReactElement {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [rate, setRate] = useState<number>(1);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!file) {
      setObjectUrl(null);
      return;
    }
    const created = URL.createObjectURL(file);
    setObjectUrl(created);
    return () => {
      URL.revokeObjectURL(created);
    };
  }, [file]);

  const activeSrc = objectUrl ?? url ?? "";

  useEffect(() => {
    setFailed(false);
    setRate(1);
  }, [activeSrc]);

  function applyRate(nextRate: number): void {
    setRate(nextRate);
    if (videoRef.current) videoRef.current.playbackRate = nextRate;
    if (audioRef.current) audioRef.current.playbackRate = nextRate;
  }

  if (failed || !activeSrc) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-sm text-muted-foreground">
          无法播放该{kind === "video" ? "视频" : "音频"}
          ，可能是编码不受当前浏览器支持，请下载后查看。
        </p>
        {onDownload && (
          <Button type="button" variant="outline" size="sm" onClick={onDownload}>
            <Download data-icon="inline-start" />
            下载文件
          </Button>
        )}
      </div>
    );
  }

  const extLabel = fileExtension(fileName).toUpperCase() || (kind === "video" ? "VIDEO" : "AUDIO");
  const resolvedBytes = file?.size ?? fileSize;

  if (kind === "video") {
    return (
      <div className="relative flex size-full min-h-0 flex-col bg-muted/40 dark:bg-background">
        <div className="flex min-h-0 flex-1 items-center justify-center p-4">
          <video
            ref={videoRef}
            key={activeSrc}
            src={activeSrc}
            controls
            playsInline
            preload="metadata"
            controlsList="nodownload"
            className="max-h-full max-w-full rounded-xl bg-black/90 ring-1 ring-foreground/10 outline-none"
            onLoadedMetadata={(event) => {
              event.currentTarget.playbackRate = rate;
            }}
            onError={() => {
              setFailed(true);
              onRenderError?.();
            }}
          />
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border bg-popover/80 px-4 py-2 text-xs text-muted-foreground">
          <span className="truncate tabular-nums">
            {extLabel}
            {resolvedBytes !== undefined ? ` · ${formatBytes(resolvedBytes)}` : ""}
          </span>
          <div className="flex items-center gap-1" role="group" aria-label="播放倍速">
            <span className="mr-1 text-muted-foreground">倍速</span>
            {PLAYBACK_RATES.map((option) => (
              <Button
                key={option}
                type="button"
                variant={rate === option ? "secondary" : "ghost"}
                size="xs"
                className="tabular-nums"
                onClick={() => applyRate(option)}
              >
                {option}x
              </Button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex size-full min-h-0 items-center justify-center bg-muted/25 p-6 dark:bg-background">
      <div className="flex w-full max-w-lg flex-col gap-5 rounded-2xl border border-border bg-card p-6 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
        <div className="flex items-center gap-3.5">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-secondary text-foreground ring-1 ring-foreground/8">
            <Music className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-foreground" title={fileName}>
              {fileName}
            </p>
            <div className="mt-1 flex items-center gap-2 text-xs tabular-nums text-muted-foreground">
              <Badge variant="outline">{extLabel}</Badge>
              {resolvedBytes !== undefined && <span>{formatBytes(resolvedBytes)}</span>}
            </div>
          </div>
        </div>

        <audio
          ref={audioRef}
          key={activeSrc}
          src={activeSrc}
          controls
          preload="metadata"
          controlsList="nodownload"
          className="w-full"
          onLoadedMetadata={(event) => {
            event.currentTarget.playbackRate = rate;
          }}
          onError={() => {
            setFailed(true);
            onRenderError?.();
          }}
        />

        <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-3 text-xs">
          <span className="text-muted-foreground">播放倍速</span>
          <div className="flex items-center gap-1" role="group" aria-label="播放倍速">
            {PLAYBACK_RATES.map((option) => (
              <Button
                key={option}
                type="button"
                variant={rate === option ? "secondary" : "ghost"}
                size="xs"
                className="tabular-nums"
                onClick={() => applyRate(option)}
              >
                {option}x
              </Button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
