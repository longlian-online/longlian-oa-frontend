import { Fragment } from "react";
import { Ban, CheckCircle2, ChevronRight, Plus } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import WorkflowTaskIcon from "@/components/WorkflowTaskIcon";
import type {
  WorkflowTemplateScope,
  WorkshopTaskTemplateNodeVO,
  WorkshopTaskTemplateVO,
} from "@/types/workflowTemplate";

interface WorkflowTemplateCardProps {
  template: WorkshopTaskTemplateVO;
  onEdit: (template: WorkshopTaskTemplateVO) => void;
  onDisable?: (template: WorkshopTaskTemplateVO) => void;
  onStatusChange?: (template: WorkshopTaskTemplateVO) => void;
  status?: "ENABLED" | "DISABLED";
  disabling?: boolean;
}

interface CreateWorkflowTemplateCardProps {
  onClick: () => void;
}

interface WorkflowStage {
  label: string;
  parallelCount: number;
  taskLabels: string[];
  taskName: string;
  iconName?: string;
}

const MAX_VISIBLE_STAGES = 5;
const MAX_OVERFLOW_TOOLTIP_STAGES = 10;

const SCOPE_LABELS: Record<WorkflowTemplateScope, string> = {
  PERSONAL: "个人",
  ORGANIZATION: "组织",
};

function getNodeLabel(node: WorkshopTaskTemplateNodeVO): string {
  return node.customName || node.baseTaskName || "未命名任务";
}

function getStages(nodes: WorkshopTaskTemplateNodeVO[]): WorkflowStage[] {
  const grouped = new Map<number, WorkshopTaskTemplateNodeVO[]>();

  nodes.forEach((node) => {
    const group = grouped.get(node.sort) ?? [];
    group.push(node);
    grouped.set(node.sort, group);
  });

  return Array.from(grouped.entries())
    .sort(([prevSort], [nextSort]) => prevSort - nextSort)
    .map(([, group]) => {
      const sortedGroup = [...group].sort(
        (prev, next) => (prev.parallelSort ?? 1) - (next.parallelSort ?? 1),
      );
      const taskLabels = sortedGroup.map(getNodeLabel);
      const label = taskLabels[0];

      return {
        label,
        parallelCount: sortedGroup.length,
        taskLabels,
        taskName: sortedGroup[0].baseTaskName || label,
        iconName: sortedGroup[0].baseTaskIcon,
      };
    });
}

function getDiagramStages(nodes: WorkshopTaskTemplateNodeVO[]): {
  visible: WorkflowStage[];
  hidden: WorkflowStage[];
  totalSteps: number;
  hasOverflow: boolean;
} {
  const stages = getStages(nodes);
  const totalSteps = stages.length;

  if (totalSteps <= MAX_VISIBLE_STAGES) {
    return { visible: stages, hidden: [], totalSteps, hasOverflow: false };
  }

  return {
    visible: stages.slice(0, MAX_VISIBLE_STAGES - 1),
    hidden: stages.slice(MAX_VISIBLE_STAGES - 1),
    totalSteps,
    hasOverflow: true,
  };
}

function WorkflowParallelBadge({ count }: { count: number }) {
  if (count <= 1) {
    return null;
  }

  return (
    <span
      title={`并行 ${formatNumber(count)} 个任务`}
      className="absolute -right-1.5 -bottom-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none tabular-nums text-primary-foreground ring-2 ring-card"
    >
      +{formatNumber(count - 1)}
    </span>
  );
}

