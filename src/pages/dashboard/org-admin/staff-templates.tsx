import { useMemo, useRef, useState } from "react";
import { Edit3, Loader2, Plus, Star, Trash2 } from "lucide-react";

import {
  createOrganizationStaffTemplate,
  deleteOrganizationStaffTemplate,
  setDefaultOrganizationStaffTemplate,
  updateOrganizationStaffTemplate,
} from "@/api/organizationAdmin";
import CenteredLoading from "@/components/CenteredLoading";
import EmptyState from "@/components/EmptyState";
import FilterSelectContent from "@/components/FilterSelectContent";
import KeywordSearch from "@/components/KeywordSearch";
import ListPageLayout from "@/components/ListPageLayout";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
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
import { useListQueryState, useListSearchDraft } from "@/hooks/useListQueryState";
import { usePageQuery } from "@/hooks/usePageQuery";
import { readInt32 } from "@/lib/int32";
import {
  renderStaffRoster,
  STAFF_GLOBAL_VARIABLES,
  STAFF_GROUP_MODE_LABELS,
  STAFF_INCLUDE_SCOPE_LABELS,
  STAFF_MEMBER_ITEM_VARIABLES,
  STAFF_NAME_SOURCE_LABELS,
  STAFF_TASK_ITEM_VARIABLES,
  STAFF_TEMPLATE_PRESETS,
  STAFF_TEMPLATE_SAMPLE_CONTEXT,
  type StaffTemplatePreset,
} from "@/lib/staffRoster";
import {
  ORGANIZATION_ADMIN_PAGE_SIZE as PAGE_SIZE,
  organizationStaffTemplatesQuery,
} from "@/queries/organizationAdmin";
import type {
  OrganizationStaffTemplateVO,
  OrganizationStaffTemplateWriteDTO,
  StaffTemplateGroupMode,
  StaffTemplateIncludeScope,
  StaffTemplateNameSource,
} from "@/types/staffTemplate";

import { STAFF_TEMPLATE_LIST_CHOICES, STAFF_TEMPLATE_LIST_DEFAULTS } from "./staffTemplateListView";

type TemplateFieldKey = "headerTemplate" | "itemTemplate" | "footerTemplate";

interface TemplateFormState {
  name: string;
  description: string;
  groupMode: StaffTemplateGroupMode;
  nameSource: StaffTemplateNameSource;
  includeScope: StaffTemplateIncludeScope;
  headerTemplate: string;
  itemTemplate: string;
  footerTemplate: string;
  memberSeparator: string;
  itemSeparator: string;
  isDefault: boolean;
  priority: string;
}

function encodeSeparatorForInput(value: string | null | undefined, fallback: string): string {
  const raw = value ?? fallback;
  return raw.replace(/\r\n/g, "\\n").replace(/\n/g, "\\n").replace(/\t/g, "\\t");
}

function createInitialForm(): TemplateFormState {
  const preset = STAFF_TEMPLATE_PRESETS[0].fields;
  return {
    name: "",
    description: "",
    groupMode: preset.groupMode,
    nameSource: preset.nameSource,
    includeScope: preset.includeScope,
    headerTemplate: preset.headerTemplate ?? "",
    itemTemplate: preset.itemTemplate,
    footerTemplate: preset.footerTemplate ?? "",
    memberSeparator: encodeSeparatorForInput(preset.memberSeparator, "、"),
    itemSeparator: encodeSeparatorForInput(preset.itemSeparator, "\\n\\n"),
    isDefault: false,
    priority: "0",
  };
}

function formFromTemplate(template: OrganizationStaffTemplateVO): TemplateFormState {
  return {
    name: template.name,
    description: template.description ?? "",
    groupMode: template.groupMode,
    nameSource: template.nameSource,
    includeScope: template.includeScope,
    headerTemplate: template.headerTemplate ?? "",
    itemTemplate: template.itemTemplate,
    footerTemplate: template.footerTemplate ?? "",
    memberSeparator: encodeSeparatorForInput(template.memberSeparator, "、"),
    itemSeparator: encodeSeparatorForInput(template.itemSeparator, "\\n"),
    isDefault: template.isDefault,
    priority: String(template.priority),
  };
}

