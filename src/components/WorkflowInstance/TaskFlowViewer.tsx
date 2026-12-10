import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  applyNodeChanges,
  Background,
  BackgroundVariant,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  useNodesInitialized,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
  type OnNodesChange,
} from "@xyflow/react";

import "@xyflow/react/dist/style.css";
import { Check, Layers2 } from "lucide-react";

import WorkflowViewportControls from "@/components/WorkflowViewportControls";
import { cn } from "@/lib/utils";
import { formatSlotLabel, slotPosition } from "@/lib/slotLabel";
import type { ItemTaskInstanceVO, ItemTaskNodeVO } from "@/types/workflowInstance";
import TaskNodeCard from "./TaskNodeCard";

interface TaskFlowViewerProps {
  nodes: ItemTaskNodeVO[];
  instances: ItemTaskInstanceVO[];
  currentUserId?: string | null;
  mutatingInstanceId?: string | null;
  selectedNodeId?: string | null;
  initialNodeId?: string;
  onSelectNode: (nodeId: string) => void;
  onClaim: (instanceId: string) => void;
  onSubmit: (instance: ItemTaskInstanceVO, node: ItemTaskNodeVO) => void;
  onSaveDraft: (instance: ItemTaskInstanceVO, node: ItemTaskNodeVO) => void;
}

interface NodeGroup {
  sort: number;
  nodes: ItemTaskNodeVO[];
}

function groupNodes(nodes: ItemTaskNodeVO[]): NodeGroup[] {
  const grouped = new Map<number, ItemTaskNodeVO[]>();
  nodes.forEach((node) => grouped.set(node.sort, [...(grouped.get(node.sort) ?? []), node]));
  return Array.from(grouped.entries())
    .sort(([prev], [next]) => prev - next)
    .map(([sort, group]) => ({
      sort,
      nodes: group.sort((prev, next) => prev.parallelSort - next.parallelSort),
    }));
}

function findInstance(node: ItemTaskNodeVO, instances: ItemTaskInstanceVO[]) {
  if (node.taskInstanceId) return instances.find((instance) => instance.id === node.taskInstanceId);
  return instances.find(
    (instance) => instance.sort === node.sort && instance.parallelSort === node.parallelSort,
  );
}

interface StageTimelineProps {
  groups: NodeGroup[];
  currentStageSort?: number;
}

