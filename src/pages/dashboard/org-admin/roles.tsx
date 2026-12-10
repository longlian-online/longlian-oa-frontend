import { useEffect, useMemo, useState, type FormEvent, type ReactElement } from "react";
import { Check, Loader2, Plus, ShieldCheck, Trash2, Users } from "lucide-react";
import { Navigate } from "react-router";

import {
  createOrgRole,
  deleteOrgRole,
  listOrgAssignablePermissions,
  listOrgRoles,
  updateOrgRole,
} from "@/api/organizationAdmin";
import { DocTitleField } from "@/components/DocForm";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
import { $tip } from "@/components/tip";
import StableButtonLabel from "@/components/StableButtonLabel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useApiMutation, useApiQuery } from "@/hooks/queries/useApiQuery";
import { useConfirm } from "@/hooks/useConfirm";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import {
  DOC_FORM_CARD_CLASS,
  DOC_SECTION_LABEL_CLASS,
  DOC_SUB_PANEL_CLASS,
  DOC_TEXTAREA_CLASS,
  DOC_TITLE_INPUT_CLASS,
} from "@/lib/formStyles";
import { formatNumber } from "@/lib/format";
import { isOrganizationOwnerRole } from "@/lib/organizationRole";
import { cn } from "@/lib/utils";
import type { OrgPermissionVO, OrgRoleVO } from "@/types/organizationAdmin";

const NEW_ROLE_KEY = "__new__";

