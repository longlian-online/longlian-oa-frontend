import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
} from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";

import { ApiError } from "@/api/apiError";
import {
  discardOrganizationFile,
  expandOrganizationFiles,
  getOrganizationFileDownload,
} from "@/api/organizationAdmin";
import {
  closeAttachmentPreview,
  isAttachmentPreviewOpen,
  openAttachmentPreview,
  type AttachmentPreviewItem,
} from "@/components/AttachmentPreview/previewSession";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
import { $tip } from "@/components/tip";
import { useApiMutation, useApiQuery, useSessionSnapshot } from "@/hooks/queries/useApiQuery";
import { useConfirm } from "@/hooks/useConfirm";
import { formatBatchCountBucket, trackEvent } from "@/lib/analytics";
import { usePageQuery } from "@/hooks/usePageQuery";
import { formatNumber } from "@/lib/format";
import {
  ORGANIZATION_FILE_PAGE_SIZE,
  organizationFileProjectsQuery,
  organizationFilesQuery,
} from "@/queries/organizationAdmin";
import type {
  OrgFileExpansionTarget,
  OrgFileEntryVO,
  OrgFileProjectOption,
} from "@/types/organizationAdmin";

import {
  orgFileLocation,
  orgFileSearch,
  parentOrgFileLocation,
  type OrgFileLeafView,
  type OrgFileLocation,
} from "./fileLocation";
import {
  orgFileScope,
  orgFileSortOptions,
  readOrgFileSearchKeyword,
  readOrgFileSearchPage,
  readOrgFileSort,
  withOrgFileBrowseSort,
  withOrgFileSearch,
  withOrgFileSearchPage,
  withOrgFileSearchSort,
  withoutOrgFileSearch,
} from "./fileSort";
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
import {
  DownloadViewDialog,
  OrgFileContextMenu,
  versionText,
  type ExplorerView,
} from "@/components/OrgFileExplorer/ExplorerParts";
import { OrgFileListPanel } from "@/components/OrgFileExplorer/ListPanel";
import { OrgFileToolbar } from "@/components/OrgFileExplorer/Toolbar";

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

function hasActionTarget(
  entry: OrgFileEntryVO,
  location: OrgFileLocation,
  searchMode = false,
): boolean {
  if (entry.kind === "FILE") return Boolean(entry.taskInstanceId && entry.fileId && entry.fieldKey);
  return downloadTarget(entry, location, searchMode) !== null;
}

