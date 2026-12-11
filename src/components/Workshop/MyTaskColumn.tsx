import { useLocation, useNavigate } from "react-router";
import { ChevronRight } from "lucide-react";

import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { MY_TASK_PAGE_SIZE as PAGE_SIZE, myTasksQuery } from "@/queries/workshop";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { formatSlotLabel, formatTaskTitle } from "@/lib/slotLabel";
import type { MyTaskBucket, MyTaskSortDirection } from "@/types/myTask";
function formatClaimedAt(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return "";
  return `${match[2]}-${match[3]}`;
}

interface MyTaskColumnProps {
  bucket: MyTaskBucket;
  title: string;
  dotClassName: string;
  sortDirection: MyTaskSortDirection;
  page: number;
  onPageChange: (page: number) => void;
}

export function MyTaskColumn({
  bucket,
  title,
  dotClassName,
  sortDirection,
  page,
  onPageChange,
}: MyTaskColumnProps) {
  const navigate = useNavigate();
  const location = useLocation();

  const tasksQuery = useApiQuery(myTasksQuery(bucket, page, sortDirection));
  const tasks = tasksQuery.data?.list ?? [];
  const total = tasksQuery.data?.total ?? 0;
  const loading = tasksQuery.isLoading;

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(Math.max(page, 1), totalPages);
  const start = total === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const end = Math.min(currentPage * PAGE_SIZE, total);
  const submittable = bucket === "SUBMITTABLE";

  return (
    <section className="flex min-w-0 flex-col rounded-2xl border border-border bg-card p-4 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
      <div className="mb-2 flex min-h-8 items-center justify-between gap-2 border-b border-border/70 pb-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <span className={cn("size-2 shrink-0 rounded-full", dotClassName)} aria-hidden />
          {title}
        </h3>
        {!loading && (
          <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
            {formatNumber(total)}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col divide-y divide-border/50">
        {tasksQuery.isError && !tasksQuery.data ? (
          <div className="flex flex-col items-center justify-center gap-2 py-6 text-center">
            <p className="text-xs text-muted-foreground">待办加载失败</p>
            <Button
              variant="outline"
              size="sm"
              className="h-7 rounded-full px-3 text-xs"
              onClick={() => void tasksQuery.refetch()}
            >
              重新加载
            </Button>
          </div>
        ) : loading ? (
          <p className="px-2 py-8 text-center text-xs leading-5 text-muted-foreground">加载中...</p>
        ) : tasks.length === 0 ? (
          <p className="px-2 py-8 text-center text-xs leading-5 text-muted-foreground">
            {submittable
              ? "没有可提交的任务。前置阶段完成后，接取的任务会出现在这里。"
              : "没有在等的任务。前置阶段还没完成时，会出现在这里。"}
          </p>
        ) : (
          tasks.map((task) => {
            const action = submittable ? "去提交" : "看进度";
            const slotPosition = {
              name: task.nodeName,
              slotIndex: task.slotIndex,
              slotTotal: task.slotTotal,
              serialStep: task.serialStep,
            };
            const itemTitle = task.itemTitle.trim();
            const slotLabel = formatSlotLabel(slotPosition);
            const titleText = formatTaskTitle(task.itemTitle, slotPosition);
            const waitingText = task.waitingStageName
              ? `等${formatSlotLabel({
                  name: task.waitingStageName,
                  slotIndex: task.waitingSlotIndex,
                  slotTotal: task.waitingSlotTotal,
                  serialStep: task.waitingSerialStep,
                })}`
              : "等待中";
            const claimedAt = formatClaimedAt(task.claimedAt);
            const projectName = task.projectName?.trim() ?? "";
            const isRejected = submittable && Boolean(task.rejected);
            const hasMeta =
              isRejected || !submittable || Boolean(projectName) || Boolean(claimedAt);
            const accessibleLabel = [
              titleText,
              isRejected ? "已打回" : "",
              !submittable ? waitingText : "",
              projectName,
              action,
            ]
              .filter(Boolean)
              .join("，");
            return (
              <button
                key={task.instanceId}
                type="button"
                className="group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-xl px-2.5 py-2.5 text-left transition-colors duration-150 hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                aria-label={accessibleLabel}
                onClick={() => {
                  const params = new URLSearchParams({
                    taskInstanceId: task.instanceId,
                  });
                  void navigate(
                    `/dashboard/planning/${task.projectId}/items/${task.itemId}?${params}`,
                    {
                      state: { workshopReturnTo: `${location.pathname}${location.search}` },
                    },
                  );
                }}
              >
                <span
                  title={titleText}
                  className="flex min-w-0 items-center text-sm font-medium text-foreground"
                >
                  {itemTitle ? (
                    <>
                      <span title={itemTitle} className="min-w-0 truncate">
                        {itemTitle}
                      </span>
                      <span aria-hidden className="shrink-0 whitespace-pre text-muted-foreground">
                        {" · "}
                      </span>
                      <span title={slotLabel} className="max-w-[45%] shrink-0 truncate">
                        {slotLabel}
                      </span>
                    </>
                  ) : (
                    <span title={slotLabel} className="min-w-0 truncate">
                      {slotLabel}
                    </span>
                  )}
                </span>
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-0.5 text-xs font-medium transition-colors duration-150 motion-reduce:transition-none",
                    submittable
                      ? "text-foreground/80 group-hover:text-foreground"
                      : "text-muted-foreground group-hover:text-foreground",
                  )}
                >
                  {action}
                  <ChevronRight className="size-3.5 shrink-0 transition-transform duration-150 motion-safe:group-hover:translate-x-0.5" />
                </span>
                {hasMeta && (
                  <span className="col-span-2 flex min-h-5 min-w-0 items-center gap-2 text-xs text-muted-foreground">
                    {isRejected && (
                      <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-status-danger-soft px-2 text-[11px] font-medium leading-none text-status-danger">
                        已打回
                      </span>
                    )}
                    {!submittable && (
                      <span
                        title={waitingText}
                        className={cn(
                          "inline-flex h-5 min-w-0 items-center rounded-full bg-status-warning-soft px-2 text-[11px] font-medium leading-none text-status-warning",
                          projectName || claimedAt ? "max-w-[55%]" : "max-w-full",
                        )}
                      >
                        <span className="truncate">{waitingText}</span>
                      </span>
                    )}
                    {(projectName || claimedAt) && (
                      <span className="flex min-w-0 items-center gap-1.5">
                        {projectName ? (
                          <span title={projectName} className="min-w-0 truncate">
                            {projectName}
                          </span>
                        ) : null}
                        {projectName && claimedAt ? (
                          <span aria-hidden className="shrink-0">
                            ·
                          </span>
                        ) : null}
                        {claimedAt ? (
                          <span className="shrink-0 tabular-nums">{claimedAt}</span>
                        ) : null}
                      </span>
                    )}
                  </span>
                )}
              </button>
            );
          })
        )}
      </div>

      {total > PAGE_SIZE && (
        <div className="mt-2 flex items-center justify-end gap-1 border-t border-border/70 pt-2.5 text-xs text-muted-foreground">
          <span className="mr-auto tabular-nums">
            {formatNumber(start)}–{formatNumber(end)} / {formatNumber(total)}
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 rounded-full px-2.5 text-xs"
            disabled={loading || currentPage <= 1}
            onClick={() => onPageChange(currentPage - 1)}
          >
            上一页
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 rounded-full px-2.5 text-xs"
            disabled={loading || currentPage >= totalPages}
            onClick={() => onPageChange(currentPage + 1)}
          >
            下一页
          </Button>
        </div>
      )}
    </section>
  );
}
