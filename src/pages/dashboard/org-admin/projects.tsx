import type { ComponentProps, ComponentType } from "react";
import { useLocation, useNavigate } from "react-router";
import { useListQueryState, useListSearchDraft } from "@/hooks/useListQueryState";
import { Ban, CheckCircle2, FolderOpen, Loader2 } from "lucide-react";

import { useApiQuery, useApiMutation } from "@/hooks/queries/useApiQuery";
import { usePageQuery } from "@/hooks/usePageQuery";
import { changeProjectStatus } from "@/api/organizationAdmin";
import CenteredLoading from "@/components/CenteredLoading";
import EmptyState from "@/components/EmptyState";
import KeywordSearch from "@/components/KeywordSearch";
import ListPageLayout from "@/components/ListPageLayout";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
import PaginationBar from "@/components/PaginationBar";
import { $tip } from "@/components/tip";
import { formatDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useConfirm } from "@/hooks/useConfirm";

import {
  ORGANIZATION_ADMIN_PAGE_SIZE as PAGE_SIZE,
  organizationProjectsQuery,
} from "@/queries/organizationAdmin";
import type { OrganizationProjectStatus, OrganizationProjectVO } from "@/types/organizationAdmin";

const ClearableKeywordSearch: ComponentType<
  ComponentProps<typeof KeywordSearch> & { onClear?: () => void }
> = KeywordSearch;

function getStatusBadgeClass(disabled: boolean, status: OrganizationProjectStatus): string {
  if (disabled) return "border-border bg-muted/70 text-muted-foreground";
  if (status === "已完成") {
    return "border-status-success/20 bg-status-success-soft text-status-success";
  }
  if (status === "已归档") return "border-border bg-muted/70 text-muted-foreground";
  return "border-status-info/20 bg-status-info-soft text-status-info";
}

