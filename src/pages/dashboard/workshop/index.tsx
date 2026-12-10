import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { AlertCircle, ArrowDownUp, ChevronRight, History, Search, Workflow, X } from "lucide-react";

import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { WORKSHOP_PAGE_SIZE as PAGE_SIZE, workshopListQuery } from "@/queries/workshop";
import EmptyState from "@/components/EmptyState";
import FilterSelectContent from "@/components/FilterSelectContent";
import HorizontalScrollStrip from "@/components/HorizontalScrollStrip";
import PageLoading from "@/components/PageLoading";
import PaginationBar from "@/components/PaginationBar";
import { WorkshopProjectCard } from "@/components/Workshop";
import { MyTaskColumn } from "@/components/Workshop/MyTaskColumn";
import { Button } from "@/components/ui/button";
import { Select, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useProjectTypes } from "@/hooks/useProjectTypes";
import { useWorkshopPosition } from "@/hooks/useWorkshopPosition";
import { readWorkshopView } from "@/lib/workshopNavigation";
import type { MyTaskSortDirection } from "@/types/myTask";
import type { WorkshopProjectInfoVO, WorkshopSortBy } from "@/types/workshop";

const TASK_SORT_LABELS: Record<MyTaskSortDirection, string> = {
  ASC: "最早接取",
  DESC: "最近接取",
};
const SORT_LABELS: Record<WorkshopSortBy, string> = {
  RECENT_SUBMISSION: "最近提交",
  CREATED_DESC: "最新创建",
  CREATED_ASC: "最早创建",
};