function StageTimeline({ groups, currentStageSort }: StageTimelineProps) {
  return (
    <div className="mt-4 overflow-x-auto pb-1">
      <ol className="flex min-w-max items-start px-1">
        {groups.map((group, index) => {
          const completed = group.nodes.filter((node) => node.taskStatus === "COMPLETED").length;
          const stageName = Array.from(new Set(group.nodes.map((node) => node.name))).join(" / ");
          const isCompleted = completed === group.nodes.length;
          const isCurrent = group.sort === currentStageSort;
          const previousGroup = groups[index - 1];
          const previousCompleted = previousGroup
            ? previousGroup.nodes.every((node) => node.taskStatus === "COMPLETED")
            : false;

          return (
            <li
              key={group.sort}
              className="relative flex w-auto min-w-32 shrink-0 flex-col items-center text-center"
            >
              {index > 0 && (
                <span
                  className={cn(
                    "absolute right-1/2 top-3 h-[1.5px] w-full",
                    previousCompleted ? "bg-foreground" : "bg-border",
                  )}
                  aria-hidden="true"
                />
              )}
              <span
                className={cn(
                  "relative z-10 flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                  isCompleted
                    ? "bg-foreground text-background"
                    : isCurrent
                      ? "border-2 border-foreground bg-card text-foreground ring-4 ring-foreground/10"
                      : "bg-muted text-muted-foreground",
                )}
              >
                {isCompleted ? <Check className="size-3.5" /> : group.sort}
              </span>
              <span
                className={cn(
                  "mt-2 line-clamp-2 max-w-28 wrap-anywhere px-2 text-xs font-medium",
                  isCurrent || isCompleted ? "text-foreground" : "text-muted-foreground",
                )}
                title={stageName}
              >
                {stageName}
              </span>
              <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] tabular-nums text-muted-foreground">
                <span>
                  {completed}/{group.nodes.length}
                </span>
                {group.nodes.length > 1 && (
                  <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] leading-none text-muted-foreground">
                    并行
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

type TaskFlowNode = Node<
  {
    node: ItemTaskNodeVO;
    label: string;
    instance?: ItemTaskInstanceVO;
    currentUserId?: string | null;
    selected: boolean;
    onSelect: () => void;
    mutating: boolean;
    canSubmit: boolean;
    onClaim: TaskFlowViewerProps["onClaim"];
    onSubmit: TaskFlowViewerProps["onSubmit"];
    onSaveDraft: TaskFlowViewerProps["onSaveDraft"];
  },
  "task"
>;

type StageFrameNode = Node<
  {
    sort: number;
    completedCount: number;
    totalCount: number;
    isCurrent: boolean;
    isCompleted: boolean;
  },
  "stageFrame"
>;

type TaskFlowCanvasNode = TaskFlowNode | StageFrameNode;

function TaskCanvasNode({ data }: NodeProps<TaskFlowNode>) {
  return (
    <div className="nodrag nopan pointer-events-auto">
      <Handle
        type="target"
        position={Position.Left}
        isConnectable={false}
        className="!size-1.5 !border-0 !bg-border"
      />
      <TaskNodeCard {...data} />
      <Handle
        type="source"
        position={Position.Right}
        isConnectable={false}
        className="!size-1.5 !border-0 !bg-border"
      />
    </div>
  );
}

function StageFrameCanvasNode({ data }: NodeProps<StageFrameNode>) {
  const isParallel = data.totalCount > 1;
  return (
    <div
      className={cn(
        "pointer-events-none size-full select-none rounded-2xl px-3 pt-2.5",
        isParallel
          ? cn(
              "border border-dashed",
              data.isCurrent
                ? "border-foreground/30 bg-muted/40"
                : "border-foreground/18 bg-muted/25",
            )
          : "border border-transparent",
      )}
    >
      <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span
            className={cn(
              "tabular-nums",
              data.isCurrent || data.isCompleted ? "text-foreground" : "text-muted-foreground",
            )}
          >
            阶段 {data.sort}
          </span>
          {isParallel && (
            <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] leading-none tabular-nums text-muted-foreground">
              {data.totalCount} 槽并行
            </span>
          )}
        </span>
        <span className="tabular-nums">
          {data.completedCount}/{data.totalCount}
        </span>
      </div>
    </div>
  );
}

const NODE_TYPES = { task: TaskCanvasNode, stageFrame: StageFrameCanvasNode };
const STAGE_GAP = 328;
const NODE_GAP = 14;
const CARD_WIDTH = 240;
const FRAME_PADDING_X = 14;
const FRAME_HEADER_HEIGHT = 36;
const FRAME_PADDING_BOTTOM = 14;
const INITIAL_NODE_HEIGHT = 204;

function isTaskFlowNode(node: TaskFlowCanvasNode): node is TaskFlowNode {
  return node.type === "task";
}

function isStageFrameNode(node: TaskFlowCanvasNode): node is StageFrameNode {
  return node.type === "stageFrame";
}

function layoutStages(
  nodes: TaskFlowCanvasNode[],
  currentStageSort?: number,
): TaskFlowCanvasNode[] {
  const existingFrames = new Map(nodes.filter(isStageFrameNode).map((node) => [node.id, node]));
  const taskNodes = nodes.filter(isTaskFlowNode);
  const stages = new Map<number, TaskFlowNode[]>();
  taskNodes.forEach((node) => {
    const stage = stages.get(node.data.node.sort) ?? [];
    stage.push(node);
    stages.set(node.data.node.sort, stage);
  });
  const stageEntries = Array.from(stages.entries());
  const heights = stageEntries.map(
    ([, stage]) =>
      stage.reduce((height, node) => height + (node.measured?.height ?? INITIAL_NODE_HEIGHT), 0) +
      (stage.length - 1) * NODE_GAP,
  );
  const maxHeight = Math.max(0, ...heights);

  const frames: StageFrameNode[] = [];
  const positionedTasks: TaskFlowNode[] = [];

  stageEntries.forEach(([sort, stage], stageIndex) => {
    const contentHeight = heights[stageIndex];
    const startY = (maxHeight - contentHeight) / 2;
    const x = stageIndex * STAGE_GAP;
    const completedCount = stage.filter((item) => item.data.node.taskStatus === "COMPLETED").length;
    const frameId = `stage-frame-${sort}`;
    const prevFrame = existingFrames.get(frameId);
    const frameWidth = CARD_WIDTH + FRAME_PADDING_X * 2;
    const frameHeight = contentHeight + FRAME_HEADER_HEIGHT + FRAME_PADDING_BOTTOM;
    const frameX = x - FRAME_PADDING_X;
    const frameY = startY - FRAME_HEADER_HEIGHT;
    const isCurrent = sort === currentStageSort;
    const isCompleted = completedCount === stage.length;

    const unchanged =
      prevFrame &&
      prevFrame.position.x === frameX &&
      prevFrame.position.y === frameY &&
      prevFrame.width === frameWidth &&
      prevFrame.height === frameHeight &&
      prevFrame.data.completedCount === completedCount &&
      prevFrame.data.totalCount === stage.length &&
      prevFrame.data.isCurrent === isCurrent &&
      prevFrame.data.isCompleted === isCompleted;

    frames.push(
      unchanged
        ? prevFrame
        : {
            id: frameId,
            type: "stageFrame",
            position: { x: frameX, y: frameY },
            width: frameWidth,
            height: frameHeight,
            initialWidth: frameWidth,
            initialHeight: frameHeight,
            measured:
              prevFrame?.measured &&
              prevFrame.measured.width === frameWidth &&
              prevFrame.measured.height === frameHeight
                ? prevFrame.measured
                : { width: frameWidth, height: frameHeight },
            style: { width: frameWidth, height: frameHeight },
            className: "!pointer-events-none",
            draggable: false,
            selectable: false,
            focusable: false,
            connectable: false,
            zIndex: 0,
            data: {
              sort,
              completedCount,
              totalCount: stage.length,
              isCurrent,
              isCompleted,
            },
          },
    );

    let y = startY;
    stage.forEach((node) => {
      const position = { x, y };
      y += (node.measured?.height ?? INITIAL_NODE_HEIGHT) + NODE_GAP;
      positionedTasks.push(
        node.position.x === position.x && node.position.y === position.y && node.zIndex === 10
          ? node
          : { ...node, position, zIndex: 10 },
      );
    });
  });

  return [...frames, ...positionedTasks];
}

function FitInitialLayout({ nodeId }: { nodeId?: string }) {
  const initialized = useNodesInitialized();
  const { fitView } = useReactFlow();
  const fitted = useRef(false);
  useEffect(() => {
    if (!initialized || fitted.current) return;
    const frame = requestAnimationFrame(() => {
      fitted.current = true;
      void fitView({ nodes: nodeId ? [{ id: nodeId }] : undefined, padding: 0.22, maxZoom: 1 });
    });
    return () => cancelAnimationFrame(frame);
  }, [initialized, fitView, nodeId]);
  return null;
}

export default function TaskFlowViewer(props: TaskFlowViewerProps) {
  const groups = useMemo(() => groupNodes(props.nodes), [props.nodes]);
  const currentStageSort = groups.find((group) =>
    group.nodes.some((node) => node.taskStatus !== "COMPLETED"),
  )?.sort;
  const initialNodes = useMemo(
    () =>
      layoutStages(
        groups.flatMap((group) =>
          group.nodes.map((node) => {
            const instance = findInstance(node, props.instances);
            const label = formatSlotLabel(slotPosition(node, props.nodes));
            return {
              id: node.id,
              type: "task" as const,
              position: { x: 0, y: 0 },
              ariaLabel: `${label}，阶段 ${node.sort}`,
              data: {
                node,
                label,
                instance,
                currentUserId: props.currentUserId,
                selected: node.id === props.selectedNodeId,
                onSelect: () => props.onSelectNode(node.id),
                mutating: Boolean(instance && instance.id === props.mutatingInstanceId),
                canSubmit: props.nodes
                  .filter((candidate) => candidate.sort < node.sort)
                  .every((candidate) => candidate.taskStatus === "COMPLETED"),
                onClaim: props.onClaim,
                onSubmit: props.onSubmit,
                onSaveDraft: props.onSaveDraft,
              },
            };
          }),
        ),
        currentStageSort,
      ),
    [
      currentStageSort,
      groups,
      props.instances,
      props.currentUserId,
      props.selectedNodeId,
      props.mutatingInstanceId,
      props.nodes,
      props.onSelectNode,
      props.onClaim,
      props.onSubmit,
      props.onSaveDraft,
    ],
  );
  const [flowNodes, setFlowNodes] = useNodesState<TaskFlowCanvasNode>(initialNodes);
  useEffect(() => {
    setFlowNodes((previous) => {
      const measurements = new Map(previous.map((node) => [node.id, node.measured]));
      return layoutStages(
        initialNodes.map((node) => ({ ...node, measured: measurements.get(node.id) })),
        currentStageSort,
      );
    });
  }, [currentStageSort, initialNodes, setFlowNodes]);
  const onNodesChange: OnNodesChange<TaskFlowCanvasNode> = useCallback(
    (changes) =>
      setFlowNodes((nodes) => layoutStages(applyNodeChanges(changes, nodes), currentStageSort)),
    [currentStageSort, setFlowNodes],
  );
  const edges = useMemo<Edge[]>(
    () =>
      groups.flatMap((group, index) => {
        const nextGroup = groups[index + 1];
        if (!nextGroup) return [];
        const stageReady = group.nodes.every((node) => node.taskStatus === "COMPLETED");
        return group.nodes.flatMap((source) =>
          nextGroup.nodes.map((target) => ({
            id: `${source.id}-${target.id}`,
            source: source.id,
            target: target.id,
            type: "smoothstep",
            zIndex: 5,
            markerEnd: {
              type: MarkerType.ArrowClosed,
              color: stageReady ? "var(--foreground)" : "var(--muted-foreground)",
            },
            style: {
              strokeWidth: stageReady ? 1.5 : 1.25,
              stroke: stageReady ? "var(--foreground)" : "var(--border)",
              opacity: stageReady ? 0.75 : 0.9,
            },
          })),
        );
      }),
    [groups],
  );

  if (groups.length === 0) {
    return (
      <div className="flex min-h-52 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-border bg-muted/20 px-6 text-center">
        <p className="text-sm font-medium text-foreground">还没有任务节点</p>
        <p className="max-w-sm text-sm text-muted-foreground">
          阶段和槽位会按流程排在这里。当前还没有可推进的节点。
        </p>
      </div>
    );
  }

  const completedStageCount = groups.filter((group) =>
    group.nodes.every((node) => node.taskStatus === "COMPLETED"),
  ).length;

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
      <div className="border-b border-border px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Layers2 className="size-4 text-muted-foreground" />
            流程进度
          </div>
          <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
            已完成 {completedStageCount} / {groups.length} 阶段
          </span>
        </div>
        <StageTimeline groups={groups} currentStageSort={currentStageSort} />
      </div>
      <div className="h-[48svh] min-h-72 bg-muted/20 md:h-[clamp(480px,calc(100svh-21rem),760px)]">
        <ReactFlow<TaskFlowCanvasNode, Edge>
          nodes={flowNodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          onNodesChange={onNodesChange}
          nodesDraggable={false}
          nodesConnectable={false}
          edgesReconnectable={false}
          elementsSelectable={false}
          deleteKeyCode={null}
          minZoom={0.25}
          maxZoom={1.5}
          panOnScroll
          zoomOnScroll={false}
          zoomOnPinch
          panOnDrag
          preventScrolling
          fitView
          fitViewOptions={{ padding: 0.18, maxZoom: 1 }}
          proOptions={{ hideAttribution: true }}
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="var(--border)" />
          <FitInitialLayout nodeId={props.initialNodeId} />
          <WorkflowViewportControls />
        </ReactFlow>
      </div>
    </section>
  );
}
