import { Fragment, useMemo, useRef, useState, type ReactElement } from "react";
import { AlertTriangle, ChevronDown, ChevronRight, Layers, Loader2, Workflow } from "lucide-react";
import { useLocation, useNavigate, useParams } from "react-router";

import { listMemberOptions } from "@/api/member";
import { createProjectItem } from "@/api/projectItem";
import { DocTitleField } from "@/components/DocForm";
import WorkflowEditor, { type WorkflowEditorNode } from "@/components/WorkflowEditor";
import WorkflowTaskIcon from "@/components/WorkflowTaskIcon";
import MemberOptionField from "@/components/WorkflowInstance/MemberOptionField";
import { $tip } from "@/components/tip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { useApiMutation, useApiQuery } from "@/hooks/queries/useApiQuery";
import { useConfirm } from "@/hooks/useConfirm";
import { summarizeWorkflowStages, trackEvent } from "@/lib/analytics";
import { getProjectItemsReturnTo } from "@/lib/listReturnTo";
import {
  buildCreateItemNodes,
  buildPresetAssignees,
  createItemDraftSignature,
  toCreateItemNodes,
  validateCreateItemNodes,
} from "@/lib/createItemWorkflow";
import { formatSlotLabel, slotPosition, type SlotNode } from "@/lib/slotLabel";
import {
  DOC_FIELD_LABEL_CLASS,
  DOC_SELECT_TRIGGER_CLASS,
  DOC_TITLE_INPUT_CLASS,
} from "@/lib/formStyles";
import { cn } from "@/lib/utils";
import {
  projectDetailQuery,
  projectWorkflowPresetQuery,
  taskTemplateOptionsQuery,
} from "@/queries/planning";
import { baseTaskOptionsQuery } from "@/queries/workshop";

import type { MemberOption } from "@/types/member";
import type { ProjectWorkflowPresetVO } from "@/types/planning";
import type { ProjectItemCreateDTO, TaskTemplateOptionVO } from "@/types/projectItem";
import type { TaskFormField } from "@/types/task";
import type { BaseTaskVO } from "@/types/workflowTemplate";

interface PreviewStageSlot {
  id: string;
  taskName: string;
  slotLabel: string;
  iconName?: string;
  disabled: boolean;
  assigneeName?: string;
  description?: string;
  submitFields: TaskFormField[];
}

interface PreviewStage {
  sort: number;
  slots: PreviewStageSlot[];
}

function buildPreviewStages(
  nodes: WorkflowEditorNode[],
  baseTasks: BaseTaskVO[],
  assigneeNames?: Record<string, string | undefined>,
): PreviewStage[] {
  if (nodes.length === 0) return [];
  const sorted = [...nodes].sort(
    (prev, next) => prev.sort - next.sort || prev.parallelSort - next.parallelSort,
  );
  const baseTaskMap = new Map(baseTasks.map((task) => [String(task.id), task]));
  const slotNodes: SlotNode[] = sorted.map((node) => {
    const baseTask = baseTaskMap.get(String(node.baseTaskId));
    return {
      id: node.localId,
      name: node.customName.trim() || baseTask?.name || `任务 #${node.baseTaskId}`,
      sort: node.sort,
      parallelSort: node.parallelSort,
    };
  });

  const stageMap = new Map<number, PreviewStageSlot[]>();
  sorted.forEach((node, index) => {
    const baseTask = baseTaskMap.get(String(node.baseTaskId));
    const slotNode = slotNodes[index]!;
    const slotLabel = formatSlotLabel(slotPosition(slotNode, slotNodes));
    const slot: PreviewStageSlot = {
      id: node.localId,
      taskName: slotNode.name,
      slotLabel,
      iconName: baseTask?.icon,
      disabled: Boolean(node.allowDisabled || baseTask?.status === "DISABLED"),
      assigneeName: assigneeNames?.[node.localId],
      description: baseTask?.description?.trim() || undefined,
      submitFields: baseTask?.submitFields ?? [],
    };
    const existing = stageMap.get(node.sort);
    if (existing) existing.push(slot);
    else stageMap.set(node.sort, [slot]);
  });

  return Array.from(stageMap.entries())
    .sort((prev, next) => prev[0] - next[0])
    .map(([sort, slots]) => ({ sort, slots }));
}