export default function WorkshopPage() {
  const navigate = useNavigate();
  const { projectTypes } = useProjectTypes();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { keyword, selectedType, isMyCreated, taskSort, sortBy, page, submitPage, waitingPage } =
    readWorkshopView(searchParams);
  const [searchText, setSearchText] = useState(keyword);
  const rootRef = useWorkshopPosition();

  function updateView(values: Record<string, string | number | null>): void {
    const next = new URLSearchParams(searchParams);
    const defaults: Record<string, string | number> = {
      type: "all",
      sort: "RECENT_SUBMISSION",
      taskSort: "ASC",
      mine: "0",
      page: 1,
      submitPage: 1,
      waitingPage: 1,
    };
    for (const [key, value] of Object.entries(values)) {
      if (value === null || value === "" || value === defaults[key]) next.delete(key);
      else next.set(key, String(value));
    }
    if (next.toString() === searchParams.toString()) return;
    setSearchParams(next, { preventScrollReset: true, state: location.state });
  }

  useEffect(() => setSearchText(keyword), [keyword]);

  const listQuery = useApiQuery(
    workshopListQuery(page, keyword, selectedType, isMyCreated, sortBy),
  );
  const projects = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;
  const hasFilters = Boolean(keyword || selectedType !== "all" || isMyCreated);

  function handleSearch(): void {
    updateView({ keyword: searchText.trim(), page: 1 });
  }

  function handleClearSearch(): void {
    setSearchText("");
    if (keyword) {
      updateView({ keyword: null, page: 1 });
    }
  }

  function handleResetFilters(): void {
    setSearchText("");
    updateView({ keyword: null, type: null, mine: null, page: 1 });
  }

  function handleOpenProject(project: WorkshopProjectInfoVO): void {
    void navigate(`/dashboard/planning/${project.id}`, {
      state: { workshopReturnTo: `${location.pathname}${location.search}` },
    });
  }

  return (
    <div ref={rootRef} className="flex min-h-0 min-w-0 flex-1 flex-col gap-6 overflow-x-hidden">
      <div className="flex min-w-0 items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">工坊</h1>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="group h-8 shrink-0 rounded-full px-3 text-sm font-normal text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
            onClick={() =>
              void navigate("/dashboard/workshop/blockers", {
                state: { workshopReturnTo: `${location.pathname}${location.search}` },
              })
            }
          >
            <AlertCircle
              className="size-3.5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-spring-pop motion-safe:group-hover:scale-110"
              aria-hidden="true"
            />
            阻塞追踪
            <ChevronRight
              className="size-3.5 opacity-60 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-spring-pop motion-safe:group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="group h-8 shrink-0 rounded-full px-3 text-sm font-normal text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
            onClick={() =>
              void navigate("/dashboard/workshop/submissions", {
                state: { workshopReturnTo: `${location.pathname}${location.search}` },
              })
            }
          >
            <History
              className="size-3.5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-spring-pop motion-safe:group-hover:-rotate-12"
              aria-hidden="true"
            />
            历史任务
            <ChevronRight
              className="size-3.5 opacity-60 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-spring-pop motion-safe:group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </Button>
        </div>
      </div>

      <section className="flex min-w-0 flex-col gap-3">
        <div className="flex min-w-0 items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground">待办</h2>
          <Select
            value={taskSort}
            onValueChange={(value: string | null) => {
              if (value !== "ASC" && value !== "DESC") return;
              updateView({ taskSort: value, submitPage: 1, waitingPage: 1 });
            }}
          >
            <SelectTrigger
              aria-label="待办排序"
              className="h-9 w-36 shrink-0 rounded-full border-0 bg-transparent px-3 text-sm text-muted-foreground shadow-none transition-colors hover:bg-secondary/70 hover:text-foreground focus:ring-0 focus:ring-offset-0 dark:bg-transparent"
            >
              <ArrowDownUp className="mr-1.5 h-3.5 w-3.5" />
              <SelectValue>{TASK_SORT_LABELS[taskSort]}</SelectValue>
            </SelectTrigger>
            <FilterSelectContent>
              {Object.entries(TASK_SORT_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </FilterSelectContent>
          </Select>
        </div>
        <div className="grid min-w-0 grid-cols-1 items-start gap-4 @min-[44rem]:grid-cols-2">
          <MyTaskColumn
            bucket="SUBMITTABLE"
            title="可提交"
            dotClassName="bg-status-success"
            sortDirection={taskSort}
            page={submitPage}
            onPageChange={(next) => updateView({ submitPage: next })}
          />
          <MyTaskColumn
            bucket="WAITING"
            title="等待中"
            dotClassName="bg-status-warning"
            sortDirection={taskSort}
            page={waitingPage}
            onPageChange={(next) => updateView({ waitingPage: next })}
          />
        </div>
      </section>

      <section className="flex min-w-0 flex-1 flex-col gap-3.5">
        <h2 className="text-base font-semibold text-foreground">企划</h2>
        <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card/80 p-2 shadow-[0_1px_2px_rgb(0_0_0/0.03)] sm:flex-row sm:items-center sm:justify-between dark:shadow-none">
          <HorizontalScrollStrip
            className="min-w-0 flex-1"
            contentClassName="py-0.5"
            fadeFromClassName="from-card"
          >
            <div role="group" aria-label="企划类型筛选" className="flex w-max items-center gap-1">
              <button
                type="button"
                className={
                  selectedType === "all"
                    ? "h-8 shrink-0 cursor-pointer whitespace-nowrap rounded-full border border-accent-soft-border bg-accent-soft px-3 text-xs font-medium text-accent-soft-foreground transition-colors"
                    : "h-8 shrink-0 cursor-pointer whitespace-nowrap rounded-full border border-transparent bg-transparent px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground"
                }
                aria-pressed={selectedType === "all"}
                onClick={() => {
                  updateView({ type: null, page: 1 });
                }}
              >
                所有类型
              </button>
              {projectTypes.map((type) => (
                <button
                  key={type.id}
                  type="button"
                  title={type.name}
                  className={
                    selectedType === type.name
                      ? "h-8 max-w-44 shrink-0 cursor-pointer truncate rounded-full border border-accent-soft-border bg-accent-soft px-3 text-xs font-medium text-accent-soft-foreground transition-colors"
                      : "h-8 max-w-44 shrink-0 cursor-pointer truncate rounded-full border border-transparent bg-transparent px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground"
                  }
                  aria-pressed={selectedType === type.name}
                  onClick={() => {
                    updateView({ type: type.name, page: 1 });
                  }}
                >
                  {type.name}
                </button>
              ))}
            </div>
          </HorizontalScrollStrip>

          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
            <button
              type="button"
              className={
                isMyCreated
                  ? "h-8 shrink-0 cursor-pointer whitespace-nowrap rounded-full border border-accent-soft-border bg-accent-soft px-3 text-xs font-medium text-accent-soft-foreground transition-colors"
                  : "h-8 shrink-0 cursor-pointer whitespace-nowrap rounded-full border border-transparent bg-transparent px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground"
              }
              aria-pressed={isMyCreated}
              onClick={() => {
                updateView({ mine: isMyCreated ? null : "1", page: 1 });
              }}
            >
              我负责的
            </button>
            <div className="hidden h-4 w-px shrink-0 bg-border/80 sm:block" aria-hidden="true" />
            <form
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                handleSearch();
              }}
              className="flex h-9 min-w-0 flex-1 items-center gap-1 rounded-full border border-border/80 bg-background/80 pl-3 pr-1 transition-colors focus-within:border-foreground/30 focus-within:bg-background hover:border-foreground/20 sm:w-56 sm:flex-none lg:w-64 dark:bg-background/60"
            >
              <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
              <input
                type="text"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="搜索企划"
                aria-label="搜索企划"
                className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-placeholder"
              />
              {(searchText || keyword) && (
                <button
                  type="button"
                  aria-label="清空搜索"
                  className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={handleClearSearch}
                >
                  <X className="size-3.5" />
                </button>
              )}
              <button
                type="submit"
                className="h-7 shrink-0 cursor-pointer rounded-full bg-transparent px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                搜索
              </button>
            </form>
            <div className="hidden h-4 w-px shrink-0 bg-border/80 sm:block" aria-hidden="true" />
            <Select
              value={sortBy}
              onValueChange={(value: string | null) => {
                if (
                  value !== "RECENT_SUBMISSION" &&
                  value !== "CREATED_DESC" &&
                  value !== "CREATED_ASC"
                )
                  return;
                updateView({ sort: value, page: 1 });
              }}
            >
              <SelectTrigger
                aria-label="企划排序"
                className="h-8.5 w-30 shrink-0 rounded-full border-0 bg-transparent px-2.5 text-xs text-muted-foreground shadow-none transition-colors hover:bg-secondary/70 hover:text-foreground focus:ring-0 focus:ring-offset-0 sm:w-32 dark:bg-transparent"
              >
                <ArrowDownUp className="mr-1.5 h-3.5 w-3.5" />
                <SelectValue>{SORT_LABELS[sortBy]}</SelectValue>
              </SelectTrigger>
              <FilterSelectContent>
                {Object.entries(SORT_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </FilterSelectContent>
            </Select>
          </div>
        </div>

        {loading ? (
          <PageLoading message="正在加载工坊企划..." />
        ) : projects.length === 0 ? (
          <EmptyState
            icon={<Workflow className="h-5 w-5 text-muted-foreground" />}
            title={hasFilters ? "没有符合筛选的企划" : "还没有加入的企划"}
            description={
              hasFilters
                ? "换个类型或关键词，或关掉「我负责的」。"
                : "在企划详情里加入后，这里会列出可以浏览的企划。"
            }
            action={
              hasFilters ? (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button variant="outline" className="rounded-full" onClick={handleResetFilters}>
                    重置筛选
                  </Button>
                  <Button
                    className="rounded-full"
                    onClick={() => void navigate("/dashboard/planning")}
                  >
                    去企划列表
                  </Button>
                </div>
              ) : (
                <Button
                  className="rounded-full"
                  onClick={() => void navigate("/dashboard/planning")}
                >
                  去企划列表
                </Button>
              )
            }
          />
        ) : (
          <>
            <div className="motion-stagger-grid grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-4">
              {projects.map((project) => (
                <WorkshopProjectCard
                  key={project.id}
                  project={project}
                  onOpenProject={handleOpenProject}
                />
              ))}
            </div>

            <PaginationBar
              variant="page"
              unit="个企划"
              page={page}
              pageSize={PAGE_SIZE}
              total={total}
              disabled={loading}
              onPageChange={(next) => updateView({ page: next })}
            />
          </>
        )}
      </section>
    </div>
  );
}
