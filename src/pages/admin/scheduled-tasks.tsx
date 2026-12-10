import { useState } from "react";
import { CalendarClock, Clock3, Loader2, Play } from "lucide-react";

import { useApiQuery, useApiMutation } from "@/hooks/queries/useApiQuery";
import { triggerScheduledTask } from "@/api/admin";
import { scheduledTasksQuery } from "@/queries/admin";
import AdminLayout from "@/components/AdminLayout";
import DateTimeField from "@/components/DateTimeField";
import { DocFieldRow } from "@/components/DocForm";
import EmptyState from "@/components/EmptyState";
import StableButtonLabel from "@/components/StableButtonLabel";
import { DOC_TRIGGER_BUTTON_CLASS } from "@/lib/formStyles";
import { $tip } from "@/components/tip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

  async function handleTrigger(): Promise<void> {
    try {
      if (!selectedTask) return;
      await triggerScheduledTaskMutation.mutateAsync([
        selectedTask.taskName,
        executeTime ? { executeTime: new Date(executeTime).toISOString() } : {},
      ]);
      $tip("定时任务已触发", "success");
      setSelectedTask(null);
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  return (
    <AdminLayout title="定时任务">
      {tasksQuery.isError && !tasksQuery.data ? (
        <Button onClick={() => void tasksQuery.refetch()}>加载失败，重试</Button>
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
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
          <Table className="table-fixed">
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
              {tasks.map((task) => (
                <TableRow key={task.taskName} className="hover:bg-muted/25">
                  <TableCell className="py-3.5 pl-5 font-medium text-foreground">
                    {task.taskName}
                  </TableCell>
                  <TableCell className="py-3.5 text-muted-foreground">
                    {task.description || "—"}
                  </TableCell>
                  <TableCell className="py-3.5">
                    <code className="rounded-md bg-muted/60 px-2 py-0.5 font-mono text-xs text-muted-foreground tabular-nums">
                      {task.cronExpression || "手动触发"}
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
              ))}
            </TableBody>
          </Table>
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
            <DialogDescription>{selectedTask?.taskName}</DialogDescription>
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
