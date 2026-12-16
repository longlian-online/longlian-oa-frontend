import { useState } from "react";
import { CalendarClock, Clock3, Loader2, Play } from "lucide-react";

import { useApiQuery, useApiMutation } from "@/hooks/queries/useApiQuery";
import { triggerScheduledTask } from "@/api/admin";
import { scheduledTasksQuery } from "@/queries/admin";
import AdminLayout from "@/components/AdminLayout";
import DateTimeField from "@/components/DateTimeField";
import { toApiDateTime } from "@/components/DateTimeField/value";
import { DocFieldRow } from "@/components/DocForm";
import EmptyState from "@/components/EmptyState";
import StableButtonLabel from "@/components/StableButtonLabel";
import { DOC_TRIGGER_BUTTON_CLASS } from "@/lib/formStyles";
import { $tip } from "@/components/tip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNumber } from "@/lib/format";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import type { ScheduledTaskVO } from "@/types/admin";

const TASK_SLICE_SIZE = 50;

export default function ScheduledTasksPage() {
  const triggerScheduledTaskMutation = useApiMutation<
    Awaited<ReturnType<typeof triggerScheduledTask>>,
    Parameters<typeof triggerScheduledTask>
  >({
    mutationFn: (args) => triggerScheduledTask(...args),
    invalidate: [["scheduledTasks"]],
    scope: "admin",
  });
  const tasksQuery = useApiQuery(scheduledTasksQuery());
  const tasks = tasksQuery.data ?? [];
  const loading = tasksQuery.isLoading;
  const triggering = triggerScheduledTaskMutation.isPending;
  const [selectedTask, setSelectedTask] = useState<ScheduledTaskVO | null>(null);
  const [executeTime, setExecuteTime] = useState("");
  const [filterText, setFilterText] = useState("");
  const [visibleCount, setVisibleCount] = useState(TASK_SLICE_SIZE);

  const showLocalFilter = tasks.length > TASK_SLICE_SIZE;
  const normalizedFilter = showLocalFilter ? filterText.trim().toLocaleLowerCase() : "";
  const filteredTasks = normalizedFilter
    ? tasks.filter(
        (task) =>
          task.taskName.toLocaleLowerCase().includes(normalizedFilter) ||
          (task.description ?? "").toLocaleLowerCase().includes(normalizedFilter) ||
          (task.cronExpression ?? "").toLocaleLowerCase().includes(normalizedFilter),
      )
    : tasks;
  const visibleTasks =
    filteredTasks.length > visibleCount ? filteredTasks.slice(0, visibleCount) : filteredTasks;
  const remainingTasks = filteredTasks.length - visibleTasks.length;

  async function handleTrigger(): Promise<void> {
    try {
      if (!selectedTask) return;
      let payload: { executeTime?: string } = {};
      if (executeTime) {
        const formatted = toApiDateTime(executeTime);
        if (!formatted) {
          $tip("执行时间格式无效，请重新选择", "error");
          return;
        }
        payload = { executeTime: formatted };
      }
      await triggerScheduledTaskMutation.mutateAsync([selectedTask.taskName, payload]);
      $tip("定时任务已触发", "success");
      setSelectedTask(null);
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  return (
    <AdminLayout title="定时任务">
      {tasksQuery.isError && !tasksQuery.data ? (
        <Button variant="outline" className="self-start" onClick={() => void tasksQuery.refetch()}>
          加载失败，重试
        </Button>
      ) : loading ? (
        <div className="flex min-h-48 items-center justify-center text-sm text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin" />
          加载中...
        </div>
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="size-5 text-muted-foreground" />}
          title="暂无定时任务"
          description="系统当前没有返回已注册的后台任务。"
        />
      ) : (
        <div className="flex flex-col gap-4">
          {showLocalFilter ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Input
                value={filterText}
                aria-label="筛选定时任务"
                placeholder="筛选任务"
                className="max-w-xs"
                onChange={(event) => {
                  setFilterText(event.target.value);
                  setVisibleCount(TASK_SLICE_SIZE);
                }}
              />
              <span className="text-xs text-muted-foreground tabular-nums">
                {normalizedFilter
                  ? `匹配 ${formatNumber(filteredTasks.length)} / ${formatNumber(tasks.length)} 项`
                  : `共 ${formatNumber(tasks.length)} 项`}
              </span>
            </div>
          ) : null}
          {filteredTasks.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="size-5 text-muted-foreground" />}
              title="没有匹配的定时任务"
              description="换个关键词试试。"
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
                <Table className="min-w-[46rem] table-fixed">
                  <TableHeader>
                    <TableRow className="bg-muted/35 hover:bg-muted/35">
                      <TableHead className="w-[24%] pl-5 text-xs font-medium text-muted-foreground">
                        任务名称
                      </TableHead>
                      <TableHead className="w-[30%] text-xs font-medium text-muted-foreground">
                        说明
                      </TableHead>
                      <TableHead className="w-[18%] text-xs font-medium text-muted-foreground">
                        Cron
                      </TableHead>
                      <TableHead className="w-[14%] text-xs font-medium text-muted-foreground">
                        调度状态
                      </TableHead>
                      <TableHead className="w-[14%] pr-5 text-right text-xs font-medium text-muted-foreground">
                        操作
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visibleTasks.map((task) => {
                      const descriptionText = task.description?.trim() || "—";
                      const cronText = task.cronExpression?.trim() || "手动触发";
                      return (
                        <TableRow key={task.taskName} className="hover:bg-muted/25">
                          <TableCell
                            className="max-w-64 truncate py-3.5 pl-5 font-medium text-foreground"
                            title={task.taskName}
                          >
                            {task.taskName}
                          </TableCell>
                          <TableCell className="max-w-80 py-3.5 whitespace-normal text-muted-foreground">
                            <p title={descriptionText} className="line-clamp-2 wrap-anywhere">
                              {descriptionText}
                            </p>
                          </TableCell>
                          <TableCell className="py-3.5">
                            <code
                              title={cronText}
                              className="inline-block max-w-44 truncate rounded-md bg-muted/60 px-2 py-0.5 align-middle font-mono text-xs text-muted-foreground tabular-nums"
                            >
                              {cronText}
                            </code>
                          </TableCell>
                          <TableCell className="py-3.5">
                            <Badge
                              variant="outline"
                              className={
                                task.enabled
                                  ? "border-status-success/20 bg-status-success-soft text-status-success"
                                  : "border-border bg-muted/70 text-muted-foreground"
                              }
                            >
                              {task.enabled ? "已启用" : "未启用"}
                            </Badge>
                          </TableCell>
                          <TableCell className="py-3.5 pr-5 text-right">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setExecuteTime("");
                                setSelectedTask(task);
                              }}
                            >
                              <Play className="size-4" />
                              手动触发
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
              {remainingTasks > 0 ? (
                <div className="flex justify-center">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    onClick={() => setVisibleCount((current) => current + TASK_SLICE_SIZE)}
                  >
                    加载更多（剩余 {formatNumber(remainingTasks)} 项）
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </div>
      )}
      <Dialog
        open={selectedTask !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedTask(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>手动触发任务</DialogTitle>
            <DialogDescription className="wrap-anywhere">
              {selectedTask?.taskName}
            </DialogDescription>
          </DialogHeader>
          <div className="@container">
            <DocFieldRow
              label="执行时间"
              htmlFor="scheduled-task-time"
              icon={<Clock3 className="size-3.5" />}
              compact
            >
              <DateTimeField
                id="scheduled-task-time"
                mode="datetime"
                ariaLabel="执行时间"
                value={executeTime}
                className={DOC_TRIGGER_BUTTON_CLASS}
                onChange={setExecuteTime}
              />
            </DocFieldRow>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={() => setSelectedTask(null)}
            >
              取消
            </Button>
            <Button
              type="button"
              className="rounded-full"
              disabled={triggering}
              onClick={() => void handleTrigger()}
            >
              <StableButtonLabel active="确认触发" loading={triggering} />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
