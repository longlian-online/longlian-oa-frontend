import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { ChevronRight, Info } from "lucide-react";
import { Navigate, useSearchParams } from "react-router";

import CenteredLoading from "@/components/CenteredLoading";
import FilterSelectContent from "@/components/FilterSelectContent";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
import OverviewBaseTaskTable from "@/components/OrgOverview/OverviewBaseTaskTable";
import OverviewMemberSection from "@/components/OrgOverview/OverviewMemberSection";
import OverviewTimeFilter from "@/components/OrgOverview/OverviewTimeFilter";
import OverviewTrendChart from "@/components/OrgOverview/OverviewTrendChart";
import { firstAccessibleOrgAdminPath } from "@/components/layout/AppSidebar";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { trackEvent } from "@/lib/analytics";
import { formatNumber, formatPercent } from "@/lib/format";
import { hasOrgOverviewAccess, hasOrgPlanningOverrideAccess } from "@/lib/organizationRole";
import { cn } from "@/lib/utils";
import {
  ORGANIZATION_ADMIN_PAGE_SIZE,
  orgOverviewBaseTasksQuery,
  orgOverviewMembersQuery,
  orgOverviewSummaryQuery,
} from "@/queries/organizationAdmin";

import {
  buildOverviewSearchParams,
  formatShortRangePill,
  readOverviewUrlState,
  type OverviewChartMode,
  type OverviewRangeMode,
  type OverviewUrlState,
} from "./overviewView";

const ALL_TYPES_VALUE = "__ALL__";

