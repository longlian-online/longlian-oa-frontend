import { useEffect, useRef, useState } from "react";
import { AlertCircle, Eye, FileUp, ImageOff, ImagePlus, Loader2, X } from "lucide-react";

import FileTypeIcon from "@/components/AttachmentPreview/FileTypeIcon";
import {
  closeAttachmentPreview,
  openAttachmentPreview,
} from "@/components/AttachmentPreview/previewSession";
import RemoteImage from "@/components/RemoteImage";
import { Button } from "@/components/ui/button";
import { useUploadFile } from "@/hooks/useUploadFile";
import { clampPercent, formatBytes, middleTruncateFileName } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  FileValidationOptions,
  UploadedFileInfo,
  UploadBizType,
  UploadProgress,
} from "@/types/file";

interface FileUploadProps extends FileValidationOptions {
  bizType: UploadBizType;
  bizId: string;
  value?: UploadedFileInfo | null;
  title?: string;
  description?: string;
  imagePreview?: boolean;
  fillHeight?: boolean;
  className?: string;
  invalid?: boolean;
  onChange: (file: UploadedFileInfo | null) => void;
  onBusyChange?: (busy: boolean) => void;
}

function getAcceptAttribute(accept?: string[]): string | undefined {
  return accept?.map((item) => (item.startsWith(".") ? item : `.${item}`)).join(",");
}

function formatProgressStatus(progress: UploadProgress): string {
  if (progress.phase === "completing") {
    return "正在完成处理…";
  }
  if (progress.phase === "retrying") {
    return `网络波动，正在重试（${progress.retryAttempt ?? 1}/${progress.maxRetries ?? 3}）…`;
  }
  if (progress.phase === "interrupted") {
    return `上传中断，已传 ${formatBytes(progress.loadedBytes)} / ${formatBytes(progress.totalBytes)}`;
  }
  return `${formatBytes(progress.loadedBytes)} / ${formatBytes(progress.totalBytes)}`;
}

