import { useState, type ComponentProps, type ComponentType } from "react";
import { ArrowUpDown, CheckCircle2, Edit3, Loader2, Plus, Trash2, XCircle } from "lucide-react";

import { useApiQuery, useApiMutation } from "@/hooks/queries/useApiQuery";
import { usePageQuery } from "@/hooks/usePageQuery";
import { useListQueryState, useListSearchDraft } from "@/hooks/useListQueryState";
import {
  changeProjectTypeStatus,
  createOrganizationProjectType,
  deleteOrganizationProjectType,
  updateOrganizationProjectType,
} from "@/api/organizationAdmin";
import CenteredLoading from "@/components/CenteredLoading";
import { DocFieldRow, DocTitleField } from "@/components/DocForm";
import EmptyState from "@/components/EmptyState";
import KeywordSearch from "@/components/KeywordSearch";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
import ListPageLayout from "@/components/ListPageLayout";
import PaginationBar from "@/components/PaginationBar";
import StableButtonLabel from "@/components/StableButtonLabel";
import ProjectTypeCustomFormEditor from "@/components/ProjectTypeCustomFormEditor";
import { $tip } from "@/components/tip";
import { DOC_COMPACT_TITLE_INPUT_CLASS, DOC_INPUT_CLASS } from "@/lib/formStyles";
import { readInt32 } from "@/lib/int32";
import { cn } from "@/lib/utils";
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
import { useConfirm } from "@/hooks/useConfirm";
import { formatDate, formatNumber } from "@/lib/format";

import { presetFieldsQuery } from "@/queries/planning";
import {
  ORGANIZATION_ADMIN_PAGE_SIZE as PAGE_SIZE,
  organizationProjectTypesQuery,
} from "@/queries/organizationAdmin";
import type { OrganizationResourceStatus, ProjectTypeVO } from "@/types/organizationAdmin";
import type { ProjectTypeCustomFormItem } from "@/components/ProjectTypeCustomFormEditor";

const ClearableKeywordSearch: ComponentType<
  ComponentProps<typeof KeywordSearch> & { onClear?: () => void }
> = KeywordSearch;