function OrganizationOverviewContent(): ReactElement {
  const { role, permissions, isLoading: userLoading } = useCurrentUser();
  const hasAccess = hasOrgOverviewAccess(role, permissions);
  const canViewOrgBlockers = hasOrgPlanningOverrideAccess(role, permissions);

  const [searchParams, setSearchParams] = useSearchParams();
  const view = useMemo(() => readOverviewUrlState(searchParams), [searchParams]);
  const [searchDraft, setSearchDraft] = useState(view.keyword);
  const memberSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setSearchDraft(view.keyword);
  }, [view.keyword]);

  const rangeQuery = useMemo(
    () => ({
      startDate: view.startDate,
      endDate: view.endDate,
      typeId: view.typeId || undefined,
    }),
    [view.startDate, view.endDate, view.typeId],
  );

  const summaryQuery = useApiQuery({
    ...orgOverviewSummaryQuery(rangeQuery),
    enabled: !userLoading && hasAccess,
  });
  const baseTasksQuery = useApiQuery({
    ...orgOverviewBaseTasksQuery(rangeQuery),
    enabled: !userLoading && hasAccess,
  });
  const membersQuery = useApiQuery({
    ...orgOverviewMembersQuery({
      ...rangeQuery,
      baseTaskId: view.baseTaskId || undefined,
      loadState: view.loadState,
      keyword: view.keyword.trim() || undefined,
      sortBy: view.sortBy,
      pageNum: view.page,
      pageSize: ORGANIZATION_ADMIN_PAGE_SIZE,
    }),
    enabled: !userLoading && hasAccess,
  });

  if (userLoading) {
    return <CenteredLoading message="正在校验访问权限..." />;
  }

  if (!hasAccess) {
    return (
      <Navigate
        to={firstAccessibleOrgAdminPath(role, permissions) ?? "/dashboard/planning"}
        replace
      />
    );
  }

  function updateView(patch: Partial<OverviewUrlState>, resetPage = false): void {
    const next: OverviewUrlState = {
      ...view,
      ...patch,
      page: resetPage ? 1 : (patch.page ?? view.page),
    };
    setSearchParams(buildOverviewSearchParams(next), { replace: true });
  }

  function handleRangeChange(mode: OverviewRangeMode, startDate: string, endDate: string): void {
    trackEvent("org_overview_action", { action: "change_range" });
    updateView({ mode, startDate, endDate }, true);
  }

  function handleJumpToStaleMembers(): void {
    trackEvent("org_overview_action", { action: "jump_stale_members" });
    updateView({ loadState: "SUBMITTABLE", sortBy: "STALE_DESC" }, true);
    memberSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const summary = summaryQuery.data;
  const projectTypes = summary?.projectTypes ?? [];
  const selectedTypeName =
    projectTypes.find((item) => item.id === view.typeId)?.name ?? "全部企划类型";
  const shortRangeLabel = formatShortRangePill(
    summary?.startDate ?? view.startDate,
    summary?.endDate ?? view.endDate,
  );

  const netCompleted = (summary?.completedItemCount ?? 0) - (summary?.createdItemCount ?? 0);
  const enabledCount = summary?.enabledMemberCount ?? 0;
  const activeCount = summary?.activeMemberCount ?? 0;
  const inactiveCount = Math.max(0, enabledCount - activeCount);
  const activeBarWidth =
    enabledCount > 0
      ? Math.min(180, Math.max(0, Math.round((activeCount / enabledCount) * 180)))
      : 0;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">协作概况</h1>
          <Popover>
            <PopoverTrigger
              render={
                <button
                  type="button"
                  aria-label="统计口径说明"
                  className="inline-flex size-6 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <Info className="size-4" aria-hidden="true" />
                </button>
              }
            />
            <PopoverContent
              align="start"
              className="w-80 p-3.5 text-xs leading-relaxed text-muted-foreground"
            >
              <div className="font-medium text-foreground">统计口径说明</div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                <li>默认统计当年数据，可按快捷区间或指定日/周/月/年/区间切换。</li>
                <li>
                  「当前待推进」「待接与进行中」「成员当前任务」均为此刻实时状态，不受时间区间影响。
                </li>
                <li>
                  「参与成员」中「人参与」指本期完成过该环节的人数，「人接取中」指此刻正在处理该环节的人数。
                </li>
                <li>「一次完成」指已完成任务中未出现过打回记录的比例。</li>
              </ul>
            </PopoverContent>
          </Popover>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <OverviewTimeFilter state={view} onChangeRange={handleRangeChange} />

          <Select
            value={view.typeId || ALL_TYPES_VALUE}
            onValueChange={(val) => {
              const nextTypeId = !val || val === ALL_TYPES_VALUE ? "" : val;
              if (nextTypeId !== view.typeId) {
                trackEvent("org_overview_action", { action: "filter_type" });
              }
              updateView({ typeId: nextTypeId }, true);
            }}
          >
            <SelectTrigger
              aria-label="按企划类型筛选"
              title={selectedTypeName}
              className="h-9 w-[144px] rounded-full border-border/80 bg-card text-xs"
            >
              <SelectValue className="truncate" placeholder="全部企划类型">
                {selectedTypeName}
              </SelectValue>
            </SelectTrigger>
            <FilterSelectContent>
              <SelectItem value={ALL_TYPES_VALUE} title="全部企划类型">
                全部企划类型
              </SelectItem>
              {projectTypes.map((type) => (
                <SelectItem key={type.id} value={type.id} title={type.name}>
                  {type.name}
                </SelectItem>
              ))}
            </FilterSelectContent>
          </Select>
        </div>
      </header>

      {summaryQuery.isError && !summary ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card py-12">
          <p className="text-sm text-muted-foreground">协作概况加载失败</p>
          <Button variant="outline" size="sm" onClick={() => void summaryQuery.refetch()}>
            重试
          </Button>
        </div>
      ) : (
        <div className="@container">
          <section
            aria-label="核心指标"
            className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border/80 bg-border/80 @min-[760px]:grid-cols-2 @min-[1080px]:grid-cols-4"
          >
            {/* 1. 项目进展 */}
            <div className="flex flex-col justify-between gap-3 bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">项目进展</span>
                <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">
                  {shortRangeLabel}
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums">
                <span className="text-2xl font-semibold tracking-tight text-foreground">
                  {summary?.completedItemCount != null
                    ? formatNumber(summary.completedItemCount)
                    : "—"}
                </span>
                <span className="text-xs text-muted-foreground">
                  标记完成 / 新开{" "}
                  {summary?.createdItemCount != null ? formatNumber(summary.createdItemCount) : "—"}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                {summary ? (
                  <span className="text-muted-foreground">
                    {summary.completedItemCount === 0 && summary.createdItemCount === 0
                      ? "暂无项目变动"
                      : netCompleted > 0
                        ? `多填完 ${formatNumber(netCompleted)} 个`
                        : netCompleted < 0
                          ? `比新开少 ${formatNumber(Math.abs(netCompleted))} 个`
                          : "进度持平"}
                  </span>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </div>
            </div>

            {/* 2. 任务提交 */}
            <div className="flex flex-col justify-between gap-3 bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">任务提交</span>
                <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">
                  {shortRangeLabel}
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums">
                <span className="text-2xl font-semibold tracking-tight text-foreground">
                  {summary?.completedTaskCount != null
                    ? formatNumber(summary.completedTaskCount)
                    : "—"}
                </span>
                <span className="text-xs text-muted-foreground">项</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground tabular-nums">
                <span>涉及 {formatNumber(summary?.touchedProjectCount ?? 0)} 个企划</span>
                <span aria-hidden="true" className="h-3 w-px bg-border" />
                <span>
                  {summary?.firstPassRate != null
                    ? `${formatPercent(summary.firstPassRate, 1)} 一次完成`
                    : "暂无一次完成率"}
                </span>
              </div>
            </div>

            {/* 3. 当前待推进 */}
            <div className="flex flex-col justify-between gap-3 bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">当前待推进</span>
                <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-foreground">
                  此刻
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 tabular-nums">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-semibold tracking-tight text-foreground">
                    {summary?.unclaimedSlotCount != null
                      ? formatNumber(summary.unclaimedSlotCount)
                      : "—"}
                  </span>
                  <span className="text-xs text-muted-foreground">项待接取</span>
                </div>
                <span aria-hidden="true" className="h-3.5 w-px self-center bg-border" />
                <span className="text-xs text-muted-foreground">
                  超 7 天未交{" "}
                  <span
                    className={cn(
                      (summary?.staleOver7DaysCount ?? 0) > 0 && "font-medium text-destructive",
                    )}
                  >
                    {formatNumber(summary?.staleOver7DaysCount ?? 0)}
                  </span>
                </span>
              </div>
              <div>
                <button
                  type="button"
                  onClick={handleJumpToStaleMembers}
                  className="inline-flex cursor-pointer items-center gap-0.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  <span>按未交最久查看成员</span>
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* 4. 近期参与 */}
            <div className="flex flex-col justify-between gap-3 bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">近期参与</span>
                <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] whitespace-nowrap text-muted-foreground tabular-nums">
                  {shortRangeLabel}
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 tabular-nums">
                <span className="text-2xl font-semibold tracking-tight text-foreground">
                  {summary ? `${formatNumber(activeCount)} / ${formatNumber(enabledCount)}` : "—"}
                </span>
                <span className="text-xs text-muted-foreground">位启用成员</span>
              </div>
              <div className="flex flex-col gap-1.5">
                <svg
                  viewBox="0 0 180 6"
                  aria-hidden="true"
                  className="h-1.5 w-full overflow-hidden rounded-full"
                >
                  <rect x={0} y={0} width={180} height={6} rx={3} className="fill-muted" />
                  {activeBarWidth > 0 && (
                    <rect
                      x={0}
                      y={0}
                      width={activeBarWidth}
                      height={6}
                      rx={3}
                      className="fill-primary"
                    />
                  )}
                </svg>
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground tabular-nums">
                  <span>有参与 {formatNumber(activeCount)}</span>
                  <span>暂未参与 {formatNumber(inactiveCount)}</span>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      <OverviewTrendChart
        trend={summary?.trend ?? []}
        chartMode={view.chartMode}
        onChartModeChange={(mode: OverviewChartMode) => updateView({ chartMode: mode })}
      />

      <OverviewBaseTaskTable
        items={baseTasksQuery.data ?? []}
        loading={baseTasksQuery.isLoading}
        onlyBottleneck={view.onlyBottleneck}
        selectedBaseTaskId={view.baseTaskId}
        onToggleOnlyBottleneck={(checked) => updateView({ onlyBottleneck: checked })}
        onSelectBaseTask={(baseTaskId) => updateView({ baseTaskId }, true)}
      />

      <OverviewMemberSection
        sectionRef={memberSectionRef}
        data={membersQuery.data}
        loading={membersQuery.isLoading}
        baseTasks={baseTasksQuery.data ?? []}
        loadState={view.loadState}
        baseTaskId={view.baseTaskId}
        sortBy={view.sortBy}
        searchDraft={searchDraft}
        page={view.page}
        canViewOrgBlockers={canViewOrgBlockers}
        onLoadStateChange={(loadState) => updateView({ loadState }, true)}
        onBaseTaskIdChange={(baseTaskId) => updateView({ baseTaskId }, true)}
        onSortByChange={(sortBy) => updateView({ sortBy }, true)}
        onSearchDraftChange={setSearchDraft}
        onSearchSubmit={() => updateView({ keyword: searchDraft.trim() }, true)}
        onSearchClear={() => {
          setSearchDraft("");
          updateView({ keyword: "" }, true);
        }}
        onPageChange={(page) => updateView({ page })}
      />
    </div>
  );
}

export default function OrganizationOverviewPage(): ReactElement {
  return (
    <OrganizationAdminGuard>
      <OrganizationOverviewContent />
    </OrganizationAdminGuard>
  );
}