function formatSubmitFieldsSummary(fields: TaskFormField[]): string {
  if (fields.length === 0) return "";
  const previewNames = fields
    .slice(0, 3)
    .map((field) => field.label.trim() || field.key)
    .join("、");
  return fields.length > 3 ? `${previewNames} 等 ${fields.length} 项` : previewNames;
}

interface TemplateFlowDiagramProps {
  stages: PreviewStage[];
  compact?: boolean;
  maxStages?: number;
}

function TemplateFlowDiagram({
  stages,
  compact = false,
  maxStages,
}: TemplateFlowDiagramProps): ReactElement {
  if (stages.length === 0) {
    return <p className="text-xs text-muted-foreground">该模板暂未配置流程节点</p>;
  }

  const visibleStages =
    maxStages !== undefined && stages.length > maxStages ? stages.slice(0, maxStages) : stages;
  const hiddenStageCount = stages.length - visibleStages.length;

  return (
    <ol className="flex min-w-0 max-w-full flex-wrap items-center gap-y-1.5">
      {visibleStages.map((stage, stageIndex) => {
        const isParallel = stage.slots.length > 1;
        return (
          <Fragment key={stage.sort}>
            <li
              className={cn(
                "flex min-w-0 max-w-full items-center gap-1.5 overflow-hidden",
                isParallel && "flex-wrap rounded-xl border border-border/80 bg-muted/35 px-2 py-1",
              )}
            >
              {isParallel && (
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium tabular-nums text-muted-foreground">
                  <Layers aria-hidden="true" className="size-3" />
                  并行 {stage.slots.length}
                </span>
              )}
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5 overflow-hidden">
                {stage.slots.map((slot) => {
                  const fieldsSummary = formatSubmitFieldsSummary(slot.submitFields);
                  const tooltip = [
                    slot.slotLabel,
                    fieldsSummary ? `提交字段：${fieldsSummary}` : slot.description,
                  ]
                    .filter(Boolean)
                    .join(" · ");
                  return (
                    <div
                      key={slot.id}
                      title={tooltip}
                      className={cn(
                        "flex min-w-0 max-w-full items-center gap-1.5 overflow-hidden rounded-lg border bg-card px-2 py-1 text-xs font-medium text-foreground",
                        slot.disabled
                          ? "border-status-warning/40 bg-status-warning-soft/50"
                          : "border-border/80",
                      )}
                    >
                      <WorkflowTaskIcon
                        taskName={slot.taskName}
                        iconName={slot.iconName}
                        className="size-3.5 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 max-w-full truncate">{slot.slotLabel}</span>
                      {slot.disabled && (
                        <Badge
                          variant="outline"
                          className="h-4 shrink-0 rounded-full border-status-warning/40 bg-status-warning-soft px-1.5 text-[10px] font-normal text-status-warning"
                        >
                          已停用
                        </Badge>
                      )}
                      {!compact && slot.assigneeName && (
                        <Badge
                          variant="secondary"
                          title={slot.assigneeName}
                          className="h-4 max-w-28 min-w-0 shrink-0 rounded-full px-1.5 text-[10px] font-normal"
                        >
                          <span className="min-w-0 truncate">{slot.assigneeName}</span>
                        </Badge>
                      )}
                      {!compact && fieldsSummary && (
                        <span className="hidden max-w-44 truncate text-[11px] font-normal text-muted-foreground xl:inline">
                          · {fieldsSummary}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </li>
            {(stageIndex < visibleStages.length - 1 || hiddenStageCount > 0) && (
              <li aria-hidden="true" className="flex items-center px-1 text-muted-foreground/60">
                <ChevronRight className="size-3.5 shrink-0" />
              </li>
            )}
          </Fragment>
        );
      })}
      {hiddenStageCount > 0 && (
        <li className="flex shrink-0 items-center">
          <Badge
            variant="outline"
            title={`还有 ${hiddenStageCount} 个阶段`}
            className="h-6 shrink-0 rounded-lg border-border/80 bg-muted/40 px-2 text-[11px] font-normal tabular-nums text-muted-foreground"
          >
            +{hiddenStageCount}
          </Badge>
        </li>
      )}
    </ol>
  );
}

interface TemplatePickerGalleryProps {
  templates: TaskTemplateOptionVO[];
  baseTasks: BaseTaskVO[];
  onSelect: (templateId: string) => void;
}

function TemplatePickerGallery({
  templates,
  baseTasks,
  onSelect,
}: TemplatePickerGalleryProps): ReactElement {
  return (
    <div className="flex flex-1 flex-col gap-4 border-t bg-muted/20 p-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-foreground">先选择流程模板</p>
        {templates.length > 0 && (
          <span className="text-xs tabular-nums text-muted-foreground">
            共 {templates.length} 个可用模板
          </span>
        )}
      </div>
      {templates.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 py-14 text-center text-sm text-muted-foreground">
          暂无可用流程模板
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-3">
          {templates.map((template) => {
            const previewNodes = buildCreateItemNodes(template.nodes ?? [], baseTasks);
            const stages = buildPreviewStages(previewNodes, baseTasks);
            const hasDisabled = stages.some((stage) => stage.slots.some((slot) => slot.disabled));
            return (
              <button
                key={template.id}
                type="button"
                title={template.name}
                onClick={() => onSelect(template.id)}
                className="group flex min-w-0 max-w-full cursor-pointer flex-col gap-3 overflow-hidden rounded-2xl border border-border bg-card p-4 text-left shadow-[0_1px_3px_rgb(0_0_0/0.04)] transition-[border-color,box-shadow] hover:border-foreground/20 hover:shadow-[0_6px_20px_rgb(0_0_0/0.06)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:shadow-none"
              >
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <span
                    title={template.name}
                    className="min-w-0 truncate text-sm font-semibold text-foreground"
                  >
                    {template.name}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {hasDisabled && (
                      <Badge
                        variant="outline"
                        className="rounded-full border-status-warning/40 bg-status-warning-soft px-2 text-[11px] font-normal text-status-warning"
                      >
                        含停用任务
                      </Badge>
                    )}
                    <Badge
                      variant="secondary"
                      className="rounded-full px-2 text-[11px] font-normal tabular-nums"
                    >
                      {stages.length} 阶段 · {previewNodes.length} 节点
                    </Badge>
                  </div>
                </div>
                <TemplateFlowDiagram stages={stages} compact maxStages={6} />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function CreateProjectItemPage() {
  const { projectId } = useParams<{ projectId: string }>();
  if (!projectId) {
    return <div className="py-8 text-center text-sm text-muted-foreground">企划不存在</div>;
  }
  return <CreateProjectItem projectId={projectId} />;
}

interface InitialCreateItemDraft {
  initialTemplateId: string;
  nodes: WorkflowEditorNode[];
  assignees: Record<string, string>;
  snapshot: string;
}

function buildInitialCreateItemDraft(
  templates: TaskTemplateOptionVO[],
  baseTasks: BaseTaskVO[],
  preset: ProjectWorkflowPresetVO | undefined,
  enabledMemberIds: ReadonlySet<string>,
): InitialCreateItemDraft {
  const defaultTemplate =
    preset?.templateUsable && preset.defaultTaskTemplateId
      ? templates.find((item) => item.id === preset.defaultTaskTemplateId)
      : undefined;
  const nodes = defaultTemplate ? buildCreateItemNodes(defaultTemplate.nodes ?? [], baseTasks) : [];
  const assignees = defaultTemplate
    ? buildPresetAssignees(nodes, preset?.assignees ?? [], enabledMemberIds)
    : {};
  return {
    initialTemplateId: defaultTemplate?.id ?? "",
    nodes,
    assignees,
    snapshot: createItemDraftSignature(nodes, assignees),
  };
}

function CreateProjectItem({ projectId }: { projectId: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const projectQuery = useApiQuery(projectDetailQuery(projectId));
  const canManage = Boolean(
    projectQuery.data && (projectQuery.data.canManage ?? projectQuery.data.isCreator),
  );
  const templatesQuery = useApiQuery(taskTemplateOptionsQuery());
  const baseTasksQuery = useApiQuery(baseTaskOptionsQuery());
  const presetQuery = useApiQuery(projectWorkflowPresetQuery(projectId, canManage));
  const membersQuery = useApiQuery({
    key: ["memberOptions", projectId],
    queryFn: () => listMemberOptions(projectId),
    staleTime: 0,
    enabled: canManage,
  });

  function back(): void {
    void navigate(
      getProjectItemsReturnTo(location.state, projectId) ?? `/dashboard/planning/${projectId}`,
      { state: location.state },
    );
  }

  if (
    projectQuery.isLoading ||
    templatesQuery.isLoading ||
    baseTasksQuery.isLoading ||
    (canManage && (presetQuery.isLoading || membersQuery.isLoading))
  ) {
    return <div className="py-8 text-center text-sm text-muted-foreground">正在加载...</div>;
  }

  if (projectQuery.data && !canManage) {
    return (
      <div className="py-8 text-center text-sm text-muted-foreground">
        <p>无权创建项目</p>
        <Button variant="outline" className="mt-4 rounded-full" onClick={back}>
          返回企划
        </Button>
      </div>
    );
  }

  return (
    <CreateProjectItemForm
      projectId={projectId}
      templates={templatesQuery.data ?? []}
      baseTasks={baseTasksQuery.data ?? []}
      members={membersQuery.data ?? []}
      preset={presetQuery.data}
      onBack={back}
    />
  );
}

interface CreateProjectItemFormProps {
  projectId: string;
  templates: TaskTemplateOptionVO[];
  baseTasks: BaseTaskVO[];
  members: MemberOption[];
  preset: ProjectWorkflowPresetVO | undefined;
  onBack: () => void;
}

function CreateProjectItemForm({
  projectId,
  templates,
  baseTasks,
  members,
  preset,
  onBack,
}: CreateProjectItemFormProps): ReactElement {
  const confirm = useConfirm();
  const enabledMemberIds = useMemo(
    () => new Set(members.map((member) => member.userId)),
    [members],
  );
  const [initialDraft] = useState<InitialCreateItemDraft>(() =>
    buildInitialCreateItemDraft(templates, baseTasks, preset, enabledMemberIds),
  );
  const [title, setTitle] = useState("");
  const [templateId, setTemplateId] = useState(initialDraft.initialTemplateId);
  const [nodes, setNodes] = useState<WorkflowEditorNode[]>(initialDraft.nodes);
  const [assignees, setAssignees] = useState<Record<string, string>>(initialDraft.assignees);
  const [snapshot, setSnapshot] = useState(initialDraft.snapshot);
  const [previewExpanded, setPreviewExpanded] = useState(true);
  const [saveSucceeded, setSaveSucceeded] = useState(false);
  const saveLock = useRef(false);
  const createMutation = useApiMutation({
    mutationFn: (dto: ProjectItemCreateDTO) => createProjectItem(projectId, dto),
    invalidate: [["items"], ["projects"], ["workshop"], ["plaza"]],
  });
  const saving = createMutation.isPending || saveSucceeded;
  const canCreate = Boolean(title.trim() && templateId && nodes.length > 0 && !saving);
  const selectedTemplate = templates.find((item) => item.id === templateId);

  const resolvedAssigneeNames = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(assignees).map(([localId, userId]) => [
          localId,
          members.find((member) => member.userId === userId)?.nickname || "已指定",
        ]),
      ),
    [assignees, members],
  );

  const previewStages = useMemo(
    () => buildPreviewStages(nodes, baseTasks, resolvedAssigneeNames),
    [baseTasks, nodes, resolvedAssigneeNames],
  );
  const hasDisabledPreviewNode = previewStages.some((stage) =>
    stage.slots.some((slot) => slot.disabled),
  );

  function applyTemplate(nextTemplateId: string): void {
    const template = templates.find((item) => item.id === nextTemplateId);
    const nextNodes = buildCreateItemNodes(template?.nodes ?? [], baseTasks);
    const nextAssignees = buildPresetAssignees(
      nextNodes,
      preset?.assignees ?? [],
      enabledMemberIds,
    );
    setTemplateId(nextTemplateId);
    setNodes(nextNodes);
    setAssignees(nextAssignees);
    setSnapshot(createItemDraftSignature(nextNodes, nextAssignees));
  }

  async function changeTemplate(nextTemplateId: string): Promise<void> {
    if (nextTemplateId === templateId) return;
    if (createItemDraftSignature(nodes, assignees) !== snapshot) {
      const confirmed = await confirm({
        title: "更换流程模板？",
        description: "当前步骤和已指定的执行人会被替换。",
        confirmText: "更换",
      });
      if (!confirmed) return;
    }
    applyTemplate(nextTemplateId);
  }

  async function cancel(): Promise<void> {
    const dirty = Boolean(
      title.trim() ||
      templateId !== initialDraft.initialTemplateId ||
      createItemDraftSignature(nodes, assignees) !== snapshot,
    );
    if (dirty) {
      const confirmed = await confirm({
        title: "离开创建？",
        description: "已填写的内容不会保存，项目也不会被创建。",
        confirmText: "离开",
      });
      if (!confirmed) return;
    }
    onBack();
  }

  async function handleCreate(): Promise<void> {
    if (saveLock.current || !canCreate) return;
    const validation = validateCreateItemNodes(nodes, baseTasks);
    if (!validation.valid) {
      $tip(validation.errors[0] || "工作流配置不完整", "error");
      return;
    }
    saveLock.current = true;
    let succeeded = false;
    try {
      const submitNodes = toCreateItemNodes(nodes, assignees);
      await createMutation.mutateAsync({
        title: title.trim(),
        taskTemplateId: templateId,
        nodes: submitNodes,
      });
      trackEvent("project_item_create", {
        used_preset_template: Boolean(
          preset?.templateUsable &&
          preset.defaultTaskTemplateId &&
          preset.defaultTaskTemplateId === templateId,
        ),
        has_preassigned: submitNodes.some((node) => Boolean(node.assigneeId)),
        ...summarizeWorkflowStages(submitNodes),
      });
      succeeded = true;
      setSaveSucceeded(true);
      $tip("项目已创建", "success");
      onBack();
    } catch {
      /* 失败保留草稿。 */
    } finally {
      if (!succeeded) saveLock.current = false;
    }
  }

  return (
    <div className="-mx-4 -mb-4 flex min-h-[calc(100svh-6.25rem)] flex-col bg-background md:-mx-6 md:-mb-6 lg:-mx-8 lg:-mb-7">
      <div className="flex h-14 shrink-0 items-center gap-3 border-b bg-card px-5">
        <h1 className="text-base font-semibold leading-6 text-foreground">创建项目</h1>
        <div className="flex-1" />
        <Button
          type="button"
          variant="ghost"
          className="rounded-full"
          disabled={saving}
          onClick={() => void cancel()}
        >
          取消
        </Button>
        <Button
          type="button"
          disabled={!canCreate}
          className="h-9 rounded-full px-4"
          onClick={() => void handleCreate()}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          创建
        </Button>
      </div>
      <div className="grid gap-5 border-b bg-card px-5 py-4 @min-[40rem]:grid-cols-[minmax(0,1fr)_17.5rem] @min-[40rem]:items-end">
        <DocTitleField label="项目名" htmlFor="create-item-title" required>
          <Input
            id="create-item-title"
            maxLength={100}
            value={title}
            placeholder="请输入项目名"
            autoFocus
            className={DOC_TITLE_INPUT_CLASS}
            onChange={(event) => setTitle(event.target.value)}
          />
        </DocTitleField>
        <label className="flex flex-col gap-1">
          <span className={DOC_FIELD_LABEL_CLASS}>流程模板</span>
          <Select
            value={templateId}
            onValueChange={(value: string | null) => void changeTemplate(value || "")}
          >
            <SelectTrigger
              title={selectedTemplate?.name}
              className={cn(DOC_SELECT_TRIGGER_CLASS, "w-full")}
            >
              <SelectValue placeholder="选择流程模板">{selectedTemplate?.name}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {templates.map((template) => (
                <SelectItem key={template.id} value={template.id}>
                  <span className="flex w-full items-center justify-between gap-3">
                    <span className="truncate">{template.name}</span>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {template.nodes?.length ?? 0} 节点
                    </span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      </div>
      {templateId ? (
        <>
          <section
            aria-label="流程结构预览"
            className="border-b border-border/80 bg-card/70 px-5 py-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Workflow aria-hidden="true" className="size-4 text-muted-foreground" />
                <h2 className="min-w-0 wrap-anywhere text-sm font-medium text-foreground">
                  {selectedTemplate?.name ?? "流程结构预览"}
                </h2>
                <Badge
                  variant="secondary"
                  className="rounded-full px-2 py-0.5 text-[11px] font-normal tabular-nums"
                >
                  {previewStages.length} 阶段 · {nodes.length} 个任务节点
                </Badge>
                {hasDisabledPreviewNode && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-status-warning/35 bg-status-warning-soft px-2 py-0.5 text-[11px] text-status-warning">
                    <AlertTriangle aria-hidden="true" className="size-3 shrink-0" />
                    包含已停用原子任务，仍可正常创建
                  </span>
                )}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-expanded={previewExpanded}
                className="h-7 gap-1 rounded-full px-2.5 text-xs text-muted-foreground hover:text-foreground"
                onClick={() => setPreviewExpanded((expanded) => !expanded)}
              >
                {previewExpanded ? "收起预览" : "展开预览"}
                <ChevronDown
                  aria-hidden="true"
                  className={cn(
                    "size-3.5 transition-transform motion-reduce:transition-none",
                    previewExpanded && "rotate-180",
                  )}
                />
              </Button>
            </div>
            {previewExpanded && (
              <div className="mt-2">
                <TemplateFlowDiagram stages={previewStages} />
              </div>
            )}
          </section>
          <div className="flex min-h-[480px] flex-1 gap-4 overflow-x-clip bg-muted/20 p-4">
            <WorkflowEditor
              value={nodes}
              baseTasks={baseTasks}
              loadingBaseTasks={false}
              assigneeNames={resolvedAssigneeNames}
              renderAssignee={(node) => (
                <div className="flex flex-col gap-2">
                  <MemberOptionField
                    key={node.localId}
                    id={`assignee-${node.localId}`}
                    listId={`assignee-list-${node.localId}`}
                    projectId={projectId}
                    label="执行人"
                    value={assignees[node.localId] ?? ""}
                    onChange={(userId) =>
                      setAssignees((current) => ({ ...current, [node.localId]: userId }))
                    }
                  />
                  {assignees[node.localId] ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="self-start rounded-full"
                      onClick={() =>
                        setAssignees((current) => {
                          const next = { ...current };
                          delete next[node.localId];
                          return next;
                        })
                      }
                    >
                      取消指定
                    </Button>
                  ) : null}
                </div>
              )}
              onChange={setNodes}
            />
          </div>
        </>
      ) : (
        <TemplatePickerGallery
          templates={templates}
          baseTasks={baseTasks}
          onSelect={(nextId) => void changeTemplate(nextId)}
        />
      )}
    </div>
  );
}
