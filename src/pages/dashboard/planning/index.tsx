import { Popover } from "@base-ui/react/popover";
import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactElement,
} from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { ArrowRight, Clock, FolderOpen, Plus, Search, UserRound, X } from "lucide-react";

import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { usePageQuery } from "@/hooks/usePageQuery";
import {
  PLANNING_PAGE_SIZE as PAGE_SIZE,
  projectDetailQuery,
  projectListQuery,
} from "@/queries/planning";
import { prefetchApiQuery } from "@/lib/routeQuery";
import EmptyState from "@/components/EmptyState";
import FilterSelectContent from "@/components/FilterSelectContent";
import HorizontalScrollStrip from "@/components/HorizontalScrollStrip";
import ListPageLayout from "@/components/ListPageLayout";
import PageLoading from "@/components/PageLoading";
import PaginationBar from "@/components/PaginationBar";
import ProjectCardTags from "@/components/ProjectCardTags";
import RemoteImage from "@/components/RemoteImage";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useProjectTypes } from "@/hooks/useProjectTypes";
import { useSlidingPill } from "@/hooks/useSlidingPill";
import { firstGraphemes, formatDate } from "@/lib/format";
import { parseProjectMetadataTags } from "@/lib/projectMetadata";
import { readPlanningListView, withPlanningListFilters } from "@/lib/planningListView";
import { cn } from "@/lib/utils";

import type { ProjectInfoVO, ProjectListDTO, ProjectTypeInfoVO } from "@/types/planning";

const timeSortOptions = [
  { value: "CREATE-DESC", label: "最新创建" },
  { value: "CREATE-ASC", label: "最早创建" },
  { value: "RECENT_SUBMISSION-DESC", label: "最近提交" },
  { value: "UPDATE-DESC", label: "最近更新" },
] as const;

type ProjectTimeSort = Required<Pick<ProjectListDTO, "sortByTime" | "orderDir">>;

// 首屏前 4 张封面高优先级加载，折下卡片懒加载避免与首屏抢带宽。
const PRIORITY_COVER_COUNT = 4;
// 悬停卡片意图防抖，避免鼠标划过卡片前往侧栏时触发无效详情预取。
const DETAIL_PREFETCH_HOVER_DELAY_MS = 100;

// 单卡至少 20rem（min-h-52 × 5/3），浏览器足够宽时最多 4 列。
const PROJECT_CARD_GRID_CLASS =
  "grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,max(20rem,calc((100%_-_3rem)_/_4))),1fr))] gap-4";

function withPlanningReturnState(
  locationState: unknown,
  planningListReturnTo: string,
): Record<string, unknown> {
  if (locationState && typeof locationState === "object") {
    return { ...(locationState as Record<string, unknown>), planningListReturnTo };
  }
  return { planningListReturnTo };
}

interface PlanningFilterBarProps {
  submittedKeyword: string;
  selectedType: string;
  timeSort: ProjectTimeSort;
  projectTypes: readonly ProjectTypeInfoVO[];
  onSearchSubmit: (keyword: string) => void;
  onTimeSortChange: (timeSort: ProjectTimeSort) => void;
  onTypeChange: (selectedType: string) => void;
}

