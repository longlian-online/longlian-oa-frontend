import { useDeferredValue, useMemo, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  ChevronDown,
  ExternalLink,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Workflow,
  X,
} from "lucide-react";

import { useApiQuery, useApiMutation } from "@/hooks/queries/useApiQuery";
import { loadLucideIconCatalog } from "@/lib/lucideIconCatalog";
import { usePageQuery } from "@/hooks/usePageQuery";
import { useListQueryState, useListSearchDraft } from "@/hooks/useListQueryState";
import {
  changeBaseTaskStatus,
  createOrganizationBaseTask,
  deleteOrganizationBaseTask,
  updateOrganizationBaseTask,
} from "@/api/organizationAdmin";
import BaseTaskFieldsEditor from "@/components/BaseTaskFieldsEditor";
import { DocTitleField } from "@/components/DocForm";
import EmptyState from "@/components/EmptyState";
import KeywordSearch from "@/components/KeywordSearch";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
import PageLoading from "@/components/PageLoading";
import ListPageLayout from "@/components/ListPageLayout";
import PaginationBar from "@/components/PaginationBar";
import { $tip } from "@/components/tip";
import StableButtonLabel from "@/components/StableButtonLabel";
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
import { Textarea } from "@/components/ui/textarea";
import { useConfirm } from "@/hooks/useConfirm";
import { trackEvent } from "@/lib/analytics";
import {
  DOC_COMPACT_TITLE_INPUT_CLASS,
  DOC_INPUT_CLASS,
  DOC_SECTION_LABEL_CLASS,
  DOC_TEXTAREA_CLASS,
  DOC_TRIGGER_BUTTON_CLASS,
} from "@/lib/formStyles";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getWorkflowTaskIcon } from "@/lib/workflowVisuals";
import { BASE_TASK_PAGE_SIZE as PAGE_SIZE, organizationBaseTasksQuery } from "@/queries/workshop";

import type {
  OrganizationBaseTaskCreateDTO,
  OrganizationBaseTaskVO,
} from "@/types/organizationAdmin";
import type { TaskFormField } from "@/types/task";

type LucideIconEntry = [string, LucideIcon];

interface BaseTaskForm {
  name: string;
  description: string;
  icon?: string;
  submitFields: TaskFormField[];
}

const MAX_VISIBLE_ICONS = 120;

const EMPTY_FORM: BaseTaskForm = {
  name: "",
  description: "",
  icon: undefined,
  submitFields: [],
};

