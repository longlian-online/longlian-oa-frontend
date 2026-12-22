import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Eye,
  FileUp,
  ImageOff,
  ImagePlus,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";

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
  id?: string;
  bizType: UploadBizType;
  bizId: string;
  value?: UploadedFileInfo | null;
  title?: ReactNode;
  description?: ReactNode;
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
  id,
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

  const onBusyChangeRef = useRef(onBusyChange);
  useEffect(() => {
    onBusyChangeRef.current = onBusyChange;
  });

  useEffect(() => {
    onBusyChangeRef.current?.(isBusy);
  }, [isBusy]);

  useEffect(
    () => () => {
      onBusyChangeRef.current?.(false);
    },
    [],
  );

  const handleUpload = async (file: File): Promise<void> => {
    if (!file) return;

    try {
      const uploadedFile = await uploadFile(file, {
        bizType,
        bizId,
        accept,
        maxSize,
      });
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
      onChange(uploadedFile);
    } catch {
      // 失败提示由上传逻辑显示。
    }
  };

  const handleCancel = (): void => {
    cancelUpload?.();
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await handleUpload(file);
  };

  const handleDragOver = (event: React.DragEvent<HTMLElement>): void => {
    event.preventDefault();
    if (!isBusy) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (event: React.DragEvent<HTMLElement>): void => {
    event.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = async (event: React.DragEvent<HTMLElement>): Promise<void> => {
    event.preventDefault();
    setIsDragging(false);
    if (isBusy) return;

    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    await handleUpload(file);
  };

  const handleRemove = (): void => {
    closeAttachmentPreview(previewOwner.current);
    onChange(null);
  };

  const thumbUrl = value?.fileMime?.startsWith("image/") ? (value.previewUrl ?? null) : null;
  const previewFile = value?.file ?? null;
  const canPreviewTaskSubmit =
    bizType === "task_submit" && Boolean(previewFile || (thumbUrl && value));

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
        <>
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
              onClick={handleRemove}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex w-full min-w-0 items-center gap-2.5 rounded-lg border bg-background/60 px-3 py-2">
            <FileTypeIcon fileName={value.fileName} className="size-4 text-muted-foreground" />
            <p
              className="min-w-0 flex-1 truncate text-sm font-medium text-foreground"
              title={value.fileName}
            >
              {middleTruncateFileName(value.fileName, 44)}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="移除文件"
              onClick={handleRemove}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </>
      ) : progress && !imagePreview ? (
        <div
          className={cn(
            "flex w-full min-w-0 flex-col justify-center space-y-3 rounded-2xl border border-dashed border-input bg-muted/30 p-5",
            fillHeight ? "min-h-[340px] flex-1" : "min-h-36",
          )}
        >
          <div className="flex min-w-0 items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <div
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-md border border-border bg-card",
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
                  "h-full rounded-full transition-[width] duration-150",
                  isInterrupted ? "bg-destructive" : "bg-primary",
                )}
                style={{ width: `${clampPercent(progress.percent)}%` }}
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
      ) : value && !imagePreview ? (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            "@container w-full min-w-0 rounded-xl border border-border bg-muted/25 transition-colors",
            isDragging && "border-primary/60 bg-primary/[0.04]",
          )}
        >
          <div className="flex min-w-0 flex-col gap-2 p-3 @min-[22rem]:flex-row @min-[22rem]:items-center @min-[22rem]:gap-3 @min-[22rem]:px-3.5 @min-[22rem]:py-3">
            <div className="flex min-w-0 flex-1 items-center gap-2.5 @min-[22rem]:gap-3">
              {thumbUrl ? (
                <div className="relative size-9 shrink-0 overflow-hidden rounded-lg bg-muted after:pointer-events-none after:absolute after:inset-0 after:rounded-lg after:ring-1 after:ring-inset after:ring-foreground/8 @min-[22rem]:size-10">
                  <img src={thumbUrl} alt={value.fileName} className="size-full object-cover" />
                </div>
              ) : (
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground/80 @min-[22rem]:size-10">
                  <FileTypeIcon
                    fileName={value.fileName}
                    className="size-4 @min-[22rem]:size-4.5"
                  />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground" title={value.fileName}>
                  {middleTruncateFileName(value.fileName, 44)}
                </p>
                <div className="mt-0.5 flex min-w-0 items-center gap-1.5 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                  {value.fileSize > 0 ? (
                    <>
                      <span className="shrink-0 whitespace-nowrap">
                        {formatBytes(value.fileSize)}
                      </span>
                      <span aria-hidden="true" className="shrink-0 opacity-50">
                        ·
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap font-medium text-status-success">
                        <Check className="size-3 shrink-0" aria-hidden="true" />
                        已上传
                      </span>
                    </>
                  ) : (
                    <span className="shrink-0 whitespace-nowrap">已暂存</span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-center justify-end gap-1 border-t border-border/60 pt-2 @min-[22rem]:border-t-0 @min-[22rem]:pt-0">
              {canPreviewTaskSubmit && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={isBusy}
                  className="rounded-full text-muted-foreground hover:text-foreground"
                  aria-label={`预览 ${value.fileName}`}
                  title="预览"
                  onClick={() => {
                    if (previewFile) {
                      openAttachmentPreview({
                        owner: previewOwner.current,
                        source: "file_upload",
                        fileName: value.fileName,
                        fileSize: value.fileSize || previewFile.size,
                        file: previewFile,
                      });
                      return;
                    }
                    if (thumbUrl) {
                      openAttachmentPreview({
                        owner: previewOwner.current,
                        source: "file_upload",
                        fileName: value.fileName,
                        fileSize: value.fileSize || undefined,
                        resolveUrl: async () => thumbUrl,
                      });
                    }
                  }}
                >
                  <Eye className="size-4" />
                </Button>
              )}
              <Button
                id={id}
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={isBusy}
                className="rounded-full text-muted-foreground hover:text-foreground"
                aria-label="更换文件"
                title="更换文件"
                onClick={() => inputRef.current?.click()}
              >
                {uploading ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={isBusy}
                className="rounded-full text-muted-foreground hover:text-foreground"
                aria-label="移除文件"
                title="移除"
                onClick={handleRemove}
              >
                <X className="size-4" />
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <button
          id={id}
          type="button"
          disabled={uploading}
          aria-invalid={invalid || undefined}
          onClick={() => inputRef.current?.click()}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            "group flex w-full cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-input bg-muted/25 px-5 py-7 text-center transition-colors hover:border-foreground/25 hover:bg-muted/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60 aria-invalid:border-destructive",
            fillHeight
              ? "min-h-[340px] flex-1"
              : imagePreview
                ? "h-full min-h-[220px]"
                : "min-h-36",
            isDragging && "border-primary/60 bg-primary/[0.04]",
          )}
        >
          <div className="mb-3 flex size-11 items-center justify-center rounded-md border border-border bg-card text-foreground/80 shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-colors group-hover:border-foreground/15 dark:shadow-none">
            {uploading ? (
              <Loader2 className="size-5 animate-spin text-muted-foreground" />
            ) : imagePreview ? (
              <ImagePlus className="size-5 text-muted-foreground" />
            ) : (
              <FileUp className="size-5" />
            )}
          </div>
          <div className="space-y-1.5">
            <div className="text-sm font-medium text-foreground">
              {uploading ? "上传中..." : title}
            </div>
            <div className="text-xs text-muted-foreground">{description}</div>
          </div>
        </button>
      )}
    </div>
  );
}
