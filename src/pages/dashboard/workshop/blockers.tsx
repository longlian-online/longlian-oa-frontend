import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import {
  AlertCircle,
  ArrowDownUp,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FolderKanban,
  Search,
  X,
} from "lucide-react";

import EmptyState from "@/components/EmptyState";
import FilterSelectContent from "@/components/FilterSelectContent";
import PageLoading from "@/components/PageLoading";
import PaginationBar from "@/components/PaginationBar";
import RemoteImage from "@/components/RemoteImage";
import MemberOptionField from "@/components/WorkflowInstance/MemberOptionField";
import { Button } from "@/components/ui/button";
import { Select, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useProjectTypes } from "@/hooks/useProjectTypes";
import { trackEvent, type WorkshopBlockerAnalyticsType } from "@/lib/analytics";
import { formatNumber } from "@/lib/format";
import { hasOrgPlanningOverrideAccess } from "@/lib/organizationRole";
import { formatSlotLabel } from "@/lib/slotLabel";
import { cn } from "@/lib/utils";
import {
  formatSlotHoverTitle,
  formatSlotStaleLabel,
  formatStaleDuration,
  readWorkshopBlockersView,
} from "@/lib/workshopBlockers";
import { workshopReturnTo } from "@/lib/workshopNavigation";
import { WORKSHOP_BLOCKER_PAGE_SIZE as PAGE_SIZE, workshopBlockersQuery } from "@/queries/workshop";
import type {
  WorkshopBlockerItemVO,
  WorkshopBlockerMinDays,
  WorkshopBlockerProjectVO,
  WorkshopBlockerScope,
  WorkshopBlockerSlotVO,
  WorkshopBlockerSortBy,
  WorkshopBlockerType,
} from "@/types/workshopBlocker";

const INITIAL_PROJECT_ITEM_LIMIT = 20;

const SORT_LABELS: Record<WorkshopBlockerSortBy, string> = {
  STALE_DESC: "停留最久",
  STALE_ASC: "停留最近",
};

const MIN_DAYS_OPTIONS: readonly { value: WorkshopBlockerMinDays; label: string }[] = [
  { value: 0, label: "全部" },
  { value: 3, label: "超 3 天" },
  { value: 7, label: "超 7 天" },
  { value: 14, label: "超 14 天" },
];

const BLOCKER_TYPE_CARDS: readonly {
  type: WorkshopBlockerType;
  label: string;
  dotClassName: string;
}[] = [
  { type: "ALL", label: "全部阻塞", dotClassName: "bg-foreground/60" },
  { type: "UNCLAIMED", label: "无人接取", dotClassName: "bg-status-warning" },
  { type: "CLAIMED_STALE", label: "已接取未提交", dotClassName: "bg-status-danger" },
  { type: "READY_TO_COMPLETE", label: "待标记完成", dotClassName: "bg-status-success" },
];

function slotDotClassName(kind: WorkshopBlockerSlotVO["kind"]): string {
  if (kind === "UNCLAIMED") return "bg-status-warning";
  if (kind === "CLAIMED_STALE") return "bg-status-danger";
  return "bg-status-success";
}

function slotDisplayName(slot: WorkshopBlockerSlotVO): string {
  if (slot.kind === "READY_TO_COMPLETE") {
    return "待标记完成";
  }
  return formatSlotLabel({
    name: slot.nodeName ?? "未命名任务",
    slotIndex: slot.slotIndex,
    slotTotal: slot.slotTotal,
    serialStep: slot.serialStep,
  });
}

function slotStaleClassName(staleDays: number): string {
  if (staleDays >= 7) return "font-medium text-destructive";
  if (staleDays >= 3) return "font-medium text-status-warning";
  return "text-muted-foreground";
}

