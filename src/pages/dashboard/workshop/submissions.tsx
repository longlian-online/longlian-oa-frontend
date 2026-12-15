import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import {
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  FolderOpen,
  History,
  Loader2,
  Search,
} from "lucide-react";

import { ApiError } from "@/api/apiError";
import { getTaskAttachmentDownload } from "@/api/workflowInstance";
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
import EmptyState from "@/components/EmptyState";
import FilterSelectContent from "@/components/FilterSelectContent";
import PageLoading from "@/components/PageLoading";
import PaginationBar from "@/components/PaginationBar";
import {
  AttachmentOpenError,
  openTaskAttachment,
  type AttachmentPopup,
} from "@/components/WorkflowInstance/taskAttachments";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { formatFileSizeBucket, normalizeFileExtension, trackEvent } from "@/lib/analytics";
import { formatNumber, middleTruncateFileName } from "@/lib/format";
import { cn } from "@/lib/utils";
import { workshopReturnTo } from "@/lib/workshopNavigation";
import {
  formatSubmissionCompactTime,
  formatSubmissionMonthGroup,
  readMySubmissionsView,
} from "@/lib/workshopSubmissions";
import { MY_SUBMISSION_PAGE_SIZE as PAGE_SIZE, mySubmissionsQuery } from "@/queries/workshop";
import type { MySubmissionSortDirection, MySubmissionVO } from "@/types/mySubmission";
import type { TaskAttachment, TaskDetailField } from "@/types/workflowInstance";

const INITIAL_SUBMISSION_LIMIT = 20;

const SORT_LABELS: Record<MySubmissionSortDirection, string> = {
  DESC: "最近提交",
  ASC: "最早提交",
};

interface SubmissionAttachmentCardProps {
  attachment: TaskAttachment;
  opening: boolean;
  disabled: boolean;
  onPreview: () => void;
  onDownload: () => void;
}

