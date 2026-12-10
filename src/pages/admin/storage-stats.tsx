import type { ComponentProps, ComponentType } from "react";
import { usePageQuery } from "@/hooks/usePageQuery";
import { useListQueryState, useListSearchDraft } from "@/hooks/useListQueryState";
import { HardDrive, Loader2 } from "lucide-react";

import { useApiQuery } from "@/hooks/queries/useApiQuery";
import AdminLayout from "@/components/AdminLayout";
import EmptyState from "@/components/EmptyState";
import KeywordSearch from "@/components/KeywordSearch";
import PaginationBar from "@/components/PaginationBar";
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
import { formatBytes, formatNumber, formatStorageUsage } from "@/lib/format";
import { ADMIN_PAGE_SIZE as PAGE_SIZE, storageStatsQuery } from "@/queries/admin";

import type { StorageCategoryStatsVO, StorageStateStatsVO, StorageStatsVO } from "@/types/admin";

const ClearableKeywordSearch: ComponentType<
  ComponentProps<typeof KeywordSearch> & { onClear?: () => void }
> = KeywordSearch;

const STATES = [
  { key: "unbound", label: "未绑定" },
  { key: "active", label: "使用中" },
  { key: "retention", label: "保留中" },
  { key: "recycled", label: "已回收" },
] as const;

const CATEGORIES = [
  { key: "cover", label: "封面" },
  { key: "thumbnail", label: "缩略图" },
  { key: "taskSubmit", label: "任务附件" },
] as const;

function readState(
  category: StorageCategoryStatsVO | undefined,
  key: (typeof STATES)[number]["key"],
): StorageStateStatsVO {
  const state = category?.[key];
  return { count: state?.count ?? 0, bytes: state?.bytes ?? 0 };
}

function byteTitle(bytes: number): string {
  const safeBytes = Number.isFinite(bytes) ? Math.max(0, Math.trunc(bytes)) : 0;
  return `${formatNumber(safeBytes)} 字节`;
}

function OrganizationStorage({ organization }: { organization: StorageStatsVO }) {
  return (
    <section className="min-w-0 border-b border-border/80 py-4 first:pt-2 last:border-b-0">
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <h2
            title={organization.name}
            className="min-w-0 text-base font-medium text-foreground wrap-anywhere"
          >
            {organization.name}
          </h2>
          <Badge
            variant="outline"
            className={
              organization.status === "ENABLED"
                ? "shrink-0 border-status-success/20 bg-status-success-soft text-status-success"
                : "shrink-0 border-border bg-muted/70 text-muted-foreground"
            }
          >
            {organization.status === "ENABLED" ? "启用" : "禁用"}
          </Badge>
        </div>
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm tabular-nums">
          <div>
            <dt className="inline text-muted-foreground">仍占用 </dt>
            <dd
              className="inline font-medium text-foreground"
              title={byteTitle(organization.occupiedBytes)}
            >
              {formatBytes(organization.occupiedBytes)}
            </dd>
          </div>
          <div>
            <dt className="inline text-muted-foreground">已回收 </dt>
            <dd
              className="inline text-muted-foreground"
              title={byteTitle(organization.reclaimedBytes)}
            >
              {formatBytes(organization.reclaimedBytes)}
            </dd>
          </div>
        </dl>
      </div>
      <div className="mt-3 overflow-x-auto rounded-xl border border-border/80 bg-background/40">
        <Table className="min-w-[36rem] table-fixed">
          <TableHeader>
            <TableRow className="bg-muted/35 hover:bg-muted/35">
              <TableHead className="w-28 pl-4 text-xs font-medium text-muted-foreground">
                类别
              </TableHead>
              {STATES.map((state) => (
                <TableHead
                  key={state.key}
                  className="w-1/4 text-xs font-medium text-muted-foreground"
                >
                  {state.label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {CATEGORIES.map((category) => (
              <TableRow key={category.key} className="hover:bg-muted/25">
                <TableHead className="pl-4 font-medium text-foreground">{category.label}</TableHead>
                {STATES.map((state) => {
                  const value = readState(organization[category.key], state.key);
                  return (
                    <TableCell
                      key={state.key}
                      title={byteTitle(value.bytes)}
                      className="text-muted-foreground tabular-nums"
                    >
                      {formatStorageUsage(value.count, value.bytes)}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}

export default function StorageStatsPage() {
  const [page, setPage] = usePageQuery();
  const [{ keyword }, updateQuery] = useListQueryState({ keyword: "" });
  const [searchText, setSearchText] = useListSearchDraft(keyword);
  const listQuery = useApiQuery(storageStatsQuery(page, keyword));
  const organizations = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;

  function handleSearch(): void {
    updateQuery({ keyword: searchText.trim() });
  }

  function handleClearSearch(): void {
    setSearchText("");
    updateQuery({ keyword: "" });
  }

  return (
    <AdminLayout title="存储占用">
      <div className="flex min-w-0 flex-1 flex-col rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] sm:p-6 dark:shadow-none">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <ClearableKeywordSearch
            value={searchText}
            placeholder="搜索组织名称"
            onChange={setSearchText}
            onSearch={handleSearch}
            onClear={handleClearSearch}
          />
        </div>
        {listQuery.isError && !listQuery.data ? (
          <Button variant="outline" className="self-start" onClick={() => void listQuery.refetch()}>
            加载失败，重试
          </Button>
        ) : listQuery.isLoading ? (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" />
            加载中...
          </div>
        ) : organizations.length === 0 ? (
          <EmptyState
            icon={<HardDrive className="size-5 text-muted-foreground" />}
            title="暂无组织"
            description="当前没有符合条件的组织。"
            className="my-auto"
          />
        ) : (
          <>
            {organizations.map((organization) => (
              <OrganizationStorage key={organization.id} organization={organization} />
            ))}
            <PaginationBar
              variant="page"
              unit="个组织"
              page={page}
              pageSize={PAGE_SIZE}
              total={total}
              disabled={listQuery.isLoading}
              onPageChange={setPage}
              className="pt-4"
            />
          </>
        )}
      </div>
    </AdminLayout>
  );
}
