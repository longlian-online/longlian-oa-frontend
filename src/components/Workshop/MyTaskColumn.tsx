import { useLocation, useNavigate } from "react-router";
import { CheckCircle2, ChevronRight, Clock } from "lucide-react";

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
  sortDirection: MyTaskSortDirection;
  submitPage: number;
  waitingPage: number;
  onBucketChange: (bucket: MyTaskBucket) => void;
  onPageChange: (bucket: MyTaskBucket, page: number) => void;
  sortControl?: React.ReactNode;
}

export function MyTaskColumn({
  bucket,
  sortDirection,
  submitPage,
  waitingPage,
  onBucketChange,
  onPageChange,
  sortControl,
}: MyTaskColumnProps) {
  const navigate = useNavigate();
  const location = useLocation();

  const submitQuery = useApiQuery(myTasksQuery("SUBMITTABLE", submitPage, sortDirection));
  const waitingQuery = useApiQuery(myTasksQuery("WAITING", waitingPage, sortDirection));

  const submittable = bucket === "SUBMITTABLE";
  const activeQuery = submittable ? submitQuery : waitingQuery;
  const page = submittable ? submitPage : waitingPage;

  const tasks = activeQuery.data?.list ?? [];
  const total = activeQuery.data?.total ?? 0;
  const loading = activeQuery.isLoading;

  const submitTotal = submitQuery.data?.total;
  const waitingTotal = waitingQuery.data?.total;

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(Math.max(page, 1), totalPages);
  const start = total === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const end = Math.min(currentPage * PAGE_SIZE, total);

  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <h2 className="text-base font-semibold text-foreground">待办</h2>
          <div
            role="tablist"
            aria-label="待办状态切换"
            className="inline-flex items-center rounded-full bg-secondary p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={submittable}
              onClick={() => onBucketChange("SUBMITTABLE")}
              className={cn(
                "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors duration-150 motion-safe:active:scale-[0.97]",
                submittable
                  ? "bg-card text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.07)] dark:shadow-none"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="size-1.5 shrink-0 rounded-full bg-status-success" aria-hidden />
              可提交
              {submitTotal !== undefined && (
                <span className="tabular-nums opacity-75">{formatNumber(submitTotal)}</span>
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={!submittable}
              onClick={() => onBucketChange("WAITING")}
              className={cn(
                "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-colors duration-150 motion-safe:active:scale-[0.97]",
                !submittable
                  ? "bg-card text-foreground shadow-[0_1px_2px_rgb(0_0_0/0.07)] dark:shadow-none"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="size-1.5 shrink-0 rounded-full bg-status-warning" aria-hidden />
              等待中
              {waitingTotal !== undefined && (
                <span className="tabular-nums opacity-75">{formatNumber(waitingTotal)}</span>
              )}
            </button>
          </div>
        </div>

        {sortControl}
      </div>

      <div className="rounded-2xl border border-border bg-card shadow-[0_2px_10px_rgb(0_0_0/0.04)] dark:shadow-none">
        {activeQuery.isError && !activeQuery.data ? (
          <div className="flex flex-col items-center justify-center gap-2 py-6 text-center">
            <p className="text-xs text-muted-foreground">待办加载失败</p>
            <Button
              variant="outline"
              size="sm"
              className="h-7 rounded-full px-3 text-xs"
              onClick={() => void activeQuery.refetch()}
            >
              重新加载
            </Button>
          </div>
        ) : loading ? (
          <p className="px-4 py-6 text-center text-xs leading-5 text-muted-foreground">加载中...</p>
        ) : tasks.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
              <CheckCircle2 className="size-4 shrink-0 text-status-success" aria-hidden />
              <span>
                {submittable
                  ? "没有可提交的任务。前置阶段完成后，接取的任务会出现在这里。"
                  : "没有在等的任务。前置阶段还没完成时，会出现在这里。"}
              </span>
            </div>
            {submittable && waitingTotal !== undefined && waitingTotal > 0 && (
              <button
                type="button"
                onClick={() => onBucketChange("WAITING")}
                className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-secondary px-3 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-secondary/80 motion-safe:active:scale-[0.97]"
              >
                看等待中（{formatNumber(waitingTotal)}）
                <ChevronRight className="size-3.5" aria-hidden />
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-border/55 p-2">
            {tasks.map((task) => {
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
                  className="group relative grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-4 rounded-xl px-4 py-3 text-left transition-colors duration-150 hover:bg-muted/65 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-safe:active:scale-[0.996] motion-reduce:transition-none"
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
                  {isRejected && (
                    <span
                      aria-hidden
                      className="absolute bottom-2.5 left-1.5 top-2.5 w-[3px] rounded-full bg-status-danger"
                    />
                  )}
                  <div
                    className={cn(
                      "flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1",
                      isRejected && "pl-1.5",
                    )}
                  >
                    {isRejected && (
                      <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-status-danger-soft px-2 text-[11px] font-medium leading-none text-status-danger">
                        已打回
                      </span>
                    )}
                    {itemTitle && (
                      <span
                        title={itemTitle}
                        className="min-w-0 truncate text-sm font-medium text-foreground"
                      >
                        {itemTitle}
                      </span>
                    )}
                    <span
                      title={slotLabel}
                      className="inline-flex h-5 max-w-48 shrink-0 items-center truncate rounded-md bg-secondary/85 px-1.5 text-[11px] font-medium leading-none text-muted-foreground"
                    >
                      {slotLabel}
                    </span>
                    {!submittable && (
                      <span
                        title={waitingText}
                        className="inline-flex h-5 max-w-52 shrink-0 items-center gap-1 rounded-full bg-status-warning-soft px-2 text-[11px] font-medium leading-none text-status-warning"
                      >
                        <Clock className="size-3 shrink-0" aria-hidden />
                        <span className="truncate">{waitingText}</span>
                      </span>
                    )}
                    {projectName && (
                      <span
                        title={projectName}
                        className="min-w-0 truncate text-xs text-muted-foreground"
                      >
                        {projectName}
                      </span>
                    )}
                    {claimedAt && (
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground/75">
                        {claimedAt}
                      </span>
                    )}
                  </div>

                  <span
                    className={cn(
                      "inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-medium transition-colors duration-150 motion-reduce:transition-none",
                      submittable
                        ? isRejected
                          ? "bg-primary text-primary-foreground"
                          : "bg-secondary text-foreground group-hover:bg-primary group-hover:text-primary-foreground"
                        : "text-muted-foreground group-hover:text-foreground",
                    )}
                  >
                    {action}
                    <ChevronRight
                      className="size-3.5 shrink-0 transition-transform duration-150 motion-safe:group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {total > PAGE_SIZE && (
          <div className="flex items-center justify-end gap-1 border-t border-border/70 px-4 py-2.5 text-xs text-muted-foreground">
            <span className="mr-auto tabular-nums">
              {formatNumber(start)}–{formatNumber(end)} / {formatNumber(total)}
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 rounded-full px-2.5 text-xs"
              disabled={loading || currentPage <= 1}
              onClick={() => onPageChange(bucket, currentPage - 1)}
            >
              上一页
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 rounded-full px-2.5 text-xs"
              disabled={loading || currentPage >= totalPages}
              onClick={() => onPageChange(bucket, currentPage + 1)}
            >
              下一页
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
