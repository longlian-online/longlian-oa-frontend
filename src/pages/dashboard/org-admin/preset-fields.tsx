import { useState, type ComponentProps, type ComponentType } from "react";
import { Edit3, Loader2, Plus, Trash2, Type } from "lucide-react";

import {
  createOrganizationPresetField,
  deleteOrganizationPresetField,
  updateOrganizationPresetField,
} from "@/api/organizationAdmin";
import CenteredLoading from "@/components/CenteredLoading";
import { DocFieldRow } from "@/components/DocForm";
import EmptyState from "@/components/EmptyState";
import KeywordSearch from "@/components/KeywordSearch";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
import ListPageLayout from "@/components/ListPageLayout";
import PaginationBar from "@/components/PaginationBar";
import StableButtonLabel from "@/components/StableButtonLabel";
import { $tip } from "@/components/tip";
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
import { useApiMutation, useApiQuery } from "@/hooks/queries/useApiQuery";
import { useConfirm } from "@/hooks/useConfirm";
import { usePageQuery } from "@/hooks/usePageQuery";
import { useListQueryState, useListSearchDraft } from "@/hooks/useListQueryState";
import { DOC_INPUT_CLASS } from "@/lib/formStyles";
import { formatDate } from "@/lib/format";
import {
  ORGANIZATION_ADMIN_PAGE_SIZE as PAGE_SIZE,
  organizationPresetFieldsQuery,
} from "@/queries/organizationAdmin";

import type {
  OrganizationPresetFieldVO,
  OrganizationPresetFieldWriteDTO,
} from "@/types/organizationAdmin";

const ClearableKeywordSearch: ComponentType<
  ComponentProps<typeof KeywordSearch> & { onClear?: () => void }
> = KeywordSearch;

