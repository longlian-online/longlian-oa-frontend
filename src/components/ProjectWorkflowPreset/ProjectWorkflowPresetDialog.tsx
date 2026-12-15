import { useMemo, useRef, useState, type ReactElement } from "react";
import { Plus, Trash2, Workflow } from "lucide-react";

import { updateProjectWorkflowPreset } from "@/api/planning";
import { DocFieldRow } from "@/components/DocForm";
import MemberOptionField from "@/components/WorkflowInstance/MemberOptionField";
import { DOC_SELECT_TRIGGER_CLASS } from "@/lib/formStyles";
import { trackEvent } from "@/lib/analytics";
import { cn } from "@/lib/utils";
import { $tip } from "@/components/tip";
import StableButtonLabel from "@/components/StableButtonLabel";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApiMutation, useApiQuery } from "@/hooks/queries/useApiQuery";
import { taskTemplateOptionsQuery } from "@/queries/planning";
import { baseTaskOptionsQuery } from "@/queries/workshop";

import type { ProjectWorkflowPresetUpdateDTO, ProjectWorkflowPresetVO } from "@/types/planning";

const UNSET_TEMPLATE_VALUE = "__NONE__";

interface DraftAssigneeRow {
  rowId: string;
  baseTaskId: string;
  userId: string;
}

interface ProjectWorkflowPresetDialogProps {
  projectId: string;
  preset: ProjectWorkflowPresetVO;
  onClose: () => void;
}