export default function WorkshopBlockersPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { role, permissions } = useCurrentUser();
  const { projectTypes } = useProjectTypes();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    scope,
    blockerType,
    minDays,
    onlyRejected,
    selectedType,
    assigneeId,
    keyword,
    sortBy,
    page,
  } = readWorkshopBlockersView(searchParams);

  const [searchText, setSearchText] = useState(keyword);
  const [collapsedProjectIds, setCollapsedProjectIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [expandedItemProjectIds, setExpandedItemProjectIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  useEffect(() => setSearchText(keyword), [keyword]);

  const permissionAllowsOrg = hasOrgPlanningOverrideAccess(role, permissions);
  const effectiveScope: WorkshopBlockerScope = permissionAllowsOrg ? scope : "MINE";

  const listQuery = useApiQuery(
    workshopBlockersQuery(
      page,
      effectiveScope,
      blockerType,
      minDays,
      onlyRejected,
      selectedType,
      keyword,
      sortBy,
      assigneeId,
    ),
  );

  const data = listQuery.data;
  const canViewOrg = data?.canViewOrg ?? permissionAllowsOrg;
  const projects = data?.list ?? [];
  const total = data?.total ?? 0;
  const summary = data?.summary ?? {
    allItemCount: 0,
    unclaimedItemCount: 0,
    claimedStaleItemCount: 0,
    readyToCompleteItemCount: 0,
  };
  const loading = listQuery.isLoading;

  const backTarget = workshopReturnTo(location.state) ?? "/dashboard/workshop";
  const hasFilters = Boolean(
    blockerType !== "ALL" ||
    minDays > 0 ||
    onlyRejected ||
    selectedType !== "all" ||
    assigneeId !== "" ||
    keyword !== "",
  );

  function updateView(values: Record<string, string | number | null>): void {
    const next = new URLSearchParams(searchParams);
    const defaults: Record<string, string | number> = {
      scope: "MINE",
      blockerType: "ALL",
      days: 0,
      rejected: "0",
      type: "all",
      sort: "STALE_DESC",
      page: 1,
    };
    for (const [key, value] of Object.entries(values)) {
      if (value === null || value === "" || value === defaults[key]) next.delete(key);
      else next.set(key, String(value));
    }
    if (next.toString() === searchParams.toString()) return;
    setSearchParams(next, { preventScrollReset: true, state: location.state });
  }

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
    updateView({
      blockerType: null,
      days: null,
      rejected: null,
      type: null,
      assigneeId: null,
      keyword: null,
      page: 1,
    });
  }

  function toggleCollapse(projectId: string): void {
    setCollapsedProjectIds((prev) => {
      const next = new Set(prev);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
  }

  function buildDetailState(): Record<string, unknown> {
    const workshopSource = workshopReturnTo(location.state);
    return {
      listReturnTo: `${location.pathname}${location.search}`,
      ...(workshopSource ? { workshopReturnTo: workshopSource } : {}),
    };
  }

  function toAnalyticsBlockerType(
    kinds: ReadonlyArray<WorkshopBlockerSlotVO["kind"]>,
  ): WorkshopBlockerAnalyticsType {
    const unique = new Set(kinds);
    if (unique.size === 1) {
      const only = kinds[0];
      if (only === "UNCLAIMED") return "unclaimed";
      if (only === "CLAIMED_STALE") return "claimed_stale";
      if (only === "READY_TO_COMPLETE") return "ready_to_complete";
    }
    return "mixed";
  }

  function handleOpenProject(project: WorkshopBlockerProjectVO): void {
    trackEvent("workshop_blocker_drilldown", {
      scope: effectiveScope === "ORG" ? "org" : "mine",
      blocker_type: toAnalyticsBlockerType(
        project.items.flatMap((item) => item.slots.map((slot) => slot.kind)),
      ),
      target: "planning",
    });
    void navigate(`/dashboard/planning/${project.projectId}`, {
      state: buildDetailState(),
    });
  }

  function handleOpenItem(project: WorkshopBlockerProjectVO, item: WorkshopBlockerItemVO): void {
    trackEvent("workshop_blocker_drilldown", {
      scope: effectiveScope === "ORG" ? "org" : "mine",
      blocker_type: toAnalyticsBlockerType(item.slots.map((slot) => slot.kind)),
      target: "item",
    });
    void navigate(`/dashboard/planning/${project.projectId}/items/${item.itemId}`, {
      state: buildDetailState(),
    });
  }

  function handleOpenSlot(
    project: WorkshopBlockerProjectVO,
    item: WorkshopBlockerItemVO,
    slot: WorkshopBlockerSlotVO,
  ): void {
    trackEvent("workshop_blocker_drilldown", {
      scope: effectiveScope === "ORG" ? "org" : "mine",
      blocker_type: toAnalyticsBlockerType([slot.kind]),
      target: "slot",
    });
    if (slot.instanceId) {
      const params = new URLSearchParams({ taskInstanceId: slot.instanceId });
      void navigate(`/dashboard/planning/${project.projectId}/items/${item.itemId}?${params}`, {
        state: buildDetailState(),
      });
      return;
    }
    void navigate(`/dashboard/planning/${project.projectId}/items/${item.itemId}`, {
      state: buildDetailState(),
    });
  }

  function summaryCountFor(type: WorkshopBlockerType): number {
    if (type === "ALL") return summary.allItemCount;
    if (type === "UNCLAIMED") return summary.unclaimedItemCount;
    if (type === "CLAIMED_STALE") return summary.claimedStaleItemCount;
    return summary.readyToCompleteItemCount;
  }

  return (
    <div className="-mx-0.5 flex min-h-0 min-w-0 flex-1 flex-col gap-5 overflow-x-clip px-0.5">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="返回工坊"
            className="group/back shrink-0 rounded-full border-border/80"
            onClick={() => void navigate(backTarget)}
          >
            <ArrowLeft className="size-4 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-spring-pop motion-safe:group-hover/back:-translate-x-0.5" />
          </Button>
          <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
            阻塞追踪
          </h1>
          {!loading && (
            <span className="inline-flex shrink-0 items-center rounded-full border border-border/80 bg-card px-2.5 py-0.5 text-xs tabular-nums text-muted-foreground">
              {formatNumber(summary.allItemCount)} 个项目
            </span>
          )}
        </div>

        {canViewOrg && (
          <div
            role="group"
            aria-label="查看范围"
            className="inline-flex shrink-0 items-center self-start rounded-full border border-border/80 bg-card p-0.5 sm:self-auto"
          >
            {(
              [
                { value: "MINE", label: "我负责的" },
                { value: "ORG", label: "全组织" },
              ] as const
            ).map((option) => {
              const active = effectiveScope === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateView({ scope: option.value, page: 1 })}
                  className={cn(
                    "h-7 cursor-pointer rounded-full px-3 text-xs font-medium transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <section
        aria-label="阻塞类型筛选"
        className="grid grid-cols-2 gap-3 @min-[36rem]:grid-cols-4"
      >
        {BLOCKER_TYPE_CARDS.map((card) => {
          const active = blockerType === card.type;
          return (
            <button
              key={card.type}
              type="button"
              aria-pressed={active}
              onClick={() =>
                updateView({
                  blockerType: card.type,
                  ...(card.type !== "CLAIMED_STALE" ? { assigneeId: null } : {}),
                  page: 1,
                })
              }
              className={cn(
                "cursor-pointer rounded-xl bg-card p-3.5 text-left transition-colors",
                active
                  ? "ring-2 ring-foreground/80"
                  : "ring-1 ring-foreground/10 hover:ring-foreground/25",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">{card.label}</span>
                <span
                  aria-hidden="true"
                  className={cn("size-2 shrink-0 rounded-full", card.dotClassName)}
                />
              </div>
              <div className="mt-1.5 text-xl font-medium tabular-nums text-foreground">
                {formatNumber(summaryCountFor(card.type))}
              </div>
            </button>
          );
        })}
      </section>

      <section className="flex flex-col gap-2.5 rounded-2xl bg-card/90 p-3 ring-1 ring-foreground/10">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">停留时长</span>
            <div
              role="group"
              aria-label="停留时长筛选"
              className="inline-flex items-center rounded-full border border-border/80 bg-background p-0.5"
            >
              {MIN_DAYS_OPTIONS.map((option) => {
                const active = minDays === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => updateView({ days: option.value, page: 1 })}
                    className={cn(
                      "h-7 cursor-pointer rounded-full px-2.5 text-xs font-medium transition-colors",
                      active
                        ? "bg-accent-soft text-accent-soft-foreground ring-1 ring-accent-soft-border"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              aria-pressed={onlyRejected}
              onClick={() => updateView({ rejected: onlyRejected ? null : "1", page: 1 })}
              className={cn(
                "h-8 cursor-pointer rounded-full border px-3 text-xs font-medium transition-colors",
                onlyRejected
                  ? "border-accent-soft-border bg-accent-soft text-accent-soft-foreground"
                  : "border-border/80 bg-background text-muted-foreground hover:text-foreground",
              )}
            >
              仅看曾打回
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {blockerType === "CLAIMED_STALE" && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">组员</span>
                <MemberOptionField
                  id="blocker-assignee-filter"
                  listId="blocker-assignee-filter-list"
                  label="组员"
                  hideLabel
                  placeholder="全部组员"
                  clearable
                  clearLabel="清除组员筛选"
                  className="w-36 text-xs"
                  inputClassName="h-8.5 rounded-full border-border/80 bg-background px-3 text-xs shadow-none"
                  value={assigneeId}
                  onChange={(userId) => updateView({ assigneeId: userId || null, page: 1 })}
                />
              </div>
            )}

            <Select
              value={selectedType}
              onValueChange={(value: string | null) => {
                if (!value) return;
                updateView({ type: value === "all" ? null : value, page: 1 });
              }}
            >
              <SelectTrigger
                aria-label="企划类型筛选"
                className="h-8.5 w-32 shrink-0 rounded-full border-border/80 bg-background px-3 text-xs text-foreground shadow-none"
              >
                <SelectValue>{selectedType === "all" ? "全部类型" : selectedType}</SelectValue>
              </SelectTrigger>
              <FilterSelectContent>
                <SelectItem value="all">全部类型</SelectItem>
                {projectTypes.map((type) => (
                  <SelectItem key={type.id} value={type.name}>
                    {type.name}
                  </SelectItem>
                ))}
              </FilterSelectContent>
            </Select>

            <form
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                handleSearch();
              }}
              className="flex h-8.5 min-w-0 items-center gap-1 rounded-full border border-border/80 bg-background pl-3 pr-1 transition-colors focus-within:border-foreground/30 hover:border-foreground/20 sm:w-56"
            >
              <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <input
                type="text"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="搜索企划、项目或成员"
                aria-label="搜索阻塞项目"
                className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-placeholder"
              />
              {(searchText || keyword) && (
                <button
                  type="button"
                  aria-label="清空搜索"
                  className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  onClick={handleClearSearch}
                >
                  <X className="size-3.5" />
                </button>
              )}
              <button
                type="submit"
                className="h-6.5 shrink-0 cursor-pointer rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                搜索
              </button>
            </form>

            <Select
              value={sortBy}
              onValueChange={(value: string | null) => {
                if (value !== "STALE_DESC" && value !== "STALE_ASC") return;
                updateView({ sort: value, page: 1 });
              }}
            >
              <SelectTrigger
                aria-label="阻塞排序"
                className="h-8.5 w-30 shrink-0 rounded-full border-0 bg-transparent px-2.5 text-xs text-muted-foreground shadow-none transition-colors hover:bg-secondary/70 hover:text-foreground focus:ring-0 focus:ring-offset-0 dark:bg-transparent"
              >
                <ArrowDownUp className="mr-1.5 size-3.5" />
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
      </section>

      {listQuery.isError && !listQuery.data ? (
        <div
          role="alert"
          className="motion-page-enter flex flex-col items-center justify-center gap-3 rounded-2xl bg-card px-6 py-12 text-center ring-1 ring-foreground/10"
        >
          <p className="text-sm text-destructive">阻塞追踪加载失败，请重试。</p>
          <Button variant="outline" size="sm" onClick={() => void listQuery.refetch()}>
            重试
          </Button>
        </div>
      ) : loading ? (
        <PageLoading message="正在加载阻塞项目..." />
      ) : projects.length === 0 ? (
        <div className="motion-page-enter">
          <EmptyState
            icon={
              hasFilters ? (
                <AlertCircle className="size-5 text-muted-foreground" />
              ) : (
                <CheckCircle2 className="size-5 text-muted-foreground" />
              )
            }
            title={hasFilters ? "当前筛选下没有阻塞项目" : "暂无阻塞项目"}
            description={
              hasFilters
                ? "调整停留时长、阻塞类型或关键词后重新查看。"
                : effectiveScope === "MINE"
                  ? "你负责的进行中企划目前没有阻塞点。"
                  : "当前组织下没有进行中的阻塞项目。"
            }
            action={
              hasFilters ? (
                <Button variant="outline" className="rounded-full" onClick={handleResetFilters}>
                  重置筛选
                </Button>
              ) : (
                <Button
                  variant="outline"
                  className="rounded-full"
                  onClick={() => void navigate(backTarget)}
                >
                  返回工坊
                </Button>
              )
            }
          />
        </div>
      ) : (
        <>
          <div className="motion-stagger-grid flex flex-col gap-3.5">
            {projects.map((project) => {
              const collapsed = collapsedProjectIds.has(project.projectId);
              const leaderLabel = project.leaderNickname || "未设置昵称";
              const leaderFullText = `负责人：${leaderLabel}${project.mine ? "（我）" : ""}`;
              const showAllItems = expandedItemProjectIds.has(project.projectId);
              const visibleItems = showAllItems
                ? project.items
                : project.items.slice(0, INITIAL_PROJECT_ITEM_LIMIT);
              const hiddenItemCount = project.items.length - visibleItems.length;

              return (
                <article
                  key={project.projectId}
                  className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10"
                >
                  <div className="flex min-w-0 items-center justify-between gap-3 px-4 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <button
                        type="button"
                        aria-expanded={!collapsed}
                        aria-label={collapsed ? `展开 ${project.title}` : `收起 ${project.title}`}
                        onClick={() => toggleCollapse(project.projectId)}
                        className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                      >
                        <ChevronDown
                          className={cn(
                            "size-4 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-spring-pop",
                            collapsed && "-rotate-90",
                          )}
                        />
                      </button>

                      <div className="size-9 shrink-0 overflow-hidden rounded-lg bg-muted ring-1 ring-foreground/10">
                        {project.thumbnailUrl ? (
                          <RemoteImage
                            src={project.thumbnailUrl}
                            alt={project.title}
                            className="size-full"
                            fallback={
                              <span className="flex size-full items-center justify-center text-muted-foreground">
                                <FolderKanban className="size-4" />
                              </span>
                            }
                          />
                        ) : (
                          <span className="flex size-full items-center justify-center text-muted-foreground">
                            <FolderKanban className="size-4" />
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 space-y-0.5">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <button
                            type="button"
                            title={project.title}
                            onClick={() => handleOpenProject(project)}
                            className="min-w-0 max-w-full cursor-pointer truncate text-sm font-medium text-foreground hover:underline underline-offset-4"
                          >
                            {project.title}
                          </button>
                          {project.typeName && (
                            <span
                              title={project.typeName}
                              className="inline-flex max-w-40 shrink-0 items-center rounded-full border border-border/80 bg-background px-2 py-0.5 text-xs text-muted-foreground"
                            >
                              <span className="truncate">{project.typeName}</span>
                            </span>
                          )}
                        </div>
                        <div
                          title={leaderFullText}
                          className="min-w-0 truncate text-xs text-muted-foreground"
                        >
                          {leaderFullText}
                        </div>
                      </div>
                    </div>

                    <span className="inline-flex shrink-0 items-center rounded-full border border-border/80 bg-background px-2.5 py-0.5 text-xs tabular-nums text-muted-foreground">
                      阻塞 {formatNumber(project.items.length)} 个项目
                    </span>
                  </div>

                  {!collapsed && (
                    <div className="divide-y divide-border/60 border-t border-border/60">
                      {visibleItems.map((item) => (
                        <div
                          key={item.itemId}
                          className="flex flex-col justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/35 @min-[42rem]:flex-row @min-[42rem]:items-start"
                        >
                          <div className="min-w-0 shrink-0 space-y-0.5 @min-[42rem]:w-56">
                            <button
                              type="button"
                              title={item.itemTitle}
                              onClick={() => handleOpenItem(project, item)}
                              className="block max-w-full cursor-pointer truncate text-left text-sm font-medium text-foreground hover:underline underline-offset-4"
                            >
                              {item.itemTitle}
                            </button>
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              <span className="tabular-nums">
                                {item.allCompleted
                                  ? "全部阶段已完成"
                                  : `第 ${formatNumber(item.stageIndex)}/${formatNumber(item.stageTotal)} 阶段`}
                              </span>
                              <span>·</span>
                              <span className="tabular-nums">
                                {formatNumber(item.stageCompletedCount)}/
                                {formatNumber(item.stageNodeCount)} 已完成
                              </span>
                            </div>
                          </div>

                          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                            {item.slots.map((slot, index) => {
                              const label = slotDisplayName(slot);
                              const staleLabel = formatSlotStaleLabel(slot);
                              const assigneeLabel = `@${slot.assigneeNickname || "未设置昵称"}`;
                              const hoverTitle = formatSlotHoverTitle(slot);
                              return (
                                <button
                                  key={slot.instanceId ?? `${item.itemId}-ready-${index}`}
                                  type="button"
                                  title={hoverTitle || undefined}
                                  onClick={() => handleOpenSlot(project, item, slot)}
                                  className="group/slot inline-flex min-w-0 max-w-full cursor-pointer items-center gap-1.5 rounded-lg border border-border/80 bg-background px-2.5 py-1.5 text-left transition-colors hover:border-foreground/35 hover:bg-secondary/40"
                                >
                                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                                    <span
                                      aria-hidden="true"
                                      className={cn(
                                        "size-1.5 shrink-0 rounded-full",
                                        slotDotClassName(slot.kind),
                                      )}
                                    />
                                    <span
                                      title={label}
                                      className="min-w-0 max-w-full truncate text-xs font-medium text-foreground"
                                    >
                                      {label}
                                    </span>
                                    {slot.kind === "CLAIMED_STALE" ? (
                                      <span
                                        title={assigneeLabel}
                                        className="min-w-0 max-w-48 truncate text-xs text-muted-foreground"
                                      >
                                        {assigneeLabel}
                                      </span>
                                    ) : slot.kind === "UNCLAIMED" ? (
                                      <span className="shrink-0 text-xs text-muted-foreground">
                                        无人接取
                                      </span>
                                    ) : null}
                                    <span
                                      className={cn(
                                        "shrink-0 text-xs tabular-nums",
                                        slotStaleClassName(slot.staleDays),
                                      )}
                                    >
                                      {staleLabel}
                                    </span>
                                    {slot.wasRejected && (
                                      <span className="shrink-0 rounded-full border border-border/80 bg-card px-1.5 py-0.5 text-xs text-muted-foreground">
                                        曾打回
                                      </span>
                                    )}
                                  </span>
                                  <ChevronRight
                                    aria-hidden="true"
                                    className="size-3 shrink-0 text-muted-foreground/70 motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover/slot:translate-x-0.5"
                                  />
                                </button>
                              );
                            })}
                          </div>

                          <div className="shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground md:min-w-28">
                            最长{" "}
                            <span className="font-medium text-foreground">
                              {formatStaleDuration(item.maxStaleHours, item.maxStaleDays)}
                            </span>
                          </div>
                        </div>
                      ))}

                      {hiddenItemCount > 0 && (
                        <div className="flex justify-center px-4 py-2.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 rounded-full px-3 text-xs tabular-nums text-muted-foreground hover:text-foreground"
                            onClick={() =>
                              setExpandedItemProjectIds((prev) => {
                                const next = new Set(prev);
                                next.add(project.projectId);
                                return next;
                              })
                            }
                          >
                            展开其余 {formatNumber(hiddenItemCount)} 个项目
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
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
    </div>
  );
}
