import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Download, Eye, Loader2, UserRound } from "lucide-react";

import { ApiError } from "@/api/apiError";
import {
  getTaskAttachmentDownload,
  getTaskInstanceDetail,
  getTaskSubmissionVersions,
} from "@/api/workflowInstance";
import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { isPlanningResourceNotFound, readPlanningResource } from "@/lib/planningResourceError";
import FileTypeIcon from "@/components/AttachmentPreview/FileTypeIcon";
import {
  archiveBytesFromSizeText,
  isArchiveFile,
} from "@/components/AttachmentPreview/previewable";
import {
  closeAttachmentPreview,
  openAttachmentPreview,
  type AttachmentPreviewItem,
} from "@/components/AttachmentPreview/previewSession";
import RemoteImage from "@/components/RemoteImage";
import StableButtonLabel from "@/components/StableButtonLabel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatFileSizeBucket, normalizeFileExtension, trackEvent } from "@/lib/analytics";
import { formatNumber, middleTruncateFileName } from "@/lib/format";
import { cn } from "@/lib/utils";
import type {
  ItemTaskInstanceVO,
  ItemTaskNodeVO,
  TaskAttachment,
  TaskDetailField,
  TaskInstanceDetailVO,
  TaskInstanceStatus,
  TaskSubmissionStatus,
  TaskSubmissionVersionVO,
} from "@/types/workflowInstance";
import { createItemLifecycle } from "./itemLifecycle";
import { AttachmentOpenError, openTaskAttachment, type AttachmentPopup } from "./taskAttachments";
interface TaskDetailActions {
  currentUserId?: string | null;
  mutating: boolean;
  canSubmit: boolean;
  canReset: boolean;
  canReject: boolean;
  canOwnerCancel: boolean;
  canAssign: boolean;
  canProxySubmit: boolean;
  onOwnerCancel: () => void;
  onClaim: () => void;
  onAssign: () => void;
  onSubmit: () => void;
  onSaveDraft: () => void;
  hasExtraFields: boolean;
  onProxySubmit: () => void;
  onAbandon: () => void;
  onReject: () => void;
  onReset: () => void;
}

interface TaskDetailPanelProps {
  title: string;
  node: ItemTaskNodeVO;
  instance?: ItemTaskInstanceVO;
  actions?: TaskDetailActions;
}

const STATUS_LABELS: Record<TaskInstanceStatus, string> = {
  PENDING: "待接取",
  CLAIMED: "已接取",
  COMPLETED: "已完成",
};

const STATUS_BADGE_CLASSES: Record<TaskInstanceStatus, string> = {
  PENDING: "bg-secondary text-muted-foreground",
  CLAIMED: "bg-status-info-soft text-status-info",
  COMPLETED: "bg-status-success-soft text-status-success",
};

const VERSION_STATUS_LABELS: Record<TaskSubmissionStatus, string> = {
  SUBMITTED: "已提交",
  REJECTED: "已打回",
  RESET: "已重置",
};

const VERSION_STATUS_VARIANTS: Record<TaskSubmissionStatus, "default" | "destructive" | "outline"> =
  {
    SUBMITTED: "default",
    REJECTED: "destructive",
    RESET: "outline",
  };

export function submissionVersionAuthorLine(
  version: Pick<TaskSubmissionVersionVO, "submitter" | "submittedAt">,
): string {
  return `${version.submitter?.nickname?.trim() || "未知"} · ${version.submittedAt ?? "时间未知"}`;
}

export function currentVersionOf(
  state: TaskInstanceDetailVO["submission"]["state"],
  versions: TaskSubmissionVersionVO[],
): TaskSubmissionVersionVO | null {
  if (state !== "submitted") return null;
  return versions.find((version) => version.status === "SUBMITTED") ?? null;
}

export function versionFromDetail(detail: TaskInstanceDetailVO): TaskSubmissionVersionVO[] {
  if (detail.submission.state === "not_submitted") return [];
  return [
    {
      versionNo: 1,
      status: "SUBMITTED",
      submittedAt: detail.submission.submittedAt,
      submitter: detail.task.assignee,
      handoverNote: detail.submission.handoverNote,
      fields: detail.submission.fields,
      unreadable: false,
    },
  ];
}

