import { useState, type ComponentProps, type ComponentType } from "react";
import { Ban, Building2, CheckCircle2, Copy, KeyRound, Loader2 } from "lucide-react";

import { useApiQuery, useApiMutation } from "@/hooks/queries/useApiQuery";
import { usePageQuery } from "@/hooks/usePageQuery";
import { useAdminPermission } from "@/hooks/usePermission";
import { useListQueryState, useListSearchDraft } from "@/hooks/useListQueryState";
import { changeAdminOrganizationStatus, createOrganizationInviteCode } from "@/api/admin";
import AdminLayout from "@/components/AdminLayout";
import InviteExpiryField from "@/components/InviteExpiryField";
import EmptyState from "@/components/EmptyState";
import KeywordSearch from "@/components/KeywordSearch";
import ListPageLayout from "@/components/ListPageLayout";
import PaginationBar from "@/components/PaginationBar";
import StableButtonLabel from "@/components/StableButtonLabel";
import { $tip } from "@/components/tip";
import { formatDate } from "@/lib/format";
import { defaultInviteExpiry, toInviteExpiredAt } from "@/lib/inviteExpiry";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { ADMIN_PAGE_SIZE as PAGE_SIZE, adminOrganizationsQuery } from "@/queries/admin";
import type { AdminInviteCodeVO, AdminOrganizationVO } from "@/types/admin";
import type { GenerateInviteCodeDTO, OrganizationResourceStatus } from "@/types/organizationAdmin";

const ClearableKeywordSearch: ComponentType<
  ComponentProps<typeof KeywordSearch> & { onClear?: () => void }
> = KeywordSearch;

