import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactElement } from "react";
import { ArrowDownUp, Folder, Search, X } from "lucide-react";

import FilterSelectContent from "@/components/FilterSelectContent";
import PaginationBar from "@/components/PaginationBar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  ORGANIZATION_ADMIN_PAGE_SIZE,
  organizationFileProjectsQuery,
} from "@/queries/organizationAdmin";
import type { OrgFileProjectOption } from "@/types/organizationAdmin";

const sorts = [
  { label: "最近提交", sortBy: "RECENT_SUBMISSION", orderDir: "DESC" },
  { label: "最早提交", sortBy: "RECENT_SUBMISSION", orderDir: "ASC" },
  { label: "最新创建", sortBy: "CREATED_AT", orderDir: "DESC" },
  { label: "最早创建", sortBy: "CREATED_AT", orderDir: "ASC" },
] as const;

interface PickerProps {
  onSelect: (project: OrgFileProjectOption) => void;
}

export default function OrgFileProjectPicker({ onSelect }: PickerProps): ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button type="button" variant="outline" size="sm" className="rounded-full" />}
      >
        <Search />
        查找企划
      </DialogTrigger>
      {open && (
        <ProjectDialog
          onSelect={(project) => {
            setOpen(false);
            onSelect(project);
          }}
        />
      )}
    </Dialog>
  );
}

