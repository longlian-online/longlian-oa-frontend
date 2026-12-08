import { useState } from "react";
import { Loader2, Plus, RotateCcw, Trash2, UserRound } from "lucide-react";

import { useApiQuery, useApiMutation } from "@/hooks/queries/useApiQuery";
import { useConfirm } from "@/hooks/useConfirm";
import { usePageQuery } from "@/hooks/usePageQuery";
import { createAdmin, deleteAdmin, resetAdminAccountMfa } from "@/api/admin";
import AdminLayout from "@/components/AdminLayout";
import EmptyState from "@/components/EmptyState";
import ListPageLayout from "@/components/ListPageLayout";
import PaginationBar from "@/components/PaginationBar";
import { $tip } from "@/components/tip";
import { formatDate } from "@/lib/format";
import { getAdminId, getAdminRole } from "@/lib/session";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

import { ADMIN_PAGE_SIZE as PAGE_SIZE, adminListQuery } from "@/queries/admin";
import type { AdminCreateDTO, AdminVO } from "@/types/admin";

export default function AdminsPage() {
  const createAdminMutation = useApiMutation<
    Awaited<ReturnType<typeof createAdmin>>,
    Parameters<typeof createAdmin>
  >({ mutationFn: (args) => createAdmin(...args), invalidate: [["adminAdmins"]], scope: "admin" });
  const deleteAdminMutation = useApiMutation<
    Awaited<ReturnType<typeof deleteAdmin>>,
    Parameters<typeof deleteAdmin>
  >({ mutationFn: (args) => deleteAdmin(...args), invalidate: [["adminAdmins"]], scope: "admin" });
  const resetMfaMutation = useApiMutation<
    Awaited<ReturnType<typeof resetAdminAccountMfa>>,
    Parameters<typeof resetAdminAccountMfa>
  >({
    mutationFn: (args) => resetAdminAccountMfa(...args),
    invalidate: [["adminAdmins"]],
    scope: "admin",
  });
  const confirm = useConfirm();
  const [page, setPage] = usePageQuery();
  const saving =
    createAdminMutation.isPending || deleteAdminMutation.isPending || resetMfaMutation.isPending;
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<AdminCreateDTO>({ username: "", password: "" });
  const [resetTarget, setResetTarget] = useState<AdminVO | null>(null);
  const [resetReason, setResetReason] = useState("");
  const currentAdminId = getAdminId();
  const isRootAdmin = getAdminRole() === "root";

  const listQuery = useApiQuery(adminListQuery(page));
  const admins = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;

  async function handleCreate(): Promise<void> {
    try {
      if (!form.username.trim() || form.password.length < 6) {
        $tip("请输入账号和至少 6 位密码", "error");
        return;
      }
      await createAdminMutation.mutateAsync([
        { username: form.username.trim(), password: form.password },
      ]);
      $tip("管理员已创建", "success");
      setDialogOpen(false);
      setForm({ username: "", password: "" });
      setPage(1);
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  async function handleDelete(admin: AdminVO): Promise<void> {
    try {
      const confirmed = await confirm({
        title: "删除管理员？",
        description: `确定删除管理员「${admin.username}」吗？`,
        confirmText: "删除",
        variant: "destructive",
      });
      if (!confirmed) return;
      await deleteAdminMutation.mutateAsync([admin.id]);
      $tip("管理员已删除", "success");
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  async function handleConfirmResetMfa(): Promise<void> {
    if (!resetTarget) return;
    const reason = resetReason.trim();
    if (!reason) {
      $tip("请填写重置原因", "error");
      return;
    }
    try {
      await resetMfaMutation.mutateAsync([resetTarget.id, reason]);
      $tip(`已重置管理员「${resetTarget.username}」的两步验证`, "success");
      setResetTarget(null);
      setResetReason("");
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  return (
    <AdminLayout title="管理员管理">
      <ListPageLayout className="gap-5">
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm text-muted-foreground tabular-nums">共 {total} 位管理员</div>
          <Button type="button" onClick={() => setDialogOpen(true)}>
            <Plus className="size-4" />
            新增管理员
          </Button>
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
        ) : admins.length === 0 ? (
          <EmptyState
            icon={<UserRound className="size-5 text-muted-foreground" />}
            title="暂无管理员"
            description="创建一个系统管理员开始使用管理端。"
            className="my-auto"
          />
        ) : (
          <>
            <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/35 hover:bg-muted/35">
                    <TableHead className="pl-5 text-xs font-medium text-muted-foreground">
                      账号
                    </TableHead>
                    <TableHead className="text-xs font-medium text-muted-foreground">
                      角色
                    </TableHead>
                    <TableHead className="text-xs font-medium text-muted-foreground">
                      两步验证
                    </TableHead>
                    <TableHead className="text-xs font-medium text-muted-foreground">
                      创建时间
                    </TableHead>
                    <TableHead className="text-xs font-medium text-muted-foreground">
                      最后登录
                    </TableHead>
                    <TableHead className="pr-5 text-right text-xs font-medium text-muted-foreground">
                      操作
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {admins.map((admin) => (
                    <TableRow key={admin.id} className="hover:bg-muted/25">
                      <TableCell className="py-3.5 pl-5 font-medium text-foreground">
                        {admin.username}
                      </TableCell>
                      <TableCell className="py-3.5">
                        <Badge
                          variant="outline"
                          className="border-border bg-muted/60 text-foreground"
                        >
                          {admin.role === "root" ? "超级管理员" : "管理员"}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-3.5">
                        <Badge
                          variant="outline"
                          className={
                            admin.mfaEnabled
                              ? "border-status-success/20 bg-status-success-soft text-status-success"
                              : "border-border bg-muted/60 text-muted-foreground"
                          }
                        >
                          {admin.mfaEnabled ? "已开启" : "未开启"}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-3.5 text-muted-foreground tabular-nums">
                        {formatDate(admin.createdAt)}
                      </TableCell>
                      <TableCell className="py-3.5 text-muted-foreground tabular-nums">
                        {formatDate(admin.lastLoginAt)}
                      </TableCell>
                      <TableCell className="py-3.5 pr-5 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          {isRootAdmin && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={!admin.mfaEnabled || admin.id === currentAdminId}
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                              onClick={() => {
                                setResetTarget(admin);
                                setResetReason("");
                              }}
                            >
                              <RotateCcw className="size-4" />
                              重置 2FA
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => void handleDelete(admin)}
                          >
                            <Trash2 className="size-4 text-destructive" />
                            删除
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <PaginationBar
              variant="page"
              unit="位管理员"
              page={page}
              pageSize={PAGE_SIZE}
              total={total}
              disabled={loading}
              onPageChange={setPage}
            />
          </>
        )}
      </ListPageLayout>
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>新增管理员</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="admin-account">账号</Label>
              <Input
                id="admin-account"
                value={form.username}
                onChange={(event) =>
                  setForm((current) => ({ ...current, username: event.target.value }))
                }
                maxLength={32}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="admin-password">密码</Label>
              <Input
                id="admin-password"
                type="password"
                value={form.password}
                onChange={(event) =>
                  setForm((current) => ({ ...current, password: event.target.value }))
                }
                maxLength={64}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
              取消
            </Button>
            <Button type="button" disabled={saving} onClick={() => void handleCreate()}>
              {saving && <Loader2 className="size-4 animate-spin" />}创建管理员
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
            <DialogTitle>重置管理员两步验证</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <p className="text-sm text-muted-foreground">
              将清空管理员「
              <span className="font-medium text-foreground">{resetTarget?.username}</span>
              」的两步验证配置与恢复码，并强制退出其当前登录会话。
            </p>
            <div className="grid gap-2">
              <Label htmlFor="reset-admin-mfa-reason">重置原因 *</Label>
              <Textarea
                id="reset-admin-mfa-reason"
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
              disabled={resetMfaMutation.isPending}
              onClick={() => void handleConfirmResetMfa()}
            >
              {resetMfaMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              确认重置
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
