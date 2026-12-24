import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useNavigate, useSearchParams } from "react-router";
import {
  ArrowUp,
  Download,
  Eye,
  File,
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  Film,
  Folder,
  LayoutGrid,
  List,
  Music,
  Presentation,
  Trash2,
} from "lucide-react";

import { ApiError } from "@/api/apiError";
import {
  discardOrganizationFile,
  expandOrganizationFiles,
  getOrganizationFileDownload,
} from "@/api/organizationAdmin";
import { fileExtension, previewCategoryOf } from "@/components/AttachmentPreview/previewable";
import {
  closeAttachmentPreview,
  isAttachmentPreviewOpen,
  openAttachmentPreview,
  type AttachmentPreviewItem,
} from "@/components/AttachmentPreview/previewSession";
import CenteredLoading from "@/components/CenteredLoading";
import EmptyState from "@/components/EmptyState";
import PaginationBar from "@/components/PaginationBar";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
import OrgFileProjectPicker from "@/components/OrgFileProjectPicker";
import { $tip } from "@/components/tip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import FilterSelectContent from "@/components/FilterSelectContent";
import { Select, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useApiMutation, useApiQuery, useSessionSnapshot } from "@/hooks/queries/useApiQuery";
import { useConfirm } from "@/hooks/useConfirm";
import { formatBatchCountBucket, trackEvent } from "@/lib/analytics";
import { usePageQuery } from "@/hooks/usePageQuery";
import { formatBytes, formatDate, formatNumber, middleTruncateFileName } from "@/lib/format";
import { DOC_SELECT_TRIGGER_CLASS } from "@/lib/formStyles";
import { cn } from "@/lib/utils";
import { ORGANIZATION_FILE_PAGE_SIZE, organizationFilesQuery } from "@/queries/organizationAdmin";
import type { OrgFileExpansionTarget, OrgFileEntryVO } from "@/types/organizationAdmin";

import {
  orgFileLocation,
  orgFileSearch,
  parentOrgFileLocation,
  type OrgFileLeafView,
  type OrgFileLocation,
} from "./fileLocation";
import {
  DirectoryAccessError,
  ensureWritePermission,
  loadOrgDirectory,
  saveDownloadedFiles,
} from "./downloadDirectory";
import {
  beginDownload,
  finishDownload,
  getDownloadSession,
  noteDownloadProgress,
  rememberDownloadDirectory,
  subscribeDownloadSession,
} from "./downloadSession";
import { downloadTarget, fileKey } from "./fileDownload";

type ExplorerView = "icons" | "details";
const LEAF_LABEL: Record<OrgFileLeafView, string> = { task: "任务", item: "项目" };
const INITIAL_VISIBLE_LIMIT = 100;

interface RemoteFile {
  taskInstanceId: string;
  fileId: string;
  fieldKey: string;
  name: string;
}

function directRemoteFiles(entries: OrgFileEntryVO[]): RemoteFile[] {
  return entries.flatMap((entry) => {
    if (entry.kind !== "FILE" || !entry.taskInstanceId || !entry.fileId || !entry.fieldKey) {
      return [];
    }
    return [
      {
        taskInstanceId: entry.taskInstanceId,
        fileId: entry.fileId,
        fieldKey: entry.fieldKey,
        name: entry.name,
      },
    ];
  });
}