function ProjectDialog({ onSelect }: PickerProps): ReactElement {
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [draft, setDraft] = useState("");
  const [composing, setComposing] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [sort, setSort] = useState<(typeof sorts)[number]>(sorts[0]);
  const [loadedSortBy, setLoadedSortBy] = useState<(typeof sorts)[number]["sortBy"]>(
    sorts[0].sortBy,
  );
  const [page, setPage] = useState(1);
  const [active, setActive] = useState(0);
  const text = draft.trim();
  const timeLabel = sort.sortBy === "RECENT_SUBMISSION" ? "提交时间" : "创建时间";
  const pending = composing || keyword !== text;

  useEffect(() => {
    if (composing || text === keyword) return;
    const timer = window.setTimeout(
      () => {
        setKeyword(text);
        setPage(1);
        setActive(0);
      },
      text ? 300 : 0,
    );
    return () => window.clearTimeout(timer);
  }, [composing, text, keyword]);

  const query = useApiQuery({
    ...organizationFileProjectsQuery({
      keyword,
      sortBy: sort.sortBy,
      orderDir: sort.orderDir,
      pageNum: page,
      pageSize: ORGANIZATION_ADMIN_PAGE_SIZE,
    }),
    enabled: !pending,
    keepPreviousData: true,
  });
  const stale = pending || Boolean(query.isPlaceholderData);
  const loading = query.isLoading || (query.isError && query.isFetching);
  const projects = query.isError ? [] : (query.data?.list ?? []);
  const total = query.data?.total ?? 0;
  const lastPage = query.data
    ? Math.max(1, Math.ceil(query.data.total / ORGANIZATION_ADMIN_PAGE_SIZE))
    : 1;
  const clamping = !stale && !query.isError && Boolean(query.data) && page > lastPage;
  const timeMismatch = stale && loadedSortBy !== sort.sortBy;
  const selected = stale ? -1 : Math.min(active, projects.length - 1);
  const selectedId = selected < 0 ? undefined : `${listId}-${selected}`;

  useEffect(() => {
    if (!stale && !query.isError && query.data) {
      setLoadedSortBy(sort.sortBy);
    }
  }, [stale, query.isError, query.data, sort.sortBy]);

  useEffect(() => {
    if (clamping) {
      setPage(lastPage);
      setActive(0);
    }
  }, [clamping, lastPage]);

  useEffect(() => {
    if (selectedId) document.getElementById(selectedId)?.scrollIntoView({ block: "nearest" });
  }, [selectedId, page, keyword, sort]);

  function changePage(next: number): void {
    if (stale) return;
    setActive(0);
    setPage(next);
    input.current?.focus();
  }

  function handleKey(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.nativeEvent.isComposing || stale || !projects.length) return;
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      setActive(
        Math.max(0, Math.min(projects.length - 1, selected + (event.key === "ArrowUp" ? -1 : 1))),
      );
    } else if (event.key === "Enter" && projects[selected]) {
      event.preventDefault();
      onSelect(projects[selected]);
    }
  }

  return (
    <DialogContent
      initialFocus={input}
      className="flex h-[min(38rem,calc(100dvh-2rem))] flex-col gap-3 overflow-hidden rounded-2xl sm:max-w-xl"
    >
      <DialogTitle>查找企划</DialogTitle>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex h-9 min-w-36 flex-1 items-center gap-2 rounded-full border border-border/80 bg-background/80 px-3 focus-within:border-foreground/30">
          <Search className="size-4 shrink-0 text-muted-foreground" />
          <input
            ref={input}
            role="combobox"
            aria-label="搜索企划名称"
            aria-expanded
            aria-controls={listId}
            aria-activedescendant={selectedId}
            aria-autocomplete="list"
            placeholder="搜索企划名称"
            maxLength={100}
            value={draft}
            onChange={(event) => setDraft(event.currentTarget.value)}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={(event) => {
              setDraft(event.currentTarget.value);
              setComposing(false);
            }}
            onKeyDown={handleKey}
            className="min-w-0 flex-1 bg-transparent outline-none"
          />
          {draft && (
            <button
              type="button"
              aria-label="清空搜索"
              onClick={() => {
                setDraft("");
                input.current?.focus();
              }}
              className="rounded-full text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        <Select
          value={sort.label}
          onValueChange={(label) => {
            const next = sorts.find((item) => item.label === label);
            if (next) {
              setSort(next);
              setActive(0);
              setPage(1);
              input.current?.focus();
            }
          }}
        >
          <SelectTrigger
            aria-label="企划排序"
            className="rounded-full border-0 bg-transparent shadow-none hover:bg-secondary/70"
          >
            <ArrowDownUp className="size-4" />
            <SelectValue>{sort.label}</SelectValue>
          </SelectTrigger>
          <FilterSelectContent>
            {sorts.map(({ label }) => (
              <SelectItem key={label} value={label}>
                {label}
              </SelectItem>
            ))}
          </FilterSelectContent>
        </Select>
      </div>
      <div className="flex items-center gap-3 border-b px-3 pb-2 text-xs text-muted-foreground">
        <span className="flex-1">企划名称</span>
        <span className="w-20 text-right sm:text-left">所属类型</span>
        <span className="hidden w-32 text-right sm:block">{timeLabel}</span>
      </div>
      <div
        id={listId}
        role="listbox"
        aria-label="企划列表"
        aria-busy={stale || loading}
        className={cn(
          "min-h-0 overflow-y-auto overscroll-contain transition-opacity",
          projects.length > 0 && "flex-1",
          stale && "opacity-60",
        )}
      >
        {projects.map((project, index) => (
          <button
            key={project.projectId}
            id={`${listId}-${index}`}
            type="button"
            role="option"
            tabIndex={-1}
            disabled={stale}
            aria-selected={index === selected}
            onClick={() => {
              if (!stale) onSelect(project);
            }}
            className={cn(
              "grid w-full grid-cols-[minmax(0,1fr)_5rem] items-center gap-x-3 gap-y-1 rounded-lg px-3 py-2.5 text-left enabled:hover:bg-secondary/70 disabled:cursor-default sm:grid-cols-[minmax(0,1fr)_5rem_8rem]",
              index === selected && "bg-accent-soft text-accent-soft-foreground",
            )}
          >
            <span className="flex min-w-0 items-center gap-2">
              <Folder className="size-4 shrink-0 fill-current/15 text-primary" />
              <span title={project.projectTitle} className="truncate font-medium">
                {project.projectTitle}
              </span>
            </span>
            <span
              title={project.typeName}
              className="truncate text-right text-xs text-muted-foreground sm:text-left"
            >
              {project.typeName}
            </span>
            <span
              title={timeMismatch ? undefined : (project.sortTime ?? undefined)}
              className="col-span-2 pl-6 text-xs tabular-nums text-muted-foreground sm:col-span-1 sm:pl-0 sm:text-right"
            >
              {timeMismatch ? (
                <>
                  <span className="sm:hidden">{timeLabel} </span>—
                </>
              ) : project.sortTime ? (
                <>
                  <span className="sm:hidden">{timeLabel} </span>
                  {project.sortTime.slice(0, 16)}
                </>
              ) : (
                "暂无提交"
              )}
            </span>
          </button>
        ))}
      </div>
      {!projects.length && (
        <div
          role="status"
          className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground"
        >
          {stale || loading || clamping ? (
            "加载中…"
          ) : query.isError ? (
            <>
              加载失败
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void query.refetch()}
              >
                重试
              </Button>
            </>
          ) : keyword ? (
            "未找到相关企划"
          ) : (
            "暂无企划"
          )}
        </div>
      )}
      {!query.isError && query.data && (projects.length > 0 || !(stale || loading || clamping)) && (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-2 border-t pt-2 transition-opacity",
            stale && "opacity-60",
          )}
        >
          <span className="text-xs text-muted-foreground">共 {formatNumber(total)} 个企划</span>
          <PaginationBar
            page={page}
            pageSize={ORGANIZATION_ADMIN_PAGE_SIZE}
            total={total}
            compact
            disabled={stale}
            className="min-w-56 flex-1 justify-end pt-0"
            onPageChange={changePage}
          />
        </div>
      )}
    </DialogContent>
  );
}
