import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentProps,
  type ComponentType,
  type DragEvent,
  type ReactElement,
} from "react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  Edit3,
  ExternalLink,
  Folder,
  FolderPlus,
  Globe,
  ImageOff,
  ImagePlus,
  Link2,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { Navigate } from "react-router";

import {
  changeOrganizationSiteStatus,
  createOrganizationSite,
  createOrganizationSiteGroup,
  deleteOrganizationSite,
  deleteOrganizationSiteGroup,
  updateOrganizationSite,
  updateOrganizationSiteGroup,
  updateOrganizationSiteSettings,
} from "@/api/organizationAdmin";
import CenteredLoading from "@/components/CenteredLoading";
import StableButtonLabel from "@/components/StableButtonLabel";
import { DocFieldRow, DocTitleField } from "@/components/DocForm";
import EmptyState from "@/components/EmptyState";
import KeywordSearch from "@/components/KeywordSearch";
import { firstAccessibleOrgAdminPath } from "@/components/layout/AppSidebar";
import ListPageLayout from "@/components/ListPageLayout";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
import PaginationBar from "@/components/PaginationBar";
import RemoteImage from "@/components/RemoteImage";
import SiteIcon from "@/components/SiteIcon";
import SiteLucideIcon from "@/components/SiteLucideIcon";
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
import {
  Select,
  SelectContent,
  SelectGroup,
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
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useListQueryState, useListSearchDraft } from "@/hooks/useListQueryState";
import { usePageQuery } from "@/hooks/usePageQuery";
import { useUploadFile } from "@/hooks/useUploadFile";
import {
  SITE_ICON_MAX_BYTES,
  STATIC_IMAGE_ACCEPT,
  STATIC_IMAGE_ACCEPT_ATTR,
} from "@/lib/imageCrop";
import { readInt32 } from "@/lib/int32";
import { loadLucideIconCatalog } from "@/lib/lucideIconCatalog";
import { hasOrgSiteManageAccess } from "@/lib/organizationRole";
import { getCurrentOrgId } from "@/lib/session";
import {
  DOC_COMPACT_TITLE_INPUT_CLASS,
  DOC_INPUT_CLASS,
  DOC_SECTION_LABEL_CLASS,
  DOC_SELECT_TRIGGER_CLASS,
  DOC_TEXTAREA_CLASS,
  DOC_TRIGGER_BUTTON_CLASS,
} from "@/lib/formStyles";
import { formatNumber } from "@/lib/format";
import { UNGROUPED_SITE_KEY, formatSiteHost, isSafeHttpUrl } from "@/lib/siteListView";
import { cn } from "@/lib/utils";
import {
  ORGANIZATION_ADMIN_PAGE_SIZE as PAGE_SIZE,
  organizationAdminSitesQuery,
  organizationSiteGroupsQuery,
  organizationSiteSettingsQuery,
} from "@/queries/organizationAdmin";

import type { UploadedFileInfo } from "@/types/file";
import type {
  OrganizationResourceStatus,
  OrganizationSiteAdminVO,
  OrganizationSiteGroupSaveDTO,
  OrganizationSiteGroupVO,
  OrganizationSiteSaveDTO,
} from "@/types/organizationAdmin";

type LucideIconEntry = [string, LucideIcon];
type SiteIconMode = "lucide" | "upload";

const VALID_ICON_NAME_PATTERN = /^[A-Z][A-Za-z0-9]*$/;
const RESERVED_UNGROUPED_NAME = "其他";
const COLLAPSED_GROUP_LIMIT = 8;

function normalizeIconUploadFile(file: File): File {
  if (/\.(jpe?g|png|webp|avif)$/i.test(file.name)) {
    return file;
  }
  const mime = file.type.toLowerCase();
  const ext =
    mime === "image/webp"
      ? "webp"
      : mime === "image/jpeg" || mime === "image/jpg"
        ? "jpg"
        : mime === "image/avif"
          ? "avif"
          : "png";
  return new File([file], `site-icon.${ext}`, { type: file.type || `image/${ext}` });
}

const ClearableKeywordSearch: ComponentType<
  ComponentProps<typeof KeywordSearch> & { onClear?: () => void }
> = KeywordSearch;

interface SiteFormState {
  name: string;
  url: string;
  groupId: string;
  iconMode: SiteIconMode;
  icon: string;
  iconFile: UploadedFileInfo | null;
  description: string;
  priority: string;
}

interface GroupFormState {
  name: string;
  priority: string;
}

const EMPTY_FORM: SiteFormState = {
  name: "",
  url: "",
  groupId: UNGROUPED_SITE_KEY,
  iconMode: "lucide",
  icon: "",
  iconFile: null,
  description: "",
  priority: "0",
};

