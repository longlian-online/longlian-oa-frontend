import { useMemo, useRef, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useLocation, useNavigate, useParams } from "react-router";

import { updateItemTaskFlow } from "@/api/workflowInstance";
import WorkflowEditor, { type WorkflowEditorNode } from "@/components/WorkflowEditor";
import { $tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import { useApiMutation, useApiQuery } from "@/hooks/queries/useApiQuery";
import { summarizeWorkflowStages, trackEvent } from "@/lib/analytics";
import {
  buildItemEditorNodes,
  toItemWorkflowUpdate,
  validateItemEditorNodes,
} from "@/lib/itemWorkflowEdit";
import { itemFlowQuery, projectDetailQuery } from "@/queries/planning";
import { baseTaskOptionsQuery } from "@/queries/workshop";
import type { ItemTaskFlowUpdateDTO } from "@/types/workflowInstance";

function itemNodesSignature(nodes: WorkflowEditorNode[]): string {
  return JSON.stringify(
    nodes.map(({ nodeId, baseTaskId, customName, sort, parallelSort }) => ({
      nodeId: nodeId ?? null,
      baseTaskId,
      customName,
      sort,
      parallelSort,
    })),
  );
}

export default function EditItemWorkflowPage() {
  const { projectId, itemId } = useParams<{ projectId: string; itemId: string }>();
  if (!projectId || !itemId) {
    return <div className="py-8 text-center text-sm text-muted-foreground">项目不存在</div>;
  }
  return <EditItemWorkflow projectId={projectId} itemId={itemId} />;
}

function EditItemWorkflow({ projectId, itemId }: { projectId: string; itemId: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const projectQuery = useApiQuery(projectDetailQuery(projectId));
  const flowQuery = useApiQuery(itemFlowQuery(itemId));
  const baseTasksQuery = useApiQuery(baseTaskOptionsQuery());
  const original = useMemo(() => flowQuery.data?.nodes ?? [], [flowQuery.data?.nodes]);
  const initialNodes = useMemo(() => buildItemEditorNodes(original), [original]);
  const [nodes, setNodes] = useState<WorkflowEditorNode[] | null>(null);
  const editorNodes = nodes ?? initialNodes;
  const isDirty =
    nodes !== null && itemNodesSignature(editorNodes) !== itemNodesSignature(initialNodes);
  const baseTasks = baseTasksQuery.data ?? [];
  const saveMutation = useApiMutation({
    mutationFn: (payload: ItemTaskFlowUpdateDTO) => updateItemTaskFlow(itemId, payload),
    invalidate: [["flow"], ["instances"], ["items"], ["myTasks"], ["plaza"], ["projects"]],
  });
  const [saveSucceeded, setSaveSucceeded] = useState(false);
  const saving = saveMutation.isPending || saveSucceeded;
  const saveLock = useRef(false);

  async function handleSave(): Promise<void> {
    if (saveLock.current || saving) return;
    const validation = validateItemEditorNodes(editorNodes, baseTasks);
    if (!validation.valid) {
      $tip(validation.errors[0] || "工作流配置不完整", "error");
      return;
    }
    saveLock.current = true;
    let succeeded = false;
    try {
      const updatePayload = toItemWorkflowUpdate(original, editorNodes);
      await saveMutation.mutateAsync(updatePayload);
      trackEvent("project_item_workflow_edit", summarizeWorkflowStages(updatePayload.nodes));
      succeeded = true;
      setSaveSucceeded(true);
      $tip("工作流已保存", "success");
      void navigate(`/dashboard/planning/${projectId}/items/${itemId}`, { state: location.state });
    } catch {
      /* 失败保留画板草稿。 */
    } finally {
      if (!succeeded) saveLock.current = false;
    }
  }

  if (projectQuery.data && (projectQuery.data.canManage ?? projectQuery.data.isCreator) !== true) {
    return (
      <div className="py-8 text-center text-sm text-muted-foreground">
        <p>无权编辑项目工作流</p>
        <Button
          variant="outline"
          className="mt-4 rounded-full"
          onClick={() =>
            void navigate(`/dashboard/planning/${projectId}/items/${itemId}`, {
              state: location.state,
            })
          }
        >
          返回任务流
        </Button>
      </div>
    );
  }

  return (
    <div className="-mx-4 -mb-4 flex min-h-[calc(100svh-6.25rem)] flex-col bg-background md:-mx-6 md:-mb-6 lg:-mx-8 lg:-mb-7">
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-4 md:px-6 lg:px-8">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 rounded-full px-3"
          onClick={() =>
            void navigate(`/dashboard/planning/${projectId}/items/${itemId}`, {
              state: location.state,
            })
          }
        >
          <ArrowLeft data-icon="inline-start" />
          返回
        </Button>
        <h1 className="text-base font-semibold leading-6 text-foreground">编辑工作流</h1>
        <div className="flex-1" />
        <Button
          type="button"
          disabled={saving || !flowQuery.data || !baseTasksQuery.data || editorNodes.length === 0}
          className="h-9 rounded-full px-4"
          onClick={() => void handleSave()}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          保存
        </Button>
      </div>
      <div className="flex flex-1 gap-4 overflow-x-clip bg-muted/20 px-4 py-4 md:px-6 lg:px-8">
        <WorkflowEditor
          value={editorNodes}
          baseTasks={baseTasks}
          loadingBaseTasks={baseTasksQuery.isLoading}
          dirty={isDirty}
          bypassLeaveGuard={saveSucceeded}
          onChange={setNodes}
        />
      </div>
    </div>
  );
}