function OrganizationProjectTypesContent() {
  const confirm = useConfirm();
  const changeProjectTypeStatusMutation = useApiMutation<
    Awaited<ReturnType<typeof changeProjectTypeStatus>>,
    Parameters<typeof changeProjectTypeStatus>
  >({
    mutationFn: (args) => changeProjectTypeStatus(...args),
    invalidate: [["projectTypes"], ["projects"], ["workshop"], ["plaza"]],
  });
  const createOrganizationProjectTypeMutation = useApiMutation<
    Awaited<ReturnType<typeof createOrganizationProjectType>>,
    Parameters<typeof createOrganizationProjectType>
  >({
    mutationFn: (args) => createOrganizationProjectType(...args),
    invalidate: [["projectTypes"], ["projects"], ["workshop"], ["plaza"]],
  });
  const deleteOrganizationProjectTypeMutation = useApiMutation<
    Awaited<ReturnType<typeof deleteOrganizationProjectType>>,
    Parameters<typeof deleteOrganizationProjectType>
  >({
    mutationFn: (args) => deleteOrganizationProjectType(...args),
    invalidate: [["projectTypes"], ["projects"], ["workshop"], ["plaza"]],
  });
  const updateOrganizationProjectTypeMutation = useApiMutation<
    Awaited<ReturnType<typeof updateOrganizationProjectType>>,
    Parameters<typeof updateOrganizationProjectType>
  >({
    mutationFn: (args) => updateOrganizationProjectType(...args),
    invalidate: [["projectTypes"], ["projects"], ["workshop"], ["plaza"]],
  });
  const [{ keyword }, update] = useListQueryState({ keyword: "" });
  const [searchText, setSearchText] = useListSearchDraft(keyword);
  const [page, setPage] = usePageQuery();
  const mutatingId =
    (changeProjectTypeStatusMutation.isPending
      ? String(changeProjectTypeStatusMutation.variables?.[0] ?? "new")
      : null) ??
    (createOrganizationProjectTypeMutation.isPending ? "new" : null) ??
    (deleteOrganizationProjectTypeMutation.isPending
      ? String(deleteOrganizationProjectTypeMutation.variables?.[0] ?? "new")
      : null) ??
    (updateOrganizationProjectTypeMutation.isPending
      ? String(updateOrganizationProjectTypeMutation.variables?.[0] ?? "new")
      : null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingType, setEditingType] = useState<ProjectTypeVO | null>(null);
  const [name, setName] = useState("");
  const [priority, setPriority] = useState("0");
  const [customFields, setCustomFields] = useState<ProjectTypeCustomFormItem[]>([]);
  const presetFieldQuery = useApiQuery(presetFieldsQuery());

  const listQuery = useApiQuery(organizationProjectTypesQuery(keyword, page));
  const types = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;

  function handleSearch(): void {
    update({ keyword: searchText.trim() });
  }

  function handleClearSearch(): void {
    setSearchText("");
    update({ keyword: "" });
  }

  function openCreateDialog(): void {
    setEditingType(null);
    setName("");
    setPriority("0");
    setCustomFields([]);
    setDialogOpen(true);
  }

  function openEditDialog(type: ProjectTypeVO): void {
    setEditingType(type);
    setName(type.name);
    setPriority(String(type.priority));
    setCustomFields(
      (type.customFields ?? []).map((field) => ({
        id: crypto.randomUUID(),
        presetFieldId: field.presetFieldId ?? undefined,
        name: field.name,
        required: field.required,
      })),
    );
    setDialogOpen(true);
  }

  async function handleSaveType(): Promise<void> {
    try {
      const normalizedName = name.trim();
      if (!normalizedName) {
        $tip("请输入企划类型名称", "error");
        return;
      }
      const normalizedPriority = readInt32(priority);
      if (normalizedPriority === null) {
        $tip("优先级必须为 32 位整数", "error");
        return;
      }

      if (customFields.some((field) => !field.name.trim())) {
        $tip("请填写自定义表单的字段名", "error");
        return;
      }
      const customFieldPayload = customFields.map((field) => ({
        presetFieldId: field.presetFieldId ?? null,
        name: field.name.trim(),
        required: field.required,
      }));
      if (editingType) {
        await updateOrganizationProjectTypeMutation.mutateAsync([
          editingType.id,
          {
            name: normalizedName,
            priority: normalizedPriority,
            customFields: customFieldPayload,
          },
        ]);
        $tip("企划类型已更新", "success");
      } else {
        await createOrganizationProjectTypeMutation.mutateAsync([
          {
            name: normalizedName,
            priority: normalizedPriority,
            customFields: customFieldPayload,
          },
        ]);
        $tip("企划类型已创建", "success");
      }
      setDialogOpen(false);
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  async function handleDelete(type: ProjectTypeVO): Promise<void> {
    try {
      const confirmed = await confirm({
        title: "删除企划类型？",
        description: `删除后「${type.name}」将无法恢复，仅未被企划引用的类型可以删除。`,
        confirmText: "删除",
        variant: "destructive",
      });
      if (!confirmed) return;

      await deleteOrganizationProjectTypeMutation.mutateAsync([type.id]);
      $tip("企划类型已删除", "success");
      if (types.length === 1 && page > 1) setPage((currentPage) => currentPage - 1);
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  async function handleToggleStatus(type: ProjectTypeVO): Promise<void> {
    try {
      const nextStatus: OrganizationResourceStatus =
        type.status === "ENABLED" ? "DISABLED" : "ENABLED";
      await changeProjectTypeStatusMutation.mutateAsync([type.id, nextStatus]);
      $tip(nextStatus === "ENABLED" ? "企划类型已启用" : "企划类型已禁用", "success");
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  return (
    <ListPageLayout className="gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">企划类型</h1>
        <div className="flex flex-wrap items-center gap-2">
          <ClearableKeywordSearch
            value={searchText}
            placeholder="搜索类型"
            onChange={setSearchText}
            onSearch={handleSearch}
            onClear={handleClearSearch}
          />
          <Button type="button" onClick={openCreateDialog}>
            <Plus className="size-4" />
            新增类型
          </Button>
        </div>
      </div>

      {listQuery.isError && !listQuery.data ? (
        <Button variant="outline" className="w-fit" onClick={() => void listQuery.refetch()}>
          加载失败，重试
        </Button>
      ) : loading ? (
        <CenteredLoading message="正在加载企划类型..." />
      ) : types.length === 0 ? (
        <EmptyState
          title={keyword ? "没有匹配的企划类型" : "暂无企划类型"}
          description={keyword ? "换个关键词试试。" : "新增类型后，组织成员即可用于创建企划。"}
          action={
            keyword ? undefined : (
              <Button type="button" onClick={openCreateDialog}>
                <Plus className="size-4" />
                新增类型
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
            <Table className="min-w-[48rem] table-fixed">
              <TableHeader>
                <TableRow className="bg-muted/35 hover:bg-muted/35">
                  <TableHead className="w-[26%] pl-5 text-xs font-medium text-muted-foreground">
                    类型名称
                  </TableHead>
                  <TableHead className="w-[10%] text-xs font-medium text-muted-foreground">
                    优先级
                  </TableHead>
                  <TableHead className="w-[14%] text-xs font-medium text-muted-foreground">
                    创建人
                  </TableHead>
                  <TableHead className="w-[20%] text-xs font-medium text-muted-foreground">
                    创建时间
                  </TableHead>
                  <TableHead className="w-[10%] text-xs font-medium text-muted-foreground">
                    状态
                  </TableHead>
                  <TableHead className="w-[20%] pr-5 text-right text-xs font-medium text-muted-foreground">
                    操作
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {types.map((type) => {
                  const disabled = type.status === "DISABLED";
                  const isMutating = mutatingId === type.id;
                  const referenced = type.refCount > 0;
                  const creatorNickname = type.creatorNickname?.trim() || "—";
                  const deleteTitle = referenced
                    ? `有 ${formatNumber(type.refCount)} 个企划在用，不能删除，请改为禁用`
                    : "删除企划类型";
                  return (
                    <TableRow key={type.id} className="hover:bg-muted/25">
                      <TableCell
                        className="max-w-56 truncate py-3.5 pl-5 font-medium text-foreground"
                        title={type.name}
                      >
                        {type.name}
                      </TableCell>
                      <TableCell className="py-3.5 tabular-nums text-muted-foreground">
                        {formatNumber(type.priority)}
                      </TableCell>
                      <TableCell
                        className="max-w-36 truncate py-3.5 text-muted-foreground"
                        title={creatorNickname}
                      >
                        {creatorNickname}
                      </TableCell>
                      <TableCell className="py-3.5 text-muted-foreground tabular-nums">
                        {formatDate(type.createdAt, false)}
                      </TableCell>
                      <TableCell className="py-3.5">
                        <Badge
                          variant="outline"
                          className={
                            disabled
                              ? "border-border bg-muted/70 text-muted-foreground"
                              : "border-status-success/20 bg-status-success-soft text-status-success"
                          }
                        >
                          {disabled ? "已禁用" : "已启用"}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-3.5 pr-5">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label="编辑企划类型"
                            title="编辑企划类型"
                            disabled={isMutating}
                            onClick={() => openEditDialog(type)}
                          >
                            <Edit3 className="size-4" />
                            <span>编辑</span>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={disabled ? "启用企划类型" : "禁用企划类型"}
                            title={disabled ? "启用企划类型" : "禁用企划类型"}
                            disabled={isMutating}
                            className={
                              disabled
                                ? "text-muted-foreground"
                                : "text-destructive hover:bg-destructive/10 hover:text-destructive"
                            }
                            onClick={() => void handleToggleStatus(type)}
                          >
                            {disabled ? (
                              <CheckCircle2 className="size-4" />
                            ) : (
                              <XCircle className="size-4 text-destructive" />
                            )}
                            <span>{disabled ? "启用" : "禁用"}</span>
                          </Button>
                          <span className="inline-flex" title={deleteTitle}>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label="删除企划类型"
                              title={deleteTitle}
                              disabled={isMutating || referenced}
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => void handleDelete(type)}
                            >
                              {isMutating ? (
                                <Loader2 className="size-4 animate-spin" />
                              ) : (
                                <Trash2 className="size-4" />
                              )}
                              <span>删除</span>
                            </Button>
                          </span>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <PaginationBar
            variant="page"
            unit="个类型"
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            disabled={loading}
            onPageChange={setPage}
          />
        </>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[min(40rem,calc(100%-2rem))] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingType ? "编辑企划类型" : "新增企划类型"}</DialogTitle>
          </DialogHeader>
          <div className="@container flex flex-col gap-3 border-b border-border/70 pb-4">
            <DocTitleField label="类型名称" required>
              <Input
                value={name}
                maxLength={50}
                autoFocus
                className={DOC_COMPACT_TITLE_INPUT_CLASS}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void handleSaveType();
                }}
              />
            </DocTitleField>
            <DocFieldRow label="优先级" icon={<ArrowUpDown className="size-3.5" />} compact>
              <Input
                type="number"
                step={1}
                min={-2147483648}
                max={2147483647}
                value={priority}
                className={cn(DOC_INPUT_CLASS, "tabular-nums")}
                onChange={(event) => setPriority(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void handleSaveType();
                }}
              />
            </DocFieldRow>
          </div>
          <ProjectTypeCustomFormEditor
            value={customFields}
            presets={(presetFieldQuery.data ?? []).map((field) => ({
              id: field.id,
              name: field.name,
            }))}
            presetsStatus={
              presetFieldQuery.isPending ? "loading" : presetFieldQuery.isError ? "error" : "ready"
            }
            disabled={mutatingId === (editingType?.id ?? "new")}
            onChange={setCustomFields}
          />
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
              disabled={mutatingId === (editingType?.id ?? "new")}
              onClick={() => void handleSaveType()}
            >
              <StableButtonLabel
                active="保存"
                loading={mutatingId === (editingType?.id ?? "new")}
              />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ListPageLayout>
  );
}

export default function OrganizationProjectTypesPage() {
  return (
    <OrganizationAdminGuard>
      <OrganizationProjectTypesContent />
    </OrganizationAdminGuard>
  );
}
