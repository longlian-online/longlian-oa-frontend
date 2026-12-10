import { CheckCircle2, Circle, Clock, Lock, UserRound } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { firstGraphemes } from "@/lib/format";
import { cn } from "@/lib/utils";
import WorkflowTaskIcon from "@/components/WorkflowTaskIcon";
import type {
  ItemTaskInstanceVO,
  ItemTaskNodeVO,
  TaskInstanceStatus,
} from "@/types/workflowInstance";

interface TaskNodeCardProps {
  node: ItemTaskNodeVO;
  label: string;
  instance?: ItemTaskInstanceVO;
  currentUserId?: string | null;
  selected: boolean;
  onSelect: () => void;
  mutating: boolean;
  canSubmit: boolean;
  onClaim: (instanceId: string) => void;
  onSubmit: (instance: ItemTaskInstanceVO, node: ItemTaskNodeVO) => void;
  onSaveDraft: (instance: ItemTaskInstanceVO, node: ItemTaskNodeVO) => void;
}

const STATUS_LABELS: Record<TaskInstanceStatus, string> = {
  PENDING: "待接取",
  CLAIMED: "已接取",
  COMPLETED: "已完成",
};

function getNodeStyle(status?: TaskInstanceStatus | null) {
  if (status === "COMPLETED") {
    return {
      icon: CheckCircle2,
      iconClassName: "text-status-success",
      pillClassName: "bg-status-success-soft text-status-success",
      cardClassName:
        "border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] hover:border-foreground/15 hover:shadow-[0_6px_20px_rgb(0_0_0/0.06)] dark:shadow-none dark:hover:border-foreground/20",
    };
  }
  if (status === "CLAIMED") {
    return {
      icon: Clock,
      iconClassName: "text-status-info",
      pillClassName: "bg-status-info-soft text-status-info",
      cardClassName:
        "border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] hover:border-foreground/18 hover:shadow-[0_6px_20px_rgb(0_0_0/0.06)] dark:shadow-none dark:hover:border-foreground/22",
    };
  }
  if (status === "PENDING") {
    return {
      icon: Circle,
      iconClassName: "text-muted-foreground",
      pillClassName: "bg-secondary text-foreground/80",
      cardClassName:
        "border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] hover:border-foreground/18 hover:shadow-[0_6px_20px_rgb(0_0_0/0.06)] dark:shadow-none dark:hover:border-foreground/22",
    };
  }
  return {
    icon: Lock,
    iconClassName: "text-muted-foreground/80",
    pillClassName: "bg-muted text-muted-foreground",
    cardClassName: "border border-border/80 bg-muted/45 opacity-85",
  };
}

export default function TaskNodeCard({
  node,
  label,
  instance,
  currentUserId,
  selected,
  onSelect,
  mutating,
  canSubmit,
  onClaim,
  onSubmit,
  onSaveDraft,
}: TaskNodeCardProps) {
  // taskStatus 为 null 明确表示后续节点尚未解锁，不能回退为任务实例状态。
  const status = node.taskStatus === undefined ? (instance?.status ?? null) : node.taskStatus;
  const style = getNodeStyle(status);
  const StatusIcon = style.icon;
  const isAssignedToMe = Boolean(instance?.assigneeId && instance.assigneeId === currentUserId);
  const initials = firstGraphemes(instance?.assigneeNickname, 1, "?");

  return (
    <article
      className={cn(
        "relative w-60 rounded-2xl p-3.5 transition-[border-color,box-shadow,background-color] duration-150 motion-reduce:transition-none",
        style.cardClassName,
        selected && "border-transparent bg-card opacity-100 ring-2 ring-ring",
      )}
    >
      <button
        type="button"
        aria-label={`查看${label}任务详情`}
        aria-pressed={selected}
        onClick={onSelect}
        className="absolute inset-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <StatusIcon className={cn("size-3.5 shrink-0", style.iconClassName)} />
          <span className="text-xs tabular-nums">阶段 {node.sort}</span>
        </div>
        <span
          className={cn(
            "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium leading-4",
            style.pillClassName,
          )}
        >
          {status ? STATUS_LABELS[status] : "未解锁"}
        </span>
      </div>

      <div className="mt-2.5 flex min-w-0 items-start gap-2">
        <div
          className={cn(
            "mt-0.5 flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-md",
            status ? "bg-muted text-foreground" : "bg-muted/80 text-muted-foreground",
          )}
        >
          <WorkflowTaskIcon
            taskName={node.name}
            iconName={node.baseTaskIcon}
            className="size-3.5"
          />
        </div>
        <h3
          title={label}
          className="min-w-0 flex-1 line-clamp-2 wrap-anywhere text-sm font-medium leading-snug text-foreground"
        >
          {label}
        </h3>
      </div>

      <div className="mt-2.5 flex min-h-7 min-w-0 items-center gap-2">
        {instance?.assigneeNickname ? (
          <>
            <Avatar size="sm" className="shrink-0">
              {instance.assigneeAvatarUrl && (
                <AvatarImage src={instance.assigneeAvatarUrl} alt="" />
              )}
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            <span
              className={cn(
                "flex min-w-0 flex-1 items-center text-xs",
                isAssignedToMe ? "font-medium text-foreground" : "text-muted-foreground",
              )}
            >
              <span className="min-w-0 truncate" title={instance.assigneeNickname}>
                {instance.assigneeNickname}
              </span>
              {isAssignedToMe && <span className="shrink-0">（我）</span>}
            </span>
          </>
        ) : (
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <UserRound className="size-3.5 shrink-0" />
            {status === "PENDING" ? "等待成员接取" : "暂无执行人"}
          </span>
        )}
      </div>

      <div className="mt-3 flex min-h-7 items-center border-t border-border/60 pt-2.5">
        {status === "PENDING" && instance && (
          <Button
            size="xs"
            className="relative z-10 w-full rounded-full"
            disabled={mutating}
            onClick={() => onClaim(instance.id)}
          >
            接取任务
          </Button>
        )}
        {status === "CLAIMED" && isAssignedToMe && instance && canSubmit && (
          <div className="flex w-full gap-1.5">
            {node.submitFields.length > 0 && (
              <Button
                size="xs"
                variant="outline"
                className="relative z-10 rounded-full px-3"
                disabled={mutating}
                onClick={() => onSaveDraft(instance, node)}
              >
                暂存
              </Button>
            )}
            <Button
              size="xs"
              className="relative z-10 min-w-0 flex-1 rounded-full"
              disabled={mutating}
              onClick={() => onSubmit(instance, node)}
            >
              提交任务
            </Button>
          </div>
        )}
        {status === "CLAIMED" && isAssignedToMe && !canSubmit && (
          <span className="inline-flex items-center rounded-full bg-status-warning-soft px-2 py-0.5 text-[11px] font-medium text-status-warning">
            等待前置阶段完成
          </span>
        )}
        {status === "CLAIMED" && !isAssignedToMe && (
          <span className="text-xs text-muted-foreground">其他成员处理中</span>
        )}
        {status === "COMPLETED" && (
          <span className="text-xs text-muted-foreground">该任务已完成</span>
        )}
        {!status && <span className="text-xs text-muted-foreground">完成前置阶段后解锁</span>}
      </div>
    </article>
  );
}
