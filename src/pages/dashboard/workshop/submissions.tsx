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
  FileText,
  FolderOpen,
  History,
  Loader2,
  MessageSquareWarning,
  Paperclip,
  Search,
} from "lucide-react";

import { ApiError } from "@/api/apiError";
import { getTaskAttachmentDownload } from "@/api/workflowInstance";
import {
  archiveBytesFromSizeText,
  isArchiveFile,
} from "@/components/AttachmentPreview/previewable";
import {
  closeAttachmentPreview,
  openAttachmentPreview,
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
import { cn } from "@/lib/utils";
import { workshopReturnTo } from "@/lib/workshopNavigation";
import {
  formatSubmissionCompactTime,
  formatSubmissionMonthGroup,
  formatSubmissionNodeTitle,
  readMySubmissionsView,
} from "@/lib/workshopSubmissions";
import { MY_SUBMISSION_PAGE_SIZE as PAGE_SIZE, mySubmissionsQuery } from "@/queries/workshop";
import type {
  MySubmissionSortDirection,
  MySubmissionStatusFilter,
  MySubmissionVO,
} from "@/types/mySubmission";
import type {
  TaskAttachment,
  TaskDetailField,
  TaskSubmissionStatus,
} from "@/types/workflowInstance";

const STATUS_FILTER_OPTIONS: ReadonlyArray<{ value: MySubmissionStatusFilter; label: string }> = [
  { value: "ALL", label: "全部" },
  { value: "SUBMITTED", label: "已提交" },
  { value: "REJECTED", label: "已打回" },
  { value: "RESET", label: "已重置" },
];

const STATUS_LABELS: Record<TaskSubmissionStatus, string> = {
  SUBMITTED: "已提交",
  REJECTED: "已打回",
  RESET: "已重置",
};

const STATUS_BADGE_CLASSES: Record<TaskSubmissionStatus, string> = {
  SUBMITTED: "bg-status-success-soft text-status-success",
  REJECTED: "bg-destructive/10 text-destructive",
  RESET: "border border-border text-muted-foreground",
};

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
  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-border/80 bg-card p-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
        <FileText className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-medium text-foreground">
          {attachment.name}
        </span>
        <span className="mt-0.5 block text-xs tabular-nums text-muted-foreground">
          {available ? attachment.sizeText : "附件暂不可用，请联系任务提交人"}
        </span>
      </span>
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
  onPreviewAttachment: (instanceId: string, attachment: TaskAttachment) => void;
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
    return <p className="text-sm text-muted-foreground">该版本未填写其他提交内容。</p>;
  }
  return (
    <dl className="divide-y divide-border/60">
      {fields.map((field) => (
        <div key={field.key} className="min-w-0 py-3 first:pt-0 last:pb-0">
          <dt className="break-words text-xs font-medium text-muted-foreground">{field.label}</dt>
          <dd className="mt-2">
            {field.type === "file" ? (
              field.file ? (
                <SubmissionAttachmentCard
                  attachment={field.file}
                  opening={openingKey === `${instanceId}:${field.file.id}`}
                  disabled={openingKey !== null}
                  onPreview={() => field.file && onPreviewAttachment(instanceId, field.file)}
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
  const { status, keyword, sortDirection, page } = readMySubmissionsView(searchParams);
  const [searchText, setSearchText] = useState(keyword);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [openingKey, setOpeningKey] = useState<string | null>(null);
  const [attachmentError, setAttachmentError] = useState<{
    submissionId: string;
    message: string;
  } | null>(null);

  const mountedRef = useRef(true);
  const openingRef = useRef(false);
  const previewOwner = useRef(Symbol("workshop-submission-attachment-preview"));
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
      status: "ALL",
      sort: "DESC",
      page: 1,
    };
    for (const [key, value] of Object.entries(values)) {
      if (value === null || value === "" || value === defaults[key]) next.delete(key);
      else next.set(key, String(value));
    }
    if (next.toString() === searchParams.toString()) return;
    setExpandedId(null);
    setAttachmentError(null);
    setSearchParams(next, { preventScrollReset: true, state: location.state });
  }

  const listQuery = useApiQuery(mySubmissionsQuery(page, status, keyword, sortDirection));
  const submissions = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;

  const groupedSubmissions = useMemo(() => {
    const groups: Array<{ month: string; items: MySubmissionVO[] }> = [];
    for (const item of submissions) {
      const month = formatSubmissionMonthGroup(item.submittedAt);
      const existing = groups.find((group) => group.month === month);
      if (existing) existing.items.push(item);
      else groups.push({ month, items: [item] });
    }
    return groups;
  }, [submissions]);

  const backTarget = workshopReturnTo(location.state) ?? "/dashboard/workshop";
  const hasFilters = status !== "ALL" || keyword !== "";

  function handleSearch(): void {
    updateView({ keyword: searchText.trim(), page: 1 });
  }

  function handleResetFilters(): void {
    setSearchText("");
    updateView({ status: null, keyword: null, page: 1 });
  }

  function handlePreviewAttachment(instanceId: string, attachment: TaskAttachment): void {
    if (attachment.availability !== "available") return;
    openAttachmentPreview({
      owner: previewOwner.current,
      fileName: attachment.name,
      fileSize: isArchiveFile(attachment.name)
        ? archiveBytesFromSizeText(attachment.sizeText)
        : undefined,
      resolveUrl: async (signal) => {
        if (!mountedRef.current || signal.aborted) throw new DOMException("已取消", "AbortError");
        const { readUrl } = await getTaskAttachmentDownload(instanceId, attachment.id, signal);
        if (!mountedRef.current || signal.aborted) throw new DOMException("已取消", "AbortError");
        return readUrl;
      },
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
      <div className="flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="返回工坊"
            className="shrink-0 rounded-full border-border/80"
            onClick={() => void navigate(backTarget)}
          >
            <ArrowLeft className="size-4" />
          </Button>
          <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
            历史提交
          </h1>
        </div>

        <Select
          value={sortDirection}
          onValueChange={(value: string | null) => {
            if (value !== "DESC" && value !== "ASC") return;
            updateView({ sort: value, page: 1 });
          }}
        >
          <SelectTrigger
            aria-label="提交排序"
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

      <div className="flex min-w-0 flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
        <div
          role="group"
          aria-label="提交状态筛选"
          className="flex min-w-0 items-center gap-1.5 overflow-x-auto py-1"
        >
          {STATUS_FILTER_OPTIONS.map((option) => (
            <Button
              key={option.value}
              type="button"
              variant="ghost"
              size="sm"
              className={
                status === option.value
                  ? "h-8 shrink-0 rounded-full bg-accent-soft px-3.5 font-medium whitespace-nowrap text-accent-soft-foreground hover:bg-accent-soft"
                  : "h-8 shrink-0 rounded-full px-3.5 whitespace-nowrap text-muted-foreground hover:text-foreground"
              }
              aria-pressed={status === option.value}
              onClick={() => updateView({ status: option.value, page: 1 })}
            >
              {option.label}
            </Button>
          ))}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-none lg:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") handleSearch();
              }}
              placeholder="搜索企划、项目或任务"
              aria-label="搜索历史提交"
              className="h-9 rounded-full border-border/75 bg-card/70 pl-9 pr-3.5 text-sm transition-colors hover:border-border focus-visible:bg-card dark:bg-card/60"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 shrink-0 rounded-full border-border/80 px-4"
            onClick={handleSearch}
          >
            搜索
          </Button>
        </div>
      </div>

      {listQuery.isError && !listQuery.data ? (
        <div
          role="alert"
          className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border/80 bg-card px-6 py-12 text-center"
        >
          <p className="text-sm text-destructive">历史提交加载失败，请重试。</p>
          <Button variant="outline" size="sm" onClick={() => void listQuery.refetch()}>
            重试
          </Button>
        </div>
      ) : loading ? (
        <PageLoading message="正在加载历史提交..." />
      ) : submissions.length === 0 ? (
        <EmptyState
          icon={<History className="h-5 w-5 text-muted-foreground" />}
          title={hasFilters ? "没有符合条件的历史提交" : "还没有历史提交"}
          description={
            hasFilters ? "换个状态或关键词试试。" : "你在当前组织提交过的任务版本会记录在这里。"
          }
          action={
            hasFilters ? (
              <Button variant="outline" onClick={handleResetFilters}>
                清除筛选
              </Button>
            ) : (
              <Button variant="outline" onClick={() => void navigate(backTarget)}>
                返回工坊
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-5">
            {groupedSubmissions.map((group) => (
              <section key={group.month} className="flex min-w-0 flex-col gap-2.5">
                <h2 className="px-1 text-xs font-medium text-muted-foreground">{group.month}</h2>
                <div className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
                  {group.items.map((item) => {
                    const expanded = expandedId === item.submissionId;
                    const nodeTitle = formatSubmissionNodeTitle(item);
                    const hasParallelSlot = (item.slotTotal ?? 1) > 1;
                    const attachmentCount = item.fields.filter(
                      (field) => field.type === "file" && field.file !== null,
                    ).length;

                    return (
                      <article
                        key={item.submissionId}
                        className="border-b border-border/60 last:border-b-0"
                      >
                        <button
                          type="button"
                          aria-expanded={expanded}
                          className="group flex w-full flex-col gap-2 px-4 py-3.5 text-left transition-colors hover:bg-muted/50"
                          onClick={() => setExpandedId(expanded ? null : item.submissionId)}
                        >
                          <div className="flex min-w-0 items-center justify-between gap-4">
                            <div className="flex min-w-0 flex-wrap items-center gap-2">
                              <span className="truncate text-sm font-medium text-foreground">
                                {nodeTitle}
                              </span>
                              {hasParallelSlot && (
                                <span className="inline-flex shrink-0 items-center rounded-full bg-secondary px-2 py-0.5 text-xs tabular-nums text-muted-foreground">
                                  槽位 {item.slotIndex ?? 1}/{item.slotTotal}
                                </span>
                              )}
                              <span className="inline-flex shrink-0 items-center rounded-full bg-secondary px-2 py-0.5 font-mono text-xs text-muted-foreground">
                                v{item.versionNo}
                              </span>
                              <span
                                className={cn(
                                  "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
                                  STATUS_BADGE_CLASSES[item.status],
                                )}
                              >
                                {STATUS_LABELS[item.status]}
                              </span>
                            </div>

                            <div className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                              <span className="tabular-nums">
                                {formatSubmissionCompactTime(item.submittedAt)}
                              </span>
                              <ChevronDown
                                className={cn(
                                  "size-4 shrink-0 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-spring-pop",
                                  expanded && "rotate-180 text-foreground",
                                )}
                              />
                            </div>
                          </div>

                          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                            <span className="inline-flex min-w-0 items-center gap-1.5">
                              <FolderOpen
                                className="size-3.5 shrink-0 text-muted-foreground/80"
                                aria-hidden="true"
                              />
                              <span className="truncate text-foreground/80">
                                {item.projectName}
                              </span>
                              <ChevronRight
                                className="size-3 shrink-0 text-muted-foreground/55"
                                aria-hidden="true"
                              />
                              <span className="truncate">{item.itemTitle}</span>
                            </span>

                            {attachmentCount > 0 && (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary/70 px-2 py-0.5 text-xs text-muted-foreground">
                                <Paperclip className="size-3 shrink-0" aria-hidden="true" />
                                {attachmentCount} 个附件
                              </span>
                            )}

                            {item.status === "REJECTED" && !expanded && item.reviewComment && (
                              <span className="inline-flex min-w-0 max-w-full items-center gap-1 text-destructive">
                                <MessageSquareWarning
                                  className="size-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span className="truncate">{item.reviewComment}</span>
                              </span>
                            )}
                          </div>
                        </button>

                        {expanded && (
                          <div className="border-t border-border/60 bg-muted/20 px-4 py-4">
                            {item.unreadable ? (
                              <p className="text-sm text-muted-foreground">
                                该版本内容无法解析展示。
                              </p>
                            ) : (
                              <SubmissionFields
                                fields={item.fields}
                                openingKey={openingKey}
                                instanceId={item.instanceId}
                                onPreviewAttachment={handlePreviewAttachment}
                                onDownloadAttachment={(instanceId, attachment) =>
                                  void handleDownloadAttachment(
                                    item.submissionId,
                                    instanceId,
                                    attachment,
                                  )
                                }
                              />
                            )}

                            {attachmentError?.submissionId === item.submissionId && (
                              <p role="alert" className="mt-3 text-sm text-destructive">
                                {attachmentError.message}
                              </p>
                            )}

                            {item.status === "REJECTED" && (
                              <div className="mt-4 rounded-xl bg-destructive/5 p-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-3">
                                    <span className="text-xs font-medium text-destructive">
                                      打回意见
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                      打回人 {item.reviewer?.nickname ?? "未知"}
                                    </span>
                                  </div>
                                  {item.reviewedAt && (
                                    <span className="text-xs tabular-nums text-muted-foreground">
                                      {item.reviewedAt}
                                    </span>
                                  )}
                                </div>
                                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-foreground">
                                  {item.reviewComment || "（无）"}
                                </p>
                              </div>
                            )}

                            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
                              <span className="text-xs tabular-nums text-muted-foreground">
                                提交时间 {item.submittedAt}
                              </span>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-7 rounded-full border-border/80 px-3 text-xs"
                                onClick={() => handleOpenTask(item)}
                              >
                                打开所在任务
                                <ArrowRight className="size-3.5" aria-hidden="true" />
                              </Button>
                            </div>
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
            unit="条提交"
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
