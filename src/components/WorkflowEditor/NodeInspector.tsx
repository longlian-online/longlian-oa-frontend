import { ArrowDown, ArrowUp, Layers2, PanelRight, Split, Trash2 } from "lucide-react";
import type { ReactNode } from "react";

import WorkflowTaskIcon from "@/components/WorkflowTaskIcon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { DOC_FIELD_LABEL_CLASS, DOC_INPUT_CLASS } from "@/lib/formStyles";
import { getWorkflowTaskDescription } from "@/lib/workflowVisuals";
import type { BaseTaskVO } from "@/types/workflowTemplate";
import type { WorkflowEditorNode } from "./utils";

interface NodeInspectorProps {
  node?: WorkflowEditorNode;
  baseTasks: BaseTaskVO[];
  onRename: (localId: string, customName: string) => void;
  onRemove: (localId: string) => void;
  onMakeParallel: (localId: string) => void;
  onSplitStage: (localId: string) => void;
  onMoveUp: (localId: string) => void;
  onMoveDown: (localId: string) => void;
  assignee?: ReactNode;
}

export default function NodeInspector({
  node,
  baseTasks,
  onRename,
  onRemove,
  onMakeParallel,
  onSplitStage,
  onMoveUp,
  onMoveDown,
  assignee,
}: NodeInspectorProps) {
  if (!node) {
    return (
      <aside className="flex h-full w-full shrink-0 flex-col items-center justify-center rounded-2xl border border-border bg-card px-6 text-center shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none xl:w-72">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <PanelRight className="size-5" />
        </div>
        <p className="mt-4 text-sm font-medium text-foreground">选择一个节点</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          在这里修改名称、阶段和并行关系
        </p>
      </aside>
    );
  }

  const baseTask = baseTasks.find((task) => String(task.id) === node.baseTaskId);
  const description = baseTask
    ? getWorkflowTaskDescription(baseTask.name, baseTask.description)
    : undefined;

  return (
    <aside className="flex max-h-full w-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-[0_6px_20px_rgb(0_0_0/0.06)] dark:shadow-none xl:w-72">
      <div className="shrink-0 border-b border-border/80 p-4">
        <p className="text-xs font-medium text-muted-foreground">节点属性</p>
        <div className="mt-2 flex gap-2">
          <Badge variant="outline" className="tabular-nums">
            阶段 {node.sort}
          </Badge>
          <Badge variant="secondary" className="tabular-nums">
            并行序号 {node.parallelSort}
          </Badge>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
        <label className="flex flex-col gap-1">
          <span className={DOC_FIELD_LABEL_CLASS}>节点名称</span>
          <Input
            maxLength={100}
            value={node.customName}
            placeholder={baseTask?.name || "请输入节点名称"}
            className={DOC_INPUT_CLASS}
            onChange={(event) => onRename(node.localId, event.target.value)}
          />
        </label>

        <div>
          <p className="text-sm font-medium text-foreground">基础任务</p>
          <div className="mt-2 flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
            <div className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted/70 text-foreground">
              <WorkflowTaskIcon
                taskName={baseTask?.name || ""}
                iconName={baseTask?.icon}
                className="size-3.5"
              />
            </div>
            <span
              title={baseTask?.name || "未知任务"}
              className="min-w-0 truncate font-medium text-foreground"
            >
              {baseTask?.name || "未知任务"}
            </span>
          </div>
          {description && (
            <p className="mt-1.5 wrap-anywhere text-xs leading-5 text-muted-foreground">
              {description}
            </p>
          )}
        </div>

        {assignee}

        <Separator />

        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-foreground">流程位置</p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => onMoveUp(node.localId)}
            >
              <ArrowUp data-icon="inline-start" />
              前移
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => onMoveDown(node.localId)}
            >
              <ArrowDown data-icon="inline-start" />
              后移
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => onMakeParallel(node.localId)}
            >
              <Layers2 data-icon="inline-start" />
              并入上组
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => onSplitStage(node.localId)}
            >
              <Split data-icon="inline-start" />
              独立阶段
            </Button>
          </div>
        </div>

        <Separator />

        {node.locked ? (
          <Button type="button" variant="outline" className="w-full rounded-full" disabled>
            不能删除
          </Button>
        ) : (
          <Button
            type="button"
            variant="destructive"
            className="w-full rounded-full"
            onClick={() => onRemove(node.localId)}
          >
            <Trash2 data-icon="inline-start" />
            删除节点
          </Button>
        )}
      </div>
    </aside>
  );
}