const EMPTY_GROUP_FORM: GroupFormState = {
  name: "",
  priority: "0",
};

function OrganizationSitesAdminContent(): ReactElement | null {
  const { role, permissions, isLoading: userLoading } = useCurrentUser();
  const confirm = useConfirm();
  const [{ keyword }, updateQuery] = useListQueryState({ keyword: "" });
  const [searchText, setSearchText] = useListSearchDraft(keyword);
  const [page, setPage] = usePageQuery();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSite, setEditingSite] = useState<OrganizationSiteAdminVO | null>(null);
  const [form, setForm] = useState<SiteFormState>(EMPTY_FORM);

  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [groupsExpanded, setGroupsExpanded] = useState(false);
  const [editingGroup, setEditingGroup] = useState<OrganizationSiteGroupVO | null>(null);
  const [groupForm, setGroupForm] = useState<GroupFormState>(EMPTY_GROUP_FORM);

  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [iconKeyword, setIconKeyword] = useState("");
  const [iconEntries, setIconEntries] = useState<LucideIconEntry[]>([]);
  const [loadingIcons, setLoadingIcons] = useState(false);
  const [isDraggingIcon, setIsDraggingIcon] = useState(false);
  const iconInputRef = useRef<HTMLInputElement | null>(null);
  const { uploading: uploadingIcon, uploadFile } = useUploadFile();

  const hasAccess = hasOrgSiteManageAccess(role, permissions);

  const listQuery = useApiQuery({
    ...organizationAdminSitesQuery(keyword, page),
    enabled: !userLoading && hasAccess,
  });
  const groupsQuery = useApiQuery({
    ...organizationSiteGroupsQuery(),
    enabled: !userLoading && hasAccess,
  });
  const settingsQuery = useApiQuery({
    ...organizationSiteSettingsQuery(),
    enabled: !userLoading && hasAccess,
  });

  const createMutation = useApiMutation<void, [OrganizationSiteSaveDTO]>({
    mutationFn: (args) => createOrganizationSite(...args),
    invalidate: [["sites"], ["siteGroups"]],
  });
  const updateMutation = useApiMutation<void, [string, OrganizationSiteSaveDTO]>({
    mutationFn: (args) => updateOrganizationSite(...args),
    invalidate: [["sites"], ["siteGroups"]],
  });
  const statusMutation = useApiMutation<void, [string, OrganizationResourceStatus]>({
    mutationFn: (args) => changeOrganizationSiteStatus(...args),
    invalidate: [["sites"]],
  });
  const deleteMutation = useApiMutation<void, [string]>({
    mutationFn: (args) => deleteOrganizationSite(...args),
    invalidate: [["sites"], ["siteGroups"]],
  });

  const createGroupMutation = useApiMutation<void, [OrganizationSiteGroupSaveDTO]>({
    mutationFn: (args) => createOrganizationSiteGroup(...args),
    invalidate: [["siteGroups"], ["sites"]],
  });
  const updateGroupMutation = useApiMutation<void, [string, OrganizationSiteGroupSaveDTO]>({
    mutationFn: (args) => updateOrganizationSiteGroup(...args),
    invalidate: [["siteGroups"], ["sites"]],
  });
  const deleteGroupMutation = useApiMutation<void, [string]>({
    mutationFn: (args) => deleteOrganizationSiteGroup(...args),
    invalidate: [["siteGroups"], ["sites"]],
  });

  const settingsMutation = useApiMutation<void, [boolean]>({
    mutationFn: ([enabled]) => updateOrganizationSiteSettings({ enabled }),
    invalidate: [["siteSettings"], ["organizations"], ["sites"]],
  });

  const filteredIcons = useMemo(() => {
    const query = iconKeyword.trim().toLowerCase();
    return query ? iconEntries.filter(([name]) => name.toLowerCase().includes(query)) : iconEntries;
  }, [iconEntries, iconKeyword]);

  const handleIconFileUpload = useCallback(
    async (rawFile: File): Promise<void> => {
      try {
        const uploaded = await uploadFile(normalizeIconUploadFile(rawFile), {
          bizType: "site_icon",
          bizId: editingSite?.id ?? getCurrentOrgId() ?? "organization",
          accept: [...STATIC_IMAGE_ACCEPT],
          maxSize: SITE_ICON_MAX_BYTES,
        });
        setForm((current) => ({ ...current, iconMode: "upload", iconFile: uploaded }));
      } catch {
        /* 取消裁剪或上传失败提示已由 useUploadFile 统一处理。 */
      }
    },
    [editingSite?.id, uploadFile],
  );

  useEffect(() => {
    if (!dialogOpen || form.iconMode !== "upload") return;
    function handleWindowPaste(event: ClipboardEvent): void {
      if (uploadingIcon) return;
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const pastedFile = item.getAsFile();
          if (pastedFile) {
            event.preventDefault();
            void handleIconFileUpload(pastedFile);
            return;
          }
        }
      }
    }
    window.addEventListener("paste", handleWindowPaste);
    return () => {
      window.removeEventListener("paste", handleWindowPaste);
    };
  }, [dialogOpen, form.iconMode, handleIconFileUpload, uploadingIcon]);

  if (userLoading) return null;

  if (!hasAccess) {
    return (
      <Navigate
        to={firstAccessibleOrgAdminPath(role, permissions) ?? "/dashboard/planning"}
        replace
      />
    );
  }

  const sites = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;
  const groups = groupsQuery.data ?? [];
  const siteNavigationEnabled = settingsQuery.data?.enabled ?? false;

  async function handleToggleSiteNavigation(nextEnabled: boolean): Promise<void> {
    try {
      await settingsMutation.mutateAsync([nextEnabled]);
      $tip(nextEnabled ? "已开启广场站点导航" : "已关闭广场站点导航", "success");
    } catch {
      /* QueryClient 统一提示最终接口错误。 */
    }
  }

  const savingForm = createMutation.isPending || updateMutation.isPending;
  const savingGroupForm = createGroupMutation.isPending || updateGroupMutation.isPending;
  const mutatingId =
    (statusMutation.isPending ? String(statusMutation.variables?.[0] ?? "") : null) ??
    (deleteMutation.isPending ? String(deleteMutation.variables?.[0] ?? "") : null) ??
    (updateMutation.isPending ? String(updateMutation.variables?.[0] ?? "") : null);
  const mutatingGroupId = deleteGroupMutation.isPending
    ? String(deleteGroupMutation.variables?.[0] ?? "")
    : null;

  function handleSearch(): void {
    updateQuery({ keyword: searchText.trim() });
  }

  function handleClearSearch(): void {
    setSearchText("");
    updateQuery({ keyword: "" });
  }

  async function handleIconPickerToggle(): Promise<void> {
    const nextOpen = !iconPickerOpen;
    setIconPickerOpen(nextOpen);
    if (nextOpen && iconEntries.length === 0 && !loadingIcons) {
      setLoadingIcons(true);
      try {
        const catalog = await loadLucideIconCatalog();
        const sorted = Object.entries(catalog).sort(([a], [b]) => a.localeCompare(b));
        setIconEntries(sorted);
      } catch {
        $tip("加载图标目录失败", "error");
      } finally {
        setLoadingIcons(false);
      }
    }
  }

  function openCreateGroupDialog(): void {
    setEditingGroup(null);
    setGroupForm(EMPTY_GROUP_FORM);
    setGroupDialogOpen(true);
  }

  function openEditGroupDialog(group: OrganizationSiteGroupVO): void {
    setEditingGroup(group);
    setGroupForm({
      name: group.name,
      priority: String(group.priority ?? 0),
    });
    setGroupDialogOpen(true);
  }

  async function handleSaveGroup(): Promise<void> {
    const normalizedName = groupForm.name.trim();
    if (!normalizedName) {
      $tip("请输入分组名称", "error");
      return;
    }
    if (normalizedName === RESERVED_UNGROUPED_NAME) {
      $tip("「其他」为未分组默认名称，请使用其他分组名称", "error");
      return;
    }
    const normalizedPriority = readInt32(groupForm.priority);
    if (normalizedPriority === null) {
      $tip("分组权重必须为 32 位整数", "error");
      return;
    }

    const payload: OrganizationSiteGroupSaveDTO = {
      name: normalizedName,
      priority: normalizedPriority,
    };

    try {
      if (editingGroup) {
        await updateGroupMutation.mutateAsync([editingGroup.id, payload]);
        $tip("分组已更新", "success");
      } else {
        await createGroupMutation.mutateAsync([payload]);
        $tip("分组已新增", "success");
      }
      setGroupDialogOpen(false);
    } catch {
      /* QueryClient 统一提示最终接口错误并保留表单内容。 */
    }
  }

  async function handleDeleteGroup(group: OrganizationSiteGroupVO): Promise<void> {
    try {
      const description =
        group.siteCount > 0
          ? `该分组下共有 ${formatNumber(group.siteCount)} 个站点，删除分组后这些站点将归入「其他」，不会删除站点本身。`
          : `确定要删除分组「${group.name}」吗？`;
      const confirmed = await confirm({
        title: "删除分组？",
        description,
        confirmText: "删除",
        variant: "destructive",
      });
      if (!confirmed) return;
      await deleteGroupMutation.mutateAsync([group.id]);
      $tip("分组已删除", "success");
    } catch {
      /* QueryClient 统一提示最终接口错误。 */
    }
  }

  function openCreateDialog(): void {
    setEditingSite(null);
    setForm(EMPTY_FORM);
    setIconPickerOpen(false);
    setIconKeyword("");
    setDialogOpen(true);
  }

  function openEditDialog(site: OrganizationSiteAdminVO): void {
    const hasCustomIcon = Boolean(site.iconFileId || site.iconUrl);
    setEditingSite(site);
    setForm({
      name: site.name,
      url: site.url,
      groupId: site.groupId?.trim() || UNGROUPED_SITE_KEY,
      iconMode: hasCustomIcon ? "upload" : "lucide",
      icon: hasCustomIcon ? "" : (site.icon ?? ""),
      iconFile: hasCustomIcon
        ? {
            fileId: site.iconFileId ?? "",
            fileName: site.name,
            fileSize: 0,
            fileMime: "image/*",
            previewUrl: site.iconUrl ?? undefined,
          }
        : null,
      description: site.description ?? "",
      priority: String(site.priority ?? 0),
    });
    setIconPickerOpen(false);
    setIconKeyword("");
    setDialogOpen(true);
  }

  async function handleIconInputChange(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    await handleIconFileUpload(file);
  }

  function handleIconDragOver(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    if (!uploadingIcon) {
      setIsDraggingIcon(true);
    }
  }

  function handleIconDragLeave(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setIsDraggingIcon(false);
  }

  async function handleIconDrop(event: DragEvent<HTMLDivElement>): Promise<void> {
    event.preventDefault();
    setIsDraggingIcon(false);
    if (uploadingIcon) return;
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    await handleIconFileUpload(file);
  }

  async function handleSave(): Promise<void> {
    const normalizedName = form.name.trim();
    if (!normalizedName) {
      $tip("请输入站点名称", "error");
      return;
    }
    const normalizedUrl = form.url.trim();
    if (!normalizedUrl) {
      $tip("请输入跳转地址", "error");
      return;
    }
    if (!isSafeHttpUrl(normalizedUrl)) {
      $tip("跳转地址必须以 http:// 或 https:// 开头", "error");
      return;
    }
    const normalizedIcon = form.iconMode === "lucide" ? form.icon.trim() : "";
    if (
      form.iconMode === "lucide" &&
      normalizedIcon &&
      !VALID_ICON_NAME_PATTERN.test(normalizedIcon)
    ) {
      $tip("图标名称必须为合法的 Lucide 组件名（如 Languages、Globe）", "error");
      return;
    }
    const normalizedIconFileId =
      form.iconMode === "upload" ? form.iconFile?.fileId.trim() || undefined : undefined;
    const normalizedPriority = readInt32(form.priority);
    if (normalizedPriority === null) {
      $tip("站点权重必须为 32 位整数", "error");
      return;
    }

    const resolvedGroupId =
      form.groupId && form.groupId !== UNGROUPED_SITE_KEY ? form.groupId : null;

    const payload: OrganizationSiteSaveDTO = {
      name: normalizedName,
      url: normalizedUrl,
      groupId: resolvedGroupId,
      icon: normalizedIcon || undefined,
      iconFileId: normalizedIconFileId,
      description: form.description.trim() || undefined,
      priority: normalizedPriority,
    };

    try {
      if (editingSite) {
        await updateMutation.mutateAsync([editingSite.id, payload]);
        $tip("站点已更新", "success");
      } else {
        await createMutation.mutateAsync([payload]);
        $tip("站点已新增", "success");
      }
      setDialogOpen(false);
    } catch {
      /* QueryClient 统一提示最终接口错误并保留表单内容。 */
    }
  }

  async function handleToggleStatus(site: OrganizationSiteAdminVO): Promise<void> {
    try {
      const nextStatus: OrganizationResourceStatus =
        site.status === "ENABLED" ? "DISABLED" : "ENABLED";
      await statusMutation.mutateAsync([site.id, nextStatus]);
      $tip(nextStatus === "ENABLED" ? "站点已启用" : "站点已停用", "success");
    } catch {
      /* QueryClient 统一提示最终接口错误。 */
    }
  }

  async function handleDelete(site: OrganizationSiteAdminVO): Promise<void> {
    try {
      const confirmed = await confirm({
        title: "删除站点？",
        description: `确定要删除「${site.name}」吗？删除后将不再在广场站点导航中显示。`,
        confirmText: "删除",
        variant: "destructive",
      });
      if (!confirmed) return;
      await deleteMutation.mutateAsync([site.id]);
      $tip("站点已删除", "success");
      if (sites.length === 1 && page > 1) {
        setPage((currentPage) => currentPage - 1);
      }
    } catch {
      /* QueryClient 统一提示最终接口错误。 */
    }
  }

  const selectedGroupOption = groups.find((group) => group.id === form.groupId);
  const selectedGroupLabel = selectedGroupOption
    ? `${selectedGroupOption.name}（权重 ${formatNumber(selectedGroupOption.priority)}）`
    : "未分组（其他）";
  const hasCollapsedGroups = groups.length > COLLAPSED_GROUP_LIMIT;
  const visibleGroups =
    hasCollapsedGroups && !groupsExpanded ? groups.slice(0, COLLAPSED_GROUP_LIMIT) : groups;

  return (
    <ListPageLayout className="gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">站点导航</h1>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground">
            <Switch
              checked={siteNavigationEnabled}
              disabled={settingsQuery.isLoading || settingsMutation.isPending}
              aria-label="在广场显示站点导航"
              onCheckedChange={(checked) => void handleToggleSiteNavigation(checked)}
            />
            <span>在广场显示</span>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ClearableKeywordSearch
            value={searchText}
            placeholder="搜索站点"
            onChange={setSearchText}
            onSearch={handleSearch}
            onClear={handleClearSearch}
          />
          <Button type="button" variant="outline" onClick={openCreateGroupDialog}>
            <FolderPlus className="size-4" />
            新增分组
          </Button>
          <Button type="button" onClick={openCreateDialog}>
            <Plus className="size-4" />
            新增站点
          </Button>
        </div>
      </div>

      {groups.length > 0 && (
        <section
          aria-label="站点分组"
          className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-medium text-foreground">站点分组</h2>
              <span className="text-xs tabular-nums text-muted-foreground">
                {formatNumber(groups.length)}
              </span>
            </div>
            {hasCollapsedGroups && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 rounded-full px-2.5 text-xs text-muted-foreground hover:text-foreground"
                onClick={() => setGroupsExpanded((prev) => !prev)}
              >
                {groupsExpanded ? "收起分组" : `展开全部 ${formatNumber(groups.length)} 个分组`}
              </Button>
            )}
          </div>

          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15.5rem),1fr))] gap-2.5">
            {visibleGroups.map((group, index) => {
              const isGroupMutating = mutatingGroupId === group.id;
              return (
                <div
                  key={group.id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-border bg-background/60 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-xs tabular-nums text-muted-foreground">
                        #{formatNumber(index + 1)}
                      </span>
                      <span
                        title={group.name}
                        className="truncate text-sm font-medium text-foreground"
                      >
                        {group.name}
                      </span>
                    </div>
                    <div className="mt-1 text-xs tabular-nums text-muted-foreground">
                      {formatNumber(group.siteCount)} 个站点 · 权重{" "}
                      <span className="font-medium text-foreground">
                        {formatNumber(group.priority)}
                      </span>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={isGroupMutating}
                      aria-label={`编辑分组：${group.name}`}
                      onClick={() => openEditGroupDialog(group)}
                    >
                      <Edit3 className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={isGroupMutating}
                      aria-label={`删除分组：${group.name}`}
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => void handleDeleteGroup(group)}
                    >
                      {isGroupMutating ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="size-3.5" />
                      )}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {listQuery.isError && !listQuery.data ? (
        <Button variant="outline" className="w-fit" onClick={() => void listQuery.refetch()}>
          加载失败，重试
        </Button>
      ) : loading ? (
        <CenteredLoading message="正在加载站点..." />
      ) : sites.length === 0 ? (
        <EmptyState
          icon={<Globe className="size-5 text-muted-foreground" />}
          title={keyword ? "没有匹配的站点" : "暂无站点导航"}
          description={keyword ? "换个关键词试试。" : "新增后，成员可在广场站点导航中快速访问。"}
          action={
            keyword ? undefined : (
              <Button type="button" onClick={openCreateDialog}>
                <Plus className="size-4" />
                新增站点
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
            <Table className="min-w-[46rem] table-fixed">
              <TableHeader>
                <TableRow className="bg-muted/35 hover:bg-muted/35">
                  <TableHead className="w-[34%] pl-5 text-xs font-medium text-muted-foreground">
                    站点
                  </TableHead>
                  <TableHead className="w-[18%] text-xs font-medium text-muted-foreground">
                    分组
                  </TableHead>
                  <TableHead className="w-[12%] text-xs font-medium text-muted-foreground">
                    站点权重
                  </TableHead>
                  <TableHead className="w-[12%] text-xs font-medium text-muted-foreground">
                    状态
                  </TableHead>
                  <TableHead className="w-[24%] pr-5 text-right text-xs font-medium text-muted-foreground">
                    操作
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sites.map((site) => {
                  const isMutating = mutatingId === site.id;
                  const isEnabled = site.status === "ENABLED";
                  const mutedCellClass = !isEnabled ? "opacity-65" : undefined;
                  return (
                    <TableRow key={site.id} className="hover:bg-muted/25">
                      <TableCell className={cn("max-w-xs py-3.5 pl-5", mutedCellClass)}>
                        <div className="flex min-w-0 items-center gap-3">
                          <SiteIcon
                            iconName={site.icon}
                            iconUrl={site.iconUrl}
                            alt={site.name}
                            variant="admin"
                          />
                          <div className="min-w-0">
                            <div
                              title={site.name}
                              className="max-w-48 truncate text-sm font-medium text-foreground"
                            >
                              {site.name}
                            </div>
                            <div
                              title={site.url}
                              className="truncate font-mono text-xs text-muted-foreground"
                            >
                              {formatSiteHost(site.url)}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className={cn("py-3.5", mutedCellClass)}>
                        {site.groupName ? (
                          <Badge
                            variant="outline"
                            title={`${site.groupName}（${formatNumber(site.groupPriority ?? 0)}）`}
                            className="max-w-44 rounded-full font-normal tabular-nums"
                          >
                            <span className="max-w-40 truncate">{site.groupName}</span>
                            <span className="ml-1 shrink-0 text-muted-foreground">
                              ({formatNumber(site.groupPriority ?? 0)})
                            </span>
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">其他</span>
                        )}
                      </TableCell>
                      <TableCell
                        className={cn("py-3.5 text-muted-foreground tabular-nums", mutedCellClass)}
                      >
                        {formatNumber(site.priority)}
                      </TableCell>
                      <TableCell className={cn("py-3.5", mutedCellClass)}>
                        <Badge
                          variant="outline"
                          className={cn(
                            "rounded-full font-normal",
                            isEnabled
                              ? "border-status-success/30 bg-status-success-soft text-status-success"
                              : "text-muted-foreground",
                          )}
                        >
                          {isEnabled ? "启用中" : "已停用"}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-3.5 pr-5">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isMutating}
                            aria-label={`编辑站点：${site.name}`}
                            onClick={() => openEditDialog(site)}
                          >
                            <Edit3 className="size-4" />
                            <span>编辑</span>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isMutating}
                            aria-label={
                              isEnabled ? `停用站点：${site.name}` : `启用站点：${site.name}`
                            }
                            onClick={() => void handleToggleStatus(site)}
                          >
                            {isEnabled ? (
                              <XCircle className="size-4" />
                            ) : (
                              <CheckCircle2 className="size-4" />
                            )}
                            <span>{isEnabled ? "停用" : "启用"}</span>
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={isMutating}
                            aria-label={`删除站点：${site.name}`}
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => void handleDelete(site)}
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
            unit="个站点"
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            disabled={loading}
            onPageChange={setPage}
          />
        </>
      )}

      <Dialog
        open={groupDialogOpen}
        onOpenChange={(open) => {
          if (!savingGroupForm) setGroupDialogOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingGroup ? "编辑分组" : "新增分组"}</DialogTitle>
          </DialogHeader>

          <div className="@container flex flex-col gap-3">
            <DocTitleField label="分组名称" required>
              <Input
                aria-label="分组名称"
                value={groupForm.name}
                maxLength={32}
                autoFocus
                className={DOC_COMPACT_TITLE_INPUT_CLASS}
                onChange={(event) => setGroupForm({ ...groupForm, name: event.target.value })}
              />
            </DocTitleField>

            <DocFieldRow label="分组权重" icon={<ArrowUpDown className="size-3.5" />} compact>
              <Input
                aria-label="分组权重"
                type="number"
                step={1}
                min={-2147483648}
                max={2147483647}
                value={groupForm.priority}
                className={cn(DOC_INPUT_CLASS, "tabular-nums")}
                onChange={(event) => setGroupForm({ ...groupForm, priority: event.target.value })}
              />
            </DocFieldRow>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              disabled={savingGroupForm}
              onClick={() => setGroupDialogOpen(false)}
            >
              取消
            </Button>
            <Button
              type="button"
              className="rounded-full"
              disabled={savingGroupForm}
              onClick={() => void handleSaveGroup()}
            >
              <StableButtonLabel active="保存" loading={savingGroupForm} />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!savingForm && !uploadingIcon) setDialogOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingSite ? "编辑站点" : "新增站点"}</DialogTitle>
          </DialogHeader>

          <div className="@container flex flex-col gap-4">
            <div className="space-y-3 border-b border-border/70 pb-4">
              <DocTitleField label="站点名称" required>
                <Input
                  aria-label="站点名称"
                  value={form.name}
                  maxLength={50}
                  autoFocus
                  className={DOC_COMPACT_TITLE_INPUT_CLASS}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                />
              </DocTitleField>

              <div className="flex flex-col gap-0.5">
                <DocFieldRow label="所属分组" icon={<Folder className="size-3.5" />} compact>
                  <Select
                    value={form.groupId}
                    onValueChange={(value: string | null) =>
                      setForm({ ...form, groupId: value || UNGROUPED_SITE_KEY })
                    }
                  >
                    <SelectTrigger
                      aria-label="所属分组"
                      className={cn(DOC_SELECT_TRIGGER_CLASS, "w-full")}
                    >
                      <SelectValue>{selectedGroupLabel}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value={UNGROUPED_SITE_KEY}>未分组（其他）</SelectItem>
                        {groups.map((group) => (
                          <SelectItem key={group.id} value={group.id}>
                            {group.name}（权重 {group.priority}）
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </DocFieldRow>

                <DocFieldRow
                  label="跳转地址"
                  icon={<Link2 className="size-3.5" />}
                  required
                  compact
                >
                  <Input
                    aria-label="跳转地址"
                    value={form.url}
                    maxLength={500}
                    placeholder="https://"
                    className={cn(DOC_INPUT_CLASS, "font-mono")}
                    onChange={(event) => setForm({ ...form, url: event.target.value })}
                  />
                </DocFieldRow>

                <DocFieldRow label="站点权重" icon={<ArrowUpDown className="size-3.5" />} compact>
                  <Input
                    aria-label="站点权重"
                    type="number"
                    step={1}
                    min={-2147483648}
                    max={2147483647}
                    value={form.priority}
                    className={cn(DOC_INPUT_CLASS, "tabular-nums")}
                    onChange={(event) => setForm({ ...form, priority: event.target.value })}
                  />
                </DocFieldRow>
              </div>
            </div>

            <div className="flex flex-col gap-2 border-b border-border/70 pb-4">
              <div className="flex items-center justify-between gap-2">
                <span className={DOC_SECTION_LABEL_CLASS}>站点图标</span>
                <div
                  role="group"
                  aria-label="图标来源"
                  className="inline-flex shrink-0 rounded-full border border-border bg-muted/40 p-0.5 text-xs"
                >
                  <button
                    type="button"
                    aria-pressed={form.iconMode === "lucide"}
                    onClick={() => setForm({ ...form, iconMode: "lucide" })}
                    className={cn(
                      "cursor-pointer rounded-full px-2.5 py-1 font-medium transition-colors",
                      form.iconMode === "lucide"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    内置图标
                  </button>
                  <button
                    type="button"
                    aria-pressed={form.iconMode === "upload"}
                    onClick={() => {
                      setIconPickerOpen(false);
                      setForm({ ...form, iconMode: "upload" });
                    }}
                    className={cn(
                      "cursor-pointer rounded-full px-2.5 py-1 font-medium transition-colors",
                      form.iconMode === "upload"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    上传图片
                  </button>
                </div>
              </div>

              {form.iconMode === "lucide" ? (
                <>
                  <div className="flex items-center gap-2">
                    <Input
                      aria-label="图标组件名"
                      value={form.icon}
                      maxLength={64}
                      className={DOC_INPUT_CLASS}
                      onChange={(event) => setForm({ ...form, icon: event.target.value })}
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
                      className={cn(
                        DOC_TRIGGER_BUTTON_CLASS,
                        "flex cursor-pointer items-center gap-2",
                      )}
                      onClick={() => void handleIconPickerToggle()}
                    >
                      <span className="flex size-5 shrink-0 items-center justify-center text-muted-foreground">
                        <SiteLucideIcon
                          iconName={form.icon}
                          className="size-4"
                          aria-hidden="true"
                        />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-left text-foreground">
                        {form.icon.trim() || "选择图标"}
                      </span>
                      <ChevronDown
                        className={cn(
                          "size-4 shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-spring-pop",
                          iconPickerOpen && "rotate-180",
                        )}
                      />
                    </button>

                    {iconPickerOpen && (
                      <div className="motion-panel-enter absolute inset-x-0 z-50 mt-2 origin-top rounded-xl border border-border bg-popover p-3 shadow-[0_8px_24px_rgb(0_0_0/0.08)] dark:shadow-none">
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                          <Input
                            aria-label="搜索图标"
                            autoFocus
                            value={iconKeyword}
                            placeholder="搜索图标..."
                            className="h-9 rounded-full pl-9"
                            onChange={(event) => setIconKeyword(event.target.value)}
                          />
                        </div>
                        <div
                          role="listbox"
                          aria-label="图标列表"
                          className="mt-2.5 grid max-h-48 grid-cols-5 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-6"
                        >
                          {loadingIcons ? (
                            <div className="col-span-full flex items-center justify-center py-6 text-xs text-muted-foreground">
                              <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                              正在加载图标...
                            </div>
                          ) : filteredIcons.length === 0 ? (
                            <div className="col-span-full py-6 text-center text-xs text-muted-foreground">
                              没有匹配的图标
                            </div>
                          ) : (
                            filteredIcons.slice(0, 120).map(([iconName, IconComponent]) => {
                              const selected = form.icon.trim() === iconName;
                              return (
                                <button
                                  key={iconName}
                                  type="button"
                                  role="option"
                                  aria-selected={selected}
                                  title={iconName}
                                  onClick={() => {
                                    setForm({ ...form, icon: iconName });
                                    setIconPickerOpen(false);
                                  }}
                                  className={cn(
                                    "flex cursor-pointer flex-col items-center gap-1 rounded-lg border p-2 text-center transition-colors",
                                    selected
                                      ? "border-accent-soft-border bg-accent-soft font-medium text-accent-soft-foreground"
                                      : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
                                  )}
                                >
                                  <IconComponent className="size-4 shrink-0" aria-hidden="true" />
                                  <span className="w-full truncate text-[11px]">{iconName}</span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div
                  onDragOver={handleIconDragOver}
                  onDragLeave={handleIconDragLeave}
                  onDrop={(event) => void handleIconDrop(event)}
                  className={cn(
                    "flex items-center gap-3.5 rounded-xl border border-dashed p-3 transition-colors",
                    isDraggingIcon
                      ? "border-primary bg-accent-soft/40"
                      : "border-border bg-muted/25",
                  )}
                >
                  <input
                    ref={iconInputRef}
                    type="file"
                    aria-label="选择站点图标图片"
                    className="hidden"
                    accept={STATIC_IMAGE_ACCEPT_ATTR}
                    onChange={(event) => void handleIconInputChange(event)}
                  />
                  {form.iconFile?.previewUrl ? (
                    <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border/75 bg-white dark:border-border/80 dark:bg-zinc-100">
                      <RemoteImage
                        src={form.iconFile.previewUrl}
                        alt={form.name || "站点图标"}
                        fit="cover"
                        fallback={<ImageOff className="size-5 text-zinc-500" aria-hidden="true" />}
                        className="size-full rounded-full bg-transparent"
                        imgClassName="size-full rounded-full"
                      />
                    </div>
                  ) : (
                    <div className="flex size-12 shrink-0 items-center justify-center rounded-full border border-dashed border-border bg-background text-muted-foreground">
                      <ImagePlus className="size-5" aria-hidden="true" />
                    </div>
                  )}

                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-full"
                        disabled={uploadingIcon}
                        onClick={() => iconInputRef.current?.click()}
                      >
                        {uploadingIcon ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Upload className="size-3.5" />
                        )}
                        <span>{form.iconFile ? "更换图片" : "选择图片"}</span>
                      </Button>
                      {form.iconFile && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="rounded-full"
                          disabled={uploadingIcon}
                          onClick={() => setForm({ ...form, iconFile: null })}
                        >
                          <X className="size-3.5" />
                          <span>移除</span>
                        </Button>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      PNG / JPG / WebP / AVIF，最大 2MB，支持粘贴或拖拽
                    </p>
                  </div>
                </div>
              )}
            </div>

            <label className="flex flex-col gap-2">
              <span className={DOC_SECTION_LABEL_CLASS}>站点说明</span>
              <Textarea
                value={form.description}
                maxLength={200}
                rows={2}
                className={cn(DOC_TEXTAREA_CLASS, "min-h-20")}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </label>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              disabled={savingForm || uploadingIcon}
              onClick={() => setDialogOpen(false)}
            >
              取消
            </Button>
            <Button
              type="button"
              className="rounded-full"
              disabled={savingForm || uploadingIcon}
              onClick={() => void handleSave()}
            >
              <StableButtonLabel active="保存" loading={savingForm} />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ListPageLayout>
  );
}

export default function OrganizationSitesAdminPage(): ReactElement {
  return (
    <OrganizationAdminGuard>
      <OrganizationSitesAdminContent />
    </OrganizationAdminGuard>
  );
}