function OrganizationAdminProjectsContent() {
  const navigate = useNavigate();
  const location = useLocation();
  const confirm = useConfirm();
  const changeProjectStatusMutation = useApiMutation<
    Awaited<ReturnType<typeof changeProjectStatus>>,
    Parameters<typeof changeProjectStatus>
  >({
    mutationFn: (args) => changeProjectStatus(...args),
    invalidate: [["projects"], ["workshop"], ["plaza"], ["members"], ["memberClaimedTasks"]],
  });
  const [{ keyword }, update] = useListQueryState({ keyword: "" });
  const [searchText, setSearchText] = useListSearchDraft(keyword);
  const [page, setPage] = usePageQuery();
  const mutatingId = changeProjectStatusMutation.isPending
    ? String(changeProjectStatusMutation.variables?.[0] ?? "new")
    : null;

  const listQuery = useApiQuery(organizationProjectsQuery(keyword, page));
  const projects = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;

  function handleSearch(): void {
    update({ keyword: searchText.trim() });
  }

  function handleClearSearch(): void {
    setSearchText("");
    update({ keyword: "" });
  }

  async function handleChangeStatus(project: OrganizationProjectVO): Promise<void> {
    try {
      const disabled = project.resourceStatus === "DISABLED";
      const projectTitle = project.title?.trim() || "未命名企划";
      const confirmed = await confirm({
        title: disabled ? "启用企划？" : "禁用企划？",
        description: disabled
          ? `启用后「${projectTitle}」会重新出现在用户端。`
          : `禁用后「${projectTitle}」将不再在用户端展示，已有数据会保留。`,
        confirmText: disabled ? "启用" : "禁用",
        variant: disabled ? "default" : "destructive",
      });
      if (!confirmed) return;

      await changeProjectStatusMutation.mutateAsync([
        String(project.id),
        disabled ? "ENABLED" : "DISABLED",
      ]);
      $tip(disabled ? "企划已启用" : "企划已禁用", "success");
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  return (
    <ListPageLayout className="gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">企划管理</h1>
        <div className="flex items-center gap-2">
          <ClearableKeywordSearch
            value={searchText}
            placeholder="搜索企划"
            onChange={setSearchText}
            onSearch={handleSearch}
            onClear={handleClearSearch}
          />
        </div>
      </div>

      {listQuery.isError && !listQuery.data ? (
        <Button variant="outline" className="w-fit" onClick={() => void listQuery.refetch()}>
          加载失败，重试
        </Button>
      ) : loading ? (
        <CenteredLoading message="正在加载企划..." />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<FolderOpen className="size-5 text-muted-foreground" />}
          title="暂无企划"
          description="当前没有符合条件的企划。"
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
            <Table className="min-w-[48rem] table-fixed">
              <TableHeader>
                <TableRow className="bg-muted/35 hover:bg-muted/35">
                  <TableHead className="w-[30%] pl-5 text-xs font-medium text-muted-foreground">
                    企划
                  </TableHead>
                  <TableHead className="w-[12%] text-xs font-medium text-muted-foreground">
                    类型
                  </TableHead>
                  <TableHead className="w-[14%] text-xs font-medium text-muted-foreground">
                    创建人
                  </TableHead>
                  <TableHead className="w-[20%] text-xs font-medium text-muted-foreground">
                    创建时间
                  </TableHead>
                  <TableHead className="w-[12%] text-xs font-medium text-muted-foreground">
                    状态
                  </TableHead>
                  <TableHead className="w-[12%] pr-5 text-right text-xs font-medium text-muted-foreground">
                    操作
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {projects.map((project) => {
                  const disabled = project.resourceStatus === "DISABLED";
                  const status: OrganizationProjectStatus = project.status ?? "进行中";
                  const projectTitle = project.title?.trim() || "未命名企划";
                  const typeName = project.typeName?.trim() || "未分类";
                  const creatorNickname = project.creatorNickname?.trim() || "—";
                  return (
                    <TableRow key={project.id} className="hover:bg-muted/25">
                      <TableCell className="max-w-72 py-3.5 pl-5">
                        <button
                          type="button"
                          title={projectTitle}
                          className="block max-w-full cursor-pointer truncate text-left font-medium text-foreground underline-offset-4 hover:underline"
                          onClick={() =>
                            void navigate(`/dashboard/planning/${project.id}`, {
                              state: { listReturnTo: location.pathname + location.search },
                            })
                          }
                        >
                          {projectTitle}
                        </button>
                      </TableCell>
                      <TableCell
                        className="max-w-40 truncate py-3.5 text-muted-foreground"
                        title={typeName}
                      >
                        {typeName}
                      </TableCell>
                      <TableCell
                        className="max-w-36 truncate py-3.5 text-muted-foreground"
                        title={creatorNickname}
                      >
                        {creatorNickname}
                      </TableCell>
                      <TableCell className="py-3.5 text-muted-foreground tabular-nums">
                        {formatDate(project.createdAt)}
                      </TableCell>
                      <TableCell className="py-3.5">
                        <Badge variant="outline" className={getStatusBadgeClass(disabled, status)}>
                          {disabled ? "已禁用" : status}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-3.5 pr-5 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={disabled ? "启用企划" : "禁用企划"}
                          title={disabled ? "启用企划" : "禁用企划"}
                          disabled={mutatingId === project.id}
                          className={
                            disabled
                              ? "text-muted-foreground"
                              : "text-destructive hover:bg-destructive/10 hover:text-destructive"
                          }
                          onClick={() => void handleChangeStatus(project)}
                        >
                          {mutatingId === project.id ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : disabled ? (
                            <CheckCircle2 className="size-4" />
                          ) : (
                            <Ban className="size-4" />
                          )}
                          <span>{disabled ? "启用" : "禁用"}</span>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <PaginationBar
            variant="page"
            unit="个企划"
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

export default function OrganizationAdminProjectsPage() {
  return (
    <OrganizationAdminGuard>
      <OrganizationAdminProjectsContent />
    </OrganizationAdminGuard>
  );
}
