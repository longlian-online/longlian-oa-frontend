import { useLocation, useNavigate } from "react-router";
import { Plus, Search, Workflow, X } from "lucide-react";

import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { usePageQuery } from "@/hooks/usePageQuery";
import { useListQueryState, useListSearchDraft } from "@/hooks/useListQueryState";
import { WORKFLOW_PAGE_SIZE as PAGE_SIZE, workflowListQuery } from "@/queries/workshop";
import CenteredLoading from "@/components/CenteredLoading";
import EmptyState from "@/components/EmptyState";
import ListPageLayout from "@/components/ListPageLayout";
import PaginationBar from "@/components/PaginationBar";
import { CreateWorkflowTemplateCard, WorkflowTemplateCard } from "@/components/WorkflowTemplate";
import { Button } from "@/components/ui/button";

import type { WorkshopTaskTemplateVO } from "@/types/workflowTemplate";

function WorkshopWorkflowsPageContent() {
  const navigate = useNavigate();
  const [page, setPage] = usePageQuery();
  const location = useLocation();
  const returnState = { ...location.state, listReturnTo: location.pathname + location.search };
  const openCreate = (): void => {
    void navigate("/dashboard/workshop/create", { state: returnState });
  };
  const [{ keyword }, updateQuery] = useListQueryState({ keyword: "" });
  const [searchText, setSearchText] = useListSearchDraft(keyword);

  const listQuery = useApiQuery(workflowListQuery(page, keyword));
  const templates = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;

  function handleSearch(): void {
    updateQuery({ keyword: searchText.trim() });
  }

  function handleClearSearch(): void {
    setSearchText("");
    if (keyword) {
      updateQuery({ keyword: "" });
    }
  }

  function handleEdit(template: WorkshopTaskTemplateVO): void {
    void navigate("/dashboard/workshop/create", {
      state: { ...returnState, template },
    });
  }

  return (
    <ListPageLayout className="gap-5 overflow-x-hidden">
      {listQuery.isFetching && listQuery.data && (
        <p role="status" className="text-sm text-muted-foreground">
          正在刷新...
        </p>
      )}

      <div className="flex min-w-0 flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">工作流模板</h1>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <form
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              handleSearch();
            }}
            className="flex h-9 w-64 max-w-full items-center gap-1 rounded-full border border-border bg-card pl-3 pr-1 transition-colors hover:border-foreground/20 focus-within:border-foreground/30"
          >
            <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <input
              type="text"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="搜索流程"
              aria-label="搜索流程"
              className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-placeholder"
            />
            {(searchText || keyword) && (
              <button
                type="button"
                aria-label="清空搜索"
                className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={handleClearSearch}
              >
                <X className="size-3.5" />
              </button>
            )}
            <button
              type="submit"
              className="h-7 shrink-0 cursor-pointer rounded-full bg-transparent px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              搜索
            </button>
          </form>
          <Button type="button" size="sm" className="h-9 rounded-full px-4" onClick={openCreate}>
            <Plus data-icon="inline-start" />
            创建流程
          </Button>
        </div>
      </div>

      {listQuery.isError && !listQuery.data ? (
        <div role="alert" className="flex items-center gap-3 text-sm text-destructive">
          <span className="min-w-0 flex-1 wrap-anywhere">{listQuery.error.message}</span>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 rounded-full"
            onClick={() => void listQuery.refetch()}
          >
            重试
          </Button>
        </div>
      ) : loading ? (
        <CenteredLoading message="正在加载工作流..." />
      ) : templates.length === 0 ? (
        <EmptyState
          icon={<Workflow className="h-5 w-5 text-muted-foreground" />}
          title={keyword ? "没有符合搜索的工作流模板" : "暂无工作流模板"}
          description={
            keyword
              ? "换个关键词试试，或清空搜索查看全部模板。"
              : "创建一个流程模板后，就可以在企划项目里复用它。"
          }
          action={
            keyword ? (
              <Button variant="outline" className="rounded-full" onClick={handleClearSearch}>
                清空搜索
              </Button>
            ) : (
              <Button className="rounded-full" onClick={openCreate}>
                创建流程
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="motion-stagger-grid grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,24rem),1fr))] gap-4">
            <CreateWorkflowTemplateCard onClick={openCreate} />
            {templates.map((template) => (
              <WorkflowTemplateCard key={template.id} template={template} onEdit={handleEdit} />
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

export default function WorkshopWorkflowsPage() {
  return <WorkshopWorkflowsPageContent />;
}
