import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { QueryClientContext } from "@tanstack/react-query";
import { UNSAFE_DataRouterContext, useBlocker } from "react-router";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useConfirm } from "@/hooks/useConfirm";
import { cn } from "@/lib/utils";
import type { BaseTaskVO } from "@/types/workflowTemplate";
import NodeInspector from "./NodeInspector";
import NodePanel from "./NodePanel";
import WorkflowCanvas from "./WorkflowCanvas";
import {
  createEditorNode,
  getNodeLabel,
  moveNodeByOffset,
  moveNodeToParallelGroup,
  moveNodeToStage,
  normalizeNodes,
  type WorkflowEditorNode,
} from "./utils";

function isWorkflowSaveVariables(variables: unknown): boolean {
  if (!variables || typeof variables !== "object") return false;
  return Array.isArray((variables as { nodes?: unknown }).nodes);
}

interface WorkflowEditorProps {
  value: WorkflowEditorNode[];
  baseTasks: BaseTaskVO[];
  loadingBaseTasks: boolean;
  onChange: (nodes: WorkflowEditorNode[]) => void;
  assigneeNames?: Record<string, string | undefined>;
  renderAssignee?: (node: WorkflowEditorNode) => ReactNode;
  dirty?: boolean;
  bypassLeaveGuard?: boolean;
}