function BaseTaskManagementContent() {
  const confirm = useConfirm();
  const [page, setPage] = usePageQuery();
  const [{ keyword }, updateQuery] = useListQueryState({ keyword: "" });
  const [searchText, setSearchText] = useListSearchDraft(keyword);
  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<OrganizationBaseTaskVO | null>(null);
  const [form, setForm] = useState<BaseTaskForm>(EMPTY_FORM);
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [iconKeyword, setIconKeyword] = useState("");
  const [iconEntries, setIconEntries] = useState<LucideIconEntry[]>([]);
  const [loadingIcons, setLoadingIcons] = useState(false);
  const deferredIconKeyword = useDeferredValue(iconKeyword);
  const filteredIcons = useMemo(() => {
    const query = deferredIconKeyword.trim().toLowerCase();
    return query ? iconEntries.filter(([name]) => name.toLowerCase().includes(query)) : iconEntries;
  }, [iconEntries, deferredIconKeyword]);
  const visibleIcons = useMemo(() => filteredIcons.slice(0, MAX_VISIBLE_ICONS), [filteredIcons]);
  const SelectedIcon = iconEntries.find(([name]) => name === form.icon)?.[1];

  const listQuery = useApiQuery(organizationBaseTasksQuery(page, keyword));
  const tasks = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;
  const saveMutation = useApiMutation({
    mutationFn: (payload: OrganizationBaseTaskCreateDTO) =>
      editingTask
        ? updateOrganizationBaseTask(editingTask.id, payload)
        : createOrganizationBaseTask(payload),
    invalidate: [["baseTasks"], ["templates"], ["templateOptions"]],
  });
  const statusMutation = useApiMutation({
    mutationFn: ({ id, status }: { id: string; status: "ENABLED" | "DISABLED" }) =>
      changeBaseTaskStatus(id, status),
    invalidate: [["baseTasks"], ["templates"], ["templateOptions"]],
  });
  const saving = saveMutation.isPending;
  const deleteMutation = useApiMutation({
    mutationFn: (id: string) => deleteOrganizationBaseTask(id),
    invalidate: [["baseTasks"], ["templates"], ["templateOptions"]],
  });
  const togglingId = statusMutation.isPending ? (statusMutation.variables?.id ?? null) : null;
  const deletingId = deleteMutation.isPending ? (deleteMutation.variables ?? null) : null;
  function handleSearch(): void {
    updateQuery({ keyword: searchText.trim() });
  }

  function handleClearSearch(): void {
    setSearchText("");
    if (keyword) {
      updateQuery({ keyword: "" });
    }
  }

  function openCreate(): void {
    setEditingTask(null);
    setForm(EMPTY_FORM);
    setIconPickerOpen(false);
    setIconKeyword("");
    setFormOpen(true);
  }

  function openEdit(task: OrganizationBaseTaskVO): void {
    setEditingTask(task);
    setForm({
      name: task.name ?? "",
      description: task.description ?? "",
      icon: task.icon,
      submitFields: task.submitFields.map((field) => ({ ...field, options: [...field.options] })),
    });
    setIconPickerOpen(false);
    setIconKeyword("");
    setFormOpen(true);
  }

  function addSubmitField(): void {
    setForm({
      ...form,
      submitFields: [
        ...form.submitFields,
        {
          key: `field-${crypto.randomUUID()}`,
          label: "",
          type: "text",
          required: false,
          options: [],
        },
      ],
    });
  }

  function updateSubmitField(fieldKey: string, patch: Partial<TaskFormField>): void {
    setForm({
      ...form,
      submitFields: form.submitFields.map((field) =>
        field.key === fieldKey ? { ...field, ...patch } : field,
      ),
    });
  }

  function removeSubmitField(fieldKey: string): void {
    setForm({ ...form, submitFields: form.submitFields.filter((field) => field.key !== fieldKey) });
  }

  async function handleIconPickerToggle(): Promise<void> {
    if (iconPickerOpen) {
      setIconPickerOpen(false);
      return;
    }

    setIconPickerOpen(true);
    if (iconEntries.length > 0 || loadingIcons) return;

    try {
      setLoadingIcons(true);
      const icons = await loadLucideIconCatalog();
      setIconEntries(
        (Object.entries(icons) as LucideIconEntry[]).sort(([prevName], [nextName]) =>
          prevName.localeCompare(nextName),
        ),
      );
    } finally {
      setLoadingIcons(false);
    }
  }

  const saveLock = useRef(false);
  async function handleSave(): Promise<void> {
    if (saveLock.current) return;
    if (saving) return;
    const name = form.name.trim();
    if (!name) {
      $tip("请输入任务名称", "error");
      return;
    }

    const invalidField = form.submitFields.find((field) => !field.label.trim());
    if (invalidField) {
      $tip("请填写每个提交字段的名称", "error");
      return;
    }

    const invalidSelectField = form.submitFields.find((field) => {
      if (field.type !== "select") return false;
      return field.options.every((option) => option.trim() === "");
    });
    if (invalidSelectField) {
      $tip(`请为「${invalidSelectField.label}」填写至少一个选项`, "error");
      return;
    }

    const payload: OrganizationBaseTaskCreateDTO = {
      name,
      description: form.description.trim() || undefined,
      icon: form.icon?.trim() || undefined,
      submitFields: form.submitFields.map((field) => ({
        ...field,
        label: field.label.trim(),
        options:
          field.type === "select"
            ? [...new Set(field.options.map((option) => option.trim()).filter(Boolean))]
            : [],
      })),
    };

    saveLock.current = true;
    try {
      await saveMutation.mutateAsync(payload);
      trackEvent("base_task_save", {
        mode: editingTask ? "update" : "create",
        has_file_field: payload.submitFields.some((field) => field.type === "file"),
      });
      $tip(editingTask ? "任务已修改" : "任务已创建", "success");
      setFormOpen(false);
      setForm(EMPTY_FORM);
      setEditingTask(null);
      setIconPickerOpen(false);
      setIconKeyword("");
      if (!editingTask && page !== 1) {
        setPage(1);
      }
    } catch {
      /* 保留表单，由共享 Mutation 提示错误。 */
    } finally {
      saveLock.current = false;
    }
  }

  const statusLock = useRef(false);
  async function handleToggleStatus(task: OrganizationBaseTaskVO): Promise<void> {
    if (statusLock.current) return;
    if (statusMutation.isPending) return;
    const nextStatus = task.status === "ENABLED" ? "DISABLED" : "ENABLED";
    statusLock.current = true;
    try {
      await statusMutation.mutateAsync({ id: task.id, status: nextStatus });
      $tip(nextStatus === "ENABLED" ? "任务已启用" : "任务已禁用", "success");
    } catch {
      /* 保留已有列表。 */
    } finally {
      statusLock.current = false;
    }
  }

  async function handleDelete(task: OrganizationBaseTaskVO): Promise<void> {
    const taskName = task.name ?? "未命名任务";
    const confirmed = await confirm({
      title: "删除原子任务？",
      description: `删除后「${taskName}」将不可恢复。已被任务模板或项目任务节点引用的任务不能删除，请改为禁用。`,
      confirmText: "删除",
      variant: "destructive",
    });
    if (!confirmed) return;

    try {
      await deleteMutation.mutateAsync(task.id);
      $tip("原子任务已删除", "success");
      if (tasks.length === 1 && page > 1) {
        setPage(page - 1);
      }
    } catch {
      /* 共享 Mutation 显示错误，并保留已有列表。 */
    }
  }

  return (
    <ListPageLayout className="gap-4">
      {listQuery.isFetching && listQuery.data && (
        <p role="status" className="text-sm text-muted-foreground">
          正在刷新...
        </p>
      )}

      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-foreground">任务</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <KeywordSearch
            value={searchText}
            placeholder="搜索任务"
            onChange={setSearchText}
            onSearch={handleSearch}
            onClear={handleClearSearch}
          />
          <Button className="rounded-full" onClick={openCreate}>
            <Plus data-icon="inline-start" />
            创建任务
          </Button>
        </div>
      </div>

      {listQuery.isError && !listQuery.data ? (
        <div role="alert" className="flex items-center gap-3 text-sm text-destructive">
          <span className="min-w-0 flex-1 wrap-anywhere">{listQuery.error.message}</span>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 rounded-full"
            onClick={() => void listQuery.refetch()}
          >
            重试
          </Button>
        </div>
      ) : loading ? (
        <PageLoading message="正在加载任务..." />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={<Workflow className="size-5 text-muted-foreground" />}
          title={keyword ? "未找到匹配的任务" : "暂无任务"}
          description={
            keyword
              ? "换个关键词试试，或清空搜索查看全部任务。"
              : "先创建翻译、审核、嵌字等任务，再去编排工作流。"
          }
          action={
            keyword ? (
              <Button variant="outline" className="rounded-full" onClick={handleClearSearch}>
                清空搜索
              </Button>
            ) : (
              <Button className="rounded-full" onClick={openCreate}>
                创建第一个任务
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-4">
            {tasks.map((task) => {
              const taskName = task.name ?? "未命名任务";
              const Icon = getWorkflowTaskIcon(taskName, task.icon);
              const isToggling = togglingId === task.id;
              const isDeleting = deletingId === task.id;
              const isMutating = isToggling || isDeleting;
              const refCountText = `已被 ${formatNumber(task.refCount)} 个模板引用`;
              const deleteTitle =
                task.refCount > 0
                  ? "该任务已被任务模板或项目任务节点引用，请改为禁用"
                  : "删除原子任务";

              return (
                <article
                  key={task.id}
                  className="flex min-w-0 flex-col rounded-2xl border border-border bg-card p-4 shadow-[0_1px_3px_rgb(0_0_0/0.04)] transition-[border-color,box-shadow] duration-200 ease-smooth hover:border-foreground/15 hover:shadow-[0_6px_20px_rgb(0_0_0/0.06)] dark:shadow-none dark:hover:border-foreground/20"
                >
                  <div className="mb-3.5 flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted/70 text-foreground">
                        <Icon className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <h2
                          title={taskName}
                          className="truncate text-sm font-semibold text-foreground"
                        >
                          {taskName}
                        </h2>
                        <p
                          title={task.description || undefined}
                          className="mt-1 line-clamp-2 wrap-anywhere text-xs leading-5 text-muted-foreground"
                        >
                          {task.description || "暂无任务说明"}
                        </p>
                      </div>
                    </div>
                    <Badge
                      variant={task.status === "ENABLED" ? "default" : "secondary"}
                      className="shrink-0"
                    >
                      {task.status === "ENABLED" ? "已启用" : "已禁用"}
                    </Badge>
                  </div>
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3.5">
                    <div
                      title={refCountText}
                      className="min-w-0 truncate text-xs tabular-nums text-muted-foreground"
                    >
                      {refCountText}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 rounded-full px-2.5 text-xs"
                        disabled={isMutating}
                        onClick={() => openEdit(task)}
                      >
                        <Pencil data-icon="inline-start" />
                        编辑
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className={cn(
                          "h-7 rounded-full px-2.5 text-xs",
                          task.status === "ENABLED"
                            ? "text-destructive hover:bg-destructive/10 hover:text-destructive"
                            : "text-muted-foreground",
                        )}
                        disabled={isMutating}
                        onClick={() => void handleToggleStatus(task)}
                      >
                        {isToggling && (
                          <Loader2 data-icon="inline-start" className="animate-spin" />
                        )}
                        {task.status === "ENABLED" ? "禁用" : "启用"}
                      </Button>
                      <span className="inline-flex" title={deleteTitle}>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 rounded-full px-2.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                          aria-label={`删除${taskName}`}
                          disabled={isMutating || task.refCount > 0}
                          onClick={() => void handleDelete(task)}
                        >
                          {isDeleting ? (
                            <Loader2 data-icon="inline-start" className="animate-spin" />
                          ) : (
                            <Trash2 data-icon="inline-start" />
                          )}
                          删除
                        </Button>
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
          <PaginationBar
            variant="page"
            unit="个任务"
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            disabled={loading}
            onPageChange={setPage}
          />
        </>
      )}

      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          if (!saving) setFormOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingTask ? "编辑任务" : "创建任务"}</DialogTitle>
          </DialogHeader>
          <div className="@container flex flex-col gap-4">
            <div className="space-y-4 border-b border-border/70 pb-4">
              <DocTitleField label="任务名称" required>
                <Input
                  value={form.name}
                  maxLength={100}
                  placeholder="例如：翻译、审核、嵌字"
                  className={DOC_COMPACT_TITLE_INPUT_CLASS}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </DocTitleField>
              <label className="flex flex-col gap-2">
                <span className={DOC_SECTION_LABEL_CLASS}>任务说明</span>
                <Textarea
                  value={form.description}
                  maxLength={500}
                  placeholder="说明成员需要完成的工作"
                  className={cn(DOC_TEXTAREA_CLASS, "min-h-20")}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                />
              </label>
            </div>
            <div className="flex flex-col gap-2 border-b border-border/70 pb-4">
              <span className={DOC_SECTION_LABEL_CLASS}>节点图标</span>
              <div className="flex items-center gap-2">
                <Input
                  value={form.icon || ""}
                  maxLength={100}
                  placeholder="输入或粘贴图标名，例如 Languages"
                  className={DOC_INPUT_CLASS}
                  onChange={(event) => setForm({ ...form, icon: event.target.value || undefined })}
                />
                <a
                  href="https://lucide.dev/icons"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-border/80 px-3 text-xs text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground"
                >
                  图标库
                  <ExternalLink className="size-3.5" />
                </a>
              </div>
              <div className="relative">
                <button
                  type="button"
                  aria-expanded={iconPickerOpen}
                  aria-haspopup="listbox"
                  className={cn(DOC_TRIGGER_BUTTON_CLASS, "flex cursor-pointer items-center gap-2")}
                  onClick={() => void handleIconPickerToggle()}
                >
                  <span className="flex size-5 shrink-0 items-center justify-center text-muted-foreground">
                    {SelectedIcon ? (
                      <SelectedIcon className="size-4" />
                    ) : (
                      <Workflow className="size-4" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-left text-foreground">
                    {form.icon || "选择图标"}
                  </span>
                  <ChevronDown
                    className={cn(
                      "size-4 shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-smooth",
                      iconPickerOpen && "rotate-180",
                    )}
                  />
                </button>
                {iconPickerOpen && (
                  <div className="motion-panel-enter absolute inset-x-0 z-50 mt-2 origin-top rounded-xl border border-border bg-popover p-3 shadow-[0_8px_24px_rgb(0_0_0/0.08)] dark:shadow-none">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        autoFocus
                        value={iconKeyword}
                        placeholder="搜索图标名，例如 Languages"
                        className="h-9 rounded-full pl-9"
                        onChange={(event) => setIconKeyword(event.target.value)}
                      />
                    </div>
                    <div className="mt-3 max-h-64 overflow-y-auto pr-1" role="listbox">
                      {loadingIcons ? (
                        <div className="flex h-32 items-center justify-center gap-2 text-sm text-muted-foreground">
                          <Loader2 className="size-4 animate-spin" />
                          正在加载图标库
                        </div>
                      ) : (
                        <>
                          <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-9">
                            {visibleIcons.map(([name, Icon]) => {
                              const selected = form.icon === name;
                              return (
                                <button
                                  key={name}
                                  type="button"
                                  role="option"
                                  aria-selected={selected}
                                  title={name}
                                  className={cn(
                                    "flex size-9 items-center justify-center rounded-md border text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground",
                                    selected && "border-foreground text-foreground",
                                  )}
                                  onClick={() => {
                                    setForm({ ...form, icon: name });
                                    setIconPickerOpen(false);
                                    setIconKeyword("");
                                  }}
                                >
                                  <Icon className="size-4" />
                                  <span className="sr-only">{name}</span>
                                </button>
                              );
                            })}
                          </div>
                          {filteredIcons.length === 0 && (
                            <p className="py-8 text-center text-sm text-muted-foreground">
                              没有匹配的图标
                            </p>
                          )}
                        </>
                      )}
                    </div>
                    {form.icon && (
                      <button
                        type="button"
                        className="mt-3 inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
                        onClick={() => {
                          setForm({ ...form, icon: undefined });
                          setIconPickerOpen(false);
                          setIconKeyword("");
                        }}
                      >
                        <X className="size-3.5" />
                        使用自动匹配
                      </button>
                    )}
                  </div>
                )}
              </div>
              <span className="text-xs font-normal text-muted-foreground">
                支持全部 Lucide 图标；未填写时按任务名称自动匹配。
              </span>
            </div>
            <BaseTaskFieldsEditor
              fields={form.submitFields}
              onAdd={addSubmitField}
              onChange={updateSubmitField}
              onRemove={removeSubmitField}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-full"
              disabled={saving}
              onClick={() => setFormOpen(false)}
            >
              取消
            </Button>
            <Button
              className="rounded-full"
              disabled={saving || !form.name.trim()}
              onClick={() => void handleSave()}
            >
              <StableButtonLabel active={editingTask ? "保存修改" : "创建"} loading={saving} />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ListPageLayout>
  );
}

export default function BaseTaskManagementPage() {
  return (
    <OrganizationAdminGuard>
      <BaseTaskManagementContent />
    </OrganizationAdminGuard>
  );
}
