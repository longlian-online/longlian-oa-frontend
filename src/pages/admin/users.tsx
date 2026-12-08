import { useState, type ComponentProps, type ComponentType } from "react";
import { Loader2, RotateCcw, ShieldCheck } from "lucide-react";

import { useApiMutation, useApiQuery } from "@/hooks/queries/useApiQuery";
import { useListQueryState, useListSearchDraft } from "@/hooks/useListQueryState";
import { usePageQuery } from "@/hooks/usePageQuery";
import { resetAdminUserMfa } from "@/api/admin";
import AdminLayout from "@/components/AdminLayout";
import EmptyState from "@/components/EmptyState";
import KeywordSearch from "@/components/KeywordSearch";
import ListPageLayout from "@/components/ListPageLayout";
import PaginationBar from "@/components/PaginationBar";
import { $tip } from "@/components/tip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatDate } from "@/lib/format";
import { ADMIN_PAGE_SIZE as PAGE_SIZE, adminUsersQuery } from "@/queries/admin";
import type { AdminUserSecurityVO } from "@/types/admin";

const ClearableKeywordSearch: ComponentType<
  ComponentProps<typeof KeywordSearch> & { onClear?: () => void }
> = KeywordSearch;

export default function AdminUsersSecurityPage() {
  const [page, setPage] = usePageQuery();
  const [{ keyword }, updateQuery] = useListQueryState({ keyword: "" });
  const [searchText, setSearchText] = useListSearchDraft(keyword);
  const [resetTarget, setResetTarget] = useState<AdminUserSecurityVO | null>(null);
  const [resetReason, setResetReason] = useState("");

  const listQuery = useApiQuery(adminUsersQuery(page, keyword));
  const resetMutation = useApiMutation<
    Awaited<ReturnType<typeof resetAdminUserMfa>>,
    Parameters<typeof resetAdminUserMfa>
  >({
    mutationFn: (args) => resetAdminUserMfa(...args),
    invalidate: [["adminUsers"]],
    scope: "admin",
  });

  const users = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;

  function handleSearch(): void {
    updateQuery({ keyword: searchText.trim() });
  }

  function handleClearSearch(): void {
    setSearchText("");
    updateQuery({ keyword: "" });
  }

  async function handleConfirmReset(): Promise<void> {
    if (!resetTarget) return;
    const reason = resetReason.trim();
    if (!reason) {
      $tip("请填写重置原因", "error");
      return;
    }
    try {
      await resetMutation.mutateAsync([resetTarget.id, reason]);
      $tip(`已重置「${resetTarget.username}」的两步验证`, "success");
      setResetTarget(null);
      setResetReason("");
    } catch {
      /* QueryClient 统一显示错误，保留已填写原因。 */
    }
  }

  return (
    <AdminLayout title="用户安全">
      <ListPageLayout className="gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ClearableKeywordSearch
            value={searchText}
            placeholder="搜索用户名、昵称或邮箱"
            onChange={setSearchText}
            onSearch={handleSearch}
            onClear={handleClearSearch}
          />
          <div className="text-sm text-muted-foreground tabular-nums">共 {total} 位用户</div>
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
        ) : users.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="size-5 text-muted-foreground" />}
            title="暂无用户"
            description="当前没有符合条件的用户。"
            className="my-auto"
          />
        ) : (
          <>
            <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/35 hover:bg-muted/35">
                    <TableHead className="pl-5 text-xs font-medium text-muted-foreground">
                      用户名
                    </TableHead>
                    <TableHead className="text-xs font-medium text-muted-foreground">
                      昵称
                    </TableHead>
                    <TableHead className="text-xs font-medium text-muted-foreground">
                      邮箱
                    </TableHead>
                    <TableHead className="text-xs font-medium text-muted-foreground">
                      两步验证
                    </TableHead>
                    <TableHead className="text-xs font-medium text-muted-foreground">
                      创建时间
                    </TableHead>
                    <TableHead className="pr-5 text-right text-xs font-medium text-muted-foreground">
                      操作
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((user) => (
                    <TableRow key={user.id} className="hover:bg-muted/25">
                      <TableCell className="py-3.5 pl-5 font-medium text-foreground">
                        {user.username}
                      </TableCell>
                      <TableCell className="py-3.5 text-foreground">
                        {user.nickname || "-"}
                      </TableCell>
                      <TableCell className="py-3.5 text-muted-foreground">
                        {user.email || "-"}
                      </TableCell>
                      <TableCell className="py-3.5">
                        <Badge
                          variant="outline"
                          className={
                            user.mfaEnabled
                              ? "border-status-success/20 bg-status-success-soft text-status-success"
                              : "border-border bg-muted/60 text-muted-foreground"
                          }
                        >
                          {user.mfaEnabled ? "已开启" : "未开启"}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-3.5 text-muted-foreground tabular-nums">
                        {formatDate(user.createdAt)}
                      </TableCell>
                      <TableCell className="py-3.5 pr-5 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={!user.mfaEnabled}
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                          onClick={() => {
                            setResetTarget(user);
                            setResetReason("");
                          }}
                        >
                          <RotateCcw className="size-4" />
                          重置 2FA
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <PaginationBar
              variant="page"
              unit="位用户"
              page={page}
              pageSize={PAGE_SIZE}
              total={total}
              disabled={listQuery.isLoading}
              onPageChange={setPage}
            />
          </>
        )}
      </ListPageLayout>

      <Dialog
        open={resetTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setResetTarget(null);
            setResetReason("");
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>重置用户两步验证</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <p className="text-sm text-muted-foreground">
              将清空「<span className="font-medium text-foreground">{resetTarget?.username}</span>
              」的两步验证配置与恢复码，并强制退出其全部设备的登录会话。
            </p>
            <div className="grid gap-2">
              <Label htmlFor="reset-user-mfa-reason">重置原因 *</Label>
              <Textarea
                id="reset-user-mfa-reason"
                value={resetReason}
                onChange={(event) => setResetReason(event.target.value)}
                maxLength={500}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setResetTarget(null);
                setResetReason("");
              }}
            >
              取消
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={resetMutation.isPending}
              onClick={() => void handleConfirmReset()}
            >
              {resetMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              确认重置
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