function WorkflowLeaveGuard({ shouldBlockRef }: { shouldBlockRef: RefObject<boolean> }) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      Boolean(shouldBlockRef.current) &&
      (currentLocation.pathname !== nextLocation.pathname ||
        currentLocation.search !== nextLocation.search),
  );

  return (
    <Dialog
      open={blocker.state === "blocked"}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && blocker.state === "blocked") {
          blocker.reset();
        }
      }}
    >
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>离开当前页面？</DialogTitle>
          <DialogDescription>当前工作流有未保存的改动，离开后这些修改将会丢失。</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            onClick={() => {
              if (blocker.state === "blocked") blocker.reset();
            }}
          >
            继续编辑
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="rounded-full"
            onClick={() => {
              if (blocker.state === "blocked") blocker.proceed();
            }}
          >
            放弃并离开
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface NodeInspectorOverlayProps {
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

function NodeInspectorOverlay({
  node,
  baseTasks,
  onRename,
  onRemove,
  onMakeParallel,
  onSplitStage,
  onMoveUp,
  onMoveDown,
  assignee,
}: NodeInspectorOverlayProps) {
  const [renderedNode, setRenderedNode] = useState<WorkflowEditorNode | undefined>(node);
  const [visible, setVisible] = useState(Boolean(node));

  useEffect(() => {
    if (node) {
      setRenderedNode(node);
      setVisible(true);
      return;
    }

    setVisible(false);
    const timeoutId = window.setTimeout(() => setRenderedNode(undefined), 200);
    return () => window.clearTimeout(timeoutId);
  }, [node]);

  // 缓存仅用于退场动画，编辑时必须同步使用最新节点，避免打断输入法组词。
  const inspectorNode = node ?? renderedNode;
  if (!inspectorNode) return null;

  return (
    <div
      className={cn(
        "absolute top-12 bottom-0 right-0 z-20 w-full transition-opacity duration-200 ease-out motion-reduce:transition-none sm:w-72",
        visible ? "opacity-100" : "pointer-events-none opacity-0",
      )}
    >
      <NodeInspector
        node={inspectorNode}
        baseTasks={baseTasks}
        onRename={onRename}
        onRemove={onRemove}
        onMakeParallel={onMakeParallel}
        onSplitStage={onSplitStage}
        onMoveUp={onMoveUp}
        onMoveDown={onMoveDown}
        assignee={assignee}
      />
    </div>
  );
}

export default function WorkflowEditor({
  value,
  baseTasks,
  loadingBaseTasks,
  onChange,
  assigneeNames,
  renderAssignee,
  dirty,
  bypassLeaveGuard = false,
}: WorkflowEditorProps) {
  const confirm = useConfirm();
  const dataRouterContext = useContext(UNSAFE_DataRouterContext);
  const queryClient = useContext(QueryClientContext);
  const rootRef = useRef<HTMLDivElement>(null);
  const initialEmptyRef = useRef(value.length === 0);
  const [editorNodesDirty, setEditorNodesDirty] = useState(false);
  const [siblingFormDirty, setSiblingFormDirty] = useState(false);
  const [bypassAfterSave, setBypassAfterSave] = useState(false);
  const bypassAfterSaveRef = useRef(false);
  const shouldBlockRef = useRef(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const selectedNode = useMemo(
    () => value.find((node) => node.localId === selectedNodeId),
    [selectedNodeId, value],
  );

  // 仅在保存工作流/项目节点类 Mutation（载荷含 nodes 数组）成功时同步放行紧随其后的路由跳转，避免 setSaveSucceeded 异步渲染前被拦截，同时确保无关 mutation（如已读通知）不会绕过拦截。
  useEffect(() => {
    if (!queryClient) return;
    return queryClient.getMutationCache().subscribe((event) => {
      if (
        event.type === "updated" &&
        event.mutation.state.status === "success" &&
        isWorkflowSaveVariables(event.mutation.state.variables)
      ) {
        bypassAfterSaveRef.current = true;
        shouldBlockRef.current = false;
        setBypassAfterSave(true);
        setEditorNodesDirty(false);
        setSiblingFormDirty(false);
      }
    });
  }, [queryClient]);

  // 未显式传入 dirty 时，监听同页流程名/简介等相邻表单输入变化。
  useEffect(() => {
    if (dirty !== undefined) return;
    const editorEl = rootRef.current;
    const scopeEl = editorEl?.closest("main") ?? editorEl?.parentElement?.parentElement;
    if (!editorEl || !scopeEl) return;

    const handleFormInput = (event: Event): void => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) return;
      if (editorEl.contains(target)) return;
      bypassAfterSaveRef.current = false;
      setBypassAfterSave(false);
      if (initialEmptyRef.current) {
        const siblingFields = Array.from(
          scopeEl.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input, textarea"),
        ).filter((element) => !editorEl.contains(element));
        const hasAnyValue = siblingFields.some((element) => element.value.trim().length > 0);
        setSiblingFormDirty(hasAnyValue);
      } else {
        setSiblingFormDirty(true);
      }
    };

    scopeEl.addEventListener("input", handleFormInput);
    return () => scopeEl.removeEventListener("input", handleFormInput);
  }, [dirty]);

  const effectiveDirty =
    !bypassLeaveGuard &&
    !bypassAfterSave &&
    !bypassAfterSaveRef.current &&
    (dirty !== undefined ? dirty : editorNodesDirty || siblingFormDirty);
  shouldBlockRef.current = effectiveDirty;

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent): void => {
      if (!shouldBlockRef.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  const updateNodes = useCallback(
    (nodes: WorkflowEditorNode[]): void => {
      const normalized = normalizeNodes(nodes);
      bypassAfterSaveRef.current = false;
      setBypassAfterSave(false);
      setEditorNodesDirty(!(initialEmptyRef.current && normalized.length === 0));
      onChange(normalized);
    },
    [onChange],
  );

  function handleAddNode(baseTaskId: string, stageIndex?: number): void {
    const nextNode = createEditorNode(baseTaskId, baseTasks, value);
    const nextNodes = [...value, nextNode];
    updateNodes(
      stageIndex === undefined
        ? nextNodes
        : moveNodeToStage(nextNodes, nextNode.localId, stageIndex),
    );
    setSelectedNodeId(nextNode.localId);
  }

  function handleRenameNode(localId: string, customName: string): void {
    updateNodes(value.map((node) => (node.localId === localId ? { ...node, customName } : node)));
  }

  async function handleRemoveNode(localId: string): Promise<void> {
    const node = value.find((item) => item.localId === localId);
    if (node?.locked) return;
    const confirmed = await confirm({
      title: "删除节点？",
      description: `「${node ? getNodeLabel(node, baseTasks) : "该"}」将从当前流程中移除。`,
      confirmText: "删除",
      variant: "destructive",
    });
    if (!confirmed) return;

    const nextNodes = value.filter((node) => node.localId !== localId);
    updateNodes(nextNodes);
    if (selectedNodeId === localId) setSelectedNodeId(nextNodes[0]?.localId ?? null);
  }

  function handleMakeParallel(localId: string): void {
    const normalizedNodes = normalizeNodes(value);
    const node = normalizedNodes.find((item) => item.localId === localId);
    if (!node || node.sort <= 1) return;
    updateNodes(moveNodeToParallelGroup(normalizedNodes, localId, node.sort - 1));
  }

  function handleSplitStage(localId: string): void {
    const normalizedNodes = normalizeNodes(value);
    const node = normalizedNodes.find((item) => item.localId === localId);
    if (!node) return;
    updateNodes(moveNodeToStage(normalizedNodes, localId, node.sort));
  }

  const handleMoveToStage = useCallback(
    (localId: string, stageIndex: number): void =>
      updateNodes(moveNodeToStage(value, localId, stageIndex)),
    [updateNodes, value],
  );

  const handleMoveToParallelGroup = useCallback(
    (localId: string, targetSort: number): void =>
      updateNodes(moveNodeToParallelGroup(value, localId, targetSort)),
    [updateNodes, value],
  );

  return (
    <div
      ref={rootRef}
      className="grid min-h-[clamp(320px,calc(100svh-26rem),520px)] min-w-0 flex-1 grid-rows-[auto_minmax(320px,1fr)] grid-cols-1 gap-3"
    >
      {dataRouterContext && <WorkflowLeaveGuard shouldBlockRef={shouldBlockRef} />}
      <NodePanel
        baseTasks={baseTasks}
        loadingBaseTasks={loadingBaseTasks}
        onAddNode={handleAddNode}
      />
      <div className="relative min-w-0">
        <WorkflowCanvas
          nodes={value}
          baseTasks={baseTasks}
          selectedNodeId={selectedNodeId}
          onSelectNode={setSelectedNodeId}
          onMoveToStage={handleMoveToStage}
          onMoveToParallelGroup={handleMoveToParallelGroup}
          onRemoveNode={(localId) => void handleRemoveNode(localId)}
          onAddNode={handleAddNode}
          assigneeNames={assigneeNames}
        />
        <NodeInspectorOverlay
          node={selectedNode}
          baseTasks={baseTasks}
          onRename={handleRenameNode}
          onRemove={handleRemoveNode}
          onMakeParallel={handleMakeParallel}
          onSplitStage={handleSplitStage}
          onMoveUp={(localId) => updateNodes(moveNodeByOffset(value, localId, -1))}
          onMoveDown={(localId) => updateNodes(moveNodeByOffset(value, localId, 1))}
          assignee={selectedNode && renderAssignee ? renderAssignee(selectedNode) : undefined}
        />
      </div>
    </div>
  );
}

export {
  buildEditorNodes,
  toCreateNodes,
  validateEditorNodes,
  type WorkflowEditorNode,
} from "./utils";
