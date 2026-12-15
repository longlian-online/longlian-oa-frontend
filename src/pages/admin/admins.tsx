import { useState } from "react";
import { Loader2, Lock, Plus, Trash2, UserRound } from "lucide-react";

import { useApiQuery, useApiMutation } from "@/hooks/queries/useApiQuery";
import { useConfirm } from "@/hooks/useConfirm";
import { usePageQuery } from "@/hooks/usePageQuery";
import { useAdminPermission } from "@/hooks/usePermission";
import { createAdmin, deleteAdmin } from "@/api/admin";
import AdminLayout from "@/components/AdminLayout";
import { DocFieldRow } from "@/components/DocForm";
import EmptyState from "@/components/EmptyState";
import ListPageLayout from "@/components/ListPageLayout";
import PaginationBar from "@/components/PaginationBar";
import StableButtonLabel from "@/components/StableButtonLabel";
import { $tip } from "@/components/tip";
import { DOC_INPUT_CLASS } from "@/lib/formStyles";
import { formatDate, formatNumber } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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

import { ADMIN_PAGE_SIZE as PAGE_SIZE, adminListQuery } from "@/queries/admin";
import type { AdminCreateDTO, AdminVO } from "@/types/admin";

function formatAdminRole(role?: string): string {
  const normalized = role?.trim().toLowerCase() ?? "";
  if (normalized === "root") return "超级管理员";
  if (!normalized || normalized === "normal") return "管理员";
  return role!.trim();
}

export default function AdminsPage() {
  const { isRootAdmin } = useAdminPermission();
  const createAdminMutation = useApiMutation<
    Awaited<ReturnType<typeof createAdmin>>,
    Parameters<typeof createAdmin>
  >({ mutationFn: (args) => createAdmin(...args), invalidate: [["adminAdmins"]], scope: "admin" });
  const deleteAdminMutation = useApiMutation<
    Awaited<ReturnType<typeof deleteAdmin>>,
    Parameters<typeof deleteAdmin>
  >({ mutationFn: (args) => deleteAdmin(...args), invalidate: [["adminAdmins"]], scope: "admin" });
  const confirm = useConfirm();
  const [page, setPage] = usePageQuery();
  const saving = createAdminMutation.isPending || deleteAdminMutation.isPending;
  const deletingId = deleteAdminMutation.isPending
    ? String(deleteAdminMutation.variables?.[0] ?? "")
    : null;
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<AdminCreateDTO>({ username: "", password: "" });

  const listQuery = useApiQuery(adminListQuery(page));
  const admins = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;

  async function handleCreate(): Promise<void> {
    try {
      const trimmedUsername = form.username.trim();
      const trimmedPassword = form.password.trim();
      if (!trimmedUsername) {
        $tip("请输入管理员账号", "error");
        return;
      }
      if (trimmedUsername.length > 32) {
        $tip("账号最多 32 个字符", "error");
        return;
      }
      if (trimmedPassword.length < 6 || form.password.length > 64) {
        $tip("密码需为 6 至 64 个非空字符", "error");
        return;
      }
      await createAdminMutation.mutateAsync([
        { username: trimmedUsername, password: form.password },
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
      if (admins.length === 1 && page > 1) setPage(page - 1);
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  return (
    <AdminLayout title="管理员管理">
      <ListPageLayout className="gap-5">
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm text-muted-foreground tabular-nums">
            共 {formatNumber(total)} 位管理员
          </div>
          {isRootAdmin && (
            <Button type="button" onClick={() => setDialogOpen(true)}>
              <Plus className="size-4" />
              新增管理员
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
              <Table className="min-w-[44rem] table-fixed">
                <TableHeader>
                  <TableRow className="bg-muted/35 hover:bg-muted/35">
                    <TableHead className="w-[26%] pl-5 text-xs font-medium text-muted-foreground">
                      账号
                    </TableHead>
                    <TableHead className="w-[16%] text-xs font-medium text-muted-foreground">
                      角色
                    </TableHead>
                    <TableHead className="w-[22%] text-xs font-medium text-muted-foreground">
                      创建时间
                    </TableHead>
                    <TableHead className="w-[22%] text-xs font-medium text-muted-foreground">
                      最后登录
                    </TableHead>
                    <TableHead className="w-[14%] pr-5 text-right text-xs font-medium text-muted-foreground">
                      操作
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {admins.map((admin) => {
                    const roleLabel = formatAdminRole(admin.role);
                    const isDeleting = deletingId === admin.id;
                    return (
                      <TableRow key={admin.id} className="hover:bg-muted/25">
                        <TableCell
                          className="max-w-64 truncate py-3.5 pl-5 font-medium text-foreground"
                          title={admin.username}
                        >
                          {admin.username}
                        </TableCell>
                        <TableCell className="py-3.5">
                          <Badge
                            variant="outline"
                            title={roleLabel}
                            className="max-w-36 truncate border-border bg-muted/60 text-foreground"
                          >
                            {roleLabel}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-3.5 text-muted-foreground tabular-nums">
                          {formatDate(admin.createdAt)}
                        </TableCell>
                        <TableCell className="py-3.5 text-muted-foreground tabular-nums">
                          {formatDate(admin.lastLoginAt)}
                        </TableCell>
                        <TableCell className="py-3.5 pr-5 text-right">
                          {isRootAdmin && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={isDeleting}
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => void handleDelete(admin)}
                            >
                              {isDeleting ? (
                                <Loader2 className="size-4 animate-spin" />
                              ) : (
                                <Trash2 className="size-4 text-destructive" />
                              )}
                              删除
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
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
          <div className="@container flex flex-col gap-0.5">
            <DocFieldRow
              label="账号"
              htmlFor="admin-account"
              icon={<UserRound className="size-3.5" />}
              required
              compact
            >
              <Input
                id="admin-account"
                value={form.username}
                className={DOC_INPUT_CLASS}
                onChange={(event) =>
                  setForm((current) => ({ ...current, username: event.target.value }))
                }
                maxLength={32}
              />
            </DocFieldRow>
            <DocFieldRow
              label="密码"
              htmlFor="admin-password"
              icon={<Lock className="size-3.5" />}
              required
              compact
            >
              <Input
                id="admin-password"
                type="password"
                value={form.password}
                className={DOC_INPUT_CLASS}
                onChange={(event) =>
                  setForm((current) => ({ ...current, password: event.target.value }))
                }
                maxLength={64}
              />
            </DocFieldRow>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={() => setDialogOpen(false)}
            >
              取消
            </Button>
            <Button
              type="button"
              className="rounded-full"
              disabled={saving}
              onClick={() => void handleCreate()}
            >
              <StableButtonLabel active="创建管理员" loading={saving} />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
