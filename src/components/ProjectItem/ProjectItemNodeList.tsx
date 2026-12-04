import type { ReactElement } from "react";
import { Check, ChevronRight } from "lucide-react";

import WorkflowTaskIcon from "@/components/WorkflowTaskIcon";
import { cn } from "@/lib/utils";
import { formatSlotLabel } from "@/lib/slotLabel";
import type { ProjectItemNodeState, ProjectItemNodeVO } from "@/types/projectItem";

const NODE_LABELS: Record<ProjectItemNodeState, string> = {
  COMPLETED: "已完成",
  IN_PROGRESS: "未完成",
  LOCKED: "未解锁",
};

function visibleSlotLabel(node: ProjectItemNodeVO, nodes: ProjectItemNodeVO[]): string {
  const stage = nodes
    .filter((candidate) => candidate.sort === node.sort)
    .sort((prev, next) => prev.parallelSort - next.parallelSort);
  const slotIndex = stage.indexOf(node);
  const sorts = [
    ...new Set(
      nodes.filter((candidate) => candidate.name === node.name).map((candidate) => candidate.sort),
    ),
  ].sort((prev, next) => prev - next);
  return formatSlotLabel({
    name: node.name,
    slotIndex: slotIndex >= 0 ? slotIndex + 1 : 1,
    slotTotal: Math.max(stage.length, 1),
    serialStep: sorts.length > 1 ? sorts.indexOf(node.sort) + 1 : null,
  });
}

function resolveNodeStateLabel(node: ProjectItemNodeVO, current: boolean): string {
  if (node.state === "COMPLETED" || node.taskStatus === "COMPLETED") return "已完成";
  if (node.taskStatus === "CLAIMED") return current ? "当前阶段 · 已接取" : "已接取";
  if (node.taskStatus === "PENDING") return current ? "当前阶段 · 待接取" : "待接取";
  return current ? "当前阶段" : NODE_LABELS[node.state];
}

function resolveNodeToneClass(node: ProjectItemNodeVO, current: boolean): string {
  if (node.state === "COMPLETED" || node.taskStatus === "COMPLETED") {
    return "bg-card/80 px-1.5 py-0.5 text-muted-foreground";
  }
  if (node.taskStatus === "CLAIMED") {
    return current
      ? "border border-status-info/40 bg-status-info-soft px-2 py-0.5 font-medium text-status-info"
      : "border border-status-info/25 bg-status-info-soft/60 px-1.5 py-0.5 text-status-info";
  }
  if (node.taskStatus === "PENDING") {
    return current
      ? "border border-dashed border-foreground/35 bg-card px-2 py-0.5 font-medium text-foreground"
      : "border border-dashed border-border px-1.5 py-0.5 text-muted-foreground";
  }
  return current
    ? "border border-foreground/25 bg-card px-2 py-0.5 font-medium text-foreground"
    : "px-1.5 py-0.5 text-muted-foreground";
}

export default function ProjectItemNodeList({
  nodes,
}: {
  nodes: ProjectItemNodeVO[];
}): ReactElement {
  if (nodes.length === 0) {
    return <p className="text-sm text-muted-foreground">这个项目还没有节点</p>;
  }
  const sorted = [...nodes].sort(
    (prev, next) => prev.sort - next.sort || prev.parallelSort - next.parallelSort,
  );
  // IN_PROGRESS 表示未完成，后续阶段也可能返回它；只有最早未完成阶段是当前阶段。
  const currentSort = sorted.find((node) => node.state === "IN_PROGRESS")?.sort;

  return (
    <ol aria-label="流程节点" className="flex min-w-0 flex-wrap items-center gap-y-1.5">
      {sorted.map((node, index) => {
        const current = node.state === "IN_PROGRESS" && node.sort === currentSort;
        const stateLabel = resolveNodeStateLabel(node, current);
        const slotLabel = visibleSlotLabel(node, sorted);
        const next = sorted[index + 1];
        const stageBreak = next != null && next.sort !== node.sort;
        const parallelBreak = next != null && next.sort === node.sort;
        const completed = node.state === "COMPLETED" || node.taskStatus === "COMPLETED";
        return (
          <li
            key={`${node.sort}-${node.parallelSort}-${node.name}`}
            aria-label={`${node.name}：${stateLabel}`}
            title={`${slotLabel}：${stateLabel}`}
            className="flex max-w-full items-center"
          >
            <span
              className={cn(
                "inline-flex max-w-44 items-center gap-1 rounded-md text-xs",
                resolveNodeToneClass(node, current),
              )}
            >
              {completed ? (
                <Check className="size-3 shrink-0 text-status-success" aria-hidden />
              ) : (
                <WorkflowTaskIcon
                  taskName={node.name}
                  iconName={node.baseTaskIcon ?? undefined}
                  className="size-3 shrink-0"
                  aria-hidden="true"
                />
              )}
              <span className="truncate">{slotLabel}</span>
            </span>
            {stageBreak && (
              <ChevronRight aria-hidden className="mx-0.5 size-3 shrink-0 text-border" />
            )}
            {parallelBreak && <span aria-hidden className="mx-1.5 h-3 w-px shrink-0 bg-border" />}
          </li>
        );
      })}
    </ol>
  );
}
