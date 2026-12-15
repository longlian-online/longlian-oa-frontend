import { useEffect, useRef, useState, type ComponentProps, type ComponentType } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { getListReturnTo } from "@/lib/listReturnTo";

import { useApiQuery, useApiMutation, useSessionSnapshot } from "@/hooks/queries/useApiQuery";
import { summarizeWorkflowStages, trackEvent } from "@/lib/analytics";
import {
  createOrganizationTaskTemplate,
  updateOrganizationTaskTemplate,
} from "@/api/organizationAdmin";
import { DocTitleField } from "@/components/DocForm";
import WorkflowEditor, {
  buildEditorNodes,
  toCreateNodes,
  validateEditorNodes,
  type WorkflowEditorNode,
} from "@/components/WorkflowEditor";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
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
import { toWorkflowTemplateNodes } from "@/lib/workflowTemplate";
import {
  organizationTemplateBaseTasksQuery,
  organizationTemplateQuery,
} from "@/queries/organizationAdmin";

import type { BaseTaskVO } from "@/types/workflowTemplate";
import type {
  OrganizationBaseTaskVO,
  OrganizationTaskTemplateCreateDTO,
} from "@/types/organizationAdmin";

interface WorkflowForm {
  name: string;
  description: string;
}

const GuardedWorkflowEditor: ComponentType<
  ComponentProps<typeof WorkflowEditor> & {
    dirty?: boolean;
    bypassLeaveGuard?: boolean;
  }
> = WorkflowEditor;

function workflowDraftSignature(form: WorkflowForm, nodes: WorkflowEditorNode[]): string {
  return JSON.stringify({
    name: form.name,
    description: form.description,
    nodes: toCreateNodes(nodes),
  });
}

function toEditorBaseTask(task: OrganizationBaseTaskVO): BaseTaskVO {
  return {
    id: task.id,
    name: task.name ?? "未命名任务",
    description: task.description,
    icon: task.icon,
    submitFields: task.submitFields,
    refCount: task.refCount,
    status: task.status,
    createdAt: task.createdAt ?? "",
  };
}

