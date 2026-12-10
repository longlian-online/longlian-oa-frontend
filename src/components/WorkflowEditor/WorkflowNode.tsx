import { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { Layers2, Trash2 } from "lucide-react";

import WorkflowTaskIcon from "@/components/WorkflowTaskIcon";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { getWorkflowTaskDescription } from "@/lib/workflowVisuals";

export interface WorkflowNodeData extends Record<string, unknown> {
  label: string;
  taskName: string;
  description?: string;
  icon?: string;
  stage: number;
  parallelCount: number;
  selected: boolean;
  preview?: boolean;
  locked?: boolean;
  showAssignee?: boolean;
  assigneeLabel?: string;
  onSelect: (localId: string) => void;
  onRemove: (localId: string) => void;
}

export type WorkflowFlowNode = Node<WorkflowNodeData, "workflow">;

function WorkflowNode({ id, data }: NodeProps<WorkflowFlowNode>) {
  const description = getWorkflowTaskDescription(data.taskName, data.description);

  return (
    <div
      className={cn(
        "group relative w-56 rounded-2xl border border-border bg-card p-3.5 text-left shadow-[0_1px_3px_rgb(0_0_0/0.04)] transition-[border-color,box-shadow] duration-150 hover:border-foreground/15 hover:shadow-[0_6px_20px_rgb(0_0_0/0.06)] dark:shadow-none dark:hover:border-foreground/20 motion-reduce:transition-none",
        data.preview && "border-2 border-dashed border-foreground/40 shadow-none",
        data.selected && "border-transparent ring-2 ring-ring hover:border-transparent",
      )}
    >
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={false}
        className="!size-1.5 !border-0 !bg-border"
      />
      <button
        type="button"
        className="block w-full text-left outline-none"
        onClick={() => data.onSelect(id)}
      >
        <div className="flex items-start gap-2.5 pr-6">
          <div className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted/70 text-foreground">
            <WorkflowTaskIcon taskName={data.taskName} iconName={data.icon} className="size-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div
              title={data.label}
              className="truncate text-sm font-semibold leading-snug text-foreground"
            >
              {data.label}
            </div>
            {description && (
              <div
                title={description}
                className="mt-0.5 truncate text-xs leading-4 text-muted-foreground"
              >
                {description}
              </div>
            )}
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
          <Badge variant="outline" className="tabular-nums">
            阶段 {data.stage}
          </Badge>
          {data.parallelCount > 1 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
              <Layers2 className="size-3" />
              {data.parallelCount} 个并行
            </span>
          )}
        </div>
        {data.showAssignee && (
          <div
            title={data.assigneeLabel || "待接取"}
            className="mt-2 truncate text-xs text-muted-foreground"
          >
            {data.assigneeLabel || "待接取"}
          </div>
        )}
      </button>
      {!data.preview && !data.locked && (
        <button
          type="button"
          aria-label={`删除${data.label}节点`}
          title="删除节点"
          className="nodrag nopan absolute right-2 top-2 inline-flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
          onClick={(event) => {
            event.stopPropagation();
            data.onRemove(id);
          }}
        >
          <Trash2 className="size-3.5" />
        </button>
      )}
      <Handle
        type="source"
        position={Position.Right}
        isConnectable={false}
        className="!size-1.5 !border-0 !bg-border"
      />
    </div>
  );
}

export default memo(WorkflowNode);