function WorkflowStageOverflowSummary({
  hidden,
  startIndex,
  totalSteps,
}: {
  hidden: WorkflowStage[];
  startIndex: number;
  totalSteps: number;
}) {
  const visibleHidden = hidden.slice(0, MAX_OVERFLOW_TOOLTIP_STAGES);
  const remainingHiddenCount = hidden.length - visibleHidden.length;

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <div
            tabIndex={0}
            className="group/stage flex min-w-0 flex-1 flex-col items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        }
      >
        <div className="flex h-9 min-w-9 shrink-0 items-center justify-center rounded-full border border-dashed border-foreground/25 bg-muted/80 px-1.5 text-xs font-semibold tabular-nums text-muted-foreground transition-colors group-hover/stage:border-foreground/50 group-hover/stage:text-foreground">
          +{formatNumber(hidden.length)}
        </div>
        <div className="mt-2 w-full truncate px-0.5 text-center text-[11px] font-medium leading-4 tabular-nums text-muted-foreground transition-colors group-hover/stage:text-foreground">
          共 {formatNumber(totalSteps)} 步
        </div>
      </TooltipTrigger>
      <TooltipContent className="max-h-60 max-w-xs flex-col items-start gap-1 overflow-y-auto py-2 tabular-nums">
        <div className="wrap-anywhere font-medium">
          后续阶段（共 {formatNumber(totalSteps)} 步）
        </div>
        <ol className="flex flex-col gap-0.5 text-background/85">
          {visibleHidden.map((stage, offset) => (
            <li key={`${stage.label}-${startIndex + offset}`} className="wrap-anywhere">
              {formatNumber(startIndex + offset)}. {stage.label}
              {stage.parallelCount > 1 ? `（并行 ${formatNumber(stage.parallelCount)}）` : ""}
            </li>
          ))}
        </ol>
        {remainingHiddenCount > 0 && (
          <div className="text-background/75">
            …及其他 {formatNumber(remainingHiddenCount)} 个阶段
          </div>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

function WorkflowDiagram({ nodes }: { nodes: WorkshopTaskTemplateNodeVO[] }) {
  const { visible, hidden, totalSteps, hasOverflow } = getDiagramStages(nodes);

  if (totalSteps === 0) {
    return (
      <div className="flex h-16 items-center justify-center text-sm text-muted-foreground">
        暂无节点
      </div>
    );
  }

  const itemCount = visible.length + (hasOverflow ? 1 : 0);

  return (
    <TooltipProvider>
      <div
        className={cn(
          "flex min-w-0 items-start justify-between px-1",
          itemCount <= 3 ? "w-full max-w-[260px]" : "w-full",
        )}
      >
        {visible.map((stage, index) => {
          const showConnector = index < itemCount - 1;

          return (
            <Fragment key={`${stage.label}-${index}`}>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <div
                      tabIndex={0}
                      className="group/stage flex min-w-0 flex-1 flex-col items-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    />
                  }
                >
                  <div className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-foreground text-background shadow-2xs">
                    <WorkflowTaskIcon
                      taskName={stage.taskName}
                      iconName={stage.iconName}
                      className="size-4"
                    />
                    <WorkflowParallelBadge count={stage.parallelCount} />
                  </div>
                  <div className="mt-2 w-full truncate px-0.5 text-center text-[11px] font-medium leading-4 text-muted-foreground transition-colors group-hover/stage:text-foreground">
                    {stage.label}
                  </div>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs flex-col items-start gap-0.5 py-1.5 tabular-nums">
                  <div className="wrap-anywhere font-medium">
                    第 {formatNumber(index + 1)} 阶段：{stage.label}
                    {stage.parallelCount > 1
                      ? `（并行 ${formatNumber(stage.parallelCount)} 项）`
                      : ""}
                  </div>
                  {stage.parallelCount > 1 && (
                    <div className="wrap-anywhere text-background/85">
                      {stage.taskLabels.join(" / ")}
                    </div>
                  )}
                </TooltipContent>
              </Tooltip>
              {showConnector && (
                <div
                  className="mt-[17px] h-[1.5px] min-w-2 max-w-5 flex-1 shrink rounded-full bg-foreground/20"
                  aria-hidden="true"
                />
              )}
            </Fragment>
          );
        })}
        {hasOverflow && (
          <WorkflowStageOverflowSummary
            hidden={hidden}
            startIndex={visible.length + 1}
            totalSteps={totalSteps}
          />
        )}
      </div>
    </TooltipProvider>
  );
}

export function WorkflowTemplateCard({
  template,
  onEdit,
  onDisable,
  onStatusChange,
  status,
  disabling = false,
}: WorkflowTemplateCardProps) {
  const taskCount = template.taskCount || template.nodes.length;
  const stageCount = getStages(template.nodes).length;
  const isDisabled = status === "DISABLED";
  const handleStatusChange = onStatusChange ?? onDisable;

  return (
    <article className="motion-card-lift flex min-h-[188px] min-w-0 flex-col rounded-2xl border border-border bg-card px-5 py-4 shadow-[0_1px_3px_rgb(0_0_0/0.04)] hover:border-foreground/15 hover:shadow-[0_6px_20px_rgb(0_0_0/0.06)] dark:shadow-none dark:hover:border-foreground/20">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            title={template.name}
            className="truncate text-[15px] font-semibold leading-6 text-foreground"
          >
            {template.name}
          </h2>
          {template.description && (
            <p
              title={template.description}
              className="mt-0.5 line-clamp-1 wrap-anywhere text-xs text-muted-foreground"
            >
              {template.description}
            </p>
          )}
        </div>
        <Badge
          variant={template.scope === "PERSONAL" ? "secondary" : "outline"}
          className="h-auto min-h-5.5 shrink-0 rounded-full px-2.5 text-[11px] font-normal"
        >
          {SCOPE_LABELS[template.scope]}
        </Badge>
      </div>

      <div className="flex min-w-0 flex-1 items-center justify-center py-4">
        <WorkflowDiagram nodes={template.nodes} />
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-xs leading-[18px]">
        <div
          title={`${stageCount > 0 ? `${formatNumber(stageCount)} 阶段 · ` : ""}任务数：${formatNumber(taskCount)}`}
          className="min-w-0 truncate tabular-nums text-muted-foreground"
        >
          {stageCount > 0 ? `${formatNumber(stageCount)} 阶段 · ` : ""}任务数：
          {formatNumber(taskCount)}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {handleStatusChange && (
            <Button
              variant="ghost"
              size="sm"
              className={cn(
                "h-7 gap-1 rounded-full px-2.5 text-xs",
                isDisabled
                  ? "text-muted-foreground hover:bg-secondary hover:text-foreground"
                  : "text-destructive hover:bg-destructive/10 hover:text-destructive",
              )}
              disabled={disabling}
              onClick={() => handleStatusChange(template)}
            >
              {isDisabled ? <CheckCircle2 className="size-3.5" /> : <Ban className="size-3.5" />}
              {isDisabled ? "启用" : "禁用"}
            </Button>
          )}
          {template.isMine ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 rounded-full px-2.5 text-xs"
              onClick={() => onEdit(template)}
            >
              编辑
              <ChevronRight data-icon="inline-end" />
            </Button>
          ) : (
            <span className="text-muted-foreground">可用于创建项目</span>
          )}
        </div>
      </div>
    </article>
  );
}

export function CreateWorkflowTemplateCard({ onClick }: CreateWorkflowTemplateCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "motion-card-lift group flex min-h-[188px] min-w-0 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 text-center",
        "hover:border-foreground/25 hover:bg-card",
      )}
    >
      <div className="flex size-11 items-center justify-center rounded-full bg-secondary/80 text-muted-foreground transition-[color,background-color,transform] duration-300 ease-spring-pop group-hover:bg-accent-soft group-hover:text-accent-soft-foreground motion-safe:group-hover:scale-110">
        <Plus className="size-5" />
      </div>
      <div className="mt-3 text-sm font-medium leading-5 text-muted-foreground transition-colors duration-200 ease-smooth group-hover:text-foreground">
        创建新流程
      </div>
    </button>
  );
}