function dedupeRemote(files: RemoteFile[]): RemoteFile[] {
  const seen = new Set<string>();
  return files.filter((file) => {
    const key = fileKey(file);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function hasActionTarget(entry: OrgFileEntryVO, location: OrgFileLocation): boolean {
  if (entry.kind === "FILE") return Boolean(entry.taskInstanceId && entry.fileId && entry.fieldKey);
  return downloadTarget(entry, location) !== null;
}

function fileIcon(entry: OrgFileEntryVO): typeof File {
  if (entry.kind === "FOLDER") return Folder;
  const category = previewCategoryOf(entry.name);
  const ext = fileExtension(entry.name);
  const mime = entry.fileMime ?? "";
  if (category === "image" || mime.startsWith("image/")) return FileImage;
  if (category === "video" || mime.startsWith("video/")) return Film;
  if (category === "audio" || mime.startsWith("audio/")) return Music;
  if (category === "archive") return FileArchive;
  if (category === "csv" || ext === "xls" || ext === "xlsx") return FileSpreadsheet;
  if (ext === "ppt" || ext === "pptx") return Presentation;
  if (
    category === "text" ||
    category === "pdf" ||
    category === "office" ||
    mime.startsWith("text/")
  )
    return FileText;
  return File;
}

function submitterLabel(name?: string): string {
  const trimmed = name?.trim() ?? "";
  return trimmed || "未设置昵称";
}

function FileActionMenu({
  x,
  y,
  onClose,
  children,
}: {
  x: number;
  y: number;
  onClose: () => void;
  children: ReactNode;
}): ReactElement {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  const [pos, setPos] = useState({ x, y });
  useLayoutEffect(() => {
    const node = panelRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const margin = 8;
    setPos({
      x: Math.max(margin, Math.min(x, window.innerWidth - rect.width - margin)),
      y: Math.max(margin, Math.min(y, window.innerHeight - rect.height - margin)),
    });
  }, [x, y]);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    function close(): void {
      onCloseRef.current();
    }
    function onPointerDown(event: PointerEvent): void {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (panelRef.current?.contains(target)) return;
      close();
    }
    function onKey(event: KeyboardEvent): void {
      if (event.key === "Escape") close();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, []);
  return createPortal(
    <div
      ref={panelRef}
      role="menu"
      aria-label="文件操作"
      className="fixed z-50 min-w-44 rounded-lg border border-border bg-popover p-1 text-sm text-popover-foreground shadow-[0_8px_24px_rgb(0_0_0/0.08)] dark:shadow-none [&_svg]:size-4"
      style={{ left: pos.x, top: pos.y }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </div>,
    document.body,
  );
}

function MenuAction({
  icon: Icon,
  label,
  disabled,
  onClick,
}: {
  icon: typeof File;
  label: string;
  disabled: boolean;
  onClick: () => void;
}): ReactElement {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left transition-colors hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none"
      onClick={onClick}
    >
      <Icon />
      {label}
    </button>
  );
}

function OrganizationFilesContent(): ReactElement {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const location = orgFileLocation(params);
  const [page, setPage] = usePageQuery();
  const listQuery = useApiQuery(organizationFilesQuery(location, page));
  const entries = listQuery.data?.entries ?? [];
  const total = listQuery.data?.total ?? 0;
  const folderPaging = !location.itemId;
  const [view, setView] = useState<ExplorerView>("icons");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [downloadRequest, setDownloadRequest] = useState<{
    targets: OrgFileExpansionTarget[];
    location: OrgFileLocation;
  } | null>(null);
  const [downloadView, setDownloadView] = useState<OrgFileLeafView>("item");
  const [multiSelect, setMultiSelect] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_VISIBLE_LIMIT);
  const [menu, setMenu] = useState<{ x: number; y: number; entryId: string } | null>(null);
  const multiSelectId = useId();
  const orgId = useSessionSnapshot().orgId;
  const downloadSession = useSyncExternalStore(
    subscribeDownloadSession,
    getDownloadSession,
    getDownloadSession,
  );
  const downloading = downloadSession.running;
  const downloadProgress = downloadSession.progress;
  const anchorRef = useRef<string | null>(null);
  const selectionGuard = useRef(false);
  const marqueeGuard = useRef(false);
  const marqueeRef = useRef<HTMLDivElement>(null);
  const previewOwner = useRef(Symbol("org-file-preview"));
  const confirm = useConfirm();
  const discardMutation = useApiMutation({
    mutationFn: async (files: RemoteFile[]) => {
      let failed = 0;
      let lastError: unknown;
      for (const file of files) {
        try {
          await discardOrganizationFile(file.taskInstanceId, file.fileId, file.fieldKey);
        } catch (error) {
          failed += 1;
          lastError = error;
        }
      }
      if (failed === files.length && lastError) throw lastError;
      return failed;
    },
    invalidate: [["orgFiles"], ["taskDetail"], ["taskVersions"]],
  });
  const selectedEntries = entries.filter((entry) => selectedIds.includes(entry.id));
  const selected = selectedEntries.length === 1 ? (selectedEntries[0] ?? null) : null;
  const renderedEntries =
    !folderPaging && entries.length > visibleLimit ? entries.slice(0, visibleLimit) : entries;
  const remainingEntriesCount = entries.length - renderedEntries.length;
  const parent = parentOrgFileLocation(location);

  useEffect(() => {
    setSelectedIds([]);
    setVisibleLimit(INITIAL_VISIBLE_LIMIT);
    anchorRef.current = null;
    setMenu(null);
  }, [location.view, location.typeId, location.projectId, location.itemId, location.taskId, page]);

  useEffect(() => {
    if (!folderPaging || !listQuery.data) return;
    const lastPage = Math.max(1, Math.ceil(listQuery.data.total / ORGANIZATION_FILE_PAGE_SIZE));
    if (page > lastPage) setPage(lastPage);
  }, [folderPaging, listQuery.data, page, setPage]);

  useEffect(() => () => closeAttachmentPreview(previewOwner.current), []);

  useEffect(() => {
    if (!orgId) return;
    let cancelled = false;
    void loadOrgDirectory(orgId).then((saved) => {
      if (cancelled) return;
      rememberDownloadDirectory(saved);
    });
    return () => {
      cancelled = true;
    };
  }, [orgId]);

  function go(next: OrgFileLocation): void {
    const search = orgFileSearch(next);
    void navigate({ pathname: "/dashboard/org-admin/files", search: search ? `?${search}` : "" });
  }

  function applySelection(id: string, event: MouseEvent): void {
    const ids = entries.map((entry) => entry.id);
    if (event.shiftKey && anchorRef.current) {
      const start = ids.indexOf(anchorRef.current);
      const end = ids.indexOf(id);
      if (start >= 0 && end >= 0) {
        const [from, to] = start < end ? [start, end] : [end, start];
        setSelectedIds(ids.slice(from, to + 1));
        return;
      }
    }
    if (multiSelect || event.metaKey || event.ctrlKey) {
      setSelectedIds((current) =>
        current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
      );
    } else {
      setSelectedIds([id]);
    }
    anchorRef.current = id;
  }

  function selectEntry(id: string, event: MouseEvent): void {
    if (marqueeGuard.current) return;
    if ((event.ctrlKey || event.metaKey || event.shiftKey) && selectionGuard.current) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey) {
      selectionGuard.current = true;
      queueMicrotask(() => {
        selectionGuard.current = false;
      });
    }
    applySelection(id, event);
  }

  function beginMarquee(event: ReactPointerEvent<HTMLDivElement>): void {
    if (event.button !== 0) return;
    const list = event.currentTarget;
    const startX = event.clientX;
    const startY = event.clientY;
    const additive = multiSelect || event.shiftKey || event.ctrlKey || event.metaKey;
    const base = additive ? selectedIds : [];
    let active = false;
    const move = (ev: PointerEvent): void => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!active && dx * dx + dy * dy < 16) return;
      if (!active) {
        active = true;
        try {
          list.setPointerCapture(ev.pointerId);
        } catch {
          /* 拖出列表后再捕获；测试环境可能没有指针捕获。 */
        }
      }
      const box = {
        left: Math.min(startX, ev.clientX),
        top: Math.min(startY, ev.clientY),
        right: Math.max(startX, ev.clientX),
        bottom: Math.max(startY, ev.clientY),
      };
      const frame = marqueeRef.current;
      if (frame) {
        frame.hidden = false;
        frame.style.left = `${box.left}px`;
        frame.style.top = `${box.top}px`;
        frame.style.width = `${box.right - box.left}px`;
        frame.style.height = `${box.bottom - box.top}px`;
      }
      const hits: string[] = [];
      for (const node of list.querySelectorAll<HTMLElement>("[data-entry-id]")) {
        const id = node.dataset.entryId;
        if (!id) continue;
        const bounds = node.getBoundingClientRect();
        if (
          bounds.left < box.right &&
          bounds.right > box.left &&
          bounds.top < box.bottom &&
          bounds.bottom > box.top
        ) {
          hits.push(id);
        }
      }
      const next = additive ? [...new Set([...base, ...hits])] : hits;
      setSelectedIds(next);
      anchorRef.current = next[next.length - 1] ?? anchorRef.current;
    };
    const stop = (): void => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      if (marqueeRef.current) marqueeRef.current.hidden = true;
      if (!active) return;
      marqueeGuard.current = true;
      window.setTimeout(() => {
        marqueeGuard.current = false;
      }, 0);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  }

  function openContextMenu(entry: OrgFileEntryVO, event: MouseEvent): void {
    event.preventDefault();
    if (event.ctrlKey || event.metaKey || event.shiftKey) {
      selectEntry(entry.id, event);
      return;
    }
    setSelectedIds((current) => (current.includes(entry.id) ? current : [entry.id]));
    anchorRef.current = entry.id;
    setMenu({ x: event.clientX, y: event.clientY, entryId: entry.id });
  }

  function openEntry(entry: OrgFileEntryVO): void {
    if (entry.kind === "FOLDER") {
      if (!location.typeId) {
        go({ view: "item", typeId: entry.id });
        return;
      }
      if (!location.projectId) {
        go({ view: "item", typeId: location.typeId, projectId: entry.id });
        return;
      }
      if (location.view === "task") {
        if (!location.taskId) {
          go({
            view: "task",
            typeId: location.typeId,
            projectId: location.projectId,
            taskId: entry.id,
          });
        }
        return;
      }
      if (!location.itemId) {
        go({
          view: "item",
          typeId: location.typeId,
          projectId: location.projectId,
          itemId: entry.id,
        });
      }
      return;
    }
    if (entry.availability === "available") preview(entry);
  }

  function preview(entry: OrgFileEntryVO): void {
    if (!entry.taskInstanceId || !entry.fileId || entry.availability !== "available") return;
    const peerFiles = entries.filter(
      (candidate) =>
        candidate.kind === "FILE" &&
        candidate.availability === "available" &&
        Boolean(candidate.taskInstanceId && candidate.fileId),
    );
    const list = peerFiles.length > 0 ? peerFiles : [entry];
    const items: AttachmentPreviewItem[] = list.map((item) => ({
      key: item.id,
      fileName: item.name,
      fileSize: item.fileSize ?? undefined,
      resolveUrl: async (signal) => {
        const { readUrl } = await getOrganizationFileDownload(
          item.taskInstanceId!,
          item.fileId!,
          signal,
        );
        return readUrl;
      },
    }));
    const initialIndex = Math.max(
      0,
      list.findIndex((item) => item.id === entry.id),
    );
    const active = items[initialIndex];
    if (!active) return;
    openAttachmentPreview({
      owner: previewOwner.current,
      source: "org_files",
      ...active,
      items,
      initialIndex,
    });
  }

  function reportDownloadError(error: unknown): void {
    if (error instanceof DOMException && error.name === "AbortError") return;
    if (error instanceof DirectoryAccessError) {
      $tip(error.message, "error");
      return;
    }
    if (error instanceof ApiError) {
      error.silence();
      $tip(error.message, "error");
      return;
    }
    $tip("下载失败，请稍后重试", "error");
  }

  function chooseDownloadView(): void {
    const targets = selectedEntries
      .map((entry) => downloadTarget(entry, location))
      .filter((target) => target !== null);
    if (!getDownloadSession().directory) {
      trackEvent("org_files_batch_download", {
        status: "fail",
        view_mode: location.view,
        count_bucket: "unknown",
        fail_reason: "no_directory",
      });
      $tip("请先在个人设置中选择存放位置", "error");
      return;
    }
    if (targets.length === 0 || getDownloadSession().running) return;
    setDownloadView(location.view);
    setDownloadRequest({ targets, location });
  }

  async function downloadSelected(): Promise<void> {
    const request = downloadRequest;
    const handle = getDownloadSession().directory;
    if (!request || getDownloadSession().running) return;
    if (!handle) {
      trackEvent("org_files_batch_download", {
        status: "fail",
        view_mode: downloadView,
        count_bucket: "unknown",
        fail_reason: "no_directory",
      });
      $tip("请先在个人设置中选择存放位置", "error");
      return;
    }
    setDownloadRequest(null);
    beginDownload();
    trackEvent("org_files_batch_download", {
      status: "start",
      view_mode: downloadView,
      count_bucket: formatBatchCountBucket(request.targets.length),
    });
    try {
      if (!(await ensureWritePermission(handle))) {
        trackEvent("org_files_batch_download", {
          status: "fail",
          view_mode: downloadView,
          count_bucket: "unknown",
          fail_reason: "permission_denied",
        });
        $tip("需要允许写入所选文件夹", "error");
        return;
      }
      const batch = await expandOrganizationFiles(request.targets);
      if (batch.files.length === 0) {
        trackEvent("org_files_batch_download", {
          status: "fail",
          view_mode: downloadView,
          count_bucket: "unknown",
          fail_reason: "empty",
        });
        $tip("没有可下载的文件", "error");
        return;
      }
      const failed = await saveDownloadedFiles(
        handle,
        batch.files,
        request.location,
        downloadView,
        async (file) => {
          try {
            const fresh = await getOrganizationFileDownload(file.taskInstanceId, file.fileId);
            return fresh.readUrl;
          } catch (error) {
            if (error instanceof ApiError) error.silence();
            throw error;
          }
        },
        noteDownloadProgress,
      );
      const countBucket = formatBatchCountBucket(batch.files.length);
      if (failed > 0) {
        trackEvent("org_files_batch_download", {
          status: "fail",
          view_mode: downloadView,
          count_bucket: countBucket,
          fail_reason: "partial_fail",
        });
        $tip(`${failed} 个文件没有下载`, "error");
      } else {
        trackEvent("org_files_batch_download", {
          status: "complete",
          view_mode: downloadView,
          count_bucket: countBucket,
        });
        $tip("下载完成", "success");
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        trackEvent("org_files_batch_download", {
          status: "fail",
          view_mode: downloadView,
          count_bucket: "unknown",
          fail_reason: "error",
        });
      }
      reportDownloadError(error);
    } finally {
      finishDownload();
    }
  }

  function moveSelection(offset: number): void {
    if (renderedEntries.length === 0) return;
    const current = selectedIds.length === 1 ? selectedIds[0] : selectedIds[selectedIds.length - 1];
    const index = renderedEntries.findIndex((entry) => entry.id === current);
    const next =
      renderedEntries[
        (Math.max(index, 0) + offset + renderedEntries.length) % renderedEntries.length
      ];
    if (!next) return;
    setSelectedIds([next.id]);
    anchorRef.current = next.id;
  }

  const hasTargets = selectedEntries.some((entry) => hasActionTarget(entry, location));
  const menuEntry = menu ? (entries.find((entry) => entry.id === menu.entryId) ?? null) : null;
  const canPreview = menuEntry?.kind === "FILE" && menuEntry.availability === "available";
  const busy = downloading || discardMutation.isPending;
  const canDownload =
    !busy && selectedEntries.some((entry) => downloadTarget(entry, location) !== null);
  const canDiscardRemote = !busy && hasTargets;

  async function filesForSelection(): Promise<RemoteFile[]> {
    const direct = directRemoteFiles(selectedEntries);
    const folders = selectedEntries
      .map((entry) => downloadTarget(entry, location))
      .filter(
        (target): target is Exclude<OrgFileExpansionTarget, { kind: "FILE" }> =>
          target !== null && target.kind !== "FILE",
      );
    const expanded =
      folders.length === 0
        ? []
        : (await expandOrganizationFiles(folders)).files.map((file) => ({
            taskInstanceId: file.taskInstanceId,
            fileId: file.fileId,
            fieldKey: file.fieldKey,
            name: file.fileName,
          }));
    return dedupeRemote([...direct, ...expanded]);
  }

  async function discardSelected(): Promise<void> {
    if (!canDiscardRemote || discardMutation.isPending) return;
    let files: RemoteFile[];
    try {
      files = await filesForSelection();
    } catch (error) {
      reportDownloadError(error);
      return;
    }
    if (files.length === 0) {
      $tip("没有可删除的文件", "error");
      return;
    }
    const first = files[0];
    if (!first) return;
    const confirmed = await confirm({
      title:
        files.length === 1
          ? "删除这个远程文件？"
          : `删除这 ${formatNumber(files.length)} 个远程文件？`,
      description:
        files.length === 1
          ? `「${first.name}」会从文件页消失，并标记为弃置。任务详情、历史版本和暂存里如果还引用它，会变成不可用。`
          : "这些文件会从文件页消失，并标记为弃置。任务详情、历史版本和暂存里如果还引用它们，会变成不可用。",
      confirmText: "删除远程文件",
      variant: "destructive",
    });
    if (!confirmed) return;
    try {
      const failed = await discardMutation.mutateAsync(files);
      trackEvent("org_files_remote_delete", {
        count_bucket: formatBatchCountBucket(files.length),
      });
      setSelectedIds([]);
      anchorRef.current = null;
      setMenu(null);
      if (failed > 0) $tip(`${failed} 个文件没有删除`, "error");
      else $tip("远程文件已删除", "success");
    } catch {
      /* QueryClient 统一显示最终错误。 */
    }
  }

  const typeTitle = listQuery.data?.typeName || "类型";
  const projectTitle = listQuery.data?.projectTitle || "企划";
  const itemTitle = listQuery.data?.itemTitle || "项目";
  const taskTitle = listQuery.data?.taskName || "任务";
  const leafTitle = location.taskId ? taskTitle : itemTitle;
  const statusSummary =
    selectedEntries.length > 1
      ? `已选 ${formatNumber(selectedEntries.length)} 项`
      : selected?.kind === "FILE"
        ? [
            selected.taskName ?? "任务",
            selected.fieldLabel ?? "文件",
            versionText(selected.versionNo),
          ]
            .filter(Boolean)
            .join(" · ")
        : (selected?.name ?? "");
  const emptyText = location.itemId
    ? "这个项目还没有提交文件"
    : location.taskId
      ? "这个任务还没有提交文件"
      : location.projectId
        ? location.view === "task"
          ? "这个企划还没有任务"
          : "这个企划还没有项目"
        : location.typeId
          ? "这个类型还没有企划"
          : "这个组织还没有企划类型";

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <h1 className="text-xl font-semibold tracking-tight text-foreground">文件</h1>
      <section className="flex max-h-[calc(100svh-13.5rem)] min-h-96 flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/25 px-3 py-2.5">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="向上"
            disabled={!parent}
            onClick={() => parent && go(parent)}
          >
            <ArrowUp />
          </Button>
          <nav
            aria-label="当前位置"
            className="flex min-w-0 flex-1 items-center gap-1 rounded-lg border border-border/80 bg-background/80 px-2.5 py-1 text-sm"
          >
            <button
              type="button"
              className="shrink-0 rounded-md px-1.5 py-0.5 text-foreground transition-colors hover:bg-secondary motion-reduce:transition-none"
              onClick={() => go({ view: "item" })}
            >
              本组织
            </button>
            {location.typeId && (
              <>
                <span className="shrink-0 text-muted-foreground/60">/</span>
                <button
                  type="button"
                  title={typeTitle}
                  className="max-w-48 truncate rounded-md px-1.5 py-0.5 text-foreground transition-colors hover:bg-secondary motion-reduce:transition-none"
                  onClick={() => go({ view: "item", typeId: location.typeId })}
                >
                  {typeTitle}
                </button>
              </>
            )}
            {location.projectId && (
              <>
                <span className="shrink-0 text-muted-foreground/60">/</span>
                <button
                  type="button"
                  title={projectTitle}
                  className="max-w-48 truncate rounded-md px-1.5 py-0.5 text-foreground transition-colors hover:bg-secondary motion-reduce:transition-none"
                  onClick={() =>
                    go({
                      view: location.view,
                      typeId: location.typeId,
                      projectId: location.projectId,
                    })
                  }
                >
                  {projectTitle}
                </button>
              </>
            )}
            {(location.itemId || location.taskId) && (
              <>
                <span className="shrink-0 text-muted-foreground/60">/</span>
                <span
                  title={leafTitle}
                  className="max-w-48 truncate px-1.5 py-0.5 font-medium text-foreground"
                >
                  {leafTitle}
                </span>
              </>
            )}
          </nav>
          <OrgFileProjectPicker
            onSelect={({ typeId, projectId }) => go({ view: "item", typeId, projectId })}
          />
          {location.projectId && (
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="shrink-0 text-sm text-muted-foreground">视图：</span>
              <Select
                value={location.view}
                onValueChange={(value) => {
                  if (value !== "task" && value !== "item") return;
                  if (value !== location.view) {
                    go({ view: value, typeId: location.typeId, projectId: location.projectId });
                  }
                }}
              >
                <SelectTrigger aria-label="视图" className="w-24 bg-card">
                  <SelectValue>{LEAF_LABEL[location.view]}</SelectValue>
                </SelectTrigger>
                <FilterSelectContent>
                  {(Object.keys(LEAF_LABEL) as OrgFileLeafView[]).map((leaf) => (
                    <SelectItem key={leaf} value={leaf}>
                      {LEAF_LABEL[leaf]}
                    </SelectItem>
                  ))}
                </FilterSelectContent>
              </Select>
            </div>
          )}
          <span className="inline-flex shrink-0 items-center gap-1.5 px-1 text-sm text-foreground">
            <span id={multiSelectId}>多选</span>
            <Switch
              size="sm"
              checked={multiSelect}
              onCheckedChange={setMultiSelect}
              aria-labelledby={multiSelectId}
            />
          </span>
          <div className="flex shrink-0 items-center gap-0.5 rounded-full border border-border/80 bg-background/70 p-0.5">
            <Button
              type="button"
              variant={view === "icons" ? "secondary" : "ghost"}
              size="icon-sm"
              aria-label="大图标"
              aria-pressed={view === "icons"}
              onClick={() => setView("icons")}
            >
              <LayoutGrid />
            </Button>
            <Button
              type="button"
              variant={view === "details" ? "secondary" : "ghost"}
              size="icon-sm"
              aria-label="详细信息"
              aria-pressed={view === "details"}
              onClick={() => setView("details")}
            >
              <List />
            </Button>
          </div>
        </div>
        <div
          className="min-h-0 flex-1 overflow-auto outline-none select-none"
          tabIndex={0}
          role="listbox"
          aria-label="文件"
          onPointerDown={beginMarquee}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowRight") {
              event.preventDefault();
              moveSelection(1);
            } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
              event.preventDefault();
              moveSelection(-1);
            } else if (event.key === "Enter" && selected) {
              event.preventDefault();
              openEntry(selected);
            } else if (
              event.key === " " &&
              selected?.kind === "FILE" &&
              selected.availability === "available"
            ) {
              event.preventDefault();
              if (isAttachmentPreviewOpen(previewOwner.current)) {
                closeAttachmentPreview(previewOwner.current);
              } else {
                preview(selected);
              }
            } else if (event.key === "Backspace" && parent) {
              event.preventDefault();
              go(parent);
            }
          }}
        >
          {listQuery.isLoading ? (
            <CenteredLoading message="正在读取文件夹" />
          ) : listQuery.isError ? (
            <EmptyState
              title="文件列表加载失败"
              description="请稍后重试。"
              action={
                <Button type="button" variant="outline" onClick={() => void listQuery.refetch()}>
                  重试
                </Button>
              }
            />
          ) : entries.length === 0 && total === 0 ? (
            <EmptyState
              title={emptyText}
              description={
                location.itemId || location.taskId
                  ? "任务提交文件后会出现在这里。"
                  : location.projectId
                    ? location.view === "task"
                      ? "项目里有任务后会出现在这里。"
                      : "创建项目后会出现在这里。"
                    : location.typeId
                      ? "创建企划后会出现在这里。"
                      : "添加企划类型后会出现在这里。"
              }
            />
          ) : view === "icons" ? (
            <>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2.5 p-4">
                {renderedEntries.map((entry) => (
                  <IconEntry
                    key={entry.id}
                    entry={entry}
                    selected={selectedIds.includes(entry.id)}
                    onSelect={(event) => selectEntry(entry.id, event)}
                    onOpen={() => openEntry(entry)}
                    onContextMenu={(event) => openContextMenu(entry, event)}
                  />
                ))}
              </div>
              {remainingEntriesCount > 0 && (
                <div className="flex justify-center pb-4 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    onClick={() => setVisibleLimit((current) => current + INITIAL_VISIBLE_LIMIT)}
                  >
                    加载更多（剩余 {formatNumber(remainingEntriesCount)} 项）
                  </Button>
                </div>
              )}
            </>
          ) : (
            <>
              <DetailsTable
                entries={renderedEntries}
                selectedIds={selectedIds}
                onSelect={selectEntry}
                onOpen={openEntry}
                onContextMenu={openContextMenu}
              />
              {remainingEntriesCount > 0 && (
                <div className="flex justify-center py-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="rounded-full"
                    onClick={() => setVisibleLimit((current) => current + INITIAL_VISIBLE_LIMIT)}
                  >
                    加载更多（剩余 {formatNumber(remainingEntriesCount)} 项）
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
        {folderPaging && total > ORGANIZATION_FILE_PAGE_SIZE && (
          <div className="border-border border-t px-3 py-2">
            <PaginationBar
              page={page}
              pageSize={ORGANIZATION_FILE_PAGE_SIZE}
              total={total}
              onPageChange={setPage}
            />
          </div>
        )}
        <div className="flex items-center justify-between gap-4 border-t border-border bg-muted/20 px-4 py-2 text-xs text-muted-foreground">
          <div className="flex shrink-0 items-center gap-3 tabular-nums">
            <span>
              {downloading && downloadProgress
                ? `正在下载 ${formatNumber(downloadProgress.done)}/${formatNumber(downloadProgress.total)}`
                : discardMutation.isPending
                  ? "正在删除远程文件"
                  : `共 ${formatNumber(total)} 项`}
            </span>
            {downloading && downloadProgress && downloadProgress.total > 0 ? (
              <Progress
                value={Math.round((downloadProgress.done / downloadProgress.total) * 100)}
                aria-label="下载进度"
                className="w-28"
              />
            ) : null}
          </div>
          <span className="min-w-0 truncate tabular-nums" title={statusSummary || undefined}>
            {statusSummary}
          </span>
        </div>
      </section>
      {menu && (
        <FileActionMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)}>
          <MenuAction
            icon={Eye}
            label="预览"
            disabled={!canPreview}
            onClick={() => {
              if (!menuEntry || !canPreview) return;
              setMenu(null);
              preview(menuEntry);
            }}
          />
          <MenuAction
            icon={Download}
            label={
              downloadProgress ? `下载 ${downloadProgress.done}/${downloadProgress.total}` : "下载"
            }
            disabled={!canDownload}
            onClick={() => {
              setMenu(null);
              chooseDownloadView();
            }}
          />
          <MenuAction
            icon={Trash2}
            label="删除远程文件"
            disabled={!canDiscardRemote}
            onClick={() => {
              setMenu(null);
              void discardSelected();
            }}
          />
        </FileActionMenu>
      )}
      <Dialog
        open={downloadRequest !== null}
        onOpenChange={(open) => {
          if (!open) setDownloadRequest(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>选择下载视图</DialogTitle>
          </DialogHeader>
          <Select
            value={downloadView}
            onValueChange={(value) => {
              if (value === "item" || value === "task") setDownloadView(value);
            }}
          >
            <SelectTrigger aria-label="下载视图" className={cn(DOC_SELECT_TRIGGER_CLASS, "w-full")}>
              <SelectValue>{LEAF_LABEL[downloadView]}视图</SelectValue>
            </SelectTrigger>
            <FilterSelectContent>
              <SelectItem value="item">项目视图</SelectItem>
              <SelectItem value="task">任务视图</SelectItem>
            </FilterSelectContent>
          </Select>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" className="rounded-full" />}>
              取消
            </DialogClose>
            <Button className="rounded-full" onClick={() => void downloadSelected()}>
              开始下载
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <div
        ref={marqueeRef}
        hidden
        className="pointer-events-none fixed z-50 rounded-sm border border-primary/40 bg-accent-soft/70"
      />
    </div>
  );
}

function versionText(versionNo?: number | null): string {
  return versionNo == null ? "" : `版本 ${versionNo}`;
}

function IconEntry({
  entry,
  selected,
  onSelect,
  onOpen,
  onContextMenu,
}: {
  entry: OrgFileEntryVO;
  selected: boolean;
  onSelect: (event: MouseEvent) => void;
  onOpen: () => void;
  onContextMenu: (event: MouseEvent) => void;
}): ReactElement {
  const Icon = fileIcon(entry);
  const versionLabel = versionText(entry.versionNo);
  const hasFileMeta = entry.kind === "FILE" && Boolean(entry.taskName || versionLabel);
  const fileMetaTitle = [entry.taskName, versionLabel].filter(Boolean).join(" · ");
  return (
    <button
      type="button"
      role="option"
      data-entry-id={entry.id}
      aria-selected={selected}
      title={entry.name}
      className={cn(
        "group flex min-w-0 flex-col items-center gap-2 rounded-xl px-2.5 py-3 text-center transition-colors motion-reduce:transition-none",
        selected
          ? "bg-accent-soft text-accent-soft-foreground ring-1 ring-accent-soft-border ring-inset"
          : "hover:bg-muted/50",
        entry.availability === "unavailable" && "opacity-60",
      )}
      onClick={onSelect}
      onDoubleClick={onOpen}
      onContextMenu={onContextMenu}
    >
      <span
        className={cn(
          "flex size-12 items-center justify-center rounded-xl border transition-colors motion-reduce:transition-none",
          selected
            ? "border-accent-soft-border bg-card/85"
            : "border-border/70 bg-muted/45 group-hover:bg-card",
        )}
      >
        <Icon
          aria-hidden="true"
          className={cn(
            "size-6",
            selected
              ? "text-accent-soft-foreground"
              : entry.kind === "FOLDER"
                ? "text-foreground"
                : "text-muted-foreground",
          )}
        />
      </span>
      <span
        className="line-clamp-2 w-full text-xs leading-4 font-medium wrap-anywhere"
        title={entry.name}
      >
        {middleTruncateFileName(entry.name, 38)}
      </span>
      {entry.subtitle && (
        <span
          className="line-clamp-1 w-full text-[11px] text-muted-foreground"
          title={entry.subtitle}
        >
          {entry.subtitle}
        </span>
      )}
      {hasFileMeta && (
        <span
          title={fileMetaTitle}
          className="flex w-full min-w-0 items-center justify-center gap-1 text-[11px] text-muted-foreground tabular-nums"
        >
          {entry.taskName && <span className="min-w-0 truncate">{entry.taskName}</span>}
          {entry.taskName && versionLabel && <span className="shrink-0">·</span>}
          {versionLabel && <span className="shrink-0">{versionLabel}</span>}
        </span>
      )}
    </button>
  );
}

function DetailsTable({
  entries,
  selectedIds,
  onSelect,
  onOpen,
  onContextMenu,
}: {
  entries: OrgFileEntryVO[];
  selectedIds: string[];
  onSelect: (id: string, event: MouseEvent) => void;
  onOpen: (entry: OrgFileEntryVO) => void;
  onContextMenu: (entry: OrgFileEntryVO, event: MouseEvent) => void;
}): ReactElement {
  return (
    <table className="w-full min-w-[40rem] table-fixed border-separate border-spacing-0 text-sm">
      <thead className="sticky top-0 z-10 bg-muted text-left text-xs text-muted-foreground">
        <tr>
          <th className="w-[34%] border-b border-border px-4 py-2.5 font-medium">名称</th>
          <th className="w-[16%] border-b border-border px-3 py-2.5 font-medium">任务</th>
          <th className="w-[10%] border-b border-border px-3 py-2.5 font-medium">版本</th>
          <th className="w-[12%] border-b border-border px-3 py-2.5 font-medium">提交人</th>
          <th className="w-[18%] border-b border-border px-3 py-2.5 font-medium">提交时间</th>
          <th className="w-[10%] border-b border-border px-4 py-2.5 text-right font-medium">
            大小
          </th>
        </tr>
      </thead>
      <tbody>
        {entries.map((entry) => {
          const Icon = fileIcon(entry);
          const selected = selectedIds.includes(entry.id);
          const taskCellText =
            entry.kind === "FILE"
              ? [entry.subtitle, entry.taskName].filter(Boolean).join(" · ") || "—"
              : (entry.subtitle ?? "文件夹");
          const submitterCellText =
            entry.kind === "FILE" ? submitterLabel(entry.submitterName) : "—";
          return (
            <tr
              key={entry.id}
              role="option"
              data-entry-id={entry.id}
              aria-selected={selected}
              className={cn(
                "group cursor-default transition-colors motion-reduce:transition-none",
                selected ? "bg-accent-soft text-accent-soft-foreground" : "hover:bg-muted/35",
                entry.availability === "unavailable" && "opacity-60",
              )}
              onClick={(event) => onSelect(entry.id, event)}
              onDoubleClick={() => onOpen(entry)}
              onContextMenu={(event) => onContextMenu(entry, event)}
            >
              <td className="max-w-64 border-b border-border/60 px-4 py-2.5 group-last:border-b-0">
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon
                    aria-hidden="true"
                    className={cn(
                      "size-4 shrink-0",
                      selected
                        ? "text-accent-soft-foreground"
                        : entry.kind === "FOLDER"
                          ? "text-foreground"
                          : "text-muted-foreground",
                    )}
                  />
                  <span className="min-w-0 truncate font-medium" title={entry.name}>
                    {middleTruncateFileName(entry.name, 38)}
                  </span>
                </span>
              </td>
              <td
                title={taskCellText}
                className="max-w-36 truncate border-b border-border/60 px-3 py-2.5 text-muted-foreground group-last:border-b-0"
              >
                {taskCellText}
              </td>
              <td className="border-b border-border/60 px-3 py-2.5 whitespace-nowrap text-muted-foreground tabular-nums group-last:border-b-0">
                {entry.kind === "FILE" && entry.versionNo != null ? (
                  <span className="inline-flex items-center rounded-full border border-border bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-foreground tabular-nums">
                    {versionText(entry.versionNo)}
                  </span>
                ) : (
                  "—"
                )}
              </td>
              <td
                title={submitterCellText}
                className="max-w-36 truncate border-b border-border/60 px-3 py-2.5 text-muted-foreground group-last:border-b-0"
              >
                {submitterCellText}
              </td>
              <td className="border-b border-border/60 px-3 py-2.5 whitespace-nowrap text-muted-foreground tabular-nums group-last:border-b-0">
                {entry.kind === "FILE" ? formatDate(entry.submittedAt) : "—"}
              </td>
              <td className="border-b border-border/60 px-4 py-2.5 text-right whitespace-nowrap text-muted-foreground tabular-nums group-last:border-b-0">
                {entry.kind === "FILE" && entry.fileSize != null
                  ? formatBytes(entry.fileSize)
                  : "—"}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export default function OrganizationFilesPage(): ReactElement {
  return (
    <OrganizationAdminGuard>
      <OrganizationFilesContent />
    </OrganizationAdminGuard>
  );
}
