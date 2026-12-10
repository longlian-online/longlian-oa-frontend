import type { ReactElement } from "react";
import { Check, ChevronRight } from "lucide-react";

import WorkflowTaskIcon from "@/components/WorkflowTaskIcon";
import { cn } from "@/lib/utils";
import { formatSlotLabel, slotPosition, type SlotNode } from "@/lib/slotLabel";
import type { ProjectItemNodeState, ProjectItemNodeVO } from "@/types/projectItem";

const NODE_LABELS: Record<ProjectItemNodeState, string> = {
  COMPLETED: "已完成",
  IN_PROGRESS: "未完成",
  LOCKED: "未解锁",
};

function resolveNodeStateLabel(node: ProjectItemNodeVO, current: boolean): string {
  if (node.state === "COMPLETED" || node.taskStatus === "COMPLETED") return "已完成";
  if (node.taskStatus === "CLAIMED") return current ? "当前进行中" : "已接取 · 未解锁";
  if (node.taskStatus === "PENDING") return current ? "当前阶段 · 待接取" : "待接取";
  return current ? "当前阶段" : NODE_LABELS[node.state];
}

function resolveNodeToneClass(node: ProjectItemNodeVO, current: boolean): string {
  if (node.state === "COMPLETED" || node.taskStatus === "COMPLETED") {
    return "bg-card/85 px-1.5 py-0.5 text-muted-foreground";
  }
  if (node.taskStatus === "CLAIMED") {
    return current
      ? "border border-transparent bg-primary px-2 py-0.5 font-medium text-primary-foreground"
      : "px-1.5 py-0.5 text-muted-foreground";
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
  const slotNodes: SlotNode[] = sorted.map((node, index) => ({
    id: `${node.sort}-${node.parallelSort}-${index}`,
    name: node.name,
    sort: node.sort,
    parallelSort: node.parallelSort,
  }));
  // IN_PROGRESS 表示未完成，后续阶段也可能返回它；只有最早未完成阶段是当前阶段。
  const currentSort = sorted.find((node) => node.state === "IN_PROGRESS")?.sort;

  const stages: Array<{
    sort: number;
    entries: Array<{ node: ProjectItemNodeVO; slotNode: SlotNode }>;
  }> = [];
  sorted.forEach((node, index) => {
    const entry = { node, slotNode: slotNodes[index]! };
    const lastStage = stages.at(-1);
    if (lastStage && lastStage.sort === node.sort) {
      lastStage.entries.push(entry);
    } else {
      stages.push({ sort: node.sort, entries: [entry] });
    }
  });

  type DisplayStageItem =
    | { kind: "stage"; stage: (typeof stages)[number] }
    | { kind: "gap"; count: number; key: string };

  const displayItems: DisplayStageItem[] = [];
  if (stages.length <= 8) {
    for (const stage of stages) {
      displayItems.push({ kind: "stage", stage });
    }
  } else {
    const currentStageIndex = stages.findIndex((stage) => stage.sort === currentSort);
    const keep = new Set<number>([0, 1, 2, stages.length - 1]);
    if (currentStageIndex >= 0) keep.add(currentStageIndex);
    const keptIndices = Array.from(keep).sort((prev, next) => prev - next);

    let previousIndex: number | null = null;
    for (const index of keptIndices) {
      if (previousIndex !== null && index - previousIndex > 1) {
        if (index - previousIndex === 2) {
          displayItems.push({ kind: "stage", stage: stages[previousIndex + 1]! });
        } else {
          displayItems.push({
            kind: "gap",
            count: index - previousIndex - 1,
            key: `gap-${previousIndex}-${index}`,
          });
        }
      }
      displayItems.push({ kind: "stage", stage: stages[index]! });
      previousIndex = index;
    }
  }

  return (
    <div aria-label="流程节点" className="flex min-w-0 flex-wrap items-center gap-y-1.5">
      {displayItems.map((item, itemIndex) => {
        if (item.kind === "gap") {
          return (
            <div key={item.key} className="inline-flex items-center">
              <span
                title={`已省略 ${item.count} 个阶段`}
                className="inline-flex shrink-0 items-center rounded-md border border-border/70 bg-muted/50 px-1.5 py-0.5 text-[11px] tabular-nums text-muted-foreground"
              >
                +{item.count} 阶段
              </span>
              {itemIndex < displayItems.length - 1 && (
                <ChevronRight aria-hidden className="mx-1 size-3 shrink-0 text-border" />
              )}
            </div>
          );
        }
        const { stage } = item;
        const isParallel = stage.entries.length > 1;
        return (
          <div key={stage.sort} className="inline-flex max-w-full flex-wrap items-center">
            <ol
              className={cn(
                "inline-flex max-w-full flex-wrap items-center",
                isParallel && "gap-1 rounded-lg border border-border/60 bg-muted/45 p-0.5",
              )}
            >
              {stage.entries.map(({ node, slotNode }) => {
                const current = node.state === "IN_PROGRESS" && node.sort === currentSort;
                const stateLabel = resolveNodeStateLabel(node, current);
                const slotLabel = formatSlotLabel(slotPosition(slotNode, slotNodes));
                const completed = node.state === "COMPLETED" || node.taskStatus === "COMPLETED";
                return (
                  <li
                    key={slotNode.id}
                    aria-label={`${slotLabel}：${stateLabel}`}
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
                  </li>
                );
              })}
            </ol>
            {itemIndex < displayItems.length - 1 && (
              <ChevronRight aria-hidden className="mx-1 size-3 shrink-0 text-border" />
            )}
          </div>
        );
      })}
    </div>
  );
}
