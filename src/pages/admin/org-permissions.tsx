import { useMemo, useState, type FormEvent, type ReactElement } from "react";
import { Loader2, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";

import {
  createAdminOrgPermission,
  deleteAdminOrgPermission,
  listAdminOrgPermissions,
  updateAdminOrgPermission,
  updateAdminOrgPermissionStatus,
} from "@/api/admin";
import AdminLayout from "@/components/AdminLayout";
import { $tip } from "@/components/tip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useApiMutation, useApiQuery } from "@/hooks/queries/useApiQuery";
import { useConfirm } from "@/hooks/useConfirm";
import type { OrganizationResourceStatus, OrgPermissionVO } from "@/types/organizationAdmin";

type StatusFilter = "ALL" | OrganizationResourceStatus;

interface PermissionFormState {
  code: string;
  name: string;
  groupName: string;
  description: string;
  sortOrder: string;
}

const EMPTY_FORM: PermissionFormState = {
  code: "",
  name: "",
  groupName: "",
  description: "",
  sortOrder: "0",
};

export default function AdminOrgPermissionsPage(): ReactElement {
  const confirm = useConfirm();
  const [keyword, setKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [editing, setEditing] = useState<OrgPermissionVO | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<PermissionFormState>(EMPTY_FORM);

  const permissionsQuery = useApiQuery({
    scope: "admin",
    key: ["adminOrgPermissions", keyword.trim(), statusFilter],
    queryFn: () =>
      listAdminOrgPermissions({
        keyword: keyword.trim() || undefined,
        status: statusFilter === "ALL" ? undefined : statusFilter,
      }),
  });

  const createMutation = useApiMutation({
    scope: "admin",
    mutationFn: createAdminOrgPermission,
    invalidate: [["adminOrgPermissions"]],
  });

  const updateMutation = useApiMutation({
    scope: "admin",
    mutationFn: ({
      id,
      dto,
    }: {
      id: string;
      dto: Parameters<typeof updateAdminOrgPermission>[1];
    }) => updateAdminOrgPermission(id, dto),
    invalidate: [["adminOrgPermissions"]],
  });

  const statusMutation = useApiMutation({
    scope: "admin",
    mutationFn: ({ id, status }: { id: string; status: OrganizationResourceStatus }) =>
      updateAdminOrgPermissionStatus(id, status),
    invalidate: [["adminOrgPermissions"]],
  });

  const deleteMutation = useApiMutation({
    scope: "admin",
    mutationFn: deleteAdminOrgPermission,
    invalidate: [["adminOrgPermissions"]],
  });

  const permissions = permissionsQuery.data ?? [];
  const existingGroups = useMemo(
    () => Array.from(new Set(permissions.map((item) => item.groupName).filter(Boolean))),
    [permissions],
  );
  const saving = createMutation.isPending || updateMutation.isPending;

  function openCreateDialog(): void {
    setEditing(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  }

  function openEditDialog(item: OrgPermissionVO): void {
    setEditing(item);
    setForm({
      code: item.code,
      name: item.name,
      groupName: item.groupName,
      description: item.description ?? "",
      sortOrder: String(item.sortOrder ?? 0),
    });
    setDialogOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const parsedSort = Number.parseInt(form.sortOrder.trim() || "0", 10);
    if (Number.isNaN(parsedSort)) {
      $tip("排序必须为整数", "error");
      return;
    }
    try {
      if (editing) {
        await updateMutation.mutateAsync({
          id: editing.id,
          dto: {
            name: form.name.trim(),
            groupName: form.groupName.trim(),
            description: form.description.trim() || undefined,
            sortOrder: parsedSort,
          },
        });
        $tip("权限已更新", "success");
      } else {
        await createMutation.mutateAsync({
          code: form.code.trim(),
          name: form.name.trim(),
          groupName: form.groupName.trim(),
          description: form.description.trim() || undefined,
          sortOrder: parsedSort,
        });
        $tip("权限已新增", "success");
      }
      setDialogOpen(false);
    } catch {
      /* 错误提示由全局 Mutation 处理 */
    }
  }

  async function handleToggleStatus(item: OrgPermissionVO): Promise<void> {
    const nextStatus: OrganizationResourceStatus =
      item.status === "ENABLED" ? "DISABLED" : "ENABLED";
    const confirmed = await confirm({
      title: nextStatus === "DISABLED" ? "停用组织权限" : "启用组织权限",
      description:
        nextStatus === "DISABLED"
          ? `停用「${item.name}（${item.code}）」后，所有组织（含组织所有者）将暂时无法访问对应能力。确定停用吗？`
          : `确定重新启用「${item.name}（${item.code}）」吗？`,
      confirmText: nextStatus === "DISABLED" ? "确认停用" : "确认启用",
      variant: nextStatus === "DISABLED" ? "destructive" : "default",
    });
    if (!confirmed) return;
    try {
      await statusMutation.mutateAsync({ id: item.id, status: nextStatus });
      $tip(nextStatus === "DISABLED" ? "权限已停用" : "权限已启用", "success");
    } catch {
      /* 错误提示由全局 Mutation 处理 */
    }
  }

  async function handleDelete(item: OrgPermissionVO): Promise<void> {
    const confirmed = await confirm({
      title: "删除组织权限",
      description: `确定删除「${item.name}（${item.code}）」吗？删除后将无法在组织角色中配置。`,
      confirmText: "确认删除",
      variant: "destructive",
    });
    if (!confirmed) return;
    try {
      await deleteMutation.mutateAsync(item.id);
      $tip("权限已删除", "success");
    } catch {
      /* 错误提示由全局 Mutation 处理 */
    }
  }

  return (
    <AdminLayout title="组织权限">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-medium text-foreground">组织权限目录</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              维护组织管理端可分配的权限码。停用权限后将立即对所有组织生效。
            </p>
          </div>
          <Button type="button" onClick={openCreateDialog}>
            <Plus className="size-4" aria-hidden="true" />
            新增权限
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="搜索权限名称或编码..."
            className="w-64"
          />
          <Select
            value={statusFilter}
            onValueChange={(value) => {
              if (!value) return;
              setStatusFilter(value as StatusFilter);
            }}
          >
            <SelectTrigger className="w-32">
              <SelectValue>
                {statusFilter === "ALL"
                  ? "全部状态"
                  : statusFilter === "ENABLED"
                    ? "已启用"
                    : "已停用"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">全部状态</SelectItem>
              <SelectItem value="ENABLED">已启用</SelectItem>
              <SelectItem value="DISABLED">已停用</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {permissionsQuery.isLoading ? (
            <div className="flex min-h-40 items-center justify-center text-sm text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin" />
              正在加载权限目录...
            </div>
          ) : permissions.length === 0 ? (
            <div className="flex min-h-40 flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
              <ShieldCheck className="size-8 text-muted-foreground/50" />
              <span>暂无符合条件的组织权限</span>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">权限名称 / 编码</TableHead>
                  <TableHead>分组</TableHead>
                  <TableHead>说明</TableHead>
                  <TableHead className="w-20 text-right">排序</TableHead>
                  <TableHead className="w-24 text-right">引用角色</TableHead>
                  <TableHead className="w-24">状态</TableHead>
                  <TableHead className="pr-5 text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {permissions.map((item) => {
                  const usedCount = item.usedRoleCount ?? 0;
                  const disabled = item.status === "DISABLED";
                  return (
                    <TableRow key={item.id}>
                      <TableCell className="py-3 pl-5">
                        <div className="font-medium text-foreground">{item.name}</div>
                        <code className="mt-0.5 inline-block text-xs text-muted-foreground">
                          {item.code}
                        </code>
                      </TableCell>
                      <TableCell className="py-3 text-muted-foreground">{item.groupName}</TableCell>
                      <TableCell className="max-w-xs truncate py-3 text-muted-foreground">
                        {item.description || "-"}
                      </TableCell>
                      <TableCell className="py-3 text-right tabular-nums text-muted-foreground">
                        {item.sortOrder}
                      </TableCell>
                      <TableCell className="py-3 text-right tabular-nums text-muted-foreground">
                        {usedCount}
                      </TableCell>
                      <TableCell className="py-3">
                        <Badge
                          variant="outline"
                          className={
                            disabled
                              ? "border-border bg-muted/70 text-muted-foreground"
                              : "border-status-success/20 bg-status-success-soft text-status-success"
                          }
                        >
                          {disabled ? "已停用" : "已启用"}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-3 pr-5 text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => openEditDialog(item)}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                            编辑
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => void handleToggleStatus(item)}
                          >
                            {disabled ? "启用" : "停用"}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={usedCount > 0}
                            title={usedCount > 0 ? "已被组织角色引用，无法删除" : "删除权限"}
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive disabled:text-muted-foreground"
                            onClick={() => void handleDelete(item)}
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                            删除
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "编辑组织权限" : "新增组织权限"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "权限编码创建后不可修改，仅可更新名称、分组、说明和排序。"
                : "权限编码需以小写字母开头，支持小写字母、数字、冒号、下划线和短横线。"}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => void handleSubmit(event)} className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="perm-code">权限编码</Label>
              <Input
                id="perm-code"
                value={form.code}
                disabled={Boolean(editing)}
                placeholder="例如：org:projects"
                onChange={(event) => setForm((prev) => ({ ...prev, code: event.target.value }))}
                required
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="perm-name">权限名称</Label>
              <Input
                id="perm-name"
                value={form.name}
                placeholder="例如：企划管理"
                maxLength={50}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="perm-group">所属分组</Label>
                <Input
                  id="perm-group"
                  list="org-permission-groups"
                  value={form.groupName}
                  placeholder="例如：内容与配置"
                  maxLength={32}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, groupName: event.target.value }))
                  }
                  required
                />
                <datalist id="org-permission-groups">
                  {existingGroups.map((group) => (
                    <option key={group} value={group} />
                  ))}
                </datalist>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="perm-sort">排序</Label>
                <Input
                  id="perm-sort"
                  type="number"
                  value={form.sortOrder}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, sortOrder: event.target.value }))
                  }
                />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="perm-desc">说明（选填）</Label>
              <Textarea
                id="perm-desc"
                value={form.description}
                placeholder="简要说明该权限对应的管理能力"
                maxLength={200}
                rows={3}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, description: event.target.value }))
                }
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => setDialogOpen(false)}
              >
                取消
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="size-4 animate-spin" />}
                保存
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
