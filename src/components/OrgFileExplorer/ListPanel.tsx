import type {
  KeyboardEvent,
  MouseEvent,
  PointerEvent as ReactPointerEvent,
  ReactElement,
} from "react";

import CenteredLoading from "@/components/CenteredLoading";
import EmptyState from "@/components/EmptyState";
import PaginationBar from "@/components/PaginationBar";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { OrgFileLocation } from "@/pages/dashboard/org-admin/fileLocation";
import { ORGANIZATION_FILE_PAGE_SIZE } from "@/queries/organizationAdmin";
import type { OrgFileEntryVO } from "@/types/organizationAdmin";

import { DetailsTable, IconEntry, type ExplorerView } from "./ExplorerParts";

interface OrgFileListPanelProps {
  location: OrgFileLocation;
  searchActive: boolean;
  entries: OrgFileEntryVO[];
  renderedEntries: OrgFileEntryVO[];
  remainingEntriesCount: number;
  selectedIds: string[];
  total: number;
  view: ExplorerView;
  folderPaging: boolean;
  activePage: number;
  activeStale: boolean;
  activeLoading: boolean;
  activeClamping: boolean;
  isError: boolean;
  isFetching: boolean;
  emptyText: string;
  downloading: boolean;
  downloadProgress: { done: number; total: number } | null;
  discardPending: boolean;
  statusSummary: string;
  onBeginMarquee: (event: ReactPointerEvent<HTMLDivElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  onRetry: () => void;
  onClearSearch: () => void;
  onSelectEntry: (id: string, event: MouseEvent) => void;
  onOpenEntry: (entry: OrgFileEntryVO) => void;
  onContextMenu: (entry: OrgFileEntryVO, event: MouseEvent) => void;
  onLoadMore: () => void;
  onPageChange: (page: number) => void;
}

export function OrgFileListPanel({
  location,
  searchActive,
  entries,
  renderedEntries,
  remainingEntriesCount,
  selectedIds,
  total,
  view,
  folderPaging,
  activePage,
  activeStale,
  activeLoading,
  activeClamping,
  isError,
  isFetching,
  emptyText,
  downloading,
  downloadProgress,
  discardPending,
  statusSummary,
  onBeginMarquee,
  onKeyDown,
  onRetry,
  onClearSearch,
  onSelectEntry,
  onOpenEntry,
  onContextMenu,
  onLoadMore,
  onPageChange,
}: OrgFileListPanelProps): ReactElement {
  const emptyDescription =
    location.itemId || location.taskId
      ? "任务提交文件后会出现在这里。"
      : location.projectId
        ? location.view === "task"
          ? "项目里有任务后会出现在这里。"
          : "创建项目后会出现在这里。"
        : location.typeId
          ? "创建企划后会出现在这里。"
          : "添加企划类型后会出现在这里。";
  const footerText =
    downloading && downloadProgress
      ? `正在下载 ${formatNumber(downloadProgress.done)}/${formatNumber(downloadProgress.total)}`
      : discardPending
        ? "正在删除远程文件"
        : isError && !isFetching
          ? searchActive
            ? "企划搜索失败"
            : "文件列表加载失败"
          : searchActive
            ? entries.length === 0 && (activeStale || activeLoading || activeClamping)
              ? "正在搜索企划"
              : `找到 ${formatNumber(total)} 个企划`
            : entries.length === 0 && (activeLoading || activeClamping)
              ? "正在读取文件夹"
              : `共 ${formatNumber(total)} 项`;

  return (
    <>
      <div
        className={cn(
          "min-h-0 flex-1 overflow-auto transition-opacity outline-none select-none",
          entries.length > 0 && activeStale && "opacity-60",
        )}
        tabIndex={0}
        role="listbox"
        aria-label={searchActive ? "企划搜索结果" : "文件"}
        aria-busy={activeStale || activeLoading}
        onPointerDown={onBeginMarquee}
        onKeyDown={onKeyDown}
      >
        {entries.length === 0 && (activeLoading || activeStale || activeClamping) ? (
          <CenteredLoading message={searchActive ? "正在搜索企划" : "正在读取文件夹"} />
        ) : isError ? (
          <EmptyState
            title={searchActive ? "企划搜索失败" : "文件列表加载失败"}
            description="请稍后重试。"
            action={
              <Button type="button" variant="outline" onClick={onRetry}>
                重试
              </Button>
            }
          />
        ) : entries.length === 0 && total === 0 ? (
          searchActive ? (
            <EmptyState
              title="未找到相关企划"
              description="换个关键词试试，或清空搜索返回当前目录。"
              action={
                <Button type="button" variant="outline" onClick={onClearSearch}>
                  清空搜索
                </Button>
              }
            />
          ) : (
            <EmptyState title={emptyText} description={emptyDescription} />
          )
        ) : view === "icons" ? (
          <>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2.5 p-4">
              {renderedEntries.map((entry) => (
                <IconEntry
                  key={entry.id}
                  entry={entry}
                  selected={selectedIds.includes(entry.id)}
                  onSelect={(event) => onSelectEntry(entry.id, event)}
                  onOpen={() => onOpenEntry(entry)}
                  onContextMenu={(event) => onContextMenu(entry, event)}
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
                  onClick={onLoadMore}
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
              secondaryColumnLabel={searchActive ? "所属类型" : "任务"}
              onSelect={onSelectEntry}
              onOpen={onOpenEntry}
              onContextMenu={onContextMenu}
            />
            {remainingEntriesCount > 0 && (
              <div className="flex justify-center py-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={onLoadMore}
                >
                  加载更多（剩余 {formatNumber(remainingEntriesCount)} 项）
                </Button>
              </div>
            )}
          </>
        )}
      </div>
      {folderPaging &&
        !isError &&
        (entries.length > 0 || !(activeStale || activeLoading || activeClamping)) &&
        total > ORGANIZATION_FILE_PAGE_SIZE && (
          <div className="border-border border-t px-3 py-2">
            <PaginationBar
              page={activePage}
              pageSize={ORGANIZATION_FILE_PAGE_SIZE}
              total={total}
              disabled={activeStale}
              onPageChange={onPageChange}
            />
          </div>
        )}
      <div className="flex items-center justify-between gap-4 border-t border-border bg-muted/20 px-4 py-2 text-xs text-muted-foreground">
        <div className="flex shrink-0 items-center gap-3 tabular-nums">
          <span>{footerText}</span>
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
    </>
  );
}