const PlanningFilterBar = memo(function PlanningFilterBar({
  submittedKeyword,
  selectedType,
  timeSort,
  projectTypes,
  onSearchSubmit,
  onTimeSortChange,
  onTypeChange,
}: PlanningFilterBarProps): ReactElement {
  const [keyword, setKeyword] = useState(submittedKeyword);
  useEffect(() => setKeyword(submittedKeyword), [submittedKeyword]);

  const typeOptions = useMemo(() => {
    const items = [{ key: "all", value: "all", label: "全部类型" }];
    for (const type of projectTypes) {
      items.push({ key: String(type.id), value: type.name, label: type.name });
    }
    if (selectedType !== "all" && !projectTypes.some((type) => type.name === selectedType)) {
      items.push({ key: `custom-${selectedType}`, value: selectedType, label: selectedType });
    }
    return items;
  }, [projectTypes, selectedType]);

  const hasClearableSearch = Boolean(keyword || submittedKeyword);

  function handleClearSearch(): void {
    setKeyword("");
    if (submittedKeyword) {
      onSearchSubmit("");
    }
  }

  const {
    containerRef: typeGroupRef,
    indicatorRef: typeIndicatorRef,
    ready: typePillReady,
  } = useSlidingPill<HTMLDivElement>(selectedType, typeOptions.length);

  return (
    <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card/80 p-2 shadow-[0_1px_2px_rgb(0_0_0/0.03)] sm:flex-row sm:items-center sm:justify-between dark:shadow-none">
      <HorizontalScrollStrip ariaLabel="企划类型筛选" className="min-w-0 flex-1">
        <div
          ref={typeGroupRef}
          role="group"
          aria-label="企划类型筛选"
          className="relative isolate flex w-max min-w-full items-center gap-1 py-0.5"
        >
          <span
            ref={typeIndicatorRef}
            aria-hidden="true"
            className={cn(
              "motion-sliding-pill pointer-events-none absolute top-0 left-0 z-0 rounded-full border border-accent-soft-border bg-accent-soft",
              typePillReady ? "opacity-100" : "opacity-0",
            )}
          />
          {typeOptions.map((option) => {
            const active = selectedType === option.value;
            return (
              <button
                key={option.key}
                type="button"
                title={option.label}
                aria-pressed={active}
                data-pill-active={active ? "true" : undefined}
                onClick={() => onTypeChange(option.value)}
                className={cn(
                  "relative z-10 h-8 max-w-44 shrink-0 cursor-pointer truncate whitespace-nowrap rounded-full border px-3 text-xs transition-colors duration-200 ease-smooth outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? typePillReady
                      ? "border-transparent font-medium text-accent-soft-foreground"
                      : "border-accent-soft-border bg-accent-soft font-medium text-accent-soft-foreground"
                    : "border-transparent bg-transparent text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </HorizontalScrollStrip>

      <div className="flex shrink-0 items-center gap-2">
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            onSearchSubmit(keyword);
          }}
          className="flex h-9 min-w-0 flex-1 items-center gap-1 rounded-full border border-border/80 bg-background/80 pl-3 pr-1 transition-colors focus-within:border-foreground/30 focus-within:bg-background hover:border-foreground/20 sm:w-64 lg:w-72 dark:bg-background/60"
        >
          <Search
            aria-hidden="true"
            className="pointer-events-none size-3.5 shrink-0 text-muted-foreground"
          />
          <Input
            aria-label="搜索企划"
            placeholder="搜索企划..."
            value={keyword}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
              setKeyword(event.target.value)
            }
            onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onSearchSubmit(keyword);
              }
            }}
            className="h-7 min-w-0 flex-1 border-0 bg-transparent px-1.5 text-sm shadow-none focus-visible:ring-0"
          />
          {hasClearableSearch && (
            <button
              type="button"
              aria-label="清空搜索"
              title="清空搜索"
              onClick={handleClearSearch}
              className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X aria-hidden="true" className="size-3.5" />
            </button>
          )}
          <button
            type="submit"
            aria-label="搜索"
            className="h-7 shrink-0 cursor-pointer rounded-full bg-transparent px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            搜索
          </button>
        </form>

        <div className="hidden h-4 w-px shrink-0 bg-border/80 sm:block" aria-hidden="true" />

        <Select
          value={`${timeSort.sortByTime}-${timeSort.orderDir}`}
          onValueChange={(value: string | null) => {
            const [sortByTime, orderDir] = value?.split("-") ?? [];
            if (
              (sortByTime === "CREATE" ||
                sortByTime === "UPDATE" ||
                sortByTime === "RECENT_SUBMISSION") &&
              (orderDir === "DESC" || orderDir === "ASC")
            ) {
              onTimeSortChange({ sortByTime, orderDir });
            }
          }}
        >
          <SelectTrigger className="h-8.5 w-32 shrink-0 rounded-full border-0 bg-transparent px-2.5 text-xs text-muted-foreground shadow-none transition-colors hover:bg-secondary/70 hover:text-foreground focus:ring-0 focus:ring-offset-0 sm:w-34 dark:bg-transparent">
            <Clock className="mr-1.5 h-3.5 w-3.5" />
            <SelectValue>
              {timeSortOptions.find(
                (option) => option.value === `${timeSort.sortByTime}-${timeSort.orderDir}`,
              )?.label ?? "时间"}
            </SelectValue>
          </SelectTrigger>
          <FilterSelectContent>
            {timeSortOptions.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </FilterSelectContent>
        </Select>
      </div>
    </div>
  );
});

export default function Planning() {
  const navigate = useNavigate();
  const location = useLocation();
  const { projectTypes } = useProjectTypes();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    pageNum,
    keyword: submittedKeyword,
    selectedType,
    timeSort,
  } = readPlanningListView(searchParams);
  const [, setPageNum] = usePageQuery();

  const listQuery = useApiQuery(
    projectListQuery(pageNum, submittedKeyword, selectedType, timeSort),
  );
  const projects = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;
  const totalPages =
    total <= PAGE_SIZE - 1 ? 1 : 1 + Math.ceil((total - (PAGE_SIZE - 1)) / PAGE_SIZE);
  const returnTo = `/dashboard/planning${location.search}`;
  const currentGridKey = `${selectedType}|${pageNum}|${submittedKeyword}|${timeSort.sortByTime}-${timeSort.orderDir}`;
  const [settledGridKey, setSettledGridKey] = useState<string>(currentGridKey);
  useEffect(() => {
    if (!listQuery.isPlaceholderData) {
      setSettledGridKey(currentGridKey);
    }
  }, [currentGridKey, listQuery.isPlaceholderData]);

  const handleSearch = useCallback(
    (nextKeyword: string): void => {
      setSearchParams(withPlanningListFilters(searchParams, { keyword: nextKeyword }), {
        preventScrollReset: true,
        state: location.state,
      });
      if (submittedKeyword === nextKeyword.trim() && pageNum === 1) void listQuery.refetch();
    },
    [listQuery, location.state, pageNum, searchParams, setSearchParams, submittedKeyword],
  );

  const handleTimeSortChange = useCallback(
    (nextTimeSort: ProjectTimeSort): void => {
      setSearchParams(withPlanningListFilters(searchParams, { timeSort: nextTimeSort }), {
        preventScrollReset: true,
        state: location.state,
      });
    },
    [location.state, searchParams, setSearchParams],
  );

  const handleTypeChange = useCallback(
    (nextType: string): void => {
      setSearchParams(withPlanningListFilters(searchParams, { selectedType: nextType }), {
        preventScrollReset: true,
        state: location.state,
      });
    },
    [location.state, searchParams, setSearchParams],
  );

  const stableTimeSort = useMemo(
    () => ({ sortByTime: timeSort.sortByTime, orderDir: timeSort.orderDir }),
    [timeSort.orderDir, timeSort.sortByTime],
  );

  const handlePagePrefetch = useCallback(
    (targetPage: number): void => {
      prefetchApiQuery(
        projectListQuery(targetPage, submittedKeyword, selectedType, stableTimeSort),
      );
    },
    [selectedType, stableTimeSort, submittedKeyword],
  );

  const hasActiveFilters = Boolean(submittedKeyword || selectedType !== "all");

  const handleResetFilters = useCallback((): void => {
    setSearchParams(withPlanningListFilters(searchParams, { keyword: "", selectedType: "all" }), {
      preventScrollReset: true,
      state: location.state,
    });
  }, [location.state, searchParams, setSearchParams]);

  return (
    <ListPageLayout className="gap-6" aria-busy={listQuery.isFetching || undefined}>
      <PlanningFilterBar
        submittedKeyword={submittedKeyword}
        selectedType={selectedType}
        timeSort={stableTimeSort}
        projectTypes={projectTypes}
        onSearchSubmit={handleSearch}
        onTimeSortChange={handleTimeSortChange}
        onTypeChange={handleTypeChange}
      />

      {listQuery.isError && !listQuery.data ? (
        <div role="alert" className="my-auto flex flex-col items-center gap-3 text-sm">
          {listQuery.error.message}
          <Button className="rounded-full" onClick={() => void listQuery.refetch()}>
            重试
          </Button>
        </div>
      ) : loading ? (
        <PageLoading message="正在加载企划..." className="flex-1" />
      ) : (
        <>
          {projects.length === 0 ? (
            hasActiveFilters ? (
              <EmptyState
                icon={<Search className="h-5 w-5 text-muted-foreground" />}
                title="没有匹配的企划"
                description="可以调整关键词或切换企划类型后再试。"
                action={
                  <Button variant="outline" className="rounded-full" onClick={handleResetFilters}>
                    重置筛选
                  </Button>
                }
                className="my-auto"
              />
            ) : (
              <div className="@container">
                <div className="grid min-w-0 gap-4 @min-[41rem]:grid-cols-[20rem_minmax(0,1fr)]">
                  <CreateProjectCard
                    returnTo={`${location.pathname}${location.search}`}
                    locationState={location.state}
                  />
                  <EmptyState
                    icon={<FolderOpen className="h-5 w-5 text-muted-foreground" />}
                    title="还没有企划"
                    description="创建第一个企划后，团队成员就可以围绕项目推进任务流。"
                    action={
                      <Button
                        className="rounded-full"
                        onClick={() =>
                          navigate("/dashboard/planning/create", {
                            state: withPlanningReturnState(
                              location.state,
                              `${location.pathname}${location.search}`,
                            ),
                          })
                        }
                      >
                        <Plus className="h-4 w-4" />
                        创建企划
                      </Button>
                    }
                    className="h-full"
                  />
                </div>
              </div>
            )
          ) : (
            <div
              key={settledGridKey}
              className={cn(
                PROJECT_CARD_GRID_CLASS,
                "motion-stagger-grid transition-opacity duration-150",
                listQuery.isPlaceholderData && "opacity-70",
              )}
            >
              {pageNum === 1 && (
                <CreateProjectCard
                  returnTo={`${location.pathname}${location.search}`}
                  locationState={location.state}
                />
              )}
              {projects.map((project, index) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  priority={index < PRIORITY_COVER_COUNT}
                  returnTo={returnTo}
                  locationState={location.state}
                />
              ))}
            </div>
          )}

          <PaginationBar
            variant="page"
            unit="个企划"
            page={pageNum}
            pageSize={PAGE_SIZE}
            total={total}
            totalPages={totalPages}
            disabled={loading}
            onPageChange={setPageNum}
            onPagePrefetch={handlePagePrefetch}
          />
        </>
      )}
    </ListPageLayout>
  );
}