function OrganizationFilesContent(): ReactElement {
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const [params, setSearchParams] = useSearchParams();
  const location = orgFileLocation(params);
  const [page, setPage] = usePageQuery();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const keyword = readOrgFileSearchKeyword(params);
  const searchPage = readOrgFileSearchPage(params);
  const syncKey = `${orgFileSearch(location)}\u001f${keyword}`;
  const [draftState, setDraftState] = useState({ synced: syncKey, value: keyword });
  const [composing, setComposing] = useState(false);
  if (draftState.synced !== syncKey) {
    setDraftState({ synced: syncKey, value: keyword });
    if (composing) setComposing(false);
  }
  const draft = draftState.synced === syncKey ? draftState.value : keyword;
  const setDraft = (value: string): void => setDraftState({ synced: syncKey, value });
  const trimmedDraft = draft.trim();
  const searchPending = composing || trimmedDraft !== keyword;
  const searchActive = keyword.length > 0;
  const scope = orgFileScope(location, searchActive);
  const sortOptions = orgFileSortOptions(scope);
  const activeSort = readOrgFileSort(params, scope);
  const browseSort =
    activeSort.sortBy === "DEFAULT"
      ? undefined
      : { sortBy: activeSort.sortBy, orderDir: activeSort.orderDir };
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const routerStateRef = useRef(routerLocation.state);
  routerStateRef.current = routerLocation.state;

  function updateParams(next: URLSearchParams, replace = false): void {
    if (next.toString() === paramsRef.current.toString()) return;
    setSearchParams(next, {
      preventScrollReset: true,
      replace,
      state: routerStateRef.current,
    });
  }

  useEffect(() => {
    if (composing || trimmedDraft === keyword) return;
    if (!trimmedDraft) {
      updateParams(withoutOrgFileSearch(paramsRef.current));
      return;
    }
    const timer = window.setTimeout(() => {
      updateParams(withOrgFileSearch(paramsRef.current, trimmedDraft), searchActive);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [composing, trimmedDraft, keyword, searchActive]);

  const [searchReady, setSearchReady] = useState(false);
  if (!searchActive && searchReady) {
    setSearchReady(false);
  }
  const listQuery = useApiQuery({
    ...organizationFilesQuery(location, page, browseSort),
    enabled: !searchActive,
  });
  const searchQuery = useApiQuery({
    ...organizationFileProjectsQuery({
      keyword,
      sortBy: activeSort.sortBy === "CREATED_AT" ? "CREATED_AT" : "NAME",
      orderDir: activeSort.sortBy === "DEFAULT" ? "ASC" : activeSort.orderDir,
      pageNum: searchPage,
      pageSize: ORGANIZATION_FILE_PAGE_SIZE,
    }),
    enabled: searchActive && !searchPending,
    keepPreviousData: searchActive && searchReady,
  });
  useEffect(() => {
    if (
      searchActive &&
      !searchPending &&
      searchQuery.data !== undefined &&
      !searchQuery.isPlaceholderData &&
      !searchReady
    ) {
      setSearchReady(true);
    }
  }, [searchActive, searchPending, searchQuery.data, searchQuery.isPlaceholderData, searchReady]);

  const activeQuery = searchActive ? searchQuery : listQuery;
  const searchProjects = searchQuery.isError ? [] : (searchQuery.data?.list ?? []);
  const searchProjectById = new Map<string, OrgFileProjectOption>(
    searchProjects.map((project) => [project.projectId, project]),
  );
  const entries: OrgFileEntryVO[] = searchActive
    ? searchProjects.map((project) => ({
        id: project.projectId,
        kind: "FOLDER",
        name: project.projectTitle,
        subtitle: project.typeName,
      }))
    : listQuery.isError
      ? []
      : (listQuery.data?.entries ?? []);
  const total = activeQuery.isError
    ? 0
    : searchActive
      ? (searchQuery.data?.total ?? 0)
      : (listQuery.data?.total ?? 0);
  const activePage = searchActive ? searchPage : page;
  const folderPaging = searchActive || !location.itemId;
  const activeStale = searchActive
    ? searchPending || Boolean(searchQuery.isPlaceholderData)
    : Boolean(listQuery.isPlaceholderData);
  const activeLoading = activeQuery.isLoading || (activeQuery.isError && activeQuery.isFetching);
  const lastPage = activeQuery.data
    ? Math.max(1, Math.ceil(total / ORGANIZATION_FILE_PAGE_SIZE))
    : 1;
  const activeClamping =
    folderPaging &&
    !activeStale &&
    !activeQuery.isError &&
    Boolean(activeQuery.data) &&
    activePage > lastPage;
  const downloadLocation: OrgFileLocation = searchActive ? { view: "item" } : location;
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
  }, [
    location.view,
    location.typeId,
    location.projectId,
    location.itemId,
    location.taskId,
    page,
    searchActive,
    keyword,
    searchPage,
    activeSort.id,
  ]);

  useEffect(() => {
    if (!activeClamping) return;
    if (searchActive) updateParams(withOrgFileSearchPage(paramsRef.current, lastPage), true);
    else setPage(lastPage);
  }, [activeClamping, searchActive, lastPage, setPage]);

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

  function clearSearch(): void {
    setDraft("");
    setComposing(false);
    updateParams(withoutOrgFileSearch(paramsRef.current));
  }

  function go(next: OrgFileLocation): void {
    const search = orgFileSearch(next);
    void navigate(
      { pathname: "/dashboard/org-admin/files", search: search ? `?${search}` : "" },
      { state: routerStateRef.current },
    );
  }

  function changeActivePage(next: number): void {
    if (activeStale) return;
    if (searchActive) updateParams(withOrgFileSearchPage(paramsRef.current, next));
    else setPage(next);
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
    if (activeStale || marqueeGuard.current) return;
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
    if (event.button !== 0 || activeStale) return;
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
    if (activeStale) return;
    if (event.ctrlKey || event.metaKey || event.shiftKey) {
      selectEntry(entry.id, event);
      return;
    }
    setSelectedIds((current) => (current.includes(entry.id) ? current : [entry.id]));
    anchorRef.current = entry.id;
    setMenu({ x: event.clientX, y: event.clientY, entryId: entry.id });
  }

  function openEntry(entry: OrgFileEntryVO): void {
    if (activeStale) return;
    if (searchActive) {
      const matched = searchProjectById.get(entry.id);
      if (!matched) return;
      go({ view: "item", typeId: matched.typeId, projectId: matched.projectId });
      return;
    }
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
    if (activeStale) return;
    const targets = selectedEntries
      .map((entry) => downloadTarget(entry, location, searchActive))
      .filter((target) => target !== null);
    if (!getDownloadSession().directory) {
      trackEvent("org_files_batch_download", {
        status: "fail",
        view_mode: downloadLocation.view,
        count_bucket: "unknown",
        fail_reason: "no_directory",
      });
      $tip("请先在个人设置中选择存放位置", "error");
      return;
    }
    if (targets.length === 0 || getDownloadSession().running) return;
    setDownloadView(downloadLocation.view);
    setDownloadRequest({ targets, location: downloadLocation });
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
    if (activeStale || renderedEntries.length === 0) return;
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

  const hasTargets = selectedEntries.some((entry) =>
    hasActionTarget(entry, location, searchActive),
  );
  const menuEntry = menu ? (entries.find((entry) => entry.id === menu.entryId) ?? null) : null;
  const canPreview =
    !activeStale && menuEntry?.kind === "FILE" && menuEntry.availability === "available";
  const busy = downloading || discardMutation.isPending;
  const canDownload =
    !activeStale &&
    !busy &&
    selectedEntries.some((entry) => downloadTarget(entry, location, searchActive) !== null);
  const canDiscardRemote = !activeStale && !busy && hasTargets;

  async function filesForSelection(): Promise<RemoteFile[]> {
    const direct = directRemoteFiles(selectedEntries);
    const folders = selectedEntries
      .map((entry) => downloadTarget(entry, location, searchActive))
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
    if (activeStale || !canDiscardRemote || discardMutation.isPending) return;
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
        <OrgFileToolbar
          location={location}
          parent={parent}
          typeTitle={typeTitle}
          projectTitle={projectTitle}
          leafTitle={leafTitle}
          searchActive={searchActive}
          keyword={keyword}
          draft={draft}
          composing={composing}
          searchInputRef={searchInputRef}
          sortOptions={sortOptions}
          activeSort={activeSort}
          multiSelectId={multiSelectId}
          multiSelect={multiSelect}
          view={view}
          onGo={go}
          onDraftChange={(value) => {
            setDraft(value);
            if (!composing && !value.trim() && keyword) {
              updateParams(withoutOrgFileSearch(paramsRef.current));
            }
          }}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={(value) => {
            setDraft(value);
            setComposing(false);
            if (!value.trim() && keyword) {
              updateParams(withoutOrgFileSearch(paramsRef.current));
            }
          }}
          onSearchSubmit={() => {
            updateParams(
              withOrgFileSearch(paramsRef.current, draft),
              searchActive && Boolean(draft.trim()),
            );
          }}
          onClearSearch={clearSearch}
          onSortChange={(sortId) => {
            if (scope === "search") {
              updateParams(withOrgFileSearchSort(paramsRef.current, sortId));
            } else {
              updateParams(withOrgFileBrowseSort(paramsRef.current, scope, sortId));
            }
          }}
          onMultiSelectChange={setMultiSelect}
          onViewChange={setView}
        />
        <OrgFileListPanel
          location={location}
          searchActive={searchActive}
          entries={entries}
          renderedEntries={renderedEntries}
          remainingEntriesCount={remainingEntriesCount}
          selectedIds={selectedIds}
          total={total}
          view={view}
          folderPaging={folderPaging}
          activePage={activePage}
          activeStale={activeStale}
          activeLoading={activeLoading}
          activeClamping={activeClamping}
          isError={activeQuery.isError}
          isFetching={activeQuery.isFetching}
          emptyText={emptyText}
          downloading={downloading}
          downloadProgress={downloadProgress}
          discardPending={discardMutation.isPending}
          statusSummary={statusSummary}
          onBeginMarquee={beginMarquee}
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
              !activeStale &&
              selected?.kind === "FILE" &&
              selected.availability === "available"
            ) {
              event.preventDefault();
              if (isAttachmentPreviewOpen(previewOwner.current)) {
                closeAttachmentPreview(previewOwner.current);
              } else {
                preview(selected);
              }
            } else if (event.key === "Backspace") {
              if (searchActive) {
                event.preventDefault();
                clearSearch();
              } else if (parent) {
                event.preventDefault();
                go(parent);
              }
            } else if (event.key === "Escape" && searchActive) {
              event.preventDefault();
              clearSearch();
            }
          }}
          onRetry={() => void activeQuery.refetch()}
          onClearSearch={clearSearch}
          onSelectEntry={selectEntry}
          onOpenEntry={openEntry}
          onContextMenu={openContextMenu}
          onLoadMore={() => setVisibleLimit((current) => current + INITIAL_VISIBLE_LIMIT)}
          onPageChange={changeActivePage}
        />
      </section>
      {menu && (
        <OrgFileContextMenu
          x={menu.x}
          y={menu.y}
          canPreview={canPreview}
          canDownload={canDownload}
          canDiscardRemote={canDiscardRemote}
          downloadLabel={
            downloadProgress ? `下载 ${downloadProgress.done}/${downloadProgress.total}` : "下载"
          }
          onClose={() => setMenu(null)}
          onPreview={() => {
            if (!menuEntry || !canPreview) return;
            setMenu(null);
            preview(menuEntry);
          }}
          onDownload={() => {
            setMenu(null);
            chooseDownloadView();
          }}
          onDiscardRemote={() => {
            setMenu(null);
            void discardSelected();
          }}
        />
      )}
      <DownloadViewDialog
        open={downloadRequest !== null}
        downloadView={downloadView}
        onClose={() => setDownloadRequest(null)}
        onDownloadViewChange={setDownloadView}
        onConfirm={() => void downloadSelected()}
      />
      <div
        ref={marqueeRef}
        hidden
        className="pointer-events-none fixed z-50 rounded-sm border border-primary/40 bg-accent-soft/70"
      />
    </div>
  );
}

export default function OrganizationFilesPage(): ReactElement {
  return (
    <OrganizationAdminGuard>
      <OrganizationFilesContent />
    </OrganizationAdminGuard>
  );
}