export default function AdminOrganizationsPage() {
  const { isRootAdmin } = useAdminPermission();
  const changeAdminOrganizationStatusMutation = useApiMutation<
    Awaited<ReturnType<typeof changeAdminOrganizationStatus>>,
    Parameters<typeof changeAdminOrganizationStatus>
  >({
    mutationFn: (args) => changeAdminOrganizationStatus(...args),
    invalidate: [["adminOrganizations"]],
    scope: "admin",
  });
  const createOrganizationInviteCodeMutation = useApiMutation<
    AdminInviteCodeVO,
    [GenerateInviteCodeDTO]
  >({
    mutationFn: ([dto]) => createOrganizationInviteCode(dto),
    invalidate: [["adminOrganizations"]],
    scope: "admin",
  });
  const [page, setPage] = usePageQuery();
  const [{ keyword }, updateQuery] = useListQueryState({ keyword: "" });
  const [searchText, setSearchText] = useListSearchDraft(keyword);
  const invite = createOrganizationInviteCodeMutation.data;
  const [expiredAt, setExpiredAt] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const workingId =
    (changeAdminOrganizationStatusMutation.isPending
      ? String(changeAdminOrganizationStatusMutation.variables?.[0] ?? "new")
      : null) ?? (createOrganizationInviteCodeMutation.isPending ? "new" : null);

  const listQuery = useApiQuery(adminOrganizationsQuery(page, keyword));
  const organizations = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;

  function handleSearch(): void {
    updateQuery({ keyword: searchText.trim() });
  }

  function handleClearSearch(): void {
    setSearchText("");
    updateQuery({ keyword: "" });
  }

  async function handleStatusChange(organization: AdminOrganizationVO): Promise<void> {
    try {
      const nextStatus: OrganizationResourceStatus =
        organization.status === "ENABLED" ? "DISABLED" : "ENABLED";
      await changeAdminOrganizationStatusMutation.mutateAsync([organization.id, nextStatus]);
      $tip(nextStatus === "ENABLED" ? "组织已启用" : "组织已禁用", "success");
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  const selectedExpiry = toInviteExpiredAt(expiredAt);

  function handleInviteOpenChange(nextOpen: boolean): void {
    setInviteOpen(nextOpen);
    if (nextOpen) {
      setExpiredAt(defaultInviteExpiry());
    } else {
      setExpiredAt("");
      createOrganizationInviteCodeMutation.reset();
    }
  }

  async function handleCreateInvite(): Promise<void> {
    if (!selectedExpiry) {
      $tip("请选择晚于当前时间的到期时间", "error");
      return;
    }
    try {
      await createOrganizationInviteCodeMutation.mutateAsync([{ expiredAt: selectedExpiry }]);
      $tip("创建组织邀请码已生成", "success");
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  async function handleCopy(): Promise<void> {
    if (!invite?.inviteCode) return;
    try {
      await navigator.clipboard.writeText(invite.inviteCode);
      $tip("邀请码已复制", "success");
    } catch {
      $tip("复制失败，请手动复制", "error");
    }
  }

  return (
    <AdminLayout title="组织管理">
      <ListPageLayout className="gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <ClearableKeywordSearch
              value={searchText}
              placeholder="搜索组织名称"
              onChange={setSearchText}
              onSearch={handleSearch}
              onClear={handleClearSearch}
            />
          </div>
          {isRootAdmin && (
            <Button
              type="button"
              disabled={createOrganizationInviteCodeMutation.isPending}
              onClick={() => handleInviteOpenChange(true)}
            >
              <KeyRound className="size-4" />
              生成创建邀请码
            </Button>
          )}
        </div>
        {listQuery.isError && !listQuery.data ? (
          <Button variant="outline" className="self-start" onClick={() => void listQuery.refetch()}>
            加载失败，重试
          </Button>
        ) : loading ? (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" />
            加载中...
          </div>
        ) : organizations.length === 0 ? (
          <EmptyState
            icon={<Building2 className="size-5 text-muted-foreground" />}
            title="暂无组织"
            description="当前没有符合条件的组织。"
            className="my-auto"
          />
        ) : (
          <>
            <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
              <Table className="min-w-[38rem] table-fixed">
                <TableHeader>
                  <TableRow className="bg-muted/35 hover:bg-muted/35">
                    <TableHead className="w-[44%] pl-5 text-xs font-medium text-muted-foreground">
                      组织
                    </TableHead>
                    <TableHead className="w-[16%] text-xs font-medium text-muted-foreground">
                      状态
                    </TableHead>
                    <TableHead className="w-[24%] text-xs font-medium text-muted-foreground">
                      创建时间
                    </TableHead>
                    <TableHead className="w-[16%] pr-5 text-right text-xs font-medium text-muted-foreground">
                      操作
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {organizations.map((organization) => (
                    <TableRow key={organization.id} className="hover:bg-muted/25">
                      <TableCell
                        className="max-w-72 truncate py-3.5 pl-5 font-medium text-foreground"
                        title={organization.name}
                      >
                        {organization.name}
                      </TableCell>
                      <TableCell className="py-3.5">
                        <Badge
                          variant="outline"
                          className={
                            organization.status === "ENABLED"
                              ? "border-status-success/20 bg-status-success-soft text-status-success"
                              : "border-border bg-muted/70 text-muted-foreground"
                          }
                        >
                          {organization.status === "ENABLED" ? "启用" : "禁用"}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-3.5 text-muted-foreground tabular-nums">
                        {formatDate(organization.createdAt)}
                      </TableCell>
                      <TableCell className="py-3.5 pr-5 text-right">
                        {isRootAdmin && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={
                              organization.status === "DISABLED" ? "启用组织" : "禁用组织"
                            }
                            title={organization.status === "DISABLED" ? "启用组织" : "禁用组织"}
                            disabled={workingId === organization.id}
                            className={
                              organization.status === "DISABLED"
                                ? "text-muted-foreground"
                                : "text-destructive hover:bg-destructive/10 hover:text-destructive"
                            }
                            onClick={() => void handleStatusChange(organization)}
                          >
                            {workingId === organization.id ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : organization.status === "DISABLED" ? (
                              <CheckCircle2 className="size-4" />
                            ) : (
                              <Ban className="size-4" />
                            )}
                            {organization.status === "ENABLED" ? "禁用" : "启用"}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <PaginationBar
              variant="page"
              unit="个组织"
              page={page}
              pageSize={PAGE_SIZE}
              total={total}
              disabled={loading}
              onPageChange={setPage}
            />
          </>
        )}
      </ListPageLayout>
      <Dialog open={inviteOpen} onOpenChange={handleInviteOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>创建组织邀请码</DialogTitle>
          </DialogHeader>
          <div className="@container flex min-w-0 flex-col gap-3">
            <InviteExpiryField
              value={expiredAt}
              disabled={createOrganizationInviteCodeMutation.isPending}
              onChange={setExpiredAt}
            />
            {invite?.inviteCode ? (
              <div className="flex min-w-0 flex-col gap-3">
                <div className="flex min-w-0 items-center justify-between gap-3 rounded-xl bg-muted/25 px-4 py-3 dark:bg-muted/20">
                  <code className="min-w-0 flex-1 font-mono font-medium tracking-widest break-all text-foreground select-all">
                    {invite.inviteCode}
                  </code>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0 rounded-full"
                    onClick={() => void handleCopy()}
                  >
                    <Copy className="size-4" />
                    复制
                  </Button>
                </div>
                <p className="text-sm text-muted-foreground tabular-nums">
                  有效期至 {formatDate(invite.expireAt)}。
                </p>
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={() => handleInviteOpenChange(false)}
            >
              关闭
            </Button>
            <Button
              type="button"
              className="rounded-full"
              disabled={createOrganizationInviteCodeMutation.isPending || !selectedExpiry}
              onClick={() => void handleCreateInvite()}
            >
              <StableButtonLabel
                active={invite?.inviteCode ? "重新生成" : "生成邀请码"}
                labels={["生成邀请码", "重新生成"]}
                loading={createOrganizationInviteCodeMutation.isPending}
              />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