export default function FileUpload({
  bizType,
  bizId,
  value,
  title = "上传文件",
  description = "点击选择文件",
  imagePreview = false,
  fillHeight = false,
  accept,
  maxSize,
  className,
  invalid = false,
  onChange,
  onBusyChange,
}: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const previewOwner = useRef(Symbol("task-submit-preview"));
  const { uploading, progress = null, uploadFile, retryUpload, cancelUpload } = useUploadFile();
  const [isDragging, setIsDragging] = useState(false);
  const [localFile, setLocalFile] = useState<File | null>(null);
  const pendingFileRef = useRef<File | null>(null);
  const ownedBlobUrlRef = useRef<string | null>(null);

  const isInterrupted = progress?.phase === "interrupted";
  const isBusy = uploading || isInterrupted;

  useEffect(() => {
    const nextUrl = value?.previewUrl?.startsWith("blob:") ? value.previewUrl : null;
    if (ownedBlobUrlRef.current && ownedBlobUrlRef.current !== nextUrl) {
      URL.revokeObjectURL(ownedBlobUrlRef.current);
    }
    ownedBlobUrlRef.current = nextUrl;
  }, [value?.previewUrl]);

  useEffect(
    () => () => {
      closeAttachmentPreview(previewOwner.current);
      if (ownedBlobUrlRef.current) {
        URL.revokeObjectURL(ownedBlobUrlRef.current);
        ownedBlobUrlRef.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    onBusyChange?.(isBusy);
    return () => {
      if (isBusy) onBusyChange?.(false);
    };
  }, [isBusy, onBusyChange]);

  const handleUpload = async (file: File): Promise<void> => {
    if (!file) return;
    pendingFileRef.current = file;

    try {
      const uploadedFile = await uploadFile(file, {
        bizType,
        bizId,
        accept,
        maxSize,
      });
      if (bizType === "task_submit") setLocalFile(file);
      pendingFileRef.current = null;
      onChange(uploadedFile);
    } catch {
      // 失败提示由接口层或预签名上传逻辑显示。
    }
  };

  const handleRetry = async (): Promise<void> => {
    if (!retryUpload) return;
    try {
      const uploadedFile = await retryUpload();
      if (!uploadedFile) return;
      if (bizType === "task_submit" && pendingFileRef.current) {
        setLocalFile(pendingFileRef.current);
      }
      pendingFileRef.current = null;
      onChange(uploadedFile);
    } catch {
      // 失败提示由上传逻辑显示。
    }
  };

  const handleCancel = (): void => {
    pendingFileRef.current = null;
    cancelUpload?.();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await handleUpload(file);
  };

  const handleDragOver = (event: React.DragEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    if (!isBusy) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (event: React.DragEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = async (event: React.DragEvent<HTMLButtonElement>): Promise<void> => {
    event.preventDefault();
    setIsDragging(false);
    if (isBusy) return;

    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    await handleUpload(file);
  };

  return (
    <div
      className={cn(
        fillHeight
          ? "flex min-h-[340px] min-w-0 flex-1 flex-col gap-3"
          : "w-full min-w-0 space-y-3",
        className,
      )}
    >
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept={getAcceptAttribute(accept)}
        onChange={handleFileChange}
      />

      {value && imagePreview && value.previewUrl ? (
        <div
          className={cn(
            "group relative",
            fillHeight && "min-h-[340px] flex-1",
            bizType !== "avatar" && "overflow-hidden rounded-xl border bg-muted",
          )}
        >
          <RemoteImage
            src={value.previewUrl}
            alt={value.fileName}
            fit={fillHeight ? "contain" : "cover"}
            fallback={
              <div className="flex flex-col items-center gap-1 px-2 text-center text-xs text-muted-foreground">
                <ImageOff className="size-5 shrink-0" aria-hidden="true" />
                <span>图片加载失败</span>
              </div>
            }
            className={cn(
              "w-full",
              fillHeight && "absolute inset-0 size-full",
              bizType === "avatar"
                ? "aspect-square rounded-full border"
                : !fillHeight && "aspect-[2/3]",
            )}
          />
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            aria-label={bizType === "avatar" ? "移除头像" : "移除封面"}
            className="absolute right-2 top-2"
            onClick={() => onChange(null)}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : progress && !imagePreview ? (
        <div
          className={cn(
            "flex w-full min-w-0 flex-col justify-center space-y-3 rounded-xl border border-dashed border-input bg-muted/30 p-5",
            fillHeight ? "min-h-[340px] flex-1" : "min-h-28",
          )}
        >
          <div className="flex min-w-0 items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-lg bg-background ring-1 ring-border",
                  isInterrupted
                    ? "text-destructive"
                    : progress.phase === "retrying"
                      ? "text-status-warning"
                      : "text-muted-foreground",
                )}
              >
                {isInterrupted ? (
                  <AlertCircle className="size-4" />
                ) : (
                  <Loader2 className="size-4 animate-spin" />
                )}
              </div>
              <p
                className="min-w-0 flex-1 truncate text-sm font-medium text-foreground"
                title={progress.fileName}
              >
                {middleTruncateFileName(progress.fileName, 44)}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {isInterrupted && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleRetry()}
                >
                  重试
                </Button>
              )}
              {progress.phase !== "completing" && (
                <Button type="button" variant="ghost" size="sm" onClick={handleCancel}>
                  取消
                </Button>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <div
              role="progressbar"
              aria-valuenow={clampPercent(progress.percent)}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-1.5 w-full overflow-hidden rounded-full bg-secondary"
            >
              <div
                className={cn(
                  "h-full w-full rounded-full transition-transform duration-150 ease-linear",
                  isInterrupted ? "bg-destructive" : "bg-primary",
                )}
                style={{ transform: `translateX(${clampPercent(progress.percent) - 100}%)` }}
              />
            </div>
            <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
              <span
                className={cn(
                  "truncate",
                  isInterrupted
                    ? "text-destructive"
                    : progress.phase === "retrying"
                      ? "text-status-warning"
                      : "text-muted-foreground",
                )}
              >
                {formatProgressStatus(progress)}
              </span>
              <span className="shrink-0 font-medium text-foreground">
                {clampPercent(progress.percent)}%
              </span>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={uploading}
          aria-invalid={invalid || undefined}
          onClick={() => inputRef.current?.click()}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            "group flex w-full cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-input bg-muted/30 p-5 text-center transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-60 aria-invalid:border-destructive",
            fillHeight
              ? "min-h-[340px] flex-1"
              : imagePreview
                ? "h-full min-h-[220px]"
                : "min-h-28",
            isDragging && "border-primary/60 bg-primary/[0.04]",
          )}
        >
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-background ring-1 ring-border">
            {uploading ? (
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            ) : imagePreview ? (
              <ImagePlus className="h-5 w-5 text-muted-foreground" />
            ) : (
              <FileUp className="h-5 w-5 text-muted-foreground" />
            )}
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">{uploading ? "上传中..." : title}</p>
            <p className="text-xs text-muted-foreground">{description}</p>
          </div>
        </button>
      )}

      {value && (
        <div className="flex w-full min-w-0 items-center gap-2.5 rounded-lg border bg-background/60 px-3 py-2">
          <FileTypeIcon fileName={value.fileName} className="size-4 text-muted-foreground" />
          <p
            className="min-w-0 flex-1 truncate text-sm font-medium text-foreground"
            title={value.fileName}
          >
            {middleTruncateFileName(value.fileName, 44)}
          </p>
          {bizType === "task_submit" && localFile && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`预览 ${localFile.name}`}
              onClick={() =>
                openAttachmentPreview({
                  owner: previewOwner.current,
                  source: "file_upload",
                  fileName: localFile.name,
                  file: localFile,
                })
              }
            >
              <Eye />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="移除文件"
            onClick={() => {
              setLocalFile(null);
              closeAttachmentPreview(previewOwner.current);
              onChange(null);
            }}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