function OrganizationRolesContent(): ReactElement {
  const { role } = useCurrentUser();
  const confirm = useConfirm();

  const rolesQuery = useApiQuery({
    key: ["orgRoles"],
    queryFn: listOrgRoles,
  });

  const permissionsQuery = useApiQuery({
    key: ["orgAssignablePermissions"],
    queryFn: listOrgAssignablePermissions,
  });

  const createMutation = useApiMutation({
    mutationFn: createOrgRole,
    invalidate: [["orgRoles"], ["members"]],
  });

  const updateMutation = useApiMutation({
    mutationFn: ({ roleId, dto }: { roleId: string; dto: Parameters<typeof updateOrgRole>[1] }) =>
      updateOrgRole(roleId, dto),
    invalidate: [["orgRoles"], ["members"], ["organizations"]],
  });

  const deleteMutation = useApiMutation({
    mutationFn: deleteOrgRole,
    invalidate: [["orgRoles"], ["members"], ["organizations"]],
  });

  const roles = rolesQuery.data ?? [];
  const permissions = permissionsQuery.data ?? [];

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedPermissionCodes, setSelectedPermissionCodes] = useState<Set<string>>(new Set());

  const selectedRole: OrgRoleVO | null = useMemo(
    () =>
      selectedKey && selectedKey !== NEW_ROLE_KEY
        ? (roles.find((r) => r.id === selectedKey) ?? null)
        : null,
    [roles, selectedKey],
  );

  useEffect(() => {
    if (selectedKey === NEW_ROLE_KEY) return;
    if (selectedRole) {
      setName(selectedRole.name);
      setDescription(selectedRole.description ?? "");
      setSelectedPermissionCodes(new Set(selectedRole.permissions.map((p) => p.code)));
      return;
    }
    if (roles.length > 0 && selectedKey === null) {
      const first = roles[0];
      setSelectedKey(first.id);
      setName(first.name);
      setDescription(first.description ?? "");
      setSelectedPermissionCodes(new Set(first.permissions.map((p) => p.code)));
    }
  }, [roles, selectedKey, selectedRole]);

  const permissionGroups = useMemo(() => {
    const groups = new Map<string, OrgPermissionVO[]>();
    for (const perm of permissions) {
      const list = groups.get(perm.groupName) ?? [];
      list.push(perm);
      groups.set(perm.groupName, list);
    }
    return Array.from(groups.entries()).map(([groupName, items]) => ({ groupName, items }));
  }, [permissions]);

  if (!isOrganizationOwnerRole(role)) {
    return <Navigate to="/dashboard/org-admin" replace />;
  }

  function startCreateRole(): void {
    setSelectedKey(NEW_ROLE_KEY);
    setName("");
    setDescription("");
    setSelectedPermissionCodes(new Set());
  }

  function selectExistingRole(item: OrgRoleVO): void {
    setSelectedKey(item.id);
    setName(item.name);
    setDescription(item.description ?? "");
    setSelectedPermissionCodes(new Set(item.permissions.map((p) => p.code)));
  }

  function togglePermission(permissionCode: string): void {
    setSelectedPermissionCodes((prev) => {
      const next = new Set(prev);
      if (next.has(permissionCode)) next.delete(permissionCode);
      else next.add(permissionCode);
      return next;
    });
  }

  function toggleGroup(items: OrgPermissionVO[]): void {
    setSelectedPermissionCodes((prev) => {
      const allSelected = items.every((item) => prev.has(item.code));
      const next = new Set(prev);
      for (const item of items) {
        if (allSelected) next.delete(item.code);
        else next.add(item.code);
      }
      return next;
    });
  }

  async function handleSave(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      $tip("请输入角色名称", "error");
      return;
    }
    const payload = {
      name: trimmedName,
      description: description.trim() || undefined,
      permissionCodes: Array.from(selectedPermissionCodes),
    };
    try {
      if (selectedKey === NEW_ROLE_KEY || !selectedRole) {
        const created = await createMutation.mutateAsync(payload);
        setSelectedKey(created.id);
        $tip("角色已创建", "success");
      } else {
        await updateMutation.mutateAsync({ roleId: selectedRole.id, dto: payload });
        $tip("角色已保存", "success");
      }
    } catch {
      /* 错误提示由全局 Mutation 处理 */
    }
  }

  async function handleDelete(): Promise<void> {
    if (!selectedRole) return;
    const confirmed = await confirm({
      title: "删除组织角色",
      description:
        selectedRole.memberCount > 0
          ? `角色「${selectedRole.name}」当前已分配给 ${formatNumber(selectedRole.memberCount)} 位成员。删除后这些成员将不再拥有该角色的权限，确定删除吗？`
          : `确定删除角色「${selectedRole.name}」吗？`,
      confirmText: "确认删除",
      variant: "destructive",
    });
    if (!confirmed) return;
    try {
      await deleteMutation.mutateAsync(selectedRole.id);
      setSelectedKey(null);
      $tip("角色已删除", "success");
    } catch {
      /* 错误提示由全局 Mutation 处理 */
    }
  }

  const hasLoadError =
    (rolesQuery.isError && !rolesQuery.data) ||
    (permissionsQuery.isError && !permissionsQuery.data);
  const loading = rolesQuery.isLoading || permissionsQuery.isLoading;
  const saving = createMutation.isPending || updateMutation.isPending;
  const isEditingForm = selectedKey === NEW_ROLE_KEY || selectedRole !== null;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-medium text-foreground">角色与权限</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            为本组织创建自定义管理角色并勾选页面权限。成员可同时绑定多个角色，权限取并集。
          </p>
        </div>
        <Button type="button" className="rounded-full" onClick={startCreateRole}>
          <Plus className="size-4" aria-hidden="true" />
          新建角色
        </Button>
      </div>

      {hasLoadError ? (
        <div className="flex min-h-64 flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          <p>角色与权限配置加载失败</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={rolesQuery.isFetching || permissionsQuery.isFetching}
            onClick={() => {
              if (rolesQuery.isError) void rolesQuery.refetch();
              if (permissionsQuery.isError) void permissionsQuery.refetch();
            }}
          >
            重试
          </Button>
        </div>
      ) : loading ? (
        <div className="flex min-h-64 items-center justify-center rounded-xl border border-border bg-card text-sm text-muted-foreground">
          <Loader2 className="mr-2 size-4 animate-spin" />
          正在加载角色配置...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 @min-[48rem]:grid-cols-[16rem_minmax(0,1fr)]">
          <div className="flex max-h-[calc(100svh-13rem)] flex-col gap-1.5 overflow-y-auto rounded-xl border border-border bg-card p-3">
            <div className="px-2 pb-1 text-xs font-medium text-muted-foreground tabular-nums">
              组织角色（{formatNumber(roles.length)}）
            </div>
            {roles.length === 0 && selectedKey !== NEW_ROLE_KEY ? (
              <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-xs text-muted-foreground">
                <ShieldCheck className="size-6 text-muted-foreground/50" />
                <span>还没有自定义角色</span>
                <Button type="button" variant="outline" size="sm" onClick={startCreateRole}>
                  创建第一个角色
                </Button>
              </div>
            ) : (
              roles.map((item) => {
                const active = selectedKey === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectExistingRole(item)}
                    className={cn(
                      "flex w-full flex-col gap-1 rounded-lg px-3 py-2.5 text-left transition-colors",
                      active
                        ? "bg-accent-soft text-accent-soft-foreground ring-1 ring-accent-soft-border"
                        : "hover:bg-muted/70",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium" title={item.name}>
                        {item.name}
                      </span>
                      <Badge variant="secondary" className="shrink-0 tabular-nums text-[11px]">
                        {formatNumber(item.permissions.length)} 项
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Users className="size-3" aria-hidden="true" />
                      <span className="tabular-nums">{formatNumber(item.memberCount)} 位成员</span>
                    </div>
                  </button>
                );
              })
            )}
            {selectedKey === NEW_ROLE_KEY ? (
              <div className="rounded-lg bg-accent-soft px-3 py-2.5 text-sm font-medium text-accent-soft-foreground ring-1 ring-accent-soft-border">
                新建角色（未保存）
              </div>
            ) : null}
          </div>

          <div className={DOC_FORM_CARD_CLASS}>
            {!isEditingForm ? (
              <div className="flex min-h-64 flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
                <ShieldCheck className="size-8 text-muted-foreground/50" />
                <span>选择左侧角色查看或编辑权限，或点击右上角新建角色</span>
              </div>
            ) : (
              <form onSubmit={(event) => void handleSave(event)} className="flex flex-col">
                <div className="space-y-4 border-b border-border/70 pb-5">
                  <DocTitleField label="角色名称" htmlFor="org-role-name" required>
                    <Input
                      id="org-role-name"
                      value={name}
                      maxLength={32}
                      placeholder="例如：招新组长、文件管理员"
                      className={DOC_TITLE_INPUT_CLASS}
                      onChange={(event) => setName(event.target.value)}
                      required
                    />
                  </DocTitleField>
                  <div className="space-y-2">
                    <label htmlFor="org-role-desc" className={DOC_SECTION_LABEL_CLASS}>
                      说明（选填）
                    </label>
                    <Textarea
                      id="org-role-desc"
                      value={description}
                      maxLength={200}
                      rows={2}
                      placeholder="简要描述职责范围"
                      className={cn(DOC_TEXTAREA_CLASS, "min-h-20")}
                      onChange={(event) => setDescription(event.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-4 py-5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-foreground tabular-nums">
                      页面与管理权限（已选 {formatNumber(selectedPermissionCodes.size)} /{" "}
                      {formatNumber(permissions.length)}）
                    </span>
                  </div>

                  {permissionGroups.map(({ groupName, items }) => {
                    const allChecked = items.every((item) =>
                      selectedPermissionCodes.has(item.code),
                    );
                    return (
                      <div key={groupName} className={cn(DOC_SUB_PANEL_CLASS, "p-4")}>
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-xs font-medium tracking-wide text-muted-foreground">
                            {groupName}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 rounded-full px-2.5 text-xs text-muted-foreground"
                            onClick={() => toggleGroup(items)}
                          >
                            {allChecked ? "取消本组" : "全选本组"}
                          </Button>
                        </div>
                        <div className="grid grid-cols-1 gap-2 @min-[32rem]:grid-cols-2">
                          {items.map((perm) => {
                            const checked = selectedPermissionCodes.has(perm.code);
                            return (
                              <button
                                key={perm.code}
                                type="button"
                                role="checkbox"
                                aria-checked={checked}
                                onClick={() => togglePermission(perm.code)}
                                className={cn(
                                  "flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors",
                                  checked
                                    ? "border-primary/40 bg-accent-soft/60"
                                    : "border-border/70 bg-card hover:bg-muted/50",
                                )}
                              >
                                <span
                                  className={cn(
                                    "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border transition-colors",
                                    checked
                                      ? "border-primary bg-primary text-primary-foreground"
                                      : "border-border bg-background",
                                  )}
                                >
                                  {checked ? <Check className="size-3" aria-hidden="true" /> : null}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                                    <span className="text-sm font-medium text-foreground wrap-anywhere">
                                      {perm.name}
                                    </span>
                                    <code className="text-[11px] text-muted-foreground wrap-anywhere">
                                      {perm.code}
                                    </code>
                                  </span>
                                  {perm.description ? (
                                    <span className="mt-0.5 block text-xs text-muted-foreground wrap-anywhere">
                                      {perm.description}
                                    </span>
                                  ) : null}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between border-t border-border/70 pt-4">
                  {selectedRole ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                      disabled={deleteMutation.isPending || saving}
                      onClick={() => void handleDelete()}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      删除角色
                    </Button>
                  ) : (
                    <div />
                  )}
                  <Button type="submit" className="min-w-24 rounded-full" disabled={saving}>
                    <StableButtonLabel
                      active={selectedRole ? "保存修改" : "创建角色"}
                      loading={saving}
                    />
                  </Button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function OrganizationRolesPage(): ReactElement {
  return (
    <OrganizationAdminGuard>
      <OrganizationRolesContent />
    </OrganizationAdminGuard>
  );
}