function OrganizationAdminCreateWorkflowContent() {
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = getListReturnTo(location.state, "/dashboard/org-admin/workflows")!;
  const [searchParams] = useSearchParams();
  const templateId = searchParams.get("templateId");
  const isEditing = Boolean(templateId);
  const [formData, setFormData] = useState<WorkflowForm>({ name: "", description: "" });
  const session = useSessionSnapshot();
  const baseQuery = useApiQuery(organizationTemplateBaseTasksQuery());
  const baseTasks = (baseQuery.data?.list ?? []).map(toEditorBaseTask);
  const templateQuery = useApiQuery(organizationTemplateQuery(templateId));
  const saveMutation = useApiMutation({
    mutationFn: (payload: OrganizationTaskTemplateCreateDTO) =>
      templateId
        ? updateOrganizationTaskTemplate(templateId, payload)
        : createOrganizationTaskTemplate(payload),
    invalidate: [["templates"], ["templateOptions"]],
  });
  const initialized = useRef("");
  const [nodes, setNodes] = useState<WorkflowEditorNode[]>([]);
  const [initialSignature, setInitialSignature] = useState(() =>
    workflowDraftSignature({ name: "", description: "" }, []),
  );
  const loadingBaseTasks = baseQuery.isLoading;
  const loadingTemplate = templateQuery.isLoading;
  const [saveSucceeded, setSaveSucceeded] = useState(false);
  const saving = saveMutation.isPending || saveSucceeded;
  const saveLock = useRef(false);
  const isDirty =
    (!isEditing || Boolean(templateQuery.data)) &&
    workflowDraftSignature(formData, nodes) !== initialSignature;

  const canSave = Boolean(
    formData.name.trim() &&
    nodes.length > 0 &&
    !saving &&
    !loadingTemplate &&
    Boolean(baseQuery.data) &&
    (!isEditing || Boolean(templateQuery.data)),
  );

  useEffect((): void => {
    const identity = `${session.appScope}:${session.orgId}:${templateId ?? "new"}`;
    if (initialized.current === identity) return;
    if (templateId && !templateQuery.data) return;
    initialized.current = identity;
    const detail = templateQuery.data;
    const nextForm = { name: detail?.name ?? "", description: detail?.description ?? "" };
    const nextNodes = detail ? buildEditorNodes(toWorkflowTemplateNodes(detail.nodes)) : [];
    setFormData(nextForm);
    setNodes(nextNodes);
    setInitialSignature(workflowDraftSignature(nextForm, nextNodes));
  }, [templateQuery.data, templateId, session.appScope, session.orgId]);

  async function handleSave(): Promise<void> {
    if (saveLock.current || saving) return;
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

    const payload: OrganizationTaskTemplateCreateDTO = {
      name: formData.name.trim(),
      description: formData.description.trim() || undefined,
      nodes: toCreateNodes(nodes).map(({ baseTaskId, sort, parallelSort }) => ({
        baseTaskId,
        sort,
        parallelSort,
      })),
    };

    saveLock.current = true;
    let succeeded = false;
    try {
      if (templateId) {
        await saveMutation.mutateAsync(payload);
        trackEvent("workflow_template_save", {
          scope: "org",
          mode: "update",
          ...summarizeWorkflowStages(payload.nodes),
        });
        succeeded = true;
        setSaveSucceeded(true);
        $tip("流程模板已更新", "success");
      } else {
        await saveMutation.mutateAsync(payload);
        trackEvent("workflow_template_save", {
          scope: "org",
          mode: "create",
          ...summarizeWorkflowStages(payload.nodes),
        });
        succeeded = true;
        setSaveSucceeded(true);
        $tip("流程模板已创建", "success");
      }
      void navigate(returnTo);
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    } finally {
      if (!succeeded) saveLock.current = false;
    }
  }

  if (templateQuery.isError && !templateQuery.data) {
    return (
      <div className="flex flex-col gap-3 py-4">
        <Button
          variant="outline"
          className="w-fit self-start"
          onClick={() => void templateQuery.refetch()}
        >
          模板加载失败，重试
        </Button>
      </div>
    );
  }
  return (
    <div className="-mx-4 -mb-4 flex min-h-[calc(100svh-6.25rem)] flex-col bg-background md:-mx-6 md:-mb-6 lg:-mx-8 lg:-mb-7">
      {baseQuery.isError && !baseQuery.data && (
        <div className="border-b border-border bg-card px-4 py-3 md:px-6 lg:px-8">
          <Button
            variant="outline"
            size="sm"
            className="w-fit self-start"
            onClick={() => void baseQuery.refetch()}
          >
            任务库加载失败，重试
          </Button>
        </div>
      )}
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-4 md:px-6 lg:px-8">
        <h1 className="text-base font-semibold tracking-tight text-foreground">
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

      <div className="grid gap-4 border-b border-border bg-card px-4 py-3.5 @min-[40rem]:grid-cols-[17.5rem_minmax(0,1fr)] @min-[40rem]:items-end md:px-6 lg:px-8">
        <DocTitleField label="流程名" htmlFor="org-admin-workflow-name" required>
          <Input
            id="org-admin-workflow-name"
            value={formData.name}
            maxLength={100}
            onChange={(event) => setFormData({ ...formData, name: event.target.value })}
            placeholder="请输入流程名"
            className={DOC_COMPACT_TITLE_INPUT_CLASS}
          />
        </DocTitleField>
        <label className="flex flex-col gap-1">
          <span className={DOC_FIELD_LABEL_CLASS}>简介</span>
          <Textarea
            rows={1}
            value={formData.description}
            maxLength={500}
            onChange={(event) => setFormData({ ...formData, description: event.target.value })}
            placeholder="描述流程适用场景"
            className={cn(DOC_TEXTAREA_CLASS, "min-h-10 max-h-28 resize-y py-2 leading-5")}
          />
        </label>
      </div>

      <div className="flex flex-1 gap-4 overflow-x-clip bg-muted/20 px-4 py-4 md:px-6 lg:px-8">
        <GuardedWorkflowEditor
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

export default function OrganizationAdminCreateWorkflowPage() {
  const session = useSessionSnapshot();
  const [searchParams] = useSearchParams();
  const templateId = searchParams.get("templateId");
  return (
    <OrganizationAdminGuard>
      <OrganizationAdminCreateWorkflowContent
        key={`${session.appScope}:${session.orgId}:${templateId ?? "new"}`}
      />
    </OrganizationAdminGuard>
  );
}