function OrganizationStaffTemplatesContent() {
  const confirm = useConfirm();
  const [applied, update] = useListQueryState(
    STAFF_TEMPLATE_LIST_DEFAULTS,
    STAFF_TEMPLATE_LIST_CHOICES,
  );
  const [searchText, setSearchText] = useListSearchDraft(applied.keyword);
  const [page, setPage] = usePageQuery();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<OrganizationStaffTemplateVO | null>(null);
  const [form, setForm] = useState<TemplateFormState>(createInitialForm);
  const [activeField, setActiveField] = useState<TemplateFieldKey>("itemTemplate");

  const headerRef = useRef<HTMLTextAreaElement | null>(null);
  const itemRef = useRef<HTMLTextAreaElement | null>(null);
  const footerRef = useRef<HTMLTextAreaElement | null>(null);

  const createMutation = useApiMutation<void, [OrganizationStaffTemplateWriteDTO]>({
    mutationFn: (args) => createOrganizationStaffTemplate(...args),
    invalidate: [["staffTemplates"]],
  });
  const updateMutation = useApiMutation<void, [string, OrganizationStaffTemplateWriteDTO]>({
    mutationFn: (args) => updateOrganizationStaffTemplate(...args),
    invalidate: [["staffTemplates"]],
  });
  const defaultMutation = useApiMutation<void, [string]>({
    mutationFn: (args) => setDefaultOrganizationStaffTemplate(...args),
    invalidate: [["staffTemplates"]],
  });
  const deleteMutation = useApiMutation<void, [string]>({
    mutationFn: (args) => deleteOrganizationStaffTemplate(...args),
    invalidate: [["staffTemplates"]],
  });

  const mutatingId =
    (createMutation.isPending ? "new" : null) ??
    (updateMutation.isPending ? String(updateMutation.variables?.[0] ?? "") : null) ??
    (defaultMutation.isPending ? String(defaultMutation.variables?.[0] ?? "") : null) ??
    (deleteMutation.isPending ? String(deleteMutation.variables?.[0] ?? "") : null);

  const listQuery = useApiQuery(
    organizationStaffTemplatesQuery(applied.keyword, page, applied.orderDir),
  );
  const templates = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;

  const previewText = useMemo(
    () =>
      renderStaffRoster(
        {
          groupMode: form.groupMode,
          nameSource: form.nameSource,
          includeScope: form.includeScope,
          headerTemplate: form.headerTemplate,
          itemTemplate: form.itemTemplate,
          footerTemplate: form.footerTemplate,
          memberSeparator: form.memberSeparator,
          itemSeparator: form.itemSeparator,
        },
        STAFF_TEMPLATE_SAMPLE_CONTEXT,
      ),
    [form],
  );

  const itemVariables =
    form.groupMode === "BY_MEMBER" ? STAFF_MEMBER_ITEM_VARIABLES : STAFF_TASK_ITEM_VARIABLES;

  function handleSearch(): void {
    update({ keyword: searchText.trim() });
  }

  function openCreateDialog(): void {
    setEditingTemplate(null);
    setForm(createInitialForm());
    setActiveField("itemTemplate");
    setDialogOpen(true);
  }

  function openEditDialog(template: OrganizationStaffTemplateVO): void {
    setEditingTemplate(template);
    setForm(formFromTemplate(template));
    setActiveField("itemTemplate");
    setDialogOpen(true);
  }

  function applyPreset(preset: StaffTemplatePreset): void {
    setForm((current) => ({
      ...current,
      name: current.name.trim() ? current.name : preset.name,
      groupMode: preset.fields.groupMode,
      nameSource: preset.fields.nameSource,
      includeScope: preset.fields.includeScope,
      headerTemplate: preset.fields.headerTemplate ?? "",
      itemTemplate: preset.fields.itemTemplate,
      footerTemplate: preset.fields.footerTemplate ?? "",
      memberSeparator: encodeSeparatorForInput(preset.fields.memberSeparator, "、"),
      itemSeparator: encodeSeparatorForInput(preset.fields.itemSeparator, "\\n"),
    }));
  }

  function insertVariable(token: string): void {
    const refMap: Record<TemplateFieldKey, HTMLTextAreaElement | null> = {
      headerTemplate: headerRef.current,
      itemTemplate: itemRef.current,
      footerTemplate: footerRef.current,
    };
    const textarea = refMap[activeField];
    setForm((current) => {
      const value = current[activeField];
      if (textarea && textarea.selectionStart !== null && textarea.selectionEnd !== null) {
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const nextValue = `${value.slice(0, start)}${token}${value.slice(end)}`;
        const nextCursor = start + token.length;
        requestAnimationFrame(() => {
          textarea.focus();
          textarea.setSelectionRange(nextCursor, nextCursor);
        });
        return { ...current, [activeField]: nextValue };
      }
      return { ...current, [activeField]: `${value}${token}` };
    });
  }

  async function handleSave(): Promise<void> {
    try {
      const normalizedName = form.name.trim();
      if (!normalizedName) {
        $tip("请输入模板名称", "error");
        return;
      }
      if (!form.itemTemplate.trim()) {
        $tip("请输入列表项模板", "error");
        return;
      }
      const normalizedPriority = readInt32(form.priority);
      if (normalizedPriority === null) {
        $tip("优先级必须为 32 位整数", "error");
        return;
      }
      const payload: OrganizationStaffTemplateWriteDTO = {
        name: normalizedName,
        description: form.description.trim() || null,
        groupMode: form.groupMode,
        nameSource: form.nameSource,
        includeScope: form.includeScope,
        headerTemplate: form.headerTemplate || null,
        itemTemplate: form.itemTemplate,
        footerTemplate: form.footerTemplate || null,
        memberSeparator: form.memberSeparator,
        itemSeparator: form.itemSeparator,
        isDefault: form.isDefault,
        priority: normalizedPriority,
      };
      if (editingTemplate) {
        await updateMutation.mutateAsync([editingTemplate.id, payload]);
        $tip("模板已更新", "success");
      } else {
        await createMutation.mutateAsync([payload]);
        $tip("模板已创建", "success");
      }
      setDialogOpen(false);
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  async function handleSetDefault(template: OrganizationStaffTemplateVO): Promise<void> {
    try {
      await defaultMutation.mutateAsync([template.id]);
      $tip("已设为默认模板", "success");
    } catch {
      /* QueryClient 统一显示最终错误。 */
    }
  }

  async function handleDelete(template: OrganizationStaffTemplateVO): Promise<void> {
    try {
      const confirmed = await confirm({
        title: "删除模板？",
        description: `删除后无法继续使用「${template.name}」。`,
        confirmText: "删除",
        variant: "destructive",
      });
      if (!confirmed) return;
      await deleteMutation.mutateAsync([template.id]);
      $tip("模板已删除", "success");
      if (templates.length === 1 && page > 1) setPage((currentPage) => currentPage - 1);
    } catch {
      /* QueryClient 统一显示最终错误。 */
    }
  }

  return (
    <ListPageLayout className="gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold text-foreground">Staff 模板</h1>
        <div className="flex flex-wrap items-center gap-2">
          <KeywordSearch
            value={searchText}
            placeholder="搜索模板名"
            onChange={setSearchText}
            onSearch={handleSearch}
          />
          <Select
            value={applied.orderDir}
            onValueChange={(value) => {
              if (value !== "ASC" && value !== "DESC") return;
              update({ orderDir: value });
            }}
          >
            <SelectTrigger className="w-28" aria-label="排序方式">
              <SelectValue>{applied.orderDir === "ASC" ? "正序" : "倒序"}</SelectValue>
            </SelectTrigger>
            <FilterSelectContent>
              <SelectItem value="DESC">倒序</SelectItem>
              <SelectItem value="ASC">正序</SelectItem>
            </FilterSelectContent>
          </Select>
          <Button type="button" onClick={openCreateDialog}>
            <Plus className="size-4" />
            新增模板
          </Button>
        </div>
      </div>

      {listQuery.isError && !listQuery.data ? (
        <Button variant="outline" onClick={() => void listQuery.refetch()}>
          加载失败，重试
        </Button>
      ) : loading ? (
        <CenteredLoading message="正在加载模板..." />
      ) : templates.length === 0 ? (
        <EmptyState
          title={applied.keyword ? "没有匹配的模板" : "暂无模板"}
          description={applied.keyword ? "换个关键词试试。" : "暂无自定义 Staff 名单模板。"}
          action={
            applied.keyword ? undefined : (
              <Button type="button" onClick={openCreateDialog}>
                <Plus className="size-4" />
                新增模板
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>模板名称</TableHead>
                  <TableHead>分组方式</TableHead>
                  <TableHead>署名来源</TableHead>
                  <TableHead>统计范围</TableHead>
                  <TableHead>优先级</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {templates.map((template) => {
                  const isMutating = mutatingId === template.id;
                  return (
                    <TableRow key={template.id}>
                      <TableCell>
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-foreground">{template.name}</span>
                            {template.isDefault ? <Badge variant="secondary">默认</Badge> : null}
                          </div>
                          {template.description ? (
                            <span className="max-w-xs truncate text-xs text-muted-foreground">
                              {template.description}
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>{STAFF_GROUP_MODE_LABELS[template.groupMode]}</TableCell>
                      <TableCell>{STAFF_NAME_SOURCE_LABELS[template.nameSource]}</TableCell>
                      <TableCell>{STAFF_INCLUDE_SCOPE_LABELS[template.includeScope]}</TableCell>
                      <TableCell className="tabular-nums">{template.priority}</TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          {!template.isDefault ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={isMutating}
                              onClick={() => void handleSetDefault(template)}
                            >
                              <Star className="size-4" />
                              <span>设为默认</span>
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label="编辑模板"
                            title="编辑模板"
                            disabled={isMutating}
                            onClick={() => openEditDialog(template)}
                          >
                            <Edit3 className="size-4" />
                            <span>编辑</span>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label="删除模板"
                            title="删除模板"
                            disabled={isMutating}
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => void handleDelete(template)}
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
            unit="个模板"
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            disabled={loading}
            onPageChange={setPage}
          />
        </>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>{editingTemplate ? "编辑模板" : "新增模板"}</DialogTitle>
          </DialogHeader>

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">快捷预设</span>
                {STAFF_TEMPLATE_PRESETS.map((preset) => (
                  <Button
                    key={preset.key}
                    type="button"
                    size="xs"
                    variant="outline"
                    className="rounded-full"
                    onClick={() => applyPreset(preset)}
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="staff-template-name">模板名称 *</Label>
                  <Input
                    id="staff-template-name"
                    value={form.name}
                    maxLength={50}
                    autoFocus
                    onChange={(event) =>
                      setForm((current) => ({ ...current, name: event.target.value }))
                    }
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="staff-template-description">描述</Label>
                  <Input
                    id="staff-template-description"
                    value={form.description}
                    maxLength={200}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, description: event.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="staff-template-group-mode">分组方式</Label>
                  <Select
                    value={form.groupMode}
                    onValueChange={(value) => {
                      if (
                        value !== "BY_TASK_NAME" &&
                        value !== "BY_STAGE" &&
                        value !== "BY_MEMBER"
                      ) {
                        return;
                      }
                      setForm((current) => ({ ...current, groupMode: value }));
                    }}
                  >
                    <SelectTrigger id="staff-template-group-mode" className="w-full">
                      <SelectValue>{STAFF_GROUP_MODE_LABELS[form.groupMode]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(STAFF_GROUP_MODE_LABELS) as StaffTemplateGroupMode[]).map(
                        (mode) => (
                          <SelectItem key={mode} value={mode}>
                            {STAFF_GROUP_MODE_LABELS[mode]}
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="staff-template-name-source">署名来源</Label>
                  <Select
                    value={form.nameSource}
                    onValueChange={(value) => {
                      if (value !== "STAFF_NAME_FALLBACK_NICKNAME" && value !== "NICKNAME_ONLY") {
                        return;
                      }
                      setForm((current) => ({ ...current, nameSource: value }));
                    }}
                  >
                    <SelectTrigger id="staff-template-name-source" className="w-full">
                      <SelectValue>{STAFF_NAME_SOURCE_LABELS[form.nameSource]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(STAFF_NAME_SOURCE_LABELS) as StaffTemplateNameSource[]).map(
                        (source) => (
                          <SelectItem key={source} value={source}>
                            {STAFF_NAME_SOURCE_LABELS[source]}
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="staff-template-include-scope">统计范围</Label>
                  <Select
                    value={form.includeScope}
                    onValueChange={(value) => {
                      if (value !== "ALL_CLAIMED" && value !== "COMPLETED_ONLY") return;
                      setForm((current) => ({ ...current, includeScope: value }));
                    }}
                  >
                    <SelectTrigger id="staff-template-include-scope" className="w-full">
                      <SelectValue>{STAFF_INCLUDE_SCOPE_LABELS[form.includeScope]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {(Object.keys(STAFF_INCLUDE_SCOPE_LABELS) as StaffTemplateIncludeScope[]).map(
                        (scope) => (
                          <SelectItem key={scope} value={scope}>
                            {STAFF_INCLUDE_SCOPE_LABELS[scope]}
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">插入变量</span>
                {[...STAFF_GLOBAL_VARIABLES, ...itemVariables].map((variable) => (
                  <Button
                    key={variable.token}
                    type="button"
                    size="xs"
                    variant="secondary"
                    className="h-6 rounded-full px-2 text-xs font-normal"
                    onClick={() => insertVariable(variable.token)}
                  >
                    {variable.label}
                  </Button>
                ))}
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="staff-template-header">头部模板</Label>
                <Textarea
                  ref={headerRef}
                  id="staff-template-header"
                  rows={2}
                  value={form.headerTemplate}
                  onFocus={() => setActiveField("headerTemplate")}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, headerTemplate: event.target.value }))
                  }
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="staff-template-item">列表项模板 *</Label>
                <Textarea
                  ref={itemRef}
                  id="staff-template-item"
                  rows={2}
                  value={form.itemTemplate}
                  onFocus={() => setActiveField("itemTemplate")}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, itemTemplate: event.target.value }))
                  }
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="staff-template-footer">尾部模板</Label>
                <Textarea
                  ref={footerRef}
                  id="staff-template-footer"
                  rows={2}
                  value={form.footerTemplate}
                  onFocus={() => setActiveField("footerTemplate")}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, footerTemplate: event.target.value }))
                  }
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="staff-template-member-sep">成员分隔符</Label>
                  <Input
                    id="staff-template-member-sep"
                    value={form.memberSeparator}
                    maxLength={20}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, memberSeparator: event.target.value }))
                    }
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="staff-template-item-sep">条目分隔符</Label>
                  <Input
                    id="staff-template-item-sep"
                    value={form.itemSeparator}
                    maxLength={20}
                    onChange={(event) =>
                      setForm((current) => ({ ...current, itemSeparator: event.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-1">
                <div className="flex items-center gap-2">
                  <Label htmlFor="staff-template-priority">优先级</Label>
                  <Input
                    id="staff-template-priority"
                    type="number"
                    step={1}
                    min={-2147483648}
                    max={2147483647}
                    value={form.priority}
                    className="w-28 tabular-nums"
                    onChange={(event) =>
                      setForm((current) => ({ ...current, priority: event.target.value }))
                    }
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    id="staff-template-default"
                    checked={form.isDefault}
                    onCheckedChange={(checked) =>
                      setForm((current) => ({ ...current, isDefault: checked }))
                    }
                  />
                  <Label htmlFor="staff-template-default">设为默认</Label>
                </div>
              </div>
            </div>

            <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-muted/30 p-3.5">
              <div className="text-xs font-medium text-muted-foreground">实时预览</div>
              <pre
                data-testid="staff-template-preview"
                className="min-h-40 flex-1 overflow-auto whitespace-pre-wrap break-words font-sans text-sm leading-6 text-foreground"
              >
                {previewText || "暂无输出"}
              </pre>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
              取消
            </Button>
            <Button
              type="button"
              disabled={mutatingId === (editingTemplate?.id ?? "new")}
              onClick={() => void handleSave()}
            >
              {mutatingId === (editingTemplate?.id ?? "new") ? (
                <Loader2 className="size-4 animate-spin" />
              ) : null}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ListPageLayout>
  );
}

export default function OrganizationStaffTemplatesPage() {
  return (
    <OrganizationAdminGuard>
      <OrganizationStaffTemplatesContent />
    </OrganizationAdminGuard>
  );
}