interface AttachmentCardProps {
  attachment: TaskAttachment;
  opening: boolean;
  disabled: boolean;
  onPreview: () => void;
  onDownload: () => void;
}

function AttachmentCard({
  attachment,
  opening,
  disabled,
  onPreview,
  onDownload,
}: AttachmentCardProps) {
  const available = attachment.availability === "available";
  const displayName = middleTruncateFileName(attachment.name, 42);
  return (
    <div
      className={cn(
        "flex min-w-0 items-start gap-3 rounded-xl border border-border/80 p-3 transition-colors duration-150 motion-reduce:transition-none",
        available ? "bg-background hover:border-foreground/20" : "bg-muted/40 opacity-80",
      )}
    >
      {available ? (
        <button
          type="button"
          onClick={onPreview}
          className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <FileTypeIcon fileName={attachment.name} className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span
              title={attachment.name}
              className="block wrap-anywhere text-sm font-medium text-foreground"
            >
              {displayName}
            </span>
            <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">
              {attachment.sizeText}
            </span>
          </span>
        </button>
      ) : (
        <>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <FileTypeIcon fileName={attachment.name} className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span
              title={attachment.name}
              className="block wrap-anywhere text-sm font-medium text-foreground"
            >
              {displayName}
            </span>
            <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">
              附件暂不可用，请联系任务提交人
            </span>
          </span>
        </>
      )}
      {available && (
        <span className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-full"
            aria-label={`预览 ${attachment.name}`}
            title="预览"
            onClick={onPreview}
          >
            <Eye />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="rounded-full"
            aria-label={`下载 ${attachment.name}`}
            title="下载"
            disabled={disabled}
            onClick={onDownload}
          >
            {opening ? <Loader2 className="animate-spin" /> : <Download />}
          </Button>
        </span>
      )}
    </div>
  );
}

