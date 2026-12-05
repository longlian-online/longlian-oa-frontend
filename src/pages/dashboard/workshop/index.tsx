import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { ArrowDownUp, ChevronRight, History, Search, Workflow } from "lucide-react";

import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { WORKSHOP_PAGE_SIZE as PAGE_SIZE, workshopListQuery } from "@/queries/workshop";
import EmptyState from "@/components/EmptyState";
import FilterSelectContent from "@/components/FilterSelectContent";
import PageLoading from "@/components/PageLoading";
import PaginationBar from "@/components/PaginationBar";
import { WorkshopProjectCard } from "@/components/Workshop";
import { MyTaskColumn } from "@/components/Workshop/MyTaskColumn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

  function handleSearch(): void {
    updateView({ keyword: searchText.trim(), page: 1 });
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
        <div className="grid min-w-0 grid-cols-1 items-start gap-4 md:grid-cols-2">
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
        <div className="flex min-w-0 items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground">企划</h2>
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
              className="h-9 w-36 shrink-0 rounded-full border-0 bg-transparent px-3 text-sm text-muted-foreground shadow-none transition-colors hover:bg-secondary/70 hover:text-foreground focus:ring-0 focus:ring-offset-0 dark:bg-transparent"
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
        <div className="flex min-w-0 flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="min-w-0 flex-1">
              <div
                role="group"
                aria-label="企划类型筛选"
                className="flex min-w-0 items-center gap-1.5 overflow-x-auto py-1"
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className={
                    selectedType === "all"
                      ? "h-8 shrink-0 rounded-full bg-accent-soft px-3.5 font-medium whitespace-nowrap text-accent-soft-foreground hover:bg-accent-soft"
                      : "h-8 shrink-0 rounded-full px-3.5 whitespace-nowrap text-muted-foreground hover:text-foreground"
                  }
                  aria-pressed={selectedType === "all"}
                  onClick={() => {
                    updateView({ type: null, page: 1 });
                  }}
                >
                  所有类型
                </Button>
                {projectTypes.map((type) => (
                  <Button
                    key={type.id}
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={
                      selectedType === type.name
                        ? "h-8 shrink-0 rounded-full bg-accent-soft px-3.5 font-medium whitespace-nowrap text-accent-soft-foreground hover:bg-accent-soft"
                        : "h-8 shrink-0 rounded-full px-3.5 whitespace-nowrap text-muted-foreground hover:text-foreground"
                    }
                    aria-pressed={selectedType === type.name}
                    onClick={() => {
                      updateView({ type: type.name, page: 1 });
                    }}
                  >
                    {type.name}
                  </Button>
                ))}
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className={
                isMyCreated
                  ? "h-8 shrink-0 rounded-full bg-accent-soft px-3.5 font-medium whitespace-nowrap text-accent-soft-foreground hover:bg-accent-soft"
                  : "h-8 shrink-0 rounded-full px-3.5 whitespace-nowrap text-muted-foreground hover:text-foreground"
              }
              aria-pressed={isMyCreated}
              onClick={() => {
                updateView({ mine: isMyCreated ? null : "1", page: 1 });
              }}
            >
              我负责的
            </Button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="relative min-w-0 flex-1 sm:w-52 sm:flex-none lg:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") handleSearch();
                }}
                placeholder="搜索企划"
                aria-label="搜索企划"
                className="h-9 rounded-full border-border/75 bg-card/70 pl-9 pr-3.5 text-sm transition-colors hover:border-border focus-visible:bg-card dark:bg-card/60"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 shrink-0 rounded-full border-border/80 px-4"
              onClick={handleSearch}
            >
              搜索
            </Button>
          </div>
        </div>

        {loading ? (
          <PageLoading message="正在加载工坊企划..." />
        ) : projects.length === 0 ? (
          <EmptyState
            icon={<Workflow className="h-5 w-5 text-muted-foreground" />}
            title={
              keyword || selectedType !== "all" || isMyCreated
                ? "没有符合筛选的企划"
                : "还没有加入的企划"
            }
            description={
              keyword || selectedType !== "all" || isMyCreated
                ? "换个类型或关键词，或关掉「我负责的」。"
                : "在企划详情里加入后，这里会列出可以浏览的企划。"
            }
            action={
              <Button onClick={() => void navigate("/dashboard/planning")}>去企划列表</Button>
            }
          />
        ) : (
          <>
            <div className="motion-stagger-grid grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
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
