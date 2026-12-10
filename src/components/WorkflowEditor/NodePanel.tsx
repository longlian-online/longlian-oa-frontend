import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { Loader2, Plus, Search, X } from "lucide-react";

import HorizontalScrollStrip from "@/components/HorizontalScrollStrip";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import WorkflowTaskIcon from "@/components/WorkflowTaskIcon";
import { formatNumber } from "@/lib/format";
import { getWorkflowTaskDescription } from "@/lib/workflowVisuals";
import type { BaseTaskVO } from "@/types/workflowTemplate";
import { createTaskDragImage } from "./taskDragImage";
import { WORKFLOW_TASK_DRAG_TYPE } from "./utils";

interface NodePanelProps {
  baseTasks: BaseTaskVO[];
  loadingBaseTasks: boolean;
  onAddNode: (baseTaskId: string) => void;
}

export default function NodePanel({ baseTasks, loadingBaseTasks, onAddNode }: NodePanelProps) {
  const dragImages = useRef(new WeakMap<HTMLButtonElement, HTMLImageElement>());
  const activeDragImage = useRef<HTMLImageElement | null>(null);
  useEffect(() => () => activeDragImage.current?.remove(), []);

  function handlePrepareDragImage(button: HTMLButtonElement): void {
    void createTaskDragImage(button)
      .then((image) => {
        if (image && button.isConnected) dragImages.current.set(button, image);
      })
      .catch(() => {
        dragImages.current.delete(button);
      });
  }

  function handleDragEnd(): void {
    activeDragImage.current?.remove();
    activeDragImage.current = null;
  }

  const [keyword, setKeyword] = useState("");
  const filteredTasks = useMemo(() => {
    const query = keyword.trim().toLocaleLowerCase();
    if (!query) return baseTasks;
    return baseTasks.filter(
      (task) =>
        task.name.toLocaleLowerCase().includes(query) ||
        task.description?.toLocaleLowerCase().includes(query),
    );
  }, [baseTasks, keyword]);

  function handleDragStart(event: DragEvent<HTMLButtonElement>, taskId: string): void {
    const button = event.currentTarget;
    const image = dragImages.current.get(button);
    if (image?.complete && image.naturalWidth > 0) {
      handleDragEnd();
      image.className = "pointer-events-none fixed left-0 top-0 -translate-x-full";
      document.body.append(image);
      activeDragImage.current = image;
      const bounds = button.getBoundingClientRect();
      event.dataTransfer.setDragImage(image, event.clientX - bounds.x, event.clientY - bounds.y);
    }
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData(WORKFLOW_TASK_DRAG_TYPE, taskId);
  }

  return (
    <aside className="min-w-0 overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
      <div className="flex min-h-12 items-center gap-3 border-b border-border/80 px-4 py-2">
        <div className="flex shrink-0 items-center gap-2">
          <h2 className="text-sm font-semibold text-foreground">任务节点</h2>
          <Badge variant="secondary" className="tabular-nums">
            {formatNumber(baseTasks.length)}
          </Badge>
        </div>
        <p className="hidden text-xs text-muted-foreground lg:block">拖到下方流程区，或点击追加</p>
        <div className="relative ml-auto w-52 max-w-full">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={keyword}
            placeholder="搜索任务"
            aria-label="搜索任务节点"
            className="h-8 rounded-full border-border/75 bg-background/70 pl-9 pr-8 text-sm"
            onChange={(event) => setKeyword(event.target.value)}
          />
          {keyword && (
            <button
              type="button"
              aria-label="清空任务搜索"
              className="absolute right-2 top-1/2 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              onClick={() => setKeyword("")}
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="min-h-16 px-3.5 py-2.5">
        {loadingBaseTasks ? (
          <div className="flex h-11 w-full items-center justify-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            正在加载
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="flex h-11 w-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
            没有找到匹配的任务
          </div>
        ) : (
          <HorizontalScrollStrip ariaLabel="任务节点列表" fadeFromClassName="from-card">
            <div className="flex w-max items-center gap-2 py-1">
              {filteredTasks.map((task) => {
                const description = getWorkflowTaskDescription(task.name, task.description);

                return (
                  <button
                    key={task.id}
                    type="button"
                    draggable
                    aria-label={`添加${task.name}节点`}
                    title={description ? `${task.name}：${description}` : task.name}
                    className="group inline-flex h-9 max-w-44 shrink-0 cursor-grab items-center gap-2 rounded-full border border-border/80 bg-background px-2.5 text-left transition-colors hover:border-foreground/25 hover:bg-muted/60 active:cursor-grabbing motion-reduce:transition-none"
                    onClick={() => onAddNode(String(task.id))}
                    onPointerEnter={(event) => handlePrepareDragImage(event.currentTarget)}
                    onPointerDown={(event) => handlePrepareDragImage(event.currentTarget)}
                    onDragEnd={handleDragEnd}
                    onDragStart={(event) => handleDragStart(event, String(task.id))}
                  >
                    <div className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted/70 text-foreground">
                      <WorkflowTaskIcon
                        taskName={task.name}
                        iconName={task.icon}
                        className="size-3.5"
                      />
                    </div>
                    <span className="truncate text-sm font-medium text-foreground">
                      {task.name}
                    </span>
                    <Plus className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
                  </button>
                );
              })}
            </div>
          </HorizontalScrollStrip>
        )}
      </div>
    </aside>
  );
}