function OrganizationPresetFieldsContent() {
  const confirm = useConfirm();
  const [{ keyword }, update] = useListQueryState({ keyword: "" });
  const [searchText, setSearchText] = useListSearchDraft(keyword);
  const [page, setPage] = usePageQuery();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingField, setEditingField] = useState<OrganizationPresetFieldVO | null>(null);
  const [name, setName] = useState("");
  const createMutation = useApiMutation<void, [OrganizationPresetFieldWriteDTO]>({
    mutationFn: (args) => createOrganizationPresetField(...args),
    invalidate: [["presetFields"]],
  });
  const updateMutation = useApiMutation<void, [string, OrganizationPresetFieldWriteDTO]>({
    mutationFn: (args) => updateOrganizationPresetField(...args),
    invalidate: [["presetFields"]],
  });
  const deleteMutation = useApiMutation<void, [string]>({
    mutationFn: (args) => deleteOrganizationPresetField(...args),
    invalidate: [["presetFields"]],
  });
  const mutatingId =
    (createMutation.isPending ? "new" : null) ??
    (updateMutation.isPending ? String(updateMutation.variables?.[0] ?? "") : null) ??
    (deleteMutation.isPending ? String(deleteMutation.variables?.[0] ?? "") : null);
  const listQuery = useApiQuery(organizationPresetFieldsQuery(keyword, page));
  const fields = listQuery.data?.list ?? [];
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
    setEditingField(null);
    setName("");
    setDialogOpen(true);
  }

  function openEditDialog(field: OrganizationPresetFieldVO): void {
    setEditingField(field);
    setName(field.name);
    setDialogOpen(true);
  }

  async function handleSave(): Promise<void> {
    try {
      const normalizedName = name.trim();
      if (!normalizedName) {
        $tip("请输入字段名", "error");
        return;
      }
      const payload = { name: normalizedName };
      if (editingField) {
        await updateMutation.mutateAsync([editingField.id, payload]);
        $tip("字段已更新", "success");
      } else {
        await createMutation.mutateAsync([payload]);
        $tip("字段已创建", "success");
      }
      setDialogOpen(false);
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  async function handleDelete(field: OrganizationPresetFieldVO): Promise<void> {
    try {
      const confirmed = await confirm({
        title: "删除字段？",
        description: `删除后不能再选择「${field.name}」。已经加到企划里的字段不会被移除。`,
        confirmText: "删除",
        variant: "destructive",
      });
      if (!confirmed) return;
      await deleteMutation.mutateAsync([field.id]);
      $tip("字段已删除", "success");
      if (fields.length === 1 && page > 1) setPage((currentPage) => currentPage - 1);
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  return (
    <ListPageLayout className="gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">表单字段</h1>
        <div className="flex flex-wrap items-center gap-2">
          <ClearableKeywordSearch
            value={searchText}
            placeholder="搜索字段名"
            onChange={setSearchText}
            onSearch={handleSearch}
            onClear={handleClearSearch}
          />
          <Button type="button" onClick={openCreateDialog}>
            <Plus className="size-4" />
            新增字段
          </Button>
        </div>
      </div>

      {listQuery.isError && !listQuery.data ? (
        <Button
          variant="outline"
          className="w-fit self-start"
          onClick={() => void listQuery.refetch()}
        >
          加载失败，重试
        </Button>
      ) : loading ? (
        <CenteredLoading message="正在加载字段..." />
      ) : fields.length === 0 ? (
        <EmptyState
          title={keyword ? "没有匹配的字段" : "暂无字段"}
          description={keyword ? "换个关键词试试。" : "新增后，成员创建企划时可以直接选用。"}
          action={
            keyword ? undefined : (
              <Button type="button" onClick={openCreateDialog}>
                <Plus className="size-4" />
                新增字段
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
            <Table className="min-w-[38rem] table-fixed">
              <TableHeader>
                <TableRow className="bg-muted/35 hover:bg-muted/35">
                  <TableHead className="w-[34%] pl-5 text-xs font-medium text-muted-foreground">
                    字段名
                  </TableHead>
                  <TableHead className="w-[26%] text-xs font-medium text-muted-foreground">
                    创建时间
                  </TableHead>
                  <TableHead className="w-[22%] text-xs font-medium text-muted-foreground">
                    创建人
                  </TableHead>
                  <TableHead className="w-[18%] pr-5 text-right text-xs font-medium text-muted-foreground">
                    操作
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fields.map((field) => {
                  const isMutating = mutatingId === field.id;
                  const creatorNickname = field.creatorNickname?.trim() || "未设置昵称";
                  return (
                    <TableRow key={field.id} className="hover:bg-muted/25">
                      <TableCell
                        className="max-w-72 truncate py-3.5 pl-5 font-medium text-foreground"
                        title={field.name}
                      >
                        {field.name}
                      </TableCell>
                      <TableCell className="py-3.5 text-muted-foreground tabular-nums">
                        {formatDate(field.createdAt)}
                      </TableCell>
                      <TableCell
                        className="max-w-40 truncate py-3.5 text-muted-foreground"
                        title={creatorNickname}
                      >
                        {creatorNickname}
                      </TableCell>
                      <TableCell className="py-3.5 pr-5">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label="编辑字段"
                            title="编辑字段"
                            disabled={isMutating}
                            onClick={() => openEditDialog(field)}
                          >
                            <Edit3 className="size-4" />
                            <span>编辑</span>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label="删除字段"
                            title="删除字段"
                            disabled={isMutating}
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => void handleDelete(field)}
                          >
                            {isMutating ? (
                              <Loader2 className="size-4 animate-spin" />
                            ) : (
                              <Trash2 className="size-4" />
                            )}
                            <span>删除</span>
                          </Button>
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
            unit="个字段"
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            disabled={loading}
            onPageChange={setPage}
          />
        </>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingField ? "编辑字段" : "新增字段"}</DialogTitle>
          </DialogHeader>
          <div className="@container">
            <DocFieldRow
              label="字段名"
              htmlFor="preset-field-name"
              icon={<Type className="size-3.5" />}
              required
              compact
            >
              <Input
                id="preset-field-name"
                value={name}
                maxLength={50}
                autoFocus
                className={DOC_INPUT_CLASS}
                onChange={(event) => setName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void handleSave();
                }}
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
              disabled={mutatingId === (editingField?.id ?? "new")}
              onClick={() => void handleSave()}
            >
              <StableButtonLabel
                active="保存"
                loading={mutatingId === (editingField?.id ?? "new")}
              />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ListPageLayout>
  );
}

export default function OrganizationPresetFieldsPage() {
  return (
    <OrganizationAdminGuard>
      <OrganizationPresetFieldsContent />
    </OrganizationAdminGuard>
  );
}
