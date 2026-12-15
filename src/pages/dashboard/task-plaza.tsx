import { Popover } from "@base-ui/react/popover";
import { PreviewCard } from "@base-ui/react/preview-card";
import { useMutationState } from "@tanstack/react-query";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ComponentType,
  type ReactElement,
} from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { ArrowUpDown, ChevronLeft, ChevronRight, Info, Filter, Sparkles } from "lucide-react";

import { scopedKey } from "@/lib/queryKeys";
import { trackEvent } from "@/lib/analytics";
import { readPage, withPage } from "@/lib/pageQuery";
import {
  plazaListDefaults,
  plazaListChoices,
  plazaPageKeys,
  plazaTaskPageKey,
} from "@/lib/plazaListQueryState";
import { firstGraphemes, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { projectThumbnailSrc } from "@/lib/projectThumbnail";
import { formatSlotLabel } from "@/lib/slotLabel";
import WorkflowTaskIcon from "@/components/WorkflowTaskIcon";
import { usePageQuery } from "@/hooks/usePageQuery";
import { useSlidingPill } from "@/hooks/useSlidingPill";
import { useListQueryState, useListSearchDraft } from "@/hooks/useListQueryState";
import { useApiQuery, useApiMutation, useSessionSnapshot } from "@/hooks/queries/useApiQuery";
import { claimTask } from "@/api/workflowInstance";
import {
  PLAZA_PAGE_SIZE as PAGE_SIZE,
  plazaListQuery,
  plazaTaskTypesQuery,
} from "@/queries/planning";
import EmptyState from "@/components/EmptyState";
import FilterSelectContent from "@/components/FilterSelectContent";
import FilterToolbar from "@/components/FilterToolbar";
import ListPageLayout from "@/components/ListPageLayout";
import PageLoading from "@/components/PageLoading";
import PaginationBar from "@/components/PaginationBar";
import RemoteImage from "@/components/RemoteImage";
import { $tip } from "@/components/tip";
import StableButtonLabel from "@/components/StableButtonLabel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useProjectTypes } from "@/hooks/useProjectTypes";

import type { PlazaProjectGroup, PlazaSortBy, PlazaTask } from "@/types/plaza";

const TASK_PAGE_SIZE = 6;
const typeFilterTriggerBaseClassName =
  "h-8.5 w-max max-w-[min(24rem,100%)] min-w-0 shrink-0 rounded-full px-3 text-xs shadow-none transition-colors focus:ring-0 focus:ring-offset-0 [&_[data-slot=select-value]]:line-clamp-none [&_[data-slot=select-value]]:block [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]]:truncate";

function typeFilterTriggerClassName(active: boolean): string {
  return cn(
    typeFilterTriggerBaseClassName,
    "font-medium",
    active
      ? "border border-accent-soft-border bg-accent-soft text-accent-soft-foreground dark:bg-accent-soft dark:hover:bg-accent-soft"
      : "border border-transparent bg-transparent text-muted-foreground hover:bg-secondary/70 hover:text-foreground dark:bg-transparent dark:hover:bg-secondary/70",
  );
}

const sortOptions = [
  { value: "WAIT", label: "等待最久" },
  { value: "LATEST", label: "最新发布" },
  { value: "MOST", label: "缺员最多" },
] as const;

const DAY_MS = 86_400_000;
const SearchFilterToolbar = FilterToolbar as ComponentType<
  ComponentProps<typeof FilterToolbar> & { onSearchClear?: () => void }
>;

interface StageScopeHelpProps {
  label: string;
  children: string;
}

function StageScopeHelp({ label, children }: StageScopeHelpProps): ReactElement {
  const [open, setOpen] = useState(false);
  const triggerId = useId();
  return (
    <Popover.Root open={open} onOpenChange={setOpen} triggerId={open ? triggerId : null}>
      <Popover.Trigger
        id={triggerId}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) setOpen(true);
        }}
        openOnHover
        delay={150}
        closeDelay={100}
        aria-label={`${label}说明`}
        render={
          <Button variant="ghost" size="icon-sm" className="rounded-full text-muted-foreground" />
        }
      >
        <Info aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" sideOffset={6} className="isolate z-50">
          <Popover.Popup
            initialFocus={false}
            className="motion-floating-popup max-w-[min(18rem,calc(100vw-2rem))] rounded-lg border border-border bg-popover p-3 text-sm text-popover-foreground shadow-[0_8px_24px_rgb(0_0_0/0.08)] outline-none dark:shadow-none"
          >
            <Popover.Title className="sr-only">{label}说明</Popover.Title>
            <Popover.Description>{children}</Popover.Description>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export default function TaskPlaza() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [filters, updateQuery] = useListQueryState(
    plazaListDefaults,
    plazaListChoices,
    plazaPageKeys(searchParams),
  );
  const stageScope = filters.stageScope as "ALL" | "CURRENT";
  const [pageNum, setPageNum] = usePageQuery();
  const { projectTypes } = useProjectTypes();
  const [keyword, setKeyword] = useListSearchDraft(filters.keyword);
  const submittedKeyword = filters.keyword;
  const selectedType = filters.projectType;
  const selectedTaskType = filters.taskType;
  const taskTypesQuery = useApiQuery(plazaTaskTypesQuery());
  const taskTypes = taskTypesQuery.data ?? [];
  const sortBy = filters.sortBy as PlazaSortBy;
  const session = useSessionSnapshot();
  const pendingClaims = useMutationState({
    filters: { mutationKey: scopedKey(["claimTask"], "org", session), status: "pending" },
    select: (mutation): string => String(mutation.state.variables),
  });
  const claiming = new Set(pendingClaims);

  const listQuery = useApiQuery(
    plazaListQuery(stageScope, pageNum, submittedKeyword, selectedType, sortBy, selectedTaskType),
  );
  const groups = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;
  useEffect(() => {
    if (!listQuery.data || listQuery.isFetching) return;
    let next = new URLSearchParams(searchParams);
    for (const group of listQuery.data.list) {
      const key = plazaTaskPageKey(group.projectId);
      const lastPage = Math.max(1, Math.ceil(group.tasks.length / TASK_PAGE_SIZE));
      const page = readPage(next, key);
      if (page > lastPage) next = withPage(next, lastPage, key);
    }
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true, preventScrollReset: true, state: location.state });
    }
  }, [listQuery.data, listQuery.isFetching, searchParams, setSearchParams, location.state]);
  function handleSearch(): void {
    updateQuery({ keyword: keyword.trim() });
    if (submittedKeyword === keyword.trim() && pageNum === 1) void listQuery.refetch();
  }

  function handleSearchClear(): void {
    setKeyword("");
    if (submittedKeyword) {
      updateQuery({ keyword: "" });
    }
  }

  const claimMutation = useApiMutation({
    key: ["claimTask"],
    allowConcurrent: true,
    mutationFn: claimTask,
    invalidate: [
      ["plaza"],
      ["flow"],
      ["instances"],
      ["taskDetail"],
      ["myTasks"],
      ["items"],
      ["projects"],
      ["workshop"],
    ],
  });
  const claimLocks = useRef(new Set<string>());
  async function handleClaim(instanceId: string, isCurrentStage: boolean): Promise<void> {
    if (claimLocks.current.has(instanceId)) return;
    claimLocks.current.add(instanceId);
    try {
      const result = await claimMutation.mutateAsync(instanceId);
      trackEvent("task_claim", { source: "task_plaza", stage_unlocked: isCurrentStage });
      const message = isCurrentStage
        ? "接取成功，可在任务详情中提交"
        : "接取成功，等待前置阶段完成后再提交";
      $tip(result.autoJoinedProject === true ? `${message}，已自动加入该企划` : message, "success");
    } catch {
      /* 错误由共享 Mutation 处理。 */
    } finally {
      claimLocks.current.delete(instanceId);
    }
  }

  const {
    containerRef: stageGroupRef,
    indicatorRef: stageIndicatorRef,
    ready: stagePillReady,
  } = useSlidingPill<HTMLDivElement>(stageScope, 2);

  const selectedTypeLabel =
    selectedType === "all"
      ? "全部企划类型"
      : (projectTypes.find((type) => type.name === selectedType)?.name ?? selectedType);
  const selectedTaskTypeLabel =
    selectedTaskType === "all"
      ? "全部任务类型"
      : (taskTypes.find((type) => type.id === selectedTaskType)?.name ?? "任务类型");

  return (
    <ListPageLayout>
      {listQuery.isFetching && listQuery.data && (
        <p role="status" className="text-sm text-muted-foreground">
          正在刷新...
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">任务大厅</h1>

        <div
          ref={stageGroupRef}
          role="group"
          aria-label="任务阶段范围"
          className="relative isolate inline-flex items-center gap-1 rounded-full border border-border bg-card/85 p-1 shadow-[0_1px_2px_rgb(0_0_0/0.03)] dark:shadow-none"
        >
          <span
            ref={stageIndicatorRef}
            aria-hidden="true"
            className={cn(
              "motion-sliding-pill pointer-events-none absolute top-0 left-0 z-0 rounded-full bg-accent-soft ring-1 ring-inset ring-accent-soft-border",
              stagePillReady ? "opacity-100" : "opacity-0",
            )}
          />
          {(["ALL", "CURRENT"] as const).map((scope) => (
            <div
              key={scope}
              data-pill-active={stageScope === scope ? "true" : undefined}
              className={cn(
                "relative z-10 flex items-center rounded-full pr-0.5 transition-colors duration-200 ease-smooth",
                stageScope === scope
                  ? stagePillReady
                    ? "text-accent-soft-foreground"
                    : "bg-accent-soft text-accent-soft-foreground ring-1 ring-inset ring-accent-soft-border"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              <Button
                aria-pressed={stageScope === scope}
                variant="ghost"
                size="sm"
                className={cn(
                  "h-7.5 rounded-full pr-0 hover:bg-transparent",
                  stageScope === scope && "font-medium",
                )}
                onClick={() => {
                  if (scope === stageScope) return;
                  updateQuery({ stageScope: scope });
                }}
              >
                {scope === "ALL" ? "全部阶段" : "当前阶段"}
              </Button>
              <StageScopeHelp label={scope === "ALL" ? "全部阶段" : "当前阶段"}>
                {scope === "ALL"
                  ? "展示所有阶段的待接取任务；后续阶段可提前接取，需等前置阶段完成后才能提交成果。"
                  : "仅展示当前阶段的待接取任务，接取后即可提交成果。"}
              </StageScopeHelp>
            </div>
          ))}
        </div>
      </div>

      <SearchFilterToolbar
        searchValue={keyword}
        searchPlaceholder="搜索任务或企划..."
        onSearchChange={setKeyword}
        onSearchSubmit={handleSearch}
        onSearchClear={handleSearchClear}
        actions={
          <Select
            value={sortBy}
            onValueChange={(value: string | null) => {
              if (value === "WAIT" || value === "LATEST" || value === "MOST") {
                updateQuery({ sortBy: value });
              }
            }}
          >
            <SelectTrigger
              aria-label="排序"
              className="h-8.5 min-w-28 w-auto shrink-0 rounded-full border-0 bg-transparent px-2.5 text-xs text-muted-foreground shadow-none transition-colors hover:bg-secondary/70 hover:text-foreground focus:ring-0 focus:ring-offset-0 dark:bg-transparent"
            >
              <ArrowUpDown className="mr-1.5 h-3.5 w-3.5" />
              <SelectValue>
                {sortOptions.find((option) => option.value === sortBy)?.label ?? "排序"}
              </SelectValue>
            </SelectTrigger>
            <FilterSelectContent>
              {sortOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </FilterSelectContent>
          </Select>
        }
      >
        <Select
          value={selectedType}
          onValueChange={(value: string | null) => {
            if (value) {
              updateQuery({ projectType: value });
            }
          }}
        >
          <SelectTrigger
            aria-label="企划类型"
            title={selectedType !== "all" ? selectedTypeLabel : undefined}
            className={typeFilterTriggerClassName(selectedType !== "all")}
          >
            <Filter className="mr-1.5 h-3.5 w-3.5 shrink-0" />
            <SelectValue>{selectedTypeLabel}</SelectValue>
          </SelectTrigger>
          <FilterSelectContent>
            <SelectItem value="all">全部企划类型</SelectItem>
            {projectTypes.map((type) => (
              <SelectItem key={type.id} value={type.name} title={type.name}>
                {type.name}
              </SelectItem>
            ))}
          </FilterSelectContent>
        </Select>
        <Select
          value={selectedTaskType}
          disabled={taskTypesQuery.isLoading || (taskTypesQuery.isError && !taskTypesQuery.data)}
          onValueChange={(value: string | null): void => {
            if (value) {
              updateQuery({ taskType: value });
            }
          }}
        >
          <SelectTrigger
            aria-label="任务类型"
            title={selectedTaskType !== "all" ? selectedTaskTypeLabel : undefined}
            className={typeFilterTriggerClassName(selectedTaskType !== "all")}
          >
            <Filter className="mr-1.5 h-3.5 w-3.5 shrink-0" />
            <SelectValue>{selectedTaskTypeLabel}</SelectValue>
          </SelectTrigger>
          <FilterSelectContent>
            <SelectItem value="all">全部任务类型</SelectItem>
            {taskTypes.map((type) => (
              <SelectItem key={type.id} value={type.id} title={type.name}>
                {type.name}
              </SelectItem>
            ))}
          </FilterSelectContent>
        </Select>
      </SearchFilterToolbar>

      {taskTypesQuery.isError && (
        <p role="alert" className="text-sm text-muted-foreground">
          任务类型加载失败
          <Button variant="link" size="sm" onClick={() => void taskTypesQuery.refetch()}>
            重试任务类型
          </Button>
        </p>
      )}

      {listQuery.isError && !listQuery.data ? (
        <div role="alert" className="my-auto flex flex-col items-center gap-3 text-sm">
          {listQuery.error.message}
          <Button className="rounded-full" onClick={() => void listQuery.refetch()}>
            重试
          </Button>
        </div>
      ) : loading ? (
        <PageLoading message="正在加载任务大厅..." className="flex-1" />
      ) : groups.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-5 w-5 text-muted-foreground" />}
          title="当前没有待接取任务"
          description="此视图下没有匹配的待接取任务，可以切换视图或调整筛选。"
          action={
            <Button className="rounded-full" onClick={() => navigate("/dashboard/planning")}>
              去广场看看企划
            </Button>
          }
          className="my-auto"
        />
      ) : (
        <>
          <div className="space-y-3.5">
            <div className="hidden items-center gap-4 border border-transparent px-4 pb-1 text-xs font-medium text-muted-foreground @min-[36rem]:flex">
              <div className="grid min-w-0 flex-1 grid-cols-[1rem_minmax(0,1fr)_6.5rem_4.5rem] items-center gap-3">
                <span aria-hidden="true" />
                <span>作品</span>
                <span className="text-center">企划类型</span>
                <span className="text-center">待接取</span>
              </div>
              <span className="min-w-20 shrink-0 text-center">操作</span>
            </div>
            {groups.map((group, index) => (
              <ProjectGroupSection
                key={`${stageScope}-${selectedTaskType}-${group.projectId}`}
                group={group}
                defaultExpanded={index === 0}
                claiming={claiming}
                onClaim={handleClaim}
              />
            ))}
          </div>

          <PaginationBar
            variant="page"
            unit="个企划"
            page={pageNum}
            pageSize={PAGE_SIZE}
            total={total}
            disabled={loading}
            onPageChange={setPageNum}
          />
        </>
      )}
    </ListPageLayout>
  );
}

function ProjectCoverThumbnail({ group }: { group: PlazaProjectGroup }): ReactElement {
  const [open, setOpen] = useState(false);
  const imageUrl = projectThumbnailSrc(group.thumbnailUrl, group.coverUrl);
  const coverUrl = group.coverUrl?.trim();
  const thumbnail = imageUrl ? (
    <RemoteImage
      src={imageUrl}
      alt={group.title}
      className="relative size-10 shrink-0 rounded-xl border border-border/80 after:pointer-events-none after:absolute after:inset-0 after:rounded-xl after:ring-1 after:ring-inset after:ring-foreground/8"
      fallback={
        <span className="flex size-full items-center justify-center bg-gradient-to-br from-muted via-muted/80 to-secondary text-sm font-semibold text-muted-foreground/80">
          {firstGraphemes(group.title, 2, "?")}
        </span>
      }
    />
  ) : (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-gradient-to-br from-muted via-muted/80 to-secondary text-sm font-semibold text-muted-foreground/80">
      {firstGraphemes(group.title, 2, "?")}
    </span>
  );

  if (!coverUrl) return thumbnail;

  return (
    <PreviewCard.Root open={open} onOpenChange={setOpen}>
      <PreviewCard.Trigger
        render={<span />}
        data-slot="project-cover-trigger"
        className="shrink-0"
        delay={150}
        closeDelay={0}
        onMouseLeave={() => setOpen(false)}
      >
        {thumbnail}
      </PreviewCard.Trigger>
      <PreviewCard.Portal>
        <PreviewCard.Positioner
          side="right"
          align="start"
          sideOffset={12}
          collisionPadding={16}
          className="pointer-events-none z-50"
        >
          <PreviewCard.Popup
            data-slot="project-cover-preview"
            className="motion-floating-popup overflow-hidden rounded-2xl border border-border bg-popover shadow-[0_10px_28px_rgb(0_0_0/0.08)] dark:shadow-none"
          >
            <RemoteImage
              src={coverUrl}
              alt={`${group.title}封面`}
              fit="contain"
              className="h-[min(27rem,var(--available-height))] w-[min(18rem,var(--available-width))] rounded-xl bg-popover"
              fallback={<span className="text-sm">封面加载失败</span>}
            />
          </PreviewCard.Popup>
        </PreviewCard.Positioner>
      </PreviewCard.Portal>
    </PreviewCard.Root>
  );
}

interface ProjectGroupSectionProps {
  group: PlazaProjectGroup;
  defaultExpanded?: boolean;
  claiming: Set<string>;
  onClaim: (instanceId: string, isCurrentStage: boolean) => void;
}

function ProjectGroupSection({
  group,
  defaultExpanded = false,
  claiming,
  onClaim,
}: ProjectGroupSectionProps): ReactElement {
  const location = useLocation();
  const panelId = useId();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [page, setPage] = usePageQuery(plazaTaskPageKey(group.projectId));
  const totalPages = Math.max(1, Math.ceil(group.tasks.length / TASK_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visibleTasks = group.tasks.slice(
    (currentPage - 1) * TASK_PAGE_SIZE,
    currentPage * TASK_PAGE_SIZE,
  );
  const formattedPendingCount = formatNumber(group.pendingCount);
  const displayPendingCount = group.pendingCount > 999 ? "999+" : formattedPendingCount;

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] transition-colors hover:border-foreground/15 dark:shadow-none">
      <div className="flex items-center gap-2 px-3 py-2.5 transition-colors hover:bg-muted/35 focus-within:bg-muted/35 sm:gap-4 sm:px-4">
        <button
          type="button"
          className="group grid min-w-0 flex-1 cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring @min-[36rem]:grid-cols-[auto_minmax(0,1fr)_6.5rem_4.5rem]"
          aria-expanded={expanded}
          aria-controls={expanded ? panelId : undefined}
          aria-label={expanded ? `收起${group.title}` : `展开${group.title}`}
          onClick={() => setExpanded((open) => !open)}
        >
          <ChevronRight
            aria-hidden="true"
            className={cn(
              "size-4 text-muted-foreground motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-smooth",
              expanded && "rotate-90",
            )}
          />
          <span className="flex min-w-0 items-center gap-3">
            <ProjectCoverThumbnail group={group} />
            <span
              title={group.title}
              className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground group-hover:underline"
            >
              {group.title}
            </span>
          </span>
          <span className="hidden min-w-0 justify-center @min-[36rem]:flex">
            <Badge
              variant="outline"
              className="max-w-full rounded-full border-border/80 bg-secondary/60 px-2 text-[11px] font-normal text-muted-foreground"
              title={group.typeName}
            >
              <span className="truncate">{group.typeName}</span>
            </Badge>
          </span>
          <span className="flex justify-center">
            <span
              title={`待接取任务数 ${formattedPendingCount}`}
              aria-label={`待接取任务数 ${formattedPendingCount}`}
              className="inline-flex min-w-7 items-center justify-center rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium tabular-nums text-accent-soft-foreground"
            >
              {displayPendingCount}
            </span>
          </span>
        </button>
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          className="ml-auto h-7.5 min-w-20 shrink-0 rounded-full px-3 text-xs"
          render={
            <Link
              to={`/dashboard/planning/${group.projectId}`}
              state={{ ...location.state, listReturnTo: location.pathname + location.search }}
            />
          }
        >
          作品详细
        </Button>
      </div>

      {expanded && (
        <>
          <div
            id={panelId}
            className="motion-fade-in grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] gap-3 border-t border-border/70 bg-muted/20 p-3 sm:p-4"
          >
            {visibleTasks.map((task) => (
              <PlazaTaskCard
                key={task.instanceId}
                group={group}
                task={task}
                claiming={claiming.has(task.instanceId)}
                onClaim={onClaim}
              />
            ))}
          </div>
          {totalPages > 1 && (
            <nav
              aria-label={`${group.title}任务分页`}
              className="flex items-center justify-center gap-2 border-t border-border/60 bg-muted/20 py-3"
            >
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                className="rounded-full"
                aria-label="上一页任务"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <ChevronLeft aria-hidden="true" />
              </Button>
              <Select
                value={String(currentPage)}
                onValueChange={(value) => {
                  const next = Number(value);
                  if (Number.isInteger(next) && next >= 1 && next <= totalPages) setPage(next);
                }}
              >
                <SelectTrigger
                  size="sm"
                  aria-label="选择任务页码"
                  className="h-8 w-auto min-w-20 rounded-full px-3 text-xs font-medium tabular-nums"
                >
                  <SelectValue>
                    {formatNumber(currentPage)} / {formatNumber(totalPages)}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {getTaskPageOptions(currentPage, totalPages).map((pageNumber) => (
                    <SelectItem
                      key={pageNumber}
                      value={String(pageNumber)}
                      className="tabular-nums"
                    >
                      第 {pageNumber} 页
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                className="rounded-full"
                aria-label="下一页任务"
                disabled={currentPage === totalPages}
                onClick={() => setPage(currentPage + 1)}
              >
                <ChevronRight aria-hidden="true" />
              </Button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}

interface PlazaTaskCardProps {
  group: PlazaProjectGroup;
  task: PlazaTask;
  claiming: boolean;
  onClaim: (instanceId: string, isCurrentStage: boolean) => void;
}

function PlazaTaskCard({ group, task, claiming, onClaim }: PlazaTaskCardProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const slotLabel = formatSlotLabel({
    name: task.nodeName,
    slotIndex: task.slotIndex,
    slotTotal: task.slotTotal,
    serialStep: task.serialStep,
  });

  return (
    <div className="flex flex-col rounded-xl border border-border/80 bg-card p-3.5 transition-[border-color,box-shadow] duration-200 ease-smooth hover:border-foreground/20 hover:shadow-[0_4px_14px_-4px_rgb(0_0_0/0.06)] dark:shadow-none">
      <div className="flex items-start justify-between gap-2">
        <span
          className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-foreground"
          title={slotLabel}
        >
          <WorkflowTaskIcon
            taskName={task.nodeName}
            iconName={task.baseTaskIcon ?? undefined}
            className="size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <span className="truncate">{slotLabel}</span>
        </span>
        <Badge
          variant="outline"
          className={cn(
            "h-5 shrink-0 rounded-full px-2 text-[11px] font-normal",
            task.isCurrentStage
              ? "border-status-success/30 bg-status-success-soft text-status-success"
              : "border-border/80 bg-secondary/50 text-muted-foreground",
          )}
        >
          {task.isCurrentStage ? "当前阶段" : "后续阶段"}
        </Badge>
      </div>

      <button
        type="button"
        onClick={() =>
          navigate(`/dashboard/planning/${group.projectId}/items/${task.itemId}`, {
            state: { ...location.state, listReturnTo: location.pathname + location.search },
          })
        }
        className="mt-2 block w-full cursor-pointer truncate text-left text-xs text-muted-foreground transition-colors hover:text-foreground hover:underline"
        title={task.itemTitle}
      >
        {task.itemTitle}
      </button>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
        <span className="text-xs tabular-nums text-muted-foreground">
          {waitLabel(task.createdAt)}
        </span>
        <Button
          size="sm"
          className="h-7 rounded-full px-3 text-xs font-medium"
          disabled={claiming}
          onClick={() => onClaim(task.instanceId, task.isCurrentStage)}
        >
          <StableButtonLabel
            active={claiming ? "接取中..." : "接取"}
            labels={["接取", "接取中..."]}
          />
        </Button>
      </div>
    </div>
  );
}

/** 超多页码时仅渲染首尾与当前页邻域，避免挂载数百个 SelectItem 卡顿 */
function getTaskPageOptions(currentPage: number, totalPages: number): number[] {
  if (totalPages <= 30) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }
  const pages = new Set<number>([1, totalPages]);
  const start = Math.max(1, currentPage - 10);
  const end = Math.min(totalPages, currentPage + 10);
  for (let p = start; p <= end; p += 1) {
    pages.add(p);
  }
  return Array.from(pages).sort((a, b) => a - b);
}

/** 等待天数文案：后端时间为服务器本地时间，按本地午夜换算天数 */
function waitLabel(createdAt?: string | null): string {
  if (!createdAt?.trim()) {
    return "";
  }
  const created = new Date(createdAt.replace(" ", "T"));
  if (Number.isNaN(created.getTime())) {
    return "";
  }
  const todayMidnight = new Date();
  todayMidnight.setHours(0, 0, 0, 0);
  const createdMidnight = new Date(created);
  createdMidnight.setHours(0, 0, 0, 0);
  const days = Math.max(
    0,
    Math.round((todayMidnight.getTime() - createdMidnight.getTime()) / DAY_MS),
  );
  return days === 0 ? "今天发布" : `等待 ${formatNumber(days)} 天`;
}
