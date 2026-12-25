import { Link, useLocation } from "react-router";
import { usePageQuery } from "@/hooks/usePageQuery";
import { useListQueryState } from "@/hooks/useListQueryState";
import { Loader2, ScrollText } from "lucide-react";

import AdminLayout from "@/components/AdminLayout";
import EmptyState from "@/components/EmptyState";
import ListPageLayout from "@/components/ListPageLayout";
import PaginationBar from "@/components/PaginationBar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { formatProductVersion, formatReleaseTime, statusLabel } from "@/lib/productRelease";
import {
  ADMIN_PRODUCT_RELEASE_PAGE_SIZE,
  adminProductReleasesQuery,
} from "@/queries/productRelease";

import type { ReactElement } from "react";
import type { ProductReleaseStatus } from "@/types/productRelease";

const FILTERS: { label: string; value?: ProductReleaseStatus }[] = [
  { label: "全部" },
  { label: "草稿", value: "DRAFT" },
  { label: "已发布", value: "PUBLISHED" },
  { label: "已撤回", value: "WITHDRAWN" },
];

function releaseStatusBadgeClass(status: ProductReleaseStatus): string {
  if (status === "PUBLISHED") {
    return "border-status-success/20 bg-status-success-soft text-status-success";
  }
  if (status === "DRAFT") {
    return "border-status-warning/25 bg-status-warning-soft text-status-warning";
  }
  return "border-border bg-muted/70 text-muted-foreground";
}

export default function ProductReleaseListPage(): ReactElement {
  const location = useLocation();
  const returnState = { ...location.state, listReturnTo: location.pathname + location.search };
  const [page, setPage] = usePageQuery();
  const [{ status: statusValue }, updateQuery] = useListQueryState(
    { status: "" },
    { status: ["DRAFT", "PUBLISHED", "WITHDRAWN"] },
  );
  const status = (statusValue || undefined) as ProductReleaseStatus | undefined;
  const query = useApiQuery(adminProductReleasesQuery(page, status));

  return (
    <AdminLayout title="产品版本">
      <ListPageLayout className="gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-full border border-border bg-card p-1">
            {FILTERS.map((filter) => {
              const selected = filter.value === status;
              return (
                <Button
                  key={filter.label}
                  type="button"
                  size="sm"
                  variant={selected ? "secondary" : "ghost"}
                  aria-pressed={selected}
                  className="rounded-full"
                  onClick={() => {
                    updateQuery({ status: filter.value ?? "" });
                  }}
                >
                  {filter.label}
                </Button>
              );
            })}
          </div>
          <Button
            nativeButton={false}
            render={<Link to="/admin/product-releases/create" state={returnState} />}
          >
            新建
          </Button>
        </div>
        {query.isError && !query.data ? (
          <Button variant="outline" className="self-start" onClick={() => void query.refetch()}>
            加载失败，重试
          </Button>
        ) : query.isLoading ? (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" />
            加载中…
          </div>
        ) : (query.data?.list.length ?? 0) === 0 ? (
          <EmptyState
            icon={<ScrollText className="size-5 text-muted-foreground" />}
            title="还没有产品版本"
            description="新建一条草稿，发布后用户才会看到更新说明。"
            className="my-auto"
          />
        ) : (
          <>
            <div className="flex min-w-0 flex-col gap-3">
              {query.data?.list.map((release) => {
                const versionText = formatProductVersion(release.version) || "未填版本";
                const frontendVersionText = release.frontendVersion?.trim() || "—";
                const backendVersionText = release.backendVersion?.trim() || "—";
                const publisherText = release.publisher?.trim() ?? "";
                const timeText = formatReleaseTime(release.publishedAt || release.updatedAt) || "—";
                return (
                  <Link
                    key={release.id}
                    to={`/admin/product-releases/${release.id}`}
                    state={returnState}
                    className="flex min-w-0 flex-col gap-1.5 rounded-2xl border border-border bg-card p-4.5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] transition-colors hover:border-foreground/15 hover:shadow-[0_6px_20px_rgb(0_0_0/0.06)] motion-reduce:transition-none dark:shadow-none dark:hover:shadow-none"
                  >
                    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="min-w-0 font-semibold text-foreground tabular-nums wrap-anywhere">
                          {versionText}
                        </span>
                        <Badge
                          variant="outline"
                          className={releaseStatusBadgeClass(release.status)}
                        >
                          {statusLabel(release.status)}
                        </Badge>
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {timeText}
                      </span>
                    </div>
                    <p className="min-w-0 text-sm text-muted-foreground tabular-nums wrap-anywhere">
                      前端 {frontendVersionText} · 后端 {backendVersionText}
                      {publisherText ? ` · 发版人 ${publisherText}` : ""}
                    </p>
                    {release.title?.trim() ? (
                      <p className="min-w-0 text-sm font-medium text-foreground wrap-anywhere">
                        {release.title.trim()}
                      </p>
                    ) : null}
                  </Link>
                );
              })}
            </div>
            <PaginationBar
              variant="page"
              unit="个版本"
              page={page}
              pageSize={ADMIN_PRODUCT_RELEASE_PAGE_SIZE}
              total={query.data?.total ?? 0}
              disabled={query.isFetching}
              onPageChange={setPage}
            />
          </>
        )}
      </ListPageLayout>
    </AdminLayout>
  );
}
