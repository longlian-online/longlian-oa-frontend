import type { ComponentProps, ComponentType } from "react";
import { useLocation, useNavigate } from "react-router";
import { useListQueryState, useListSearchDraft } from "@/hooks/useListQueryState";
import { Workflow } from "lucide-react";

import { useApiQuery, useApiMutation } from "@/hooks/queries/useApiQuery";
import { usePageQuery } from "@/hooks/usePageQuery";
import { changeTaskTemplateStatus } from "@/api/organizationAdmin";
import CenteredLoading from "@/components/CenteredLoading";
import EmptyState from "@/components/EmptyState";
import KeywordSearch from "@/components/KeywordSearch";
import ListPageLayout from "@/components/ListPageLayout";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
import PaginationBar from "@/components/PaginationBar";
import { WorkflowTemplateCard } from "@/components/WorkflowTemplate";
import { $tip } from "@/components/tip";
import { Button } from "@/components/ui/button";

import { useConfirm } from "@/hooks/useConfirm";
import { toOrganizationWorkflowCard } from "@/lib/workflowTemplate";
import {
  ORGANIZATION_ADMIN_CARD_PAGE_SIZE as PAGE_SIZE,
  organizationTemplatesQuery,
} from "@/queries/organizationAdmin";
import type { WorkshopTaskTemplateVO } from "@/types/workflowTemplate";
import type { OrganizationResourceStatus } from "@/types/organizationAdmin";

const ClearableKeywordSearch: ComponentType<
  ComponentProps<typeof KeywordSearch> & { onClear?: () => void }
> = KeywordSearch;

function OrganizationAdminWorkflowsContent() {
  const navigate = useNavigate();
  const location = useLocation();
  const returnState = { listReturnTo: location.pathname + location.search };
  const confirm = useConfirm();
  const [page, setPage] = usePageQuery();
  const [{ keyword }, update] = useListQueryState({ keyword: "" });
  const [searchText, setSearchText] = useListSearchDraft(keyword);
  const listQuery = useApiQuery(organizationTemplatesQuery(keyword, page));
  const templates = (listQuery.data?.list ?? []).map(toOrganizationWorkflowCard);
  const templateStatuses = Object.fromEntries(
    (listQuery.data?.list ?? []).map((template) => [template.id, template.status]),
  );
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;
  const statusMutation = useApiMutation({
    mutationFn: ({ id, status }: { id: string; status: OrganizationResourceStatus }) =>
      changeTaskTemplateStatus(id, status),
    invalidate: [["templates"], ["templateOptions"]],
  });
  const mutatingTemplateId = statusMutation.isPending ? statusMutation.variables?.id : null;

  function handleSearch(): void {
    update({ keyword: searchText.trim() });
  }

  function handleClearSearch(): void {
    setSearchText("");
    update({ keyword: "" });
  }

  function handleEdit(template: WorkshopTaskTemplateVO): void {
    void navigate(`/dashboard/org-admin/create?templateId=${encodeURIComponent(template.id)}`, {
      state: returnState,
    });
  }

  async function handleStatusChange(template: WorkshopTaskTemplateVO): Promise<void> {
    try {
      const isDisabled = templateStatuses[template.id] === "DISABLED";
      const nextStatus: OrganizationResourceStatus = isDisabled ? "ENABLED" : "DISABLED";
      const confirmed = await confirm({
        title: isDisabled ? "启用工作流？" : "禁用工作流？",
        description: isDisabled
          ? `启用后「${template.name}」可以继续用于创建新项目。`
          : `禁用后「${template.name}」不能再用于创建新项目，已有任务流不受影响。`,
        confirmText: isDisabled ? "启用" : "禁用",
        variant: isDisabled ? "default" : "destructive",
      });
      if (!confirmed) return;

      await statusMutation.mutateAsync({ id: template.id, status: nextStatus });
      $tip(isDisabled ? "工作流已启用" : "工作流已禁用", "success");
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  return (
    <ListPageLayout className="gap-5 overflow-x-hidden">
      <div className="flex min-w-0 flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">工作流</h1>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <ClearableKeywordSearch
            value={searchText}
            placeholder="搜索流程"
            onChange={setSearchText}
            onSearch={handleSearch}
            onClear={handleClearSearch}
          />
          <Button
            type="button"
            onClick={() => navigate("/dashboard/org-admin/create", { state: returnState })}
          >
            创建流程
          </Button>
        </div>
      </div>

      {listQuery.isError && !listQuery.data ? (
        <Button variant="outline" className="w-fit" onClick={() => void listQuery.refetch()}>
          加载失败，重试
        </Button>
      ) : loading ? (
        <CenteredLoading message="正在加载工作流..." />
      ) : templates.length === 0 ? (
        <EmptyState
          icon={<Workflow className="h-5 w-5 text-muted-foreground" />}
          title={keyword ? "没有匹配的工作流模板" : "暂无工作流模板"}
          description={
            keyword ? "换个关键词试试。" : "创建一个流程模板后，就可以在企划项目里复用它。"
          }
          action={
            keyword ? undefined : (
              <Button
                onClick={() => navigate("/dashboard/org-admin/create", { state: returnState })}
              >
                创建流程
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="motion-stagger-grid grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,24rem),1fr))] gap-4">
            {templates.map((template) => (
              <WorkflowTemplateCard
                key={template.id}
                template={template}
                status={templateStatuses[template.id]}
                onEdit={handleEdit}
                onStatusChange={(currentTemplate) => void handleStatusChange(currentTemplate)}
                disabling={mutatingTemplateId === template.id}
              />
            ))}
          </div>

          <PaginationBar
            variant="page"
            unit="个模板"
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            disabled={loading}
            onPageChange={setPage}
          />
        </>
      )}
    </ListPageLayout>
  );
}

export default function OrganizationAdminWorkflowsPage() {
  return (
    <OrganizationAdminGuard>
      <OrganizationAdminWorkflowsContent />
    </OrganizationAdminGuard>
  );
}