export default function ProjectWorkflowPresetDialog({
  projectId,
  preset,
  onClose,
}: ProjectWorkflowPresetDialogProps): ReactElement {
  const templatesQuery = useApiQuery(taskTemplateOptionsQuery());
  const baseTasksQuery = useApiQuery(baseTaskOptionsQuery());
  const nextRowSeq = useRef(preset.assignees.length + 1);
  const saveLock = useRef(false);

  const [defaultTaskTemplateId, setDefaultTaskTemplateId] = useState(
    () => preset.defaultTaskTemplateId ?? "",
  );
  const [rows, setRows] = useState<DraftAssigneeRow[]>(() =>
    preset.assignees.map((item, index) => ({
      rowId: `preset-row-${index + 1}`,
      baseTaskId: item.baseTaskId,
      userId: item.userId,
    })),
  );

  const saveMutation = useApiMutation({
    mutationFn: (dto: ProjectWorkflowPresetUpdateDTO) =>
      updateProjectWorkflowPreset(projectId, dto),
    invalidate: [["projects", "workflowPreset", projectId]],
  });

  const templates = templatesQuery.data ?? [];
  const baseTasks = baseTasksQuery.data ?? [];
  const optionsLoading = templatesQuery.isLoading || baseTasksQuery.isLoading;

  const preservedForeignTemplate = useMemo(() => {
    if (!preset.defaultTaskTemplateId || !preset.defaultTaskTemplateName) return null;
    const existsInOptions = templates.some((item) => item.id === preset.defaultTaskTemplateId);
    if (existsInOptions) return null;
    return {
      id: preset.defaultTaskTemplateId,
      name: preset.defaultTaskTemplateName,
    };
  }, [preset.defaultTaskTemplateId, preset.defaultTaskTemplateName, templates]);

  const selectedTemplate = useMemo(
    () => templates.find((item) => item.id === defaultTaskTemplateId),
    [defaultTaskTemplateId, templates],
  );

  const selectedTemplateName = useMemo(() => {
    if (!defaultTaskTemplateId) return "不指定";
    return (
      selectedTemplate?.name ??
      (preservedForeignTemplate?.id === defaultTaskTemplateId
        ? preservedForeignTemplate.name
        : undefined)
    );
  }, [defaultTaskTemplateId, preservedForeignTemplate, selectedTemplate]);

  const allEnabledBaseTasks = useMemo(
    () => baseTasks.filter((task) => task.status !== "DISABLED"),
    [baseTasks],
  );

  const selectableBaseTasks = useMemo(() => {
    if (!selectedTemplate) {
      return allEnabledBaseTasks;
    }
    const enabledTaskMap = new Map(allEnabledBaseTasks.map((task) => [String(task.id), task]));
    const orderedNodes = [...(selectedTemplate.nodes ?? [])].sort(
      (prev, next) => prev.sort - next.sort || (prev.parallelSort ?? 1) - (next.parallelSort ?? 1),
    );
    const seenIds = new Set<string>();
    const result: typeof allEnabledBaseTasks = [];
    for (const node of orderedNodes) {
      const key = String(node.baseTaskId);
      if (seenIds.has(key)) continue;
      seenIds.add(key);
      const task = enabledTaskMap.get(key);
      if (task) {
        result.push(task);
      }
    }
    return result;
  }, [allEnabledBaseTasks, selectedTemplate]);

  const selectableTaskIdSet = useMemo(
    () => new Set(selectableBaseTasks.map((task) => task.id)),
    [selectableBaseTasks],
  );

  const activeRows = useMemo(
    () =>
      optionsLoading
        ? rows
        : rows.filter((row) => !row.baseTaskId || selectableTaskIdSet.has(row.baseTaskId)),
    [optionsLoading, rows, selectableTaskIdSet],
  );

  const usedTaskIds = useMemo(
    () => new Set(activeRows.map((row) => row.baseTaskId).filter(Boolean)),
    [activeRows],
  );

  const canAddRow =
    !optionsLoading &&
    selectableBaseTasks.length > 0 &&
    activeRows.length < selectableBaseTasks.length;

  function handleClose(): void {
    if (!saveLock.current && !saveMutation.isPending) {
      onClose();
    }
  }

  function handleChangeTemplate(value: string | null): void {
    const nextId = !value || value === UNSET_TEMPLATE_VALUE ? "" : value;
    setDefaultTaskTemplateId(nextId);
    const nextTemplate = templates.find((item) => item.id === nextId);
    if (nextTemplate) {
      const allowedTaskIds = new Set(
        (nextTemplate.nodes ?? []).map((node) => String(node.baseTaskId)),
      );
      const enabledIds = new Set(allEnabledBaseTasks.map((task) => String(task.id)));
      setRows((current) =>
        current.filter(
          (row) =>
            allowedTaskIds.has(String(row.baseTaskId)) && enabledIds.has(String(row.baseTaskId)),
        ),
      );
    }
  }

  function handleAddRow(): void {
    const firstUnused = selectableBaseTasks.find((task) => !usedTaskIds.has(task.id));
    if (!firstUnused) return;
    const rowId = `preset-row-${nextRowSeq.current}`;
    nextRowSeq.current += 1;
    setRows([...activeRows, { rowId, baseTaskId: firstUnused.id, userId: "" }]);
  }

  function handleUpdateRowTask(rowId: string, baseTaskId: string): void {
    setRows(activeRows.map((row) => (row.rowId === rowId ? { ...row, baseTaskId } : row)));
  }

  function handleUpdateRowMember(rowId: string, userId: string): void {
    setRows(activeRows.map((row) => (row.rowId === rowId ? { ...row, userId } : row)));
  }

  function handleRemoveRow(rowId: string): void {
    setRows(activeRows.filter((row) => row.rowId !== rowId));
  }

  async function handleSave(): Promise<void> {
    if (saveLock.current || saveMutation.isPending) return;
    const seen = new Set<string>();
    for (const row of activeRows) {
      if (!row.baseTaskId || !row.userId) {
        $tip("请补全固定分工的任务与组员", "error");
        return;
      }
      if (seen.has(row.baseTaskId)) {
        $tip("同一原子任务不能重复配置固定组员", "error");
        return;
      }
      seen.add(row.baseTaskId);
    }

    saveLock.current = true;
    try {
      await saveMutation.mutateAsync({
        defaultTaskTemplateId: defaultTaskTemplateId || null,
        assignees: activeRows.map((row) => ({
          baseTaskId: row.baseTaskId,
          userId: row.userId,
        })),
      });
      trackEvent("planning_preset_save", {
        has_default_template: Boolean(defaultTaskTemplateId),
        has_fixed_members: activeRows.length > 0,
      });
      $tip("默认分工已保存", "success");
      onClose();
    } catch {
      /* 全局 Mutation 错误提示保留当前表单草稿。 */
    } finally {
      saveLock.current = false;
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && handleClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>默认分工</DialogTitle>
        </DialogHeader>

        {optionsLoading ? (
          <p role="status" className="py-4 text-center text-xs text-muted-foreground">
            正在加载选项...
          </p>
        ) : (
          <div className="@container flex flex-col gap-4">
            <DocFieldRow
              label="默认流程模板"
              labelId="preset-default-template-label"
              icon={<Workflow className="size-3.5" />}
              compact
            >
              <Select
                value={defaultTaskTemplateId || UNSET_TEMPLATE_VALUE}
                onValueChange={handleChangeTemplate}
              >
                <SelectTrigger
                  title={selectedTemplateName}
                  className={cn(DOC_SELECT_TRIGGER_CLASS, "w-full")}
                  aria-labelledby="preset-default-template-label"
                  aria-label="默认流程模板"
                >
                  <SelectValue placeholder="不指定">{selectedTemplateName}</SelectValue>
                </SelectTrigger>
                <SelectContent alignItemWithTrigger={false}>
                  <SelectItem value={UNSET_TEMPLATE_VALUE}>不指定</SelectItem>
                  {preservedForeignTemplate && (
                    <SelectItem value={preservedForeignTemplate.id}>
                      {preservedForeignTemplate.name}
                    </SelectItem>
                  )}
                  {templates.map((template) => (
                    <SelectItem key={template.id} value={template.id}>
                      {template.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </DocFieldRow>

            <div className="flex flex-col gap-2.5 border-t border-border/70 pt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-foreground">固定组员</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  disabled={!canAddRow}
                  onClick={handleAddRow}
                >
                  <Plus data-icon="inline-start" />
                  添加分工
                </Button>
              </div>

              {activeRows.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border/70 bg-muted/15 py-5 text-center text-xs text-muted-foreground">
                  {selectedTemplate && selectableBaseTasks.length === 0
                    ? "所选流程模板暂无可用任务"
                    : "暂未添加固定组员"}
                </p>
              ) : (
                <div className="flex max-h-64 flex-col gap-1 overflow-y-auto pr-0.5">
                  {activeRows.map((row, index) => {
                    const selectedTask = selectableBaseTasks.find(
                      (task) => task.id === row.baseTaskId,
                    );
                    return (
                      <div
                        key={row.rowId}
                        className="group grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_auto] items-center gap-2 rounded-xl px-2 py-1 transition-colors hover:bg-muted/40 focus-within:bg-muted/50"
                      >
                        <Select
                          value={row.baseTaskId}
                          onValueChange={(value: string | null) => {
                            if (value) handleUpdateRowTask(row.rowId, value);
                          }}
                        >
                          <SelectTrigger
                            title={selectedTask?.name}
                            className={cn(DOC_SELECT_TRIGGER_CLASS, "w-full")}
                            aria-label={`第 ${index + 1} 项原子任务`}
                          >
                            <SelectValue placeholder="选择任务">{selectedTask?.name}</SelectValue>
                          </SelectTrigger>
                          <SelectContent alignItemWithTrigger={false}>
                            {selectableBaseTasks.map((task) => {
                              const disabled =
                                task.id !== row.baseTaskId && usedTaskIds.has(task.id);
                              return (
                                <SelectItem key={task.id} value={task.id} disabled={disabled}>
                                  {task.name}
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>

                        <MemberOptionField
                          id={`preset-member-${row.rowId}`}
                          listId={`preset-member-list-${row.rowId}`}
                          projectId={projectId}
                          label={`第 ${index + 1} 项固定组员`}
                          hideLabel
                          value={row.userId}
                          onChange={(userId) => handleUpdateRowMember(row.rowId, userId)}
                        />

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="rounded-full text-muted-foreground hover:text-destructive"
                          aria-label={`删除第 ${index + 1} 项分工`}
                          onClick={() => handleRemoveRow(row.rowId)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            className="rounded-full"
            disabled={saveMutation.isPending}
            onClick={handleClose}
          >
            取消
          </Button>
          <Button
            type="button"
            className="rounded-full"
            disabled={optionsLoading || saveMutation.isPending}
            onClick={() => void handleSave()}
          >
            <StableButtonLabel active="保存" loading={saveMutation.isPending} />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