interface CreateProjectCardProps {
  returnTo: string;
  locationState: unknown;
}

const CreateProjectCard = memo(function CreateProjectCard({
  returnTo,
  locationState,
}: CreateProjectCardProps): ReactElement {
  const createState = useMemo(
    () => withPlanningReturnState(locationState, returnTo),
    [locationState, returnTo],
  );

  return (
    <Link
      to="/dashboard/planning/create"
      state={createState}
      className="motion-card-lift group flex aspect-[5/3] min-h-52 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-card/60 p-4 hover:border-foreground/25 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex size-11 items-center justify-center rounded-full bg-secondary/80 text-muted-foreground transition-[color,background-color,transform] duration-300 ease-spring-pop group-hover:bg-accent-soft group-hover:text-accent-soft-foreground motion-safe:group-hover:scale-110">
        <Plus className="size-5" />
      </div>
      <div className="text-center">
        <p className="text-sm font-medium text-muted-foreground transition-colors duration-200 ease-smooth group-hover:text-foreground">
          创建新企划
        </p>
      </div>
    </Link>
  );
});

interface ProjectCardProps {
  project: ProjectInfoVO;
  priority: boolean;
  returnTo: string;
  locationState: unknown;
}

const ProjectCard = memo(function ProjectCard({
  project,
  priority,
  returnTo,
  locationState,
}: ProjectCardProps): ReactElement {
  const [ownerOpen, setOwnerOpen] = useState(false);
  const ownerTriggerId = useId();
  const metadataTags = useMemo(
    () => parseProjectMetadataTags(project.metadata),
    [project.metadata],
  );
  const detailTo = `/dashboard/planning/${project.id}?view=about`;
  const detailState = useMemo(
    () => withPlanningReturnState(locationState, returnTo),
    [locationState, returnTo],
  );
  const ownerNickname = project.creatorNickname?.trim() || "未设置昵称";
  const ownerInitial = project.creatorNickname?.trim()
    ? firstGraphemes(project.creatorNickname, 1, "?")
    : "";
  const coverInitials = firstGraphemes(project.title, 2, "?");
  const prefetchTimerRef = useRef<number | null>(null);

  const cancelPrefetchDetail = useCallback((): void => {
    if (prefetchTimerRef.current !== null) {
      window.clearTimeout(prefetchTimerRef.current);
      prefetchTimerRef.current = null;
    }
  }, []);

  const prefetchDetailNow = useCallback((): void => {
    cancelPrefetchDetail();
    prefetchApiQuery(projectDetailQuery(String(project.id)));
  }, [cancelPrefetchDetail, project.id]);

  const schedulePrefetchDetail = useCallback((): void => {
    cancelPrefetchDetail();
    prefetchTimerRef.current = window.setTimeout(() => {
      prefetchTimerRef.current = null;
      prefetchApiQuery(projectDetailQuery(String(project.id)));
    }, DETAIL_PREFETCH_HOVER_DELAY_MS);
  }, [cancelPrefetchDetail, project.id]);

  useEffect(() => cancelPrefetchDetail, [cancelPrefetchDetail]);

  return (
    <article
      aria-label={project.title}
      className="motion-card-lift group/card contain-[layout_style] flex aspect-[5/3] min-h-52 overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] hover:border-foreground/22 hover:bg-surface-elevated/45 hover:shadow-[0_8px_24px_-8px_rgb(0_0_0/0.08)] dark:shadow-none dark:hover:border-foreground/24 dark:hover:bg-surface-elevated/60"
    >
      <Link
        to={detailTo}
        state={detailState}
        onMouseEnter={schedulePrefetchDetail}
        onMouseLeave={cancelPrefetchDetail}
        onFocus={prefetchDetailNow}
        aria-label={`查看企划：${project.title}（封面）`}
        className="relative h-full w-[40%] shrink-0 overflow-hidden border-r border-border/70 bg-muted outline-none after:pointer-events-none after:absolute after:inset-0 after:ring-1 after:ring-inset after:ring-foreground/10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        {project.coverUrl ? (
          <RemoteImage
            src={project.coverUrl}
            alt={project.title}
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "low"}
            className="size-full"
            imgClassName="transition-[transform,filter] duration-300 ease-smooth dark:brightness-[0.92] dark:group-hover/card:brightness-100 motion-safe:group-hover/card:scale-[1.045]"
            fallback={
              <div className="flex size-full items-center justify-center bg-gradient-to-br from-muted via-muted/80 to-secondary text-2xl font-semibold tracking-tight text-muted-foreground/75">
                {coverInitials}
              </div>
            }
          />
        ) : (
          <div className="flex size-full items-center justify-center bg-gradient-to-br from-muted via-muted/80 to-secondary text-2xl font-semibold tracking-tight text-muted-foreground/75">
            {coverInitials}
          </div>
        )}
      </Link>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col p-3 sm:p-4">
        <div className="flex shrink-0 items-start justify-between gap-2">
          <h3
            title={project.title}
            className="min-w-0 flex-1 truncate text-base font-semibold leading-6 tracking-[-0.01em] text-foreground"
          >
            {project.title}
          </h3>
          <Badge
            variant="outline"
            title={project.projectType}
            className="h-5.5 max-w-[45%] min-w-0 shrink-0 rounded-full border-border/80 bg-secondary/60 px-2 text-[11px] font-normal text-muted-foreground"
          >
            <span className="min-w-0 truncate">{project.projectType}</span>
          </Badge>
        </div>

        <p
          title={project.description || undefined}
          className="mt-2 line-clamp-2 min-h-10 shrink-0 text-sm leading-5 text-muted-foreground"
        >
          {project.description || "暂无简介"}
        </p>

        <ProjectCardTags tags={metadataTags} />

        <div className="mt-auto flex shrink-0 items-center gap-2 border-t border-border/60 pt-2.5">
          <Popover.Root
            open={ownerOpen}
            onOpenChange={setOwnerOpen}
            triggerId={ownerOpen ? ownerTriggerId : null}
          >
            <Popover.Trigger
              id={ownerTriggerId}
              onFocus={(event) => {
                if (event.currentTarget.matches(":focus-visible")) setOwnerOpen(true);
              }}
              openOnHover
              delay={150}
              closeDelay={200}
              aria-label={`负责人信息：${ownerNickname}`}
              className="group/owner relative size-7 shrink-0 cursor-default rounded-full outline-none data-popup-open:z-60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <Avatar className="size-7 ring-1 ring-border/70 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-data-popup-open/owner:ring-3 group-data-popup-open/owner:ring-popover motion-safe:group-hover/owner:scale-125 motion-safe:group-focus-visible/owner:scale-125 motion-safe:group-data-popup-open/owner:scale-125 motion-reduce:transition-none">
                <AvatarImage
                  src={project.creatorAvatarUrl}
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
                <AvatarFallback className="bg-secondary text-[11px] font-medium text-secondary-foreground">
                  {ownerInitial || <UserRound className="size-3.5" />}
                </AvatarFallback>
              </Avatar>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner
                side="bottom"
                align="start"
                sideOffset={-18}
                alignOffset={18}
                collisionPadding={16}
                collisionAvoidance={{ side: "flip", align: "flip", fallbackAxisSide: "none" }}
                className="z-50"
              >
                <Popover.Popup
                  initialFocus={false}
                  className="group/owner-panel w-60 max-w-[calc(100vw-2rem)] origin-top-left rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-lg outline-none transition-[opacity,scale] duration-280 ease-lively data-[align=end]:origin-top-right data-[side=top]:origin-bottom-left data-[side=top]:data-[align=end]:origin-bottom-right data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:duration-140 data-ending-style:ease-exit motion-safe:data-starting-style:scale-90 motion-safe:data-ending-style:scale-90 motion-reduce:transition-none"
                >
                  <div className="space-y-2.5 transition-opacity delay-50 duration-150 group-data-starting-style/owner-panel:opacity-0 group-data-ending-style/owner-panel:opacity-0 group-data-ending-style/owner-panel:delay-0 group-data-ending-style/owner-panel:duration-100 motion-reduce:transition-none">
                    <div>
                      <p className="text-xs text-muted-foreground">昵称</p>
                      <Popover.Title className="mt-0.5 break-all text-sm font-medium">
                        {ownerNickname}
                      </Popover.Title>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">最近提交</p>
                      <Popover.Description className="mt-0.5 text-xs leading-5 tabular-nums text-muted-foreground">
                        {project.creatorLastSubmittedAt
                          ? formatDate(project.creatorLastSubmittedAt)
                          : "暂无提交记录"}
                      </Popover.Description>
                    </div>
                  </div>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <span title={ownerNickname} className="min-w-0 truncate text-xs text-muted-foreground">
            {ownerNickname}
          </span>
          <Link
            to={detailTo}
            state={detailState}
            onMouseEnter={schedulePrefetchDetail}
            onMouseLeave={cancelPrefetchDetail}
            onFocus={prefetchDetailNow}
            aria-label={`查看企划：${project.title}`}
            className="group/cta ml-auto inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-medium text-muted-foreground outline-none transition-colors duration-150 group-hover/card:text-foreground hover:bg-accent-soft hover:text-accent-soft-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            查看企划
            <ArrowRight
              aria-hidden="true"
              className="size-3.5 motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-hover/cta:translate-x-0.5"
            />
          </Link>
        </div>
      </div>
    </article>
  );
});