function SubmissionAttachmentCard({
  attachment,
  opening,
  disabled,
  onPreview,
  onDownload,
}: SubmissionAttachmentCardProps) {
  const available = attachment.availability === "available";
  const displayName = middleTruncateFileName(attachment.name, 48);
  return (
    <div className="flex min-w-0 items-start gap-3 rounded-xl border border-border/80 bg-background p-3 transition-colors duration-200 ease-smooth hover:border-foreground/18">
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
            aria-label={`预览 ${attachment.name}`}
            onClick={onPreview}
          >
            <Eye />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`下载 ${attachment.name}`}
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

interface SubmissionFieldsProps {
  fields: TaskDetailField[];
  openingKey: string | null;
  instanceId: string;
  onPreviewAttachment: (
    instanceId: string,
    attachment: TaskAttachment,
    peerAttachments: TaskAttachment[],
  ) => void;
  onDownloadAttachment: (instanceId: string, attachment: TaskAttachment) => void;
}

function SubmissionFields({
  fields,
  openingKey,
  instanceId,
  onPreviewAttachment,
  onDownloadAttachment,
}: SubmissionFieldsProps) {
  if (fields.length === 0) {
    return <p className="text-sm text-muted-foreground">该次提交未填写其他内容。</p>;
  }
  const availableFiles = fields.flatMap((field) =>
    field.type === "file" && field.file && field.file.availability === "available"
      ? [field.file]
      : [],
  );
  return (
    <dl className="divide-y divide-border/60">
      {fields.map((field) => (
        <div key={field.key} className="min-w-0 py-2.5 first:pt-0 last:pb-0">
          <dt className="break-words text-xs font-medium text-muted-foreground">{field.label}</dt>
          <dd className="mt-1.5">
            {field.type === "file" ? (
              field.file ? (
                <SubmissionAttachmentCard
                  attachment={field.file}
                  opening={openingKey === `${instanceId}:${field.file.id}`}
                  disabled={openingKey !== null}
                  onPreview={() =>
                    field.file && onPreviewAttachment(instanceId, field.file, availableFiles)
                  }
                  onDownload={() => field.file && onDownloadAttachment(instanceId, field.file)}
                />
              ) : (
                <p className="text-sm text-muted-foreground">未填写</p>
              )
            ) : (
              <p className="whitespace-pre-wrap break-words text-sm leading-6 text-foreground">
                {field.text}
              </p>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function WorkshopSubmissionsPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { keyword, sortDirection, page } = readMySubmissionsView(searchParams);
  const [searchText, setSearchText] = useState(keyword);
  const [expandedInstanceId, setExpandedInstanceId] = useState<string | null>(null);
  const [expandedHistoryIds, setExpandedHistoryIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [openingKey, setOpeningKey] = useState<string | null>(null);
  const [attachmentError, setAttachmentError] = useState<{
    submissionId: string;
    message: string;
  } | null>(null);

  const mountedRef = useRef(true);
  const openingRef = useRef(false);
  const previewOwner = useRef(Symbol("workshop-history-task-attachment-preview"));
  const popupRef = useRef<AttachmentPopup | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => setSearchText(keyword), [keyword]);

  useEffect(() => {
    mountedRef.current = true;
    const owner = previewOwner.current;
    return () => {
      mountedRef.current = false;
      controllerRef.current?.abort();
      controllerRef.current = null;
      closeAttachmentPreview(owner);
      popupRef.current?.close();
      popupRef.current = null;
      openingRef.current = false;
    };
  }, []);

  function updateView(values: Record<string, string | number | null>): void {
    const next = new URLSearchParams(searchParams);
    const defaults: Record<string, string | number> = {
      sort: "DESC",
      page: 1,
    };
    for (const [key, value] of Object.entries(values)) {
      if (value === null || value === "" || value === defaults[key]) next.delete(key);
      else next.set(key, String(value));
    }
    if (next.toString() === searchParams.toString()) return;
    setExpandedInstanceId(null);
    setExpandedHistoryIds(new Set());
    setAttachmentError(null);
    setSearchParams(next, { preventScrollReset: true, state: location.state });
  }

  const listQuery = useApiQuery(mySubmissionsQuery(page, keyword, sortDirection));
  const tasks = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;

  const groupedTasks = useMemo(() => {
    const groups: Array<{ month: string; items: MySubmissionVO[] }> = [];
    for (const item of tasks) {
      const month = formatSubmissionMonthGroup(item.latestSubmittedAt);
      const existing = groups.find((group) => group.month === month);
      if (existing) existing.items.push(item);
      else groups.push({ month, items: [item] });
    }
    return groups;
  }, [tasks]);

  const backTarget = workshopReturnTo(location.state) ?? "/dashboard/workshop";
  const hasFilters = keyword !== "";

  function handleSearch(): void {
    updateView({ keyword: searchText.trim(), page: 1 });
  }

  function handleResetFilters(): void {
    setSearchText("");
    updateView({ keyword: null, page: 1 });
  }

  function handlePreviewAttachment(
    submissionId: string,
    instanceId: string,
    attachment: TaskAttachment,
    peerAttachments: TaskAttachment[] = [attachment],
  ): void {
    if (attachment.availability !== "available") return;
    const list = peerAttachments.length > 0 ? peerAttachments : [attachment];
    const items: AttachmentPreviewItem[] = list.map((item) => ({
      key: `${submissionId}:${item.id}`,
      fileName: item.name,
      fileSize:
        item.availability === "available" && isArchiveFile(item.name)
          ? archiveBytesFromSizeText(item.sizeText)
          : undefined,
      resolveUrl: async (signal) => {
        if (!mountedRef.current || signal.aborted) throw new DOMException("已取消", "AbortError");
        const { readUrl } = await getTaskAttachmentDownload(instanceId, item.id, signal);
        if (!mountedRef.current || signal.aborted) throw new DOMException("已取消", "AbortError");
        return readUrl;
      },
      onDownload: () => void handleDownloadAttachment(submissionId, instanceId, item),
    }));
    const initialIndex = Math.max(
      0,
      list.findIndex((item) => item.id === attachment.id),
    );
    const active = items[initialIndex];
    if (!active) return;
    openAttachmentPreview({
      owner: previewOwner.current,
      source: "workshop_submission",
      ...active,
      items,
      initialIndex,
    });
  }

  async function handleDownloadAttachment(
    submissionId: string,
    instanceId: string,
    attachment: TaskAttachment,
  ): Promise<void> {
    if (openingRef.current) return;
    openingRef.current = true;
    const key = `${instanceId}:${attachment.id}`;
    setOpeningKey(key);
    setAttachmentError(null);

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const isActive = (): boolean => mountedRef.current && !controller.signal.aborted;

    try {
      await openTaskAttachment(attachment, {
        isCurrent: isActive,
        loadUrl: async () => {
          const { readUrl } = await getTaskAttachmentDownload(
            instanceId,
            attachment.id,
            controller.signal,
          );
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
          source: "workshop_submission",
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
        setAttachmentError({
          submissionId,
          message:
            reason instanceof AttachmentOpenError ? reason.message : "附件打开失败，请稍后重试。",
        });
      }
    } finally {
      if (mountedRef.current) {
        popupRef.current = null;
        openingRef.current = false;
        setOpeningKey(null);
      }
    }
  }

  function handleOpenTask(item: MySubmissionVO): void {
    trackEvent("workshop_history_action", { action: "jump_to_task" });
    const params = new URLSearchParams({ taskInstanceId: item.instanceId });
    const workshopSource = workshopReturnTo(location.state);
    void navigate(`/dashboard/planning/${item.projectId}/items/${item.itemId}?${params}`, {
      state: {
        listReturnTo: `${location.pathname}${location.search}`,
        ...(workshopSource ? { workshopReturnTo: workshopSource } : {}),
      },
    });
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-5 overflow-x-hidden">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="返回工坊"
            className="group/back shrink-0 rounded-full border-border/80"
            onClick={() => void navigate(backTarget)}
          >
            <ArrowLeft className="size-4 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-spring-pop motion-safe:group-hover/back:-translate-x-0.5" />
          </Button>
          <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
            历史任务
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-none lg:w-64">
            <Input
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") handleSearch();
              }}
              placeholder="搜索企划、项目或任务"
              aria-label="搜索历史任务"
              className="h-9 rounded-full border-border/75 bg-card/70 pl-3.5 pr-9 text-sm transition-colors hover:border-border focus-visible:bg-card dark:bg-card/60"
            />
            <button
              type="button"
              aria-label="搜索"
              onClick={handleSearch}
              className="absolute right-1 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-[color,background-color,transform] duration-200 ease-spring-pop hover:bg-secondary/80 hover:text-foreground motion-safe:active:scale-90"
            >
              <Search className="size-3.5" aria-hidden="true" />
            </button>
          </div>
          <Select
            value={sortDirection}
            onValueChange={(value: string | null) => {
              if (value !== "DESC" && value !== "ASC") return;
              updateView({ sort: value, page: 1 });
            }}
          >
            <SelectTrigger
              aria-label="任务排序"
              className="h-9 w-36 shrink-0 rounded-full border-0 bg-transparent px-3 text-sm text-muted-foreground shadow-none transition-colors hover:bg-secondary/70 hover:text-foreground focus:ring-0 focus:ring-offset-0 dark:bg-transparent"
            >
              <ArrowDownUp className="mr-1.5 h-3.5 w-3.5" />
              <SelectValue>{SORT_LABELS[sortDirection]}</SelectValue>
            </SelectTrigger>
            <FilterSelectContent>
              {Object.entries(SORT_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </FilterSelectContent>
          </Select>
        </div>
      </div>

      {listQuery.isError && !listQuery.data ? (
        <div
          role="alert"
          className="motion-page-enter flex flex-col items-center justify-center gap-3 rounded-2xl border border-border/80 bg-card px-6 py-12 text-center"
        >
          <p className="text-sm text-destructive">历史任务加载失败，请重试。</p>
          <Button variant="outline" size="sm" onClick={() => void listQuery.refetch()}>
            重试
          </Button>
        </div>
      ) : loading ? (
        <PageLoading message="正在加载历史任务..." />
      ) : tasks.length === 0 ? (
        <div className="motion-page-enter">
          <EmptyState
            icon={<History className="h-5 w-5 text-muted-foreground" />}
            title={hasFilters ? "没有符合条件的历史任务" : "还没有历史任务"}
            description={hasFilters ? "换个关键词试试。" : "你在当前组织提交过的任务会记录在这里。"}
            action={
              hasFilters ? (
                <Button variant="outline" onClick={handleResetFilters}>
                  清除搜索
                </Button>
              ) : (
                <Button variant="outline" onClick={() => void navigate(backTarget)}>
                  返回工坊
                </Button>
              )
            }
          />
        </div>
      ) : (
        <>
          <div className="motion-stagger-grid flex flex-col gap-5">
            {groupedTasks.map((group) => (
              <section key={group.month} className="flex min-w-0 flex-col gap-2.5">
                <h2 className="px-1 text-xs font-medium tabular-nums text-muted-foreground">
                  {group.month}
                </h2>
                <div className="motion-stagger-grid overflow-hidden rounded-2xl border border-border/80 bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
                  {group.items.map((item) => {
                    const expanded = expandedInstanceId === item.instanceId;
                    const showAllSubmissions = expandedHistoryIds.has(item.instanceId);
                    const visibleSubmissions = showAllSubmissions
                      ? item.submissions
                      : item.submissions.slice(0, INITIAL_SUBMISSION_LIMIT);
                    const hiddenSubmissionCount =
                      item.submissions.length - visibleSubmissions.length;

                    return (
                      <article
                        key={item.instanceId}
                        className="border-b border-border/60 last:border-b-0"
                      >
                        <button
                          type="button"
                          aria-expanded={expanded}
                          className="group flex w-full flex-col gap-2 px-4 py-3.5 text-left transition-[color,background-color,transform] duration-200 ease-smooth hover:bg-muted/50 motion-safe:active:scale-[0.992]"
                          onClick={() => {
                            if (!expanded) {
                              trackEvent("workshop_history_action", { action: "expand_versions" });
                            }
                            setExpandedInstanceId(expanded ? null : item.instanceId);
                          }}
                        >
                          <div className="flex min-w-0 items-center justify-between gap-4">
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              <span
                                title={item.nodeName}
                                className="min-w-0 truncate text-sm font-medium text-foreground"
                              >
                                {item.nodeName}
                              </span>
                              <span className="inline-flex shrink-0 items-center rounded-full bg-secondary px-2 py-0.5 text-xs tabular-nums text-muted-foreground transition-colors duration-200 ease-smooth group-hover:bg-accent-soft group-hover:text-accent-soft-foreground">
                                {formatNumber(item.submissionCount)} 次提交
                              </span>
                            </div>

                            <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                              <span className="tabular-nums">
                                {formatSubmissionCompactTime(item.latestSubmittedAt)}
                              </span>
                              <ChevronDown
                                className={cn(
                                  "size-4 shrink-0 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-spring-pop",
                                  expanded && "rotate-180 text-foreground",
                                )}
                              />
                            </div>
                          </div>

                          {(item.projectName || item.itemTitle) && (
                            <div className="flex min-w-0 items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                              <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
                                <FolderOpen
                                  className="size-3.5 shrink-0 text-muted-foreground/80"
                                  aria-hidden="true"
                                />
                                {item.projectName && (
                                  <span
                                    title={item.projectName}
                                    className="min-w-0 truncate text-foreground/80"
                                  >
                                    {item.projectName}
                                  </span>
                                )}
                                {item.projectName && item.itemTitle && (
                                  <ChevronRight
                                    className="size-3 shrink-0 text-muted-foreground/55"
                                    aria-hidden="true"
                                  />
                                )}
                                {item.itemTitle && (
                                  <span title={item.itemTitle} className="min-w-0 truncate">
                                    {item.itemTitle}
                                  </span>
                                )}
                              </span>
                            </div>
                          )}
                        </button>

                        {expanded && (
                          <div className="motion-page-enter border-t border-border/60 bg-muted/20 px-4 py-4">
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-medium tabular-nums text-muted-foreground">
                                提交记录（共 {formatNumber(item.submissionCount)} 次）
                              </span>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="group/open h-7 rounded-full border-border/80 px-3 text-xs"
                                onClick={() => handleOpenTask(item)}
                              >
                                打开所在任务
                                <ArrowRight
                                  className="size-3.5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-spring-pop motion-safe:group-hover/open:translate-x-0.5"
                                  aria-hidden="true"
                                />
                              </Button>
                            </div>

                            <ol className="motion-stagger-grid flex flex-col gap-3">
                              {visibleSubmissions.map((entry) => (
                                <li
                                  key={entry.submissionId}
                                  className="motion-card-lift rounded-xl border border-border/75 bg-card p-3.5 hover:border-foreground/18"
                                >
                                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5">
                                    <span className="inline-flex items-center rounded-full bg-secondary px-2 py-0.5 font-mono text-xs font-medium text-foreground">
                                      v{entry.versionNo}
                                    </span>
                                    <span className="text-xs tabular-nums text-muted-foreground">
                                      {entry.submittedAt}
                                    </span>
                                  </div>

                                  {entry.unreadable ? (
                                    <p className="text-sm text-muted-foreground">
                                      该次提交内容无法解析展示。
                                    </p>
                                  ) : (
                                    <SubmissionFields
                                      fields={entry.fields}
                                      openingKey={openingKey}
                                      instanceId={item.instanceId}
                                      onPreviewAttachment={(instanceId, attachment, peers) =>
                                        handlePreviewAttachment(
                                          entry.submissionId,
                                          instanceId,
                                          attachment,
                                          peers,
                                        )
                                      }
                                      onDownloadAttachment={(instanceId, attachment) =>
                                        void handleDownloadAttachment(
                                          entry.submissionId,
                                          instanceId,
                                          attachment,
                                        )
                                      }
                                    />
                                  )}

                                  {attachmentError?.submissionId === entry.submissionId && (
                                    <p role="alert" className="mt-3 text-sm text-destructive">
                                      {attachmentError.message}
                                    </p>
                                  )}

                                  {entry.reviewComment && (
                                    <div className="mt-3 rounded-xl bg-muted/50 p-3">
                                      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                                        <div className="flex min-w-0 items-center gap-3">
                                          <span className="shrink-0 text-xs font-medium text-foreground">
                                            审核意见
                                          </span>
                                          {entry.reviewer?.nickname && (
                                            <span
                                              title={entry.reviewer.nickname}
                                              className="min-w-0 truncate text-xs text-muted-foreground"
                                            >
                                              {entry.reviewer.nickname}
                                            </span>
                                          )}
                                        </div>
                                        {entry.reviewedAt && (
                                          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                                            {entry.reviewedAt}
                                          </span>
                                        )}
                                      </div>
                                      <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-6 text-foreground">
                                        {entry.reviewComment}
                                      </p>
                                    </div>
                                  )}
                                </li>
                              ))}
                            </ol>

                            {hiddenSubmissionCount > 0 && (
                              <div className="mt-3 flex justify-center">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-8 rounded-full px-4 text-xs tabular-nums"
                                  onClick={() =>
                                    setExpandedHistoryIds((prev) => {
                                      const next = new Set(prev);
                                      next.add(item.instanceId);
                                      return next;
                                    })
                                  }
                                >
                                  展开更早 {formatNumber(hiddenSubmissionCount)} 次提交
                                </Button>
                              </div>
                            )}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          <PaginationBar
            variant="page"
            unit="个任务"
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            disabled={loading}
            onPageChange={(next) => updateView({ page: next })}
          />
        </>
      )}
    </div>
  );
}
