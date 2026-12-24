import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  Download,
  Eye,
  File,
  FileArchive,
  FileImage,
  FileSpreadsheet,
  FileText,
  Film,
  Folder,
  Music,
  Presentation,
  Trash2,
} from "lucide-react";

import { fileExtension, previewCategoryOf } from "@/components/AttachmentPreview/previewable";
import FilterSelectContent from "@/components/FilterSelectContent";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatBytes, formatDate, middleTruncateFileName } from "@/lib/format";
import { DOC_SELECT_TRIGGER_CLASS } from "@/lib/formStyles";
import { cn } from "@/lib/utils";
import type { OrgFileLeafView } from "@/pages/dashboard/org-admin/fileLocation";
import type { OrgFileEntryVO } from "@/types/organizationAdmin";

export type ExplorerView = "icons" | "details";
export const LEAF_LABEL: Record<OrgFileLeafView, string> = { task: "任务", item: "项目" };

export function versionText(versionNo?: number | null): string {
  return versionNo == null ? "" : `版本 ${versionNo}`;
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

export function OrgFileContextMenu({
  x,
  y,
  canPreview,
  canDownload,
  canDiscardRemote,
  downloadLabel,
  onClose,
  onPreview,
  onDownload,
  onDiscardRemote,
}: {
  x: number;
  y: number;
  canPreview: boolean;
  canDownload: boolean;
  canDiscardRemote: boolean;
  downloadLabel: string;
  onClose: () => void;
  onPreview: () => void;
  onDownload: () => void;
  onDiscardRemote: () => void;
}): ReactElement {
  return (
    <FileActionMenu x={x} y={y} onClose={onClose}>
      <MenuAction icon={Eye} label="预览" disabled={!canPreview} onClick={onPreview} />
      <MenuAction
        icon={Download}
        label={downloadLabel}
        disabled={!canDownload}
        onClick={onDownload}
      />
      <MenuAction
        icon={Trash2}
        label="删除远程文件"
        disabled={!canDiscardRemote}
        onClick={onDiscardRemote}
      />
    </FileActionMenu>
  );
}

export function DownloadViewDialog({
  open,
  downloadView,
  onClose,
  onDownloadViewChange,
  onConfirm,
}: {
  open: boolean;
  downloadView: OrgFileLeafView;
  onClose: () => void;
  onDownloadViewChange: (view: OrgFileLeafView) => void;
  onConfirm: () => void;
}): ReactElement {
  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>选择下载视图</DialogTitle>
        </DialogHeader>
        <Select
          value={downloadView}
          onValueChange={(value) => {
            if (value === "item" || value === "task") onDownloadViewChange(value);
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
          <Button className="rounded-full" onClick={onConfirm}>
            开始下载
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function IconEntry({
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

export function DetailsTable({
  entries,
  selectedIds,
  secondaryColumnLabel,
  onSelect,
  onOpen,
  onContextMenu,
}: {
  entries: OrgFileEntryVO[];
  selectedIds: string[];
  secondaryColumnLabel: string;
  onSelect: (id: string, event: MouseEvent) => void;
  onOpen: (entry: OrgFileEntryVO) => void;
  onContextMenu: (entry: OrgFileEntryVO, event: MouseEvent) => void;
}): ReactElement {
  return (
    <table className="w-full min-w-[40rem] table-fixed border-separate border-spacing-0 text-sm">
      <thead className="sticky top-0 z-10 bg-muted text-left text-xs text-muted-foreground">
        <tr>
          <th className="w-[34%] border-b border-border px-4 py-2.5 font-medium">名称</th>
          <th className="w-[16%] border-b border-border px-3 py-2.5 font-medium">
            {secondaryColumnLabel}
          </th>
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
