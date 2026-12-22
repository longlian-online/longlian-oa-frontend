import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronRight, Copy, Layers2, Pencil } from "lucide-react";
import { useLocation, useNavigate } from "react-router";

import {
  abandonTask,
  assignTask,
  claimTask,
  proxySubmitTask,
  rejectTask,
  resetTask,
  saveTaskDraft,
  submitTask,
  submitTaskDraft,
} from "@/api/workflowInstance";
import { completeItem } from "@/api/projectItem";
import ItemTitleInlineForm from "@/components/ProjectItem/ItemTitleInlineForm";
import WorkflowTaskIcon from "@/components/WorkflowTaskIcon";
import { $tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/hooks/useConfirm";
import { hasSubmittedFileValue, summarizeWorkflowStages, trackEvent } from "@/lib/analytics";
import { getUserId } from "@/lib/session";
import { formatSlotLabel, formatTaskTitle, slotPosition } from "@/lib/slotLabel";
import { DOC_TEXTAREA_CLASS } from "@/lib/formStyles";
import { cn } from "@/lib/utils";
import { itemFlowQuery, itemInstancesQuery } from "@/queries/planning";
import { buildParticipantRoster } from "./participantRoster";
import ItemDeletionRequestButton from "./ItemDeletionRequestButton";
import TaskDetailPanel from "./TaskDetailPanel";
import { canReset, canReject, canOwnerCancel, canAssign, canProxySubmit } from "./taskPermissions";
import AssignTaskDialog from "./AssignTaskDialog";
import OwnerTaskActionDialog from "./OwnerTaskActionDialog";
import TaskFlowViewer from "./TaskFlowViewer";
import TaskSubmitPanel from "./TaskSubmitPanel";
import ProxySubmitDialog from "./ProxySubmitDialog";
import { useApiQuery, useApiMutation } from "@/hooks/queries/useApiQuery";

import type {
  ItemTaskInstanceVO,
  ItemTaskNodeVO,
  TaskClaimResultVO,
  TaskInstanceStatus,
  TaskProxySubmitDTO,
  TaskSubmitDTO,
} from "@/types/workflowInstance";

const OVERVIEW_STATUS_META: Record<
  TaskInstanceStatus | "LOCKED",
  { label: string; pillClassName: string }
> = {
  LOCKED: { label: "未解锁", pillClassName: "bg-muted text-muted-foreground" },
  PENDING: { label: "待接取", pillClassName: "bg-secondary text-foreground/80" },
  CLAIMED: { label: "已接取", pillClassName: "bg-status-info-soft text-status-info" },
  COMPLETED: { label: "已完成", pillClassName: "bg-status-success-soft text-status-success" },
};

function TaskSlotOverviewPanel({
  nodes,
  instances,
  currentUserId,
  onSelectNode,
}: {
  nodes: ItemTaskNodeVO[];
  instances: ItemTaskInstanceVO[];
  currentUserId?: string | null;
  onSelectNode: (nodeId: string) => void;
}) {
  const stageGroups = useMemo(() => {
    const grouped = new Map<number, ItemTaskNodeVO[]>();
    nodes.forEach((node) => {
      const stage = grouped.get(node.sort) ?? [];
      stage.push(node);
      grouped.set(node.sort, stage);
    });
    return Array.from(grouped.entries())
      .sort(([prev], [next]) => prev - next)
      .map(([sort, stageNodes]) => ({
        sort,
        nodes: [...stageNodes].sort((prev, next) => prev.parallelSort - next.parallelSort),
      }));
  }, [nodes]);

  const completedCount = nodes.filter((node) => node.taskStatus === "COMPLETED").length;

  return (
    <section
      aria-label="任务槽位速览"
      className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none"
    >
      <div className="border-b border-border/80 px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Layers2 className="size-4 text-muted-foreground" />
            任务槽位速览
          </div>
          {nodes.length > 0 && (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
              {completedCount}/{nodes.length}
            </span>
          )}
        </div>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          点击流程节点查看任务详情和操作。
        </p>
      </div>

      {stageGroups.length > 0 && (
        <div className="max-h-[clamp(360px,calc(100svh-24rem),640px)] divide-y divide-border/60 overflow-y-auto">
          {stageGroups.map((group) => {
            const stageCompleted = group.nodes.filter(
              (node) => node.taskStatus === "COMPLETED",
            ).length;
            return (
              <div key={group.sort} className="px-4 py-3">
                <div className="mb-2 flex items-center justify-between gap-2 text-[11px] font-medium text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="tabular-nums text-foreground">阶段 {group.sort}</span>
                    {group.nodes.length > 1 && (
                      <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] leading-none tabular-nums text-muted-foreground">
                        {group.nodes.length} 槽并行
                      </span>
                    )}
                  </span>
                  <span className="tabular-nums">
                    {stageCompleted}/{group.nodes.length}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {group.nodes.map((node) => {
                    const instance = node.taskInstanceId
                      ? instances.find((item) => item.id === node.taskInstanceId)
                      : instances.find(
                          (item) =>
                            item.sort === node.sort && item.parallelSort === node.parallelSort,
                        );
                    const statusKey: TaskInstanceStatus | "LOCKED" =
                      node.taskStatus === undefined
                        ? (instance?.status ?? "LOCKED")
                        : (node.taskStatus ?? "LOCKED");
                    const statusMeta = OVERVIEW_STATUS_META[statusKey];
                    const label = formatSlotLabel(slotPosition(node, nodes));
                    const isMine = Boolean(
                      instance?.assigneeId && instance.assigneeId === currentUserId,
                    );
                    const assigneeText = instance?.assigneeNickname
                      ? `${instance.assigneeNickname}${isMine ? "（我）" : ""}`
                      : statusKey === "PENDING"
                        ? "等待成员接取"
                        : "暂无执行人";

                    return (
                      <button
                        key={node.id}
                        type="button"
                        aria-label={`${label}，${statusMeta.label}，${assigneeText}`}
                        className="group flex w-full items-center gap-2.5 rounded-xl border border-border/60 bg-background/60 px-2.5 py-2 text-left transition-colors duration-150 hover:border-foreground/20 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                        onClick={() => onSelectNode(node.id)}
                      >
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted/70 text-foreground">
                          <WorkflowTaskIcon
                            taskName={node.name}
                            iconName={node.baseTaskIcon}
                            className="size-3.5"
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            title={label}
                            className="block truncate text-sm font-medium text-foreground"
                          >
                            {label}
                          </span>
                          <span
                            title={assigneeText}
                            className="mt-0.5 block truncate text-xs text-muted-foreground"
                          >
                            {assigneeText}
                          </span>
                        </span>
                        <span
                          className={cn(
                            "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium leading-4",
                            statusMeta.pillClassName,
                          )}
                        >
                          {statusMeta.label}
                        </span>
                        <ChevronRight className="size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:text-foreground motion-safe:group-hover:translate-x-0.5" />
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

interface WorkflowInstanceProps {
  itemId: string;
  projectId?: string;
  projectTitle?: string;
  /** 企划详情的 canManage：创建者，或本组织启用中的组织所有者、组织管理员。 */
  canManage: boolean;
  taskInstanceId?: string;
}

function getSortedInstances(instances: ItemTaskInstanceVO[]): ItemTaskInstanceVO[] {
  return [...instances].sort((prev, next) => {
    if (prev.sort !== next.sort) return prev.sort - next.sort;
    return prev.parallelSort - next.parallelSort;
  });
}

function findNodeByInstance(
  instance: ItemTaskInstanceVO,
  nodes: ItemTaskNodeVO[],
): ItemTaskNodeVO | undefined {
  return nodes.find(
    (node) =>
      node.taskInstanceId === instance.id ||
      (node.sort === instance.sort && node.parallelSort === instance.parallelSort),
  );
}

function isNodeUnlocked(node: ItemTaskNodeVO, nodes: ItemTaskNodeVO[]): boolean {
  return nodes
    .filter((candidate) => candidate.sort < node.sort)
    .every((candidate) => candidate.taskStatus === "COMPLETED");
}

export default function WorkflowInstance(props: WorkflowInstanceProps) {
  return <ItemWorkflowInstance key={props.itemId} {...props} />;
}

function ItemWorkflowInstance({
  itemId,
  projectId,
  projectTitle,
  canManage,
  taskInstanceId,
}: WorkflowInstanceProps) {
  const confirm = useConfirm();
  const navigate = useNavigate();
  const location = useLocation();
  const currentUserId = getUserId();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const isCurrentLifecycle = (): boolean => mounted.current;
  const actionLock = useRef(false);
  const detailPanelRef = useRef<HTMLDivElement>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const handledEntry = useRef<string | null>(null);
  const [entryError, setEntryError] = useState("");
  const flowQuery = useApiQuery(itemFlowQuery(itemId));
  const instancesQuery = useApiQuery(itemInstancesQuery(itemId));
  const taskFlow = flowQuery.data;
  const instances = instancesQuery.data ?? [];
  const actionMutation = useApiMutation({
    mutationFn: async ({
      action,
    }: {
      instanceId: string;
      action: () => Promise<void | TaskClaimResultVO>;
    }): Promise<void | TaskClaimResultVO> => {
      try {
        return await action();
      } catch (error) {
        if (!mounted.current) throw new DOMException("操作项目已切换", "AbortError");
        throw error;
      }
    },
    invalidate: [
      ["flow"],
      ["instances"],
      ["taskDetail"],
      ["taskVersions"],
      ["myTasks"],
      ["items"],
      ["projects"],
      ["workshop"],
      ["plaza"],
    ],
  });
  const completeMutation = useApiMutation({
    mutationFn: async (): Promise<void> => {
      if (!projectId) throw new Error("项目不存在");
      return completeItem(projectId, itemId);
    },
    invalidate: [["flow"], ["items"]],
  });
  const [submitTarget, setSubmitTarget] = useState<{
    instance: ItemTaskInstanceVO;
    node: ItemTaskNodeVO;
  } | null>(null);
  const [draftTarget, setDraftTarget] = useState<{
    instance: ItemTaskInstanceVO;
    node: ItemTaskNodeVO;
  } | null>(null);
  const [assignTarget, setAssignTarget] = useState<{
    instance: ItemTaskInstanceVO;
    title: string;
  } | null>(null);
  const [proxyTarget, setProxyTarget] = useState<{
    instance: ItemTaskInstanceVO;
    node: ItemTaskNodeVO;
  } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<ItemTaskInstanceVO | null>(null);
  const [rejectComment, setRejectComment] = useState("");
  const [rosterCopied, setRosterCopied] = useState(false);
  const rosterCopiedTimer = useRef<number | null>(null);
  const [renamingTitle, setRenamingTitle] = useState(false);
  const renameTriggerRef = useRef<HTMLButtonElement>(null);
  const [ownerTarget, setOwnerTarget] = useState<{
    instance: ItemTaskInstanceVO;
    title: string;
  } | null>(null);

  useEffect(
    () => () => {
      if (rosterCopiedTimer.current !== null) window.clearTimeout(rosterCopiedTimer.current);
    },
    [],
  );
  const sortedInstances = useMemo(() => getSortedInstances(instances), [instances]);
  const participantRoster = useMemo(
    () => (taskFlow ? buildParticipantRoster(instances) : ""),
    [instances, taskFlow],
  );
  const selectedNode = taskFlow?.nodes.find((node) => node.id === selectedNodeId);
  const selectedInstance = selectedNode
    ? sortedInstances.find((instance) =>
        selectedNode.taskInstanceId
          ? instance.id === selectedNode.taskInstanceId
          : instance.sort === selectedNode.sort &&
            instance.parallelSort === selectedNode.parallelSort,
      )
    : undefined;

  useEffect(() => {
    if (!taskInstanceId || !taskFlow || !instancesQuery.data) return;
    if (handledEntry.current === taskInstanceId) return;
    handledEntry.current = taskInstanceId;
    setSubmitTarget(null);
    setDraftTarget(null);
    const node = taskFlow.nodes.find((candidate) => candidate.taskInstanceId === taskInstanceId);
    const instance = instancesQuery.data.find((candidate) => candidate.id === taskInstanceId);
    if (!node || !instance) {
      setSelectedNodeId(null);
      setEntryError("指定任务不存在或已不可访问，请返回工坊查看最新待办。");
      return;
    }
    setSelectedNodeId(node.id);
    setEntryError("");
  }, [taskInstanceId, taskFlow, instancesQuery.data]);

  const selectNode = useCallback((nodeId: string) => {
    setSelectedNodeId(nodeId);
    setEntryError("");
    if (window.matchMedia?.("(max-width: 1279px)").matches) {
      requestAnimationFrame(() => {
        detailPanelRef.current?.scrollIntoView?.({
          behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
            ? "instant"
            : "smooth",
          block: "start",
        });
      });
    }
  }, []);

  async function runInstanceAction(
    instanceId: string,
    action: () => Promise<void | TaskClaimResultVO>,
    successMessage: string,
  ): Promise<boolean> {
    if (!isCurrentLifecycle() || actionLock.current) return false;
    actionLock.current = true;
    try {
      const result = await actionMutation.mutateAsync({ instanceId, action });
      if (!isCurrentLifecycle()) return false;
      $tip(
        result && result.autoJoinedProject === true
          ? `${successMessage}，已自动加入该企划`
          : successMessage,
        "success",
      );
      return isCurrentLifecycle();
    } catch {
      return false;
    } finally {
      actionLock.current = false;
    }
  }

  async function completeCurrentItem(): Promise<void> {
    if (!projectId || !isCurrentLifecycle() || taskFlow?.status === "COMPLETED") return;
    try {
      await completeMutation.mutateAsync();
      trackEvent("project_item_complete", {
        stage_count_bucket: summarizeWorkflowStages(taskFlow?.nodes ?? []).stage_count_bucket,
      });
      if (!isCurrentLifecycle()) return;
      $tip("项目已完成", "success");
    } catch {
      // MutationCache reports the failure.
    }
  }

  const submitSource: "workshop" | "item_flow" =
    Boolean(taskInstanceId) ||
    Boolean((location.state as { workshopReturnTo?: string } | null)?.workshopReturnTo)
      ? "workshop"
      : "item_flow";

  async function handleClaim(instanceId: string): Promise<void> {
    const nodes = taskFlow?.nodes ?? [];
    const instance = instances.find((candidate) => candidate.id === instanceId);
    const targetNode = instance
      ? findNodeByInstance(instance, nodes)
      : nodes.find((node) => node.taskInstanceId === instanceId);
    const stageUnlocked = targetNode ? isNodeUnlocked(targetNode, nodes) : false;
    const succeeded = await runInstanceAction(
      instanceId,
      () => claimTask(instanceId),
      "任务已接取",
    );
    if (succeeded) {
      trackEvent("task_claim", { source: "item_flow", stage_unlocked: stageUnlocked });
    }
  }

  function hasNextStage(node: ItemTaskNodeVO, nodes: ItemTaskNodeVO[]): boolean {
    return nodes.some((candidate) => candidate.sort > node.sort);
  }

  function hasPreviousStage(node: ItemTaskNodeVO, nodes: ItemTaskNodeVO[]): boolean {
    return nodes.some((candidate) => candidate.sort < node.sort);
  }

  function openSubmit(instance: ItemTaskInstanceVO, node?: ItemTaskNodeVO): void {
    const nodes = taskFlow?.nodes ?? [];
    const targetNode = node ?? findNodeByInstance(instance, nodes);
    if (!targetNode) {
      $tip("任务提交表单尚未加载，请重新加载任务流", "error");
      return;
    }
    if (!isNodeUnlocked(targetNode, nodes)) {
      $tip("请先完成前置阶段", "error");
      return;
    }
    if (
      targetNode.submitFields.length === 0 &&
      !hasNextStage(targetNode, nodes) &&
      !hasPreviousStage(targetNode, nodes)
    ) {
      void runInstanceAction(
        instance.id,
        () => submitTask(instance.id, { values: {} }),
        "任务已提交",
      ).then((succeeded) => {
        if (succeeded) {
          trackEvent("task_submit", {
            source: submitSource,
            from_draft: false,
            has_file: false,
            has_handover_note: false,
          });
        }
      });
      return;
    }
    setSubmitTarget({
      instance,
      node: targetNode,
    });
  }

  function openDraft(instance: ItemTaskInstanceVO, node?: ItemTaskNodeVO): void {
    const targetNode = node ?? findNodeByInstance(instance, taskFlow?.nodes ?? []);
    if (!targetNode || targetNode.submitFields.length === 0) return;
    if (!isNodeUnlocked(targetNode, taskFlow?.nodes ?? [])) {
      $tip("请先完成前置阶段", "error");
      return;
    }
    setDraftTarget({ instance, node: targetNode });
  }

  async function handleSaveDraft(submission: TaskSubmitDTO): Promise<boolean> {
    if (!draftTarget) return false;
    const succeeded = await runInstanceAction(
      draftTarget.instance.id,
      () => saveTaskDraft(draftTarget.instance.id, submission).then(() => undefined),
      "已暂存",
    );
    if (succeeded) {
      trackEvent("task_draft_save", {
        has_file: hasSubmittedFileValue(submission.values),
        has_handover_note: Boolean(submission.handoverNote?.trim()),
      });
      setDraftTarget(null);
    }
    return succeeded;
  }

  async function handlePublishDraft(submission: TaskSubmitDTO): Promise<boolean> {
    if (!draftTarget) return false;
    const saved = await runInstanceAction(
      draftTarget.instance.id,
      () => saveTaskDraft(draftTarget.instance.id, submission).then(() => undefined),
      "已暂存",
    );
    if (!saved) return false;
    const succeeded = await runInstanceAction(
      draftTarget.instance.id,
      () => submitTaskDraft(draftTarget.instance.id),
      "任务已提交",
    );
    if (succeeded) {
      trackEvent("task_submit", {
        source: submitSource,
        from_draft: true,
        has_file: hasSubmittedFileValue(submission.values),
        has_handover_note: Boolean(submission.handoverNote?.trim()),
      });
      setDraftTarget(null);
    }
    return succeeded;
  }

  async function handleSubmit(submission: TaskSubmitDTO): Promise<boolean> {
    if (!submitTarget) return false;

    const succeeded = await runInstanceAction(
      submitTarget.instance.id,
      () => submitTask(submitTarget.instance.id, submission),
      "任务已提交",
    );
    if (succeeded) {
      trackEvent("task_submit", {
        source: submitSource,
        from_draft: false,
        has_file: hasSubmittedFileValue(submission.values),
        has_handover_note: Boolean(submission.handoverNote?.trim()),
      });
      setSubmitTarget(null);
    }
    return succeeded;
  }

  function openProxySubmit(instance: ItemTaskInstanceVO): void {
    const targetNode = findNodeByInstance(instance, taskFlow?.nodes ?? []);
    if (!targetNode || !canProxySubmit(instance, taskFlow?.nodes ?? [], canManage)) {
      $tip("任务状态已变更或无操作权限，请刷新后重新操作", "error");
      return;
    }
    setProxyTarget({ instance, node: targetNode });
  }

  async function handleProxySubmit(submission: TaskProxySubmitDTO): Promise<boolean> {
    if (!proxyTarget) return false;
    const current = instances.find((candidate) => candidate.id === proxyTarget.instance.id);
    if (
      !current ||
      current.revision !== proxyTarget.instance.revision ||
      !canProxySubmit(current, taskFlow?.nodes ?? [], canManage)
    ) {
      $tip("任务状态已变更或无操作权限，请刷新后重新操作", "error");
      return false;
    }
    const succeeded = await runInstanceAction(
      proxyTarget.instance.id,
      () => proxySubmitTask(proxyTarget.instance.id, submission),
      "已代提交",
    );
    if (succeeded) {
      trackEvent("task_manage_action", { action: "proxy_submit" });
      setProxyTarget(null);
    }
    return succeeded;
  }

  async function handleReject(): Promise<void> {
    const current = instances.find((candidate) => candidate.id === rejectTarget?.id);
    const nodes = taskFlow?.nodes ?? [];
    if (
      !rejectTarget ||
      !current ||
      current.revision !== rejectTarget.revision ||
      !rejectComment.trim() ||
      rejectComment.trim().length > 500 ||
      !canReject(current, nodes, instances, currentUserId, canManage)
    )
      return;

    const isNextAssignee = canReject(current, nodes, instances, currentUserId, false);
    const succeeded = await runInstanceAction(
      rejectTarget.id,
      () =>
        rejectTask(rejectTarget.id, {
          expectedRevision: rejectTarget.revision,
          reviewComment: rejectComment.trim(),
        }),
      "任务已打回",
    );
    if (succeeded) {
      trackEvent("task_reject", { actor: isNextAssignee ? "next_assignee" : "manager" });
      setRejectTarget(null);
      setRejectComment("");
    }
  }

  async function handleOwnerCancel(): Promise<boolean> {
    if (!ownerTarget) return false;
    const { instance } = ownerTarget;
    const current = instances.find((candidate) => candidate.id === instance.id);
    if (
      !current ||
      current.revision !== instance.revision ||
      !canOwnerCancel(current, instances, canManage)
    ) {
      $tip("任务状态已变更或无操作权限，请刷新后重新操作", "error");
      return false;
    }
    const succeeded = await runInstanceAction(
      instance.id,
      () => abandonTask(instance.id, { expectedRevision: instance.revision }),
      "已取消接取",
    );
    if (succeeded) {
      trackEvent("task_manage_action", { action: "owner_cancel" });
    }
    return succeeded;
  }

  async function handleAssign(assigneeId: string): Promise<boolean> {
    if (!assignTarget) return false;
    const { instance } = assignTarget;
    const current = instances.find((candidate) => candidate.id === instance.id);
    if (!current || current.revision !== instance.revision || !canAssign(current, canManage)) {
      $tip("任务状态已变更或无操作权限，请刷新后重新操作", "error");
      return false;
    }
    const succeeded = await runInstanceAction(
      instance.id,
      () => assignTask(instance.id, { assigneeId, expectedRevision: instance.revision }),
      "任务已分配",
    );
    if (succeeded) {
      trackEvent("task_manage_action", { action: "assign" });
    }
    return succeeded;
  }

  async function handleAbandon(instanceId: string): Promise<void> {
    const instance = instances.find((candidate) => candidate.id === instanceId);
    if (!instance) return;
    const nodes = taskFlow?.nodes ?? [];
    const targetNode = findNodeByInstance(instance, nodes);
    const stageUnlocked = targetNode ? isNodeUnlocked(targetNode, nodes) : false;
    const confirmed = await confirm({
      title: "放弃任务？",
      description: "放弃后任务会回到待接取状态，其他成员可以重新接取。",
      confirmText: "放弃",
    });
    if (!confirmed) return;
    const succeeded = await runInstanceAction(
      instanceId,
      () => abandonTask(instanceId, { expectedRevision: instance.revision }),
      "已放弃任务",
    );
    if (succeeded) {
      trackEvent("task_abandon", { stage_unlocked: stageUnlocked });
    }
  }

  async function handleReset(instanceId: string): Promise<void> {
    const instance = instances.find((candidate) => candidate.id === instanceId);
    if (!instance || !canReset(instance, currentUserId)) return;
    const confirmed = await confirm({
      title: "重置提交？",
      description: "重置后任务会回到待提交状态，需要重新提交。",
      confirmText: "重置",
    });
    if (!confirmed) return;
    const succeeded = await runInstanceAction(
      instanceId,
      () => resetTask(instanceId),
      "任务已重置",
    );
    if (succeeded) {
      trackEvent("task_manage_action", { action: "reset" });
    }
  }

  async function handleCopyParticipantRoster(): Promise<void> {
    if (!participantRoster || !taskFlow) return;
    try {
      await navigator.clipboard.writeText(participantRoster);
      trackEvent("participant_roster_copy", {
        stage_count_bucket: summarizeWorkflowStages(taskFlow.nodes).stage_count_bucket,
      });
      setRosterCopied(true);
      if (rosterCopiedTimer.current !== null) window.clearTimeout(rosterCopiedTimer.current);
      rosterCopiedTimer.current = window.setTimeout(() => setRosterCopied(false), 1600);
      $tip(`${taskFlow.itemTitle} · 参与名单已复制`, "success");
    } catch {
      $tip("复制失败，请手动复制", "error");
    }
  }

  const mutatingInstanceId = actionMutation.isPending
    ? (actionMutation.variables?.instanceId ?? null)
    : null;

  if (flowQuery.isLoading || instancesQuery.isLoading) {
    return <div className="py-8 text-center text-sm text-muted-foreground">正在加载任务流...</div>;
  }

  if (!taskFlow || (!instancesQuery.data && instancesQuery.isError)) {
    return (
      <div className="flex flex-col items-center gap-3 py-8 text-center text-sm text-muted-foreground">
        <span>
          {flowQuery.isError || instancesQuery.isError ? "任务流加载失败" : "任务流不存在"}
        </span>
        {(flowQuery.isError || instancesQuery.isError) && (
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={() => void Promise.all([flowQuery.refetch(), instancesQuery.refetch()])}
          >
            重新加载
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 @min-[62rem]:grid-cols-[minmax(0,1fr)_22rem] @min-[76rem]:grid-cols-[minmax(0,1fr)_24rem] @min-[88rem]:grid-cols-[minmax(0,1fr)_26rem]">
      <header className="flex min-w-0 flex-wrap items-start justify-between gap-4 @min-[62rem]:col-span-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {projectId && canManage && renamingTitle ? (
              <ItemTitleInlineForm
                projectId={projectId}
                itemId={itemId}
                initialTitle={taskFlow.itemTitle}
                size="heading"
                onCancel={() => {
                  setRenamingTitle(false);
                  requestAnimationFrame(() => renameTriggerRef.current?.focus());
                }}
                onSaved={() => {
                  setRenamingTitle(false);
                  requestAnimationFrame(() => renameTriggerRef.current?.focus());
                }}
              />
            ) : (
              <>
                <h1 className="min-w-0 wrap-anywhere text-xl font-semibold tracking-tight text-foreground">
                  {taskFlow.itemTitle}
                </h1>
                {projectId && canManage && (
                  <Button
                    ref={renameTriggerRef}
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`修改项目标题：${taskFlow.itemTitle}`}
                    title="修改项目标题"
                    className="shrink-0 rounded-full text-muted-foreground hover:text-foreground"
                    onClick={() => setRenamingTitle(true)}
                  >
                    <Pencil className="size-3.5" aria-hidden="true" />
                  </Button>
                )}
              </>
            )}
            {taskFlow.status === "COMPLETED" && (
              <span className="inline-flex shrink-0 items-center rounded-full bg-status-success-soft px-2.5 py-0.5 text-xs font-medium text-status-success">
                已完成
              </span>
            )}
          </div>
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted-foreground">
            <span className="min-w-0 wrap-anywhere">流程模板：{taskFlow.name}</span>
            {taskFlow.description && (
              <>
                <span aria-hidden="true">·</span>
                <span className="min-w-0 max-w-full truncate" title={taskFlow.description}>
                  {taskFlow.description}
                </span>
              </>
            )}
          </div>
        </div>
        <div className="ml-auto flex shrink-0 flex-wrap items-center gap-2">
          {projectId && canManage && taskFlow.status !== "COMPLETED" && (
            <Button
              size="sm"
              className="h-8 rounded-full px-3.5"
              disabled={completeMutation.isPending}
              onClick={() => void completeCurrentItem()}
            >
              完成
            </Button>
          )}
          {projectId && canManage && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-full px-3.5"
              onClick={() =>
                void navigate(`/dashboard/planning/${projectId}/items/${itemId}/workflow`, {
                  state: location.state,
                })
              }
            >
              编辑工作流
            </Button>
          )}
          {projectId && canManage && (
            <ItemDeletionRequestButton
              projectId={projectId}
              itemId={itemId}
              itemTitle={taskFlow.itemTitle}
              hasSubmissionRecord={taskFlow.hasSubmissionRecord}
            />
          )}
          <Button
            variant="outline"
            size="sm"
            className="h-8 shrink-0 rounded-full px-3.5"
            disabled={!participantRoster}
            title={participantRoster ? "复制参与名单" : "暂无参与人"}
            onClick={() => void handleCopyParticipantRoster()}
          >
            {rosterCopied ? (
              <Check data-icon="inline-start" className="text-status-success" />
            ) : (
              <Copy data-icon="inline-start" />
            )}
            复制参与名单
          </Button>
        </div>
      </header>

      {entryError && (
        <p
          role="alert"
          className="rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none @min-[62rem]:col-span-2"
        >
          {entryError}
        </p>
      )}

      <div className="min-w-0 @min-[62rem]:row-span-2">
        <TaskFlowViewer
          selectedNodeId={selectedNodeId}
          initialNodeId={taskFlow.nodes.find((node) => node.taskInstanceId === taskInstanceId)?.id}
          onSelectNode={selectNode}
          nodes={taskFlow.nodes}
          instances={sortedInstances}
          currentUserId={currentUserId}
          mutatingInstanceId={mutatingInstanceId}
          onClaim={(instanceId) => void handleClaim(instanceId)}
          onSubmit={(instance, node) => openSubmit(instance, node)}
          onSaveDraft={(instance, node) => openDraft(instance, node)}
        />
      </div>

      <div ref={detailPanelRef} className="min-w-0 @min-[62rem]:sticky @min-[62rem]:top-4">
        {selectedNode ? (
          <div>
            <TaskDetailPanel
              key={`${itemId}:${selectedNode.id}`}
              title={formatTaskTitle(
                taskFlow.itemTitle,
                slotPosition(selectedNode, taskFlow.nodes),
              )}
              node={selectedNode}
              instance={selectedInstance}
              actions={
                selectedInstance && selectedNode.taskStatus !== null
                  ? {
                      currentUserId,
                      mutating: mutatingInstanceId === selectedInstance.id,
                      canSubmit: isNodeUnlocked(selectedNode, taskFlow.nodes),
                      canReset: canReset(selectedInstance, currentUserId),
                      canReject: canReject(
                        selectedInstance,
                        taskFlow.nodes,
                        instances,
                        currentUserId,
                        canManage,
                      ),
                      canOwnerCancel: canOwnerCancel(selectedInstance, instances, canManage),
                      canAssign: canAssign(selectedInstance, canManage),
                      canProxySubmit: canProxySubmit(selectedInstance, taskFlow.nodes, canManage),
                      onOwnerCancel: () =>
                        setOwnerTarget({
                          instance: selectedInstance,
                          title: formatTaskTitle(
                            taskFlow.itemTitle,
                            slotPosition(selectedNode, taskFlow.nodes),
                          ),
                        }),
                      onClaim: () => void handleClaim(selectedInstance.id),
                      onAssign: () =>
                        setAssignTarget({
                          instance: selectedInstance,
                          title: formatTaskTitle(
                            taskFlow.itemTitle,
                            slotPosition(selectedNode, taskFlow.nodes),
                          ),
                        }),
                      onSubmit: () => openSubmit(selectedInstance),
                      onSaveDraft: () => openDraft(selectedInstance),
                      hasExtraFields: selectedNode.submitFields.length > 0,
                      onProxySubmit: () => openProxySubmit(selectedInstance),
                      onAbandon: () => void handleAbandon(selectedInstance.id),
                      onReject: () => setRejectTarget(selectedInstance),
                      onReset: () => void handleReset(selectedInstance.id),
                    }
                  : undefined
              }
            />
          </div>
        ) : (
          <TaskSlotOverviewPanel
            nodes={taskFlow.nodes}
            instances={sortedInstances}
            currentUserId={currentUserId}
            onSelectNode={selectNode}
          />
        )}
      </div>

      {draftTarget && (
        <TaskSubmitPanel
          key={`draft:${draftTarget.instance.id}`}
          open
          taskInstanceId={draftTarget.instance.id}
          taskName={formatTaskTitle(
            taskFlow.itemTitle,
            slotPosition(draftTarget.node, taskFlow.nodes),
            projectTitle,
          )}
          context={{
            projectTitle,
            itemTitle: taskFlow.itemTitle,
            taskLabel: formatSlotLabel(slotPosition(draftTarget.node, taskFlow.nodes)),
            taskBaseName: draftTarget.node.name,
            taskIcon: draftTarget.node.baseTaskIcon,
          }}
          submitFields={draftTarget.node.submitFields}
          showHandoverNoteInput={hasNextStage(draftTarget.node, taskFlow.nodes)}
          loadHandoverNotes={hasPreviousStage(draftTarget.node, taskFlow.nodes)}
          title="暂存任务"
          confirmLabel="暂存"
          skipRequired
          restoreDraft
          onSecondary={handlePublishDraft}
          secondaryLabel="提交这份暂存"
          onOpenChange={(open) => {
            if (!open) setDraftTarget(null);
          }}
          submitting={
            actionMutation.isPending &&
            actionMutation.variables?.instanceId === draftTarget.instance.id
          }
          onSubmit={handleSaveDraft}
        />
      )}

      {submitTarget && (
        <TaskSubmitPanel
          key={submitTarget.instance.id}
          open
          taskInstanceId={submitTarget.instance.id}
          taskName={formatTaskTitle(
            taskFlow.itemTitle,
            slotPosition(submitTarget.node, taskFlow.nodes),
            projectTitle,
          )}
          context={{
            projectTitle,
            itemTitle: taskFlow.itemTitle,
            taskLabel: formatSlotLabel(slotPosition(submitTarget.node, taskFlow.nodes)),
            taskBaseName: submitTarget.node.name,
            taskIcon: submitTarget.node.baseTaskIcon,
          }}
          submitFields={submitTarget.node.submitFields}
          showHandoverNoteInput={hasNextStage(submitTarget.node, taskFlow.nodes)}
          loadHandoverNotes={hasPreviousStage(submitTarget.node, taskFlow.nodes)}
          onOpenChange={(open) => {
            if (!open) {
              setSubmitTarget(null);
            }
          }}
          submitting={
            actionMutation.isPending &&
            actionMutation.variables?.instanceId === submitTarget.instance.id
          }
          onSubmit={handleSubmit}
        />
      )}

      {proxyTarget && (
        <ProxySubmitDialog
          key={`${itemId}:${proxyTarget.instance.id}:${proxyTarget.instance.revision}`}
          projectId={projectId}
          taskInstanceId={proxyTarget.instance.id}
          taskName={formatTaskTitle(
            taskFlow.itemTitle,
            slotPosition(proxyTarget.node, taskFlow.nodes),
            projectTitle,
          )}
          context={{
            projectTitle,
            itemTitle: taskFlow.itemTitle,
            taskLabel: formatSlotLabel(slotPosition(proxyTarget.node, taskFlow.nodes)),
            taskBaseName: proxyTarget.node.name,
            taskIcon: proxyTarget.node.baseTaskIcon,
          }}
          expectedRevision={proxyTarget.instance.revision}
          submitFields={proxyTarget.node.submitFields}
          showHandoverNoteInput={hasNextStage(proxyTarget.node, taskFlow.nodes)}
          loadHandoverNotes={hasPreviousStage(proxyTarget.node, taskFlow.nodes)}
          submitting={
            actionMutation.isPending &&
            actionMutation.variables?.instanceId === proxyTarget.instance.id
          }
          onClose={() => setProxyTarget(null)}
          onSubmit={handleProxySubmit}
        />
      )}

      {ownerTarget && (
        <OwnerTaskActionDialog
          key={`${itemId}:${ownerTarget.instance.id}:${ownerTarget.instance.revision}`}
          instance={ownerTarget.instance}
          taskTitle={ownerTarget.title}
          onClose={() => setOwnerTarget(null)}
          onConfirm={handleOwnerCancel}
        />
      )}

      {assignTarget && (
        <AssignTaskDialog
          key={`${itemId}:${assignTarget.instance.id}:${assignTarget.instance.revision}`}
          projectId={projectId}
          taskTitle={assignTarget.title}
          onClose={() => setAssignTarget(null)}
          onConfirm={handleAssign}
        />
      )}

      <Dialog open={Boolean(rejectTarget)} onOpenChange={(open) => !open && setRejectTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="wrap-anywhere">
              打回任务{rejectTarget ? `：${rejectTarget.name}` : ""}
            </DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Textarea
              value={rejectComment}
              aria-label="打回意见"
              maxLength={500}
              className={cn(DOC_TEXTAREA_CLASS, "min-h-28")}
              onChange={(event) => setRejectComment(event.target.value)}
            />
            <span className="text-right text-xs tabular-nums text-muted-foreground">
              {rejectComment.length} / 500
            </span>
          </div>
          <DialogFooter>
            <Button variant="ghost" className="rounded-full" onClick={() => setRejectTarget(null)}>
              取消
            </Button>
            <Button
              variant="destructive"
              className="rounded-full"
              disabled={
                !rejectComment.trim() ||
                rejectComment.trim().length > 500 ||
                actionMutation.isPending
              }
              onClick={() => void handleReject()}
            >
              打回
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