function VersionFields({
  fields,
  openingId,
  onPreviewAttachment,
  onDownloadAttachment,
}: {
  fields: TaskDetailField[];
  openingId: string | null;
  onPreviewAttachment: (attachment: TaskAttachment, peerAttachments: TaskAttachment[]) => void;
  onDownloadAttachment: (attachment: TaskAttachment) => void;
}) {
  if (fields.length === 0) {
    return <p className="text-sm text-muted-foreground">该版本未填写其他提交内容。</p>;
  }
  const availableFiles = fields.flatMap((field) =>
    field.type === "file" && field.file && field.file.availability === "available"
      ? [field.file]
      : [],
  );
  return (
    <dl>
      {fields.map((field) => (
        <div key={field.key} className="min-w-0 border-b py-3 last:border-b-0">
          <dt className="break-words text-xs font-medium text-muted-foreground">{field.label}</dt>
          <dd className="mt-2">
            {field.type === "file" ? (
              field.file ? (
                <AttachmentCard
                  key={field.file.id}
                  attachment={field.file}
                  opening={openingId === field.file.id}
                  disabled={openingId !== null}
                  onPreview={() => field.file && onPreviewAttachment(field.file, availableFiles)}
                  onDownload={() => field.file && onDownloadAttachment(field.file)}
                />
              ) : (
                <p className="text-sm">未填写</p>
              )
            ) : (
              <p className="whitespace-pre-wrap break-words text-sm leading-6">{field.text}</p>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function TaskActions({
  actions,
  instance,
}: {
  actions: TaskDetailActions;
  instance?: ItemTaskInstanceVO;
}) {
  if (!instance) return null;
  const isMine = Boolean(instance.assigneeId && instance.assigneeId === actions.currentUserId);
  return (
    <div className="flex flex-wrap items-center justify-start gap-2">
      {instance.status === "PENDING" && (
        <Button
          size="sm"
          className="rounded-full px-3.5"
          disabled={actions.mutating}
          onClick={actions.onClaim}
        >
          <StableButtonLabel active="接取" loading={actions.mutating} />
        </Button>
      )}
      {actions.canAssign && (
        <Button
          size="sm"
          variant="outline"
          className="rounded-full px-3.5"
          disabled={actions.mutating}
          onClick={actions.onAssign}
        >
          分配
        </Button>
      )}
      {instance.status === "PENDING" && actions.canProxySubmit && (
        <Button
          size="sm"
          variant="outline"
          className="rounded-full px-3.5"
          disabled={actions.mutating}
          onClick={actions.onProxySubmit}
        >
          代提交
        </Button>
      )}
      {instance.status === "CLAIMED" && isMine && (
        <>
          {actions.canSubmit && actions.hasExtraFields && (
            <Button
              size="sm"
              variant="outline"
              className="rounded-full px-3.5"
              disabled={actions.mutating}
              onClick={actions.onSaveDraft}
            >
              暂存
            </Button>
          )}
          {actions.canSubmit && (
            <Button
              size="sm"
              className="rounded-full px-3.5"
              disabled={actions.mutating}
              onClick={actions.onSubmit}
            >
              提交
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            className="rounded-full px-3.5"
            disabled={actions.mutating}
            onClick={actions.onAbandon}
          >
            放弃
          </Button>
        </>
      )}
      {instance.status === "CLAIMED" && isMine && !actions.canSubmit && (
        <span className="text-xs text-muted-foreground">等待前置阶段完成</span>
      )}
      {instance.status === "COMPLETED" && actions.canReset && (
        <Button
          size="sm"
          variant="outline"
          className="rounded-full px-3.5"
          disabled={actions.mutating}
          onClick={actions.onReset}
        >
          重置
        </Button>
      )}
      {instance.status === "COMPLETED" && !isMine && actions.canReject && (
        <Button
          size="sm"
          variant="destructive"
          className="rounded-full px-3.5"
          disabled={actions.mutating}
          onClick={actions.onReject}
        >
          打回
        </Button>
      )}
      {!isMine && actions.canOwnerCancel && (
        <Button
          size="sm"
          variant="destructive"
          className="rounded-full px-3.5"
          disabled={actions.mutating}
          onClick={actions.onOwnerCancel}
        >
          取消接取
        </Button>
      )}
    </div>
  );
}

export default function TaskDetailPanel({ title, node, instance, actions }: TaskDetailPanelProps) {
  const instanceId = node.taskStatus === null ? undefined : (node.taskInstanceId ?? instance?.id);
  const contextKey = `${instanceId}:${instance?.status}:${instance?.revision}:${instance?.completedAt}`;
  const lifecycle = useRef(createItemLifecycle(contextKey));
  lifecycle.current.switchTo(contextKey);
  const isCurrent = lifecycle.current.capture();
  const detailQuery = useApiQuery({
    key: ["taskDetail", instanceId],
    queryFn: () => readPlanningResource("item", () => getTaskInstanceDetail(instanceId!)),
    throwOnError: isPlanningResourceNotFound,
    enabled: Boolean(instanceId),
    staleTime: 0,
  });
  const versionsQuery = useApiQuery({
    key: ["taskVersions", instanceId],
    queryFn: () => readPlanningResource("item", () => getTaskSubmissionVersions(instanceId!)),
    throwOnError: isPlanningResourceNotFound,
    enabled: Boolean(instanceId),
    staleTime: 0,
  });
  const detail = detailQuery.data;
  const versionList = versionsQuery.data ?? null;
  const error = detailQuery.isError && !detail ? "任务详情加载失败，请重新加载后再试。" : "";
  const versionError = versionsQuery.isError ? "版本记录加载失败，请重新加载后再试。" : "";
  const [attachmentError, setAttachmentError] = useState("");
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [expandedVersion, setExpandedVersion] = useState<number | null>(null);
  const [showAllVersions, setShowAllVersions] = useState(false);
  const opening = useRef(false);
  const previewOwner = useRef(Symbol("task-attachment-preview"));
  const popupRef = useRef<AttachmentPopup | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const versionsView = versionList ?? (detail ? versionFromDetail(detail) : []);
  const visibleVersions = showAllVersions ? versionsView : versionsView.slice(0, 5);
  const hiddenVersionCount = versionsView.length - visibleVersions.length;

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current = controller;
    setAttachmentError("");
    setOpeningId(null);
    setExpandedVersion(null);
    setShowAllVersions(false);
    opening.current = false;
    return () => {
      controller.abort();
      closeAttachmentPreview(previewOwner.current);
      popupRef.current?.close();
      popupRef.current = null;
      controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextKey]);

  function handlePreviewAttachment(
    attachment: TaskAttachment,
    peerAttachments: TaskAttachment[] = [attachment],
  ): void {
    if (!instanceId || !isCurrent() || attachment.availability !== "available") return;
    const list = peerAttachments.length > 0 ? peerAttachments : [attachment];
    const items: AttachmentPreviewItem[] = list.map((item) => ({
      key: item.id,
      fileName: item.name,
      fileSize:
        item.availability === "available" && isArchiveFile(item.name)
          ? archiveBytesFromSizeText(item.sizeText)
          : undefined,
      resolveUrl: async (signal) => {
        if (!isCurrent() || signal.aborted) throw new DOMException("已取消", "AbortError");
        const { readUrl } = await getTaskAttachmentDownload(instanceId, item.id, signal);
        if (!isCurrent() || signal.aborted) throw new DOMException("已取消", "AbortError");
        return readUrl;
      },
      onDownload: () => void handleOpenAttachment(item),
    }));
    const initialIndex = Math.max(
      0,
      list.findIndex((item) => item.id === attachment.id),
    );
    const active = items[initialIndex];
    if (!active) return;
    openAttachmentPreview({
      owner: previewOwner.current,
      source: "workflow_task",
      ...active,
      items,
      initialIndex,
    });
  }

  async function handleOpenAttachment(attachment: TaskAttachment): Promise<void> {
    if (!instanceId || !isCurrent() || opening.current) return;
    opening.current = true;
    setOpeningId(attachment.id);
    setAttachmentError("");
    const signal = controllerRef.current?.signal;
    const isActive = (): boolean => isCurrent() && Boolean(signal) && !signal?.aborted;
    try {
      await openTaskAttachment(attachment, {
        isCurrent: isActive,
        loadUrl: async () => {
          const { readUrl } = await getTaskAttachmentDownload(instanceId, attachment.id, signal);
          return readUrl;
        },
        openPopup: () => {
          const tab = window.open("", "_blank");
          if (!tab) return null;
          tab.opener = null;
          tab.document.title = "正在准备附件";
          const popup: AttachmentPopup = {
            navigate: (url) => tab.location.replace(url),
            close: () => tab.close(),
            isClosed: () => tab.closed,
          };
          popupRef.current = popup;
          return popup;
        },
      });
      if (isActive()) {
        trackEvent("attachment_download", {
          source: "workflow_task",
          file_ext: normalizeFileExtension(attachment.name),
          size_bucket: formatFileSizeBucket(
            attachment.availability === "available"
              ? archiveBytesFromSizeText(attachment.sizeText)
              : undefined,
          ),
        });
      }
    } catch (reason: unknown) {
      if (reason instanceof ApiError) reason.silence();
      if (isActive()) {
        setAttachmentError(
          reason instanceof AttachmentOpenError ? reason.message : "附件打开失败，请稍后重试。",
        );
      }
    } finally {
      if (isActive()) {
        popupRef.current = null;
        opening.current = false;
        setOpeningId(null);
      }
    }
  }

  const status = detail?.task.status ?? instance?.status;
  const assigneeName = detail?.task.assignee?.nickname ?? instance?.assigneeNickname;
  const assigneeAvatar = detail?.task.assignee?.avatarUrl ?? instance?.assigneeAvatarUrl;
  const submissionState = detail?.submission.state ?? "not_submitted";
  const current = currentVersionOf(submissionState, versionsView);
  return (
    <section
      className="rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none"
      aria-live="polite"
    >
      {!instanceId ? (
        <>
          <h2 className="wrap-anywhere text-base font-semibold">{title}</h2>
          <p className="mt-3 text-sm text-muted-foreground">任务尚未解锁，完成前置阶段后可接取。</p>
        </>
      ) : (
        <>
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="wrap-anywhere text-base font-semibold leading-snug text-foreground">
                {title}
              </h2>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span className="tabular-nums">第 {detail?.task.stage ?? node.sort} 阶段</span>
                <span aria-hidden="true">·</span>
                {assigneeAvatar ? (
                  <RemoteImage
                    src={assigneeAvatar}
                    alt=""
                    className="size-5 shrink-0 rounded-full"
                    fallback={<UserRound className="size-3.5" aria-hidden="true" />}
                  />
                ) : (
                  <UserRound className="size-3.5 shrink-0" aria-hidden="true" />
                )}
                <span className="min-w-0 wrap-anywhere">
                  {assigneeName?.trim() || "暂无执行人"}
                </span>
              </div>
            </div>
            {status && (
              <span
                className={cn(
                  "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium",
                  STATUS_BADGE_CLASSES[status],
                )}
              >
                {STATUS_LABELS[status]}
              </span>
            )}
          </header>
          {actions && (
            <div className="mt-3.5 flex justify-start">
              <TaskActions actions={actions} instance={instance} />
            </div>
          )}
          <div className="mt-4 border-t border-border/80 pt-4">
            {error ? (
              <div className="flex flex-wrap items-center gap-3">
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => {
                    void detailQuery.refetch();
                    void versionsQuery.refetch();
                  }}
                >
                  重新加载
                </Button>
              </div>
            ) : !detail ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                正在加载任务详情...
              </p>
            ) : (
              <>
                {detail.draft && (
                  <section
                    className="mb-4 overflow-hidden rounded-xl border border-border/80 bg-muted/20"
                    aria-label="暂存"
                  >
                    <div className="flex flex-wrap items-center gap-2 px-3.5 py-2.5">
                      <h3 className="text-sm font-semibold text-foreground">暂存</h3>
                      <Badge variant="outline">仅自己可见</Badge>
                      <span className="min-w-0 flex-1 text-right text-xs tabular-nums text-muted-foreground">
                        {detail.draft.updatedAt ?? "时间未知"}
                      </span>
                    </div>
                    <div className="border-t border-border/70 px-3.5 py-3">
                      {detail.draft.unreadable ? (
                        <p className="text-sm text-muted-foreground">暂存内容无法解析展示。</p>
                      ) : (
                        <>
                          <VersionFields
                            fields={detail.draft.fields}
                            openingId={openingId}
                            onPreviewAttachment={handlePreviewAttachment}
                            onDownloadAttachment={(attachment) =>
                              void handleOpenAttachment(attachment)
                            }
                          />
                          {detail.draft.handoverNote && (
                            <div className="mt-3 rounded-xl border border-status-warning/30 bg-status-warning-soft/50 p-3">
                              <p className="text-xs font-medium text-status-warning">交接备注</p>
                              <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-6 text-foreground">
                                {detail.draft.handoverNote}
                              </p>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </section>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-foreground">版本记录</h3>
                  <span className="break-words text-xs tabular-nums text-muted-foreground">
                    {versionsView.length > 0
                      ? `共 ${versionsView.length} 个版本${current ? ` · 当前 v${current.versionNo}` : ""}`
                      : "暂无版本"}
                  </span>
                </div>
                {versionsView.length === 0 ? (
                  <p className="mt-3 text-sm text-muted-foreground">
                    {submissionState === "not_submitted"
                      ? "该任务还没有人提交，提交后在这里形成版本。"
                      : "该任务暂无版本记录。"}
                  </p>
                ) : versionList === null && !versionError ? (
                  <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="size-4 animate-spin" />
                    正在加载版本记录...
                  </p>
                ) : versionList === null && versionError ? (
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <p role="alert" className="text-sm text-destructive">
                      {versionError}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        void detailQuery.refetch();
                        void versionsQuery.refetch();
                      }}
                    >
                      重新加载
                    </Button>
                  </div>
                ) : (
                  <>
                    <ol className="mt-3 space-y-2.5">
                      {visibleVersions.map((version) => {
                        const isCurrentVersion = version.versionNo === current?.versionNo;
                        const expanded =
                          expandedVersion === null
                            ? isCurrentVersion
                            : expandedVersion === version.versionNo;
                        const authorLine = submissionVersionAuthorLine(version);
                        return (
                          <li
                            key={version.versionNo}
                            className={cn(
                              "overflow-hidden rounded-xl border transition-colors duration-150 motion-reduce:transition-none",
                              isCurrentVersion
                                ? "border-border bg-muted/20"
                                : "border-border/65 bg-background/60",
                            )}
                          >
                            <button
                              type="button"
                              className="flex w-full min-w-0 items-center gap-2 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              aria-expanded={expanded}
                              onClick={() =>
                                setExpandedVersion(expanded ? null : version.versionNo)
                              }
                            >
                              <span className="shrink-0 font-mono text-sm font-semibold tabular-nums text-foreground">
                                v{version.versionNo}
                              </span>
                              <Badge
                                variant={
                                  isCurrentVersion
                                    ? VERSION_STATUS_VARIANTS[version.status]
                                    : "outline"
                                }
                                className="shrink-0"
                              >
                                {VERSION_STATUS_LABELS[version.status]}
                              </Badge>
                              {isCurrentVersion && (
                                <Badge variant="secondary" className="shrink-0">
                                  当前
                                </Badge>
                              )}
                              <span
                                title={authorLine}
                                className="min-w-0 flex-1 truncate text-xs tabular-nums text-muted-foreground"
                              >
                                {authorLine}
                              </span>
                              {expanded ? (
                                <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
                              ) : (
                                <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                              )}
                            </button>
                            {expanded && (
                              <div className="border-t border-border/70 px-3.5 py-3">
                                {version.unreadable ? (
                                  <p className="text-sm text-muted-foreground">
                                    该版本内容无法解析展示。
                                  </p>
                                ) : (
                                  <>
                                    <VersionFields
                                      fields={version.fields}
                                      openingId={openingId}
                                      onPreviewAttachment={handlePreviewAttachment}
                                      onDownloadAttachment={(attachment) =>
                                        void handleOpenAttachment(attachment)
                                      }
                                    />
                                    {version.handoverNote && (
                                      <div className="mt-3 rounded-xl border border-status-warning/30 bg-status-warning-soft/50 p-3">
                                        <p className="text-xs font-medium text-status-warning">
                                          交接备注
                                        </p>
                                        <p className="mt-1.5 whitespace-pre-wrap wrap-anywhere text-sm leading-6 text-foreground">
                                          {version.handoverNote}
                                        </p>
                                      </div>
                                    )}
                                    {version.status === "REJECTED" && (
                                      <div className="mt-3 rounded-xl border border-destructive/20 bg-destructive/5 p-3">
                                        <p className="text-xs font-medium text-destructive">
                                          打回意见
                                        </p>
                                        <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                                          {version.reviewer?.nickname?.trim() || "未知"} ·{" "}
                                          {version.reviewedAt ?? "时间未知"}
                                        </p>
                                        <p className="mt-2 whitespace-pre-wrap wrap-anywhere text-sm leading-6 text-foreground">
                                          {version.reviewComment ?? "（无）"}
                                        </p>
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                    {versionsView.length > 5 && (
                      <div className="mt-2.5 flex justify-center">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 rounded-full text-xs text-muted-foreground hover:text-foreground"
                          onClick={() => setShowAllVersions((currentFlag) => !currentFlag)}
                        >
                          {showAllVersions
                            ? "收起更早版本"
                            : `查看更早 ${formatNumber(hiddenVersionCount)} 个版本`}
                        </Button>
                      </div>
                    )}
                  </>
                )}
                {attachmentError && (
                  <p role="alert" className="mt-3 text-sm text-destructive">
                    {attachmentError}
                  </p>
                )}
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
