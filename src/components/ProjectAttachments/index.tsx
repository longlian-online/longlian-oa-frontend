import { useEffect, useRef, useState, type ChangeEvent, type ReactElement } from "react";
import { AlertCircle, Download, Eye, Loader2, Paperclip, RotateCw, Trash2, X } from "lucide-react";

import { ApiError } from "@/api/apiError";
import FileTypeIcon from "@/components/AttachmentPreview/FileTypeIcon";
import {
  closeAttachmentPreview,
  openAttachmentPreview,
  type AttachmentPreviewItem,
} from "@/components/AttachmentPreview/previewSession";
import {
  createProjectAttachment,
  deleteProjectAttachment,
  getProjectAttachmentDownload,
} from "@/api/planning";
import { useApiMutation, useApiQuery } from "@/hooks/queries/useApiQuery";
import { projectAttachmentsQuery } from "@/queries/planning";
import { useConfirm } from "@/hooks/useConfirm";
import { useUploadFile } from "@/hooks/useUploadFile";
import { formatFileSizeBucket, normalizeFileExtension, trackEvent } from "@/lib/analytics";
import { $tip } from "@/components/tip";
import StableButtonLabel from "@/components/StableButtonLabel";
import { Button } from "@/components/ui/button";
import {
  clampPercent,
  formatBytes,
  formatDate,
  formatNumber,
  middleTruncateFileName,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import type { UploadProgress } from "@/types/file";
import type { ProjectAttachmentVO } from "@/types/projectAttachment";

function formatAttachmentProgress(progress: UploadProgress): string {
  if (progress.phase === "completing") return "正在完成处理…";
  if (progress.phase === "retrying") {
    return `网络波动，正在重试（${progress.retryAttempt ?? 1}/${progress.maxRetries ?? 3}）…`;
  }
  if (progress.phase === "interrupted") {
    return `上传中断，已传 ${formatBytes(progress.loadedBytes)} / ${formatBytes(progress.totalBytes)}`;
  }
  return `${formatBytes(progress.loadedBytes)} / ${formatBytes(progress.totalBytes)}`;
}

interface ProjectAttachmentsProps {
  projectId: string;
  isCreator: boolean;
}

export default function ProjectAttachments({
  projectId,
  isCreator,
}: ProjectAttachmentsProps): ReactElement {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const previewOwner = useRef(Symbol("project-attachment-preview"));
  const attachmentsQuery = useApiQuery(projectAttachmentsQuery(projectId));
  const attachments = attachmentsQuery.data ?? [];
  const { uploading, progress = null, uploadFile, retryUpload, cancelUpload } = useUploadFile();
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);
  const showAll = expandedProjectId === projectId;
  const visibleAttachments = showAll ? attachments : attachments.slice(0, 20);
  const uploadPercent = progress ? clampPercent(progress.percent) : 0;
  const isInterrupted = progress?.phase === "interrupted";
  const isUploadBusy = uploading || isInterrupted;
  const confirm = useConfirm();
  const createMutation = useApiMutation({
    mutationFn: (fileId: string) => createProjectAttachment(projectId, fileId),
    invalidate: [["projects", "attachments"]],
  });
  const deleteMutation = useApiMutation({
    mutationFn: (attachmentId: string) => deleteProjectAttachment(projectId, attachmentId),
    invalidate: [["projects", "attachments"]],
  });

  async function handleUpload(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const uploaded = await uploadFile(file, {
        bizType: "project_attachment",
        bizId: projectId,
        skipCrop: true,
      });
      await createMutation.mutateAsync(uploaded.fileId);
      $tip("附件已添加", "success");
    } catch {
      /* 上传与绑定失败提示由接口层负责。 */
    }
  }

  async function handleRetryUpload(): Promise<void> {
    if (!retryUpload) return;
    try {
      const uploaded = await retryUpload();
      if (!uploaded) return;
      await createMutation.mutateAsync(uploaded.fileId);
      $tip("附件已添加", "success");
    } catch {
      /* 上传与绑定失败提示由接口层负责。 */
    }
  }

  useEffect(() => () => closeAttachmentPreview(previewOwner.current), []);

  function handlePreview(attachment: ProjectAttachmentVO): void {
    const queueItems: AttachmentPreviewItem[] = attachments.map((item) => ({
      key: item.id,
      fileName: item.fileName,
      fileSize: item.fileSize,
      resolveUrl: async (signal) => {
        const { readUrl } = await getProjectAttachmentDownload(projectId, item.id, signal);
        return readUrl;
      },
      onDownload: () => void handleDownload(item),
    }));
    const initialIndex = Math.max(
      0,
      attachments.findIndex((item) => item.id === attachment.id),
    );
    const active = queueItems[initialIndex];
    if (!active) return;
    openAttachmentPreview({
      owner: previewOwner.current,
      source: "project_attachment",
      ...active,
      items: queueItems,
      initialIndex,
    });
  }

  async function handleDownload(attachment: ProjectAttachmentVO): Promise<void> {
    if (openingId) return;
    // 先占用标签页，避免签名链接返回后被浏览器拦截。
    const tab = window.open("", "_blank");
    if (!tab) {
      $tip("浏览器阻止了附件窗口，请允许弹出窗口后重试", "error");
      return;
    }
    tab.opener = null;
    tab.document.title = "正在准备附件";
    setOpeningId(attachment.id);
    try {
      const { readUrl } = await getProjectAttachmentDownload(projectId, attachment.id);
      tab.location.replace(readUrl);
      trackEvent("attachment_download", {
        source: "project_attachment",
        file_ext: normalizeFileExtension(attachment.fileName),
        size_bucket: formatFileSizeBucket(attachment.fileSize),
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
      setOpeningId(null);
    }
  }

  async function handleDelete(attachment: ProjectAttachmentVO): Promise<void> {
    const confirmed = await confirm({
      title: "删除附件？",
      description: `删除后「${attachment.fileName}」将不可恢复。`,
      confirmText: "删除",
      variant: "destructive",
    });
    if (!confirmed) return;
    try {
      await deleteMutation.mutateAsync(attachment.id);
      $tip("附件已删除", "success");
    } catch {
      /* 全局 Mutation 错误提示保留当前数据。 */
    }
  }

  const isEmpty = !attachmentsQuery.isLoading && attachments.length === 0 && !progress;
  const isCompact = attachmentsQuery.isLoading || isEmpty;

  return (
    <section
      id="project-attachments"
      aria-labelledby="project-attachments-title"
      className={
        isCompact
          ? "scroll-mt-6 rounded-2xl border border-border bg-card px-5 py-3.5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none"
          : "scroll-mt-6 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none"
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2
            tabIndex={-1}
            id="project-attachments-title"
            className="flex scroll-mt-6 items-center gap-2 rounded-sm text-sm font-medium text-foreground outline-none data-[locate-highlight]:ring-2 data-[locate-highlight]:ring-ring data-[locate-highlight]:ring-offset-4"
          >
            <Paperclip className="size-4 text-muted-foreground" />
            附件
          </h2>
          {attachmentsQuery.isLoading ? (
            <span className="text-xs text-muted-foreground">加载中...</span>
          ) : isEmpty ? (
            <span className="text-xs text-muted-foreground">暂无附件</span>
          ) : attachments.length > 0 ? (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
              {formatNumber(attachments.length)}
            </span>
          ) : null}
        </div>
        {isCreator && (
          <>
            <input ref={inputRef} type="file" className="hidden" onChange={handleUpload} />
            <Button
              size="sm"
              variant="outline"
              className="rounded-full"
              disabled={isUploadBusy || createMutation.isPending}
              onClick={() => inputRef.current?.click()}
            >
              {uploading || createMutation.isPending ? (
                <Loader2 className="animate-spin" data-icon="inline-start" />
              ) : (
                <Paperclip data-icon="inline-start" />
              )}
              <StableButtonLabel
                active={uploading ? "上传中..." : "添加附件"}
                labels={["添加附件", "上传中..."]}
              />
            </Button>
          </>
        )}
      </div>

      {attachmentsQuery.isLoading || isEmpty ? null : (
        <ul className="mt-3 divide-y divide-border/70 border-t border-border/70">
          {progress && (
            <li className="-mx-2 flex min-w-0 items-center gap-3 rounded-xl px-2 py-2.5">
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary/80",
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
              </span>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p
                    className="truncate text-sm font-medium text-foreground"
                    title={progress.fileName}
                  >
                    {middleTruncateFileName(progress.fileName, 40)}
                  </p>
                  <span className="shrink-0 text-xs font-medium tabular-nums text-foreground">
                    {uploadPercent}%
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-valuenow={uploadPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-1.5 w-full overflow-hidden rounded-full bg-secondary"
                >
                  <div
                    className={cn(
                      "h-full w-full rounded-full transition-transform duration-150 ease-linear",
                      isInterrupted ? "bg-destructive" : "bg-primary",
                    )}
                    style={{ transform: `translateX(${uploadPercent - 100}%)` }}
                  />
                </div>
                <p
                  className={cn(
                    "text-xs tabular-nums",
                    isInterrupted
                      ? "text-destructive"
                      : progress.phase === "retrying"
                        ? "text-status-warning"
                        : "text-muted-foreground",
                  )}
                >
                  {formatAttachmentProgress(progress)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {isInterrupted && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="rounded-full"
                    aria-label="继续上传"
                    title="继续上传"
                    onClick={() => void handleRetryUpload()}
                  >
                    <RotateCw />
                  </Button>
                )}
                {progress.phase !== "completing" && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="rounded-full"
                    aria-label="取消上传"
                    title="取消上传"
                    onClick={() => cancelUpload?.()}
                  >
                    <X />
                  </Button>
                )}
              </div>
            </li>
          )}
          {visibleAttachments.map((attachment) => {
            const metaText = [
              formatBytes(attachment.fileSize),
              attachment.uploaderName?.trim(),
              attachment.createdAt ? formatDate(attachment.createdAt) : "",
            ]
              .filter(Boolean)
              .join(" · ");
            return (
              <li
                key={attachment.id}
                className="-mx-2 flex min-w-0 items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-muted/35"
              >
                <button
                  type="button"
                  onClick={() => handlePreview(attachment)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary/80 text-muted-foreground">
                    <FileTypeIcon fileName={attachment.fileName} className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className="truncate text-sm font-medium text-foreground"
                      title={attachment.fileName}
                    >
                      {middleTruncateFileName(attachment.fileName, 40)}
                    </p>
                    <p
                      title={metaText}
                      className="mt-0.5 truncate text-xs tabular-nums text-muted-foreground"
                    >
                      {metaText}
                    </p>
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="rounded-full"
                    aria-label={`预览 ${attachment.fileName}`}
                    title="预览"
                    onClick={() => handlePreview(attachment)}
                  >
                    <Eye />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    className="rounded-full"
                    aria-label={`下载 ${attachment.fileName}`}
                    title="下载"
                    disabled={openingId === attachment.id}
                    onClick={() => void handleDownload(attachment)}
                  >
                    {openingId === attachment.id ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Download />
                    )}
                  </Button>
                  {isCreator && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`删除 ${attachment.fileName}`}
                      title="删除"
                      className="rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      disabled={deleteMutation.isPending}
                      onClick={() => void handleDelete(attachment)}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {!attachmentsQuery.isLoading && attachments.length > 20 && (
        <div className="mt-2 flex justify-center border-t border-border/70 pt-2.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 rounded-full text-xs text-muted-foreground hover:text-foreground"
            onClick={() => setExpandedProjectId(showAll ? null : projectId)}
          >
            {showAll ? "收起附件" : `展开全部 (${formatNumber(attachments.length)})`}
          </Button>
        </div>
      )}
    </section>
  );
}
