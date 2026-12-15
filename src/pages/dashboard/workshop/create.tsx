import { useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";

import { useApiQuery, useApiMutation } from "@/hooks/queries/useApiQuery";
import { summarizeWorkflowStages, trackEvent } from "@/lib/analytics";
import { baseTaskOptionsQuery } from "@/queries/workshop";
import { getListReturnTo } from "@/lib/listReturnTo";
import { createWorkshopTaskTemplate, updateWorkshopTaskTemplate } from "@/api/workflowTemplate";
import { DocTitleField } from "@/components/DocForm";
import WorkflowEditor, {
  buildEditorNodes,
  toCreateNodes,
  validateEditorNodes,
  type WorkflowEditorNode,
} from "@/components/WorkflowEditor";
import { $tip } from "@/components/tip";
import StableButtonLabel from "@/components/StableButtonLabel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  DOC_COMPACT_TITLE_INPUT_CLASS,
  DOC_FIELD_LABEL_CLASS,
  DOC_TEXTAREA_CLASS,
} from "@/lib/formStyles";
import { cn } from "@/lib/utils";

import type {
  WorkshopTaskTemplateCreateDTO,
  WorkshopTaskTemplateVO,
} from "@/types/workflowTemplate";

interface CreateWorkflowLocationState {
  template?: WorkshopTaskTemplateVO;
}

interface WorkflowForm {
  name: string;
  description: string;
}

function workflowDraftSignature(form: WorkflowForm, nodes: WorkflowEditorNode[]): string {
  return JSON.stringify({
    name: form.name,
    description: form.description,
    nodes: toCreateNodes(nodes),
  });
}

