import { useEffect, useRef, useState } from "react";
import { Eye, FileUp, ImagePlus, Loader2, X } from "lucide-react";

import FileTypeIcon from "@/components/AttachmentPreview/FileTypeIcon";
import {
  closeAttachmentPreview,
  openAttachmentPreview,
} from "@/components/AttachmentPreview/previewSession";
import RemoteImage from "@/components/RemoteImage";
import { Button } from "@/components/ui/button";
import { useUploadFile } from "@/hooks/useUploadFile";
import { cn } from "@/lib/utils";
import type { FileValidationOptions, UploadedFileInfo, UploadBizType } from "@/types/file";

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
}

function getAcceptAttribute(accept?: string[]): string | undefined {
  return accept?.map((item) => (item.startsWith(".") ? item : `.${item}`)).join(",");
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
}: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const previewOwner = useRef(Symbol("task-submit-preview"));
  const { uploading, uploadFile } = useUploadFile();
  const [isDragging, setIsDragging] = useState(false);
  const [localFile, setLocalFile] = useState<File | null>(null);
  const ownedBlobUrlRef = useRef<string | null>(null);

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

  const handleUpload = async (file: File): Promise<void> => {
    if (!file) return;

    try {
      const uploadedFile = await uploadFile(file, {
        bizType,
        bizId,
        accept,
        maxSize,
      });
      if (bizType === "task_submit") setLocalFile(file);
      onChange(uploadedFile);
    } catch {
      // 失败提示由接口层或预签名上传逻辑显示。
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await handleUpload(file);
  };

  const handleDragOver = (event: React.DragEvent<HTMLButtonElement>): void => {
    event.preventDefault();
    if (!uploading) {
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
    if (uploading) return;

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
            className="absolute right-2 top-2"
            onClick={() => onChange(null)}
          >
            <X className="h-4 w-4" />
          </Button>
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
            {value.fileName}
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