function CreateWorkflowPageContent() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as CreateWorkflowLocationState | null;
  const editingTemplate = state?.template;
  const isEditing = Boolean(editingTemplate);
  const [formData, setFormData] = useState<WorkflowForm>({
    name: editingTemplate?.name ?? "",
    description: editingTemplate?.description ?? "",
  });
  const [nodes, setNodes] = useState<WorkflowEditorNode[]>(() =>
    buildEditorNodes(editingTemplate?.nodes),
  );
  const [initialSignature] = useState(() =>
    workflowDraftSignature(
      {
        name: editingTemplate?.name ?? "",
        description: editingTemplate?.description ?? "",
      },
      buildEditorNodes(editingTemplate?.nodes),
    ),
  );
  const baseTasksQuery = useApiQuery(baseTaskOptionsQuery());
  const baseTasks = baseTasksQuery.data ?? [];
  const loadingBaseTasks = baseTasksQuery.isLoading;
  const saveMutation = useApiMutation({
    mutationFn: (payload: WorkshopTaskTemplateCreateDTO) =>
      editingTemplate
        ? updateWorkshopTaskTemplate(String(editingTemplate.id), payload)
        : createWorkshopTaskTemplate(payload),
    invalidate: [["templates"], ["templateOptions"]],
  });
  const [saveSucceeded, setSaveSucceeded] = useState(false);
  const saving = saveMutation.isPending || saveSucceeded;
  const isDirty = workflowDraftSignature(formData, nodes) !== initialSignature;
  const canSave = Boolean(
    formData.name.trim() && nodes.length > 0 && !saving && baseTasksQuery.data,
  );

  const saveLock = useRef(false);
  async function handleSave(): Promise<void> {
    if (saveLock.current) return;
    if (saving) return;
    if (!formData.name.trim()) {
      $tip("请输入流程名", "error");
      return;
    }

    if (nodes.length === 0) {
      $tip("请至少添加一个任务节点", "error");
      return;
    }

    const validation = validateEditorNodes(nodes, baseTasks);
    if (!validation.valid) {
      $tip(validation.errors[0] || "工作流配置不完整", "error");
      return;
    }

    const payload: WorkshopTaskTemplateCreateDTO = {
      name: formData.name.trim(),
      description: formData.description.trim() || undefined,
      nodes: toCreateNodes(nodes),
    };

    saveLock.current = true;
    let succeeded = false;
    try {
      if (editingTemplate) {
        await saveMutation.mutateAsync(payload);
        trackEvent("workflow_template_save", {
          scope: "personal",
          mode: "update",
          ...summarizeWorkflowStages(payload.nodes),
        });
        succeeded = true;
        setSaveSucceeded(true);
        $tip("流程模板已更新", "success");
      } else {
        await saveMutation.mutateAsync(payload);
        trackEvent("workflow_template_save", {
          scope: "personal",
          mode: "create",
          ...summarizeWorkflowStages(payload.nodes),
        });
        succeeded = true;
        setSaveSucceeded(true);
        $tip("流程模板已创建", "success");
      }
      void navigate(
        getListReturnTo(location.state, "/dashboard/workshop/workflows") ??
          "/dashboard/workshop/workflows",
        { state: location.state },
      );
    } catch {
      /* 失败保留画板草稿。 */
    } finally {
      if (!succeeded) saveLock.current = false;
    }
  }

  return (
    <div className="-mx-4 -mb-4 flex min-h-[calc(100svh-6.25rem)] flex-col bg-background md:-mx-6 md:-mb-6 lg:-mx-8 lg:-mb-7">
      {baseTasksQuery.isError && !baseTasksQuery.data && (
        <div
          role="alert"
          className="flex items-center gap-3 border-b bg-card px-4 py-2.5 text-sm text-destructive md:px-6 lg:px-8"
        >
          <span className="min-w-0 flex-1 wrap-anywhere">{baseTasksQuery.error.message}</span>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 rounded-full"
            onClick={() => void baseTasksQuery.refetch()}
          >
            重试
          </Button>
        </div>
      )}
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-4 md:px-6 lg:px-8">
        <h1 className="text-base font-semibold leading-6 text-foreground">
          {isEditing ? "编辑工作流程" : "创建工作流程"}
        </h1>
        <div className="flex-1" />
        <Button
          type="button"
          disabled={!canSave}
          className="h-9 rounded-full px-4"
          onClick={handleSave}
        >
          <StableButtonLabel active={isEditing ? "更新" : "创建"} loading={saving} />
        </Button>
      </div>

      <div className="grid gap-4 border-b border-border bg-card px-4 py-3.5 @min-[40rem]:grid-cols-[17.5rem_minmax(0,1fr)] @min-[40rem]:items-start md:px-6 lg:px-8">
        <DocTitleField label="流程名" htmlFor="workshop-workflow-name" required>
          <Input
            id="workshop-workflow-name"
            maxLength={100}
            value={formData.name}
            onChange={(event) => setFormData({ ...formData, name: event.target.value })}
            placeholder="请输入流程名"
            className={DOC_COMPACT_TITLE_INPUT_CLASS}
          />
        </DocTitleField>
        <label className="flex flex-col gap-1">
          <span className={DOC_FIELD_LABEL_CLASS}>简介</span>
          <Textarea
            rows={1}
            maxLength={500}
            value={formData.description}
            onChange={(event) => setFormData({ ...formData, description: event.target.value })}
            placeholder="描述流程适用场景"
            className={cn(DOC_TEXTAREA_CLASS, "min-h-10 max-h-28 resize-y py-2 leading-5")}
          />
        </label>
      </div>

      <div className="flex flex-1 gap-4 overflow-x-clip bg-muted/20 px-4 py-4 md:px-6 lg:px-8">
        <WorkflowEditor
          value={nodes}
          baseTasks={baseTasks}
          loadingBaseTasks={loadingBaseTasks}
          dirty={isDirty}
          bypassLeaveGuard={saveSucceeded}
          onChange={setNodes}
        />
      </div>
    </div>
  );
}

export default function CreateWorkflowPage() {
  const location = useLocation();
  const state = location.state as CreateWorkflowLocationState | null;
  return <CreateWorkflowPageContent key={state?.template?.id ?? "new"} />;
}
