import { useId, useState, type ReactElement } from "react";
import { AlertTriangle, ChevronRight, Loader2, X } from "lucide-react";
import { Link, useLocation } from "react-router";

import EmptyState from "@/components/EmptyState";
import FilterSelectContent from "@/components/FilterSelectContent";
import FilterToolbar from "@/components/FilterToolbar";
import PaginationBar from "@/components/PaginationBar";
import RemoteImage from "@/components/RemoteImage";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  CLAIMED_TASK_TABS,
  claimedTaskPath,
  claimedTaskTabCount,
  claimedTaskTitle,
  claimedTaskWaitingLabel,
  filterClaimedTasks,
  type ClaimedTaskTab,
} from "@/pages/dashboard/org-admin/memberClaimedTasks";
import {
  OVERVIEW_LOAD_STATES,
  OVERVIEW_SORT_OPTIONS,
} from "@/pages/dashboard/org-admin/overviewView";
import { ORGANIZATION_ADMIN_PAGE_SIZE, memberClaimedTasksQuery } from "@/queries/organizationAdmin";
import type {
  OrgOverviewBaseTaskVO,
  OrgOverviewMemberLoadCountsVO,
  OrgOverviewMemberLoadState,
  OrgOverviewMemberPageVO,
  OrgOverviewMemberSortBy,
  OrgOverviewMemberVO,
} from "@/types/organizationAdmin";

interface OverviewMemberSectionProps {
  sectionRef?: React.RefObject<HTMLElement | null>;
  data: OrgOverviewMemberPageVO | undefined;
  loading: boolean;
  baseTasks: OrgOverviewBaseTaskVO[];
  loadState: OrgOverviewMemberLoadState;
  baseTaskId: string;
  sortBy: OrgOverviewMemberSortBy;
  searchDraft: string;
  page: number;
  canViewOrgBlockers: boolean;
  onLoadStateChange: (next: OrgOverviewMemberLoadState) => void;
  onBaseTaskIdChange: (next: string) => void;
  onSortByChange: (next: OrgOverviewMemberSortBy) => void;
  onSearchDraftChange: (next: string) => void;
  onSearchSubmit: () => void;
  onSearchClear: () => void;
  onPageChange: (nextPage: number) => void;
}

const ALL_TASKS_VALUE = "__ALL__";

function formatRelativeSubmittedAt(value?: string | null): string {
  if (!value) return "暂无记录";
  const parsed = new Date(value.replace(" ", "T"));
  if (Number.isNaN(parsed.getTime())) return value;
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetStart = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate()).getTime();
  const diffDays = Math.round((todayStart - targetStart) / 86_400_000);
  if (diffDays === 0) return "今天";
  if (diffDays === 1) return "昨天";
  if (diffDays > 1 && diffDays <= 30) return `${diffDays} 天前`;
  return formatDate(value, false);
}

function loadCountForState(
  state: OrgOverviewMemberLoadState,
  counts: OrgOverviewMemberLoadCountsVO | undefined,
): number {
  if (!counts) return 0;
  switch (state) {
    case "ALL":
      return counts.allCount;
    case "SUBMITTABLE":
      return counts.submittableCount;
    case "WAITING_ONLY":
      return counts.waitingOnlyCount;
    case "IDLE":
      return counts.idleCount;
  }
}

function MemberLoadBar({
  submittable,
  waiting,
  scaleMax,
  patternId,
}: {
  submittable: number;
  waiting: number;
  scaleMax: number;
  patternId: string;
}): ReactElement {
  const total = submittable + waiting;
  const denom = Math.max(scaleMax, 4);
  const subW = Math.round((submittable / denom) * 96);
  const waitW = Math.round((waiting / denom) * 96);

  return (
    <svg
      viewBox="0 0 96 6"
      aria-hidden="true"
      className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full"
    >
      <defs>
        <pattern
          id={patternId}
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="5" height="5" className="fill-muted" />
          <line
            x1="0"
            y1="0"
            x2="0"
            y2="5"
            className="stroke-muted-foreground/45"
            strokeWidth="2"
          />
        </pattern>
      </defs>
      <rect x={0} y={0} width={96} height={6} rx={3} className="fill-muted" />
      {total > 0 && subW > 0 && (
        <rect x={0} y={0} width={subW} height={6} rx={3} className="fill-primary" />
      )}
      {total > 0 && waitW > 0 && (
        <rect
          x={subW}
          y={0}
          width={Math.min(waitW, 96 - subW)}
          height={6}
          rx={subW === 0 ? 3 : 0}
          fill={`url(#${patternId})`}
        />
      )}
    </svg>
  );
}

export default function OverviewMemberSection({
  sectionRef,
  data,
  loading,
  baseTasks,
  loadState,
  baseTaskId,
  sortBy,
  searchDraft,
  page,
  canViewOrgBlockers,
  onLoadStateChange,
  onBaseTaskIdChange,
  onSortByChange,
  onSearchDraftChange,
  onSearchSubmit,
  onSearchClear,
  onPageChange,
}: OverviewMemberSectionProps): ReactElement {
  const location = useLocation();
  const hatchPatternId = useId();
  const [claimedTaskMember, setClaimedTaskMember] = useState<OrgOverviewMemberVO | null>(null);
  const [claimedTaskTab, setClaimedTaskTab] = useState<ClaimedTaskTab>("ALL");

  const claimedTasksQuery = useApiQuery(
    memberClaimedTasksQuery(claimedTaskMember?.memberId ?? null),
  );
  const claimedTasksData = claimedTasksQuery.data;
  const claimedTasks = claimedTasksData?.list ?? [];
  const claimedTaskCounts = {
    totalCount: claimedTasksData?.totalCount ?? 0,
    submittableCount: claimedTasksData?.submittableCount ?? 0,
    waitingCount: claimedTasksData?.waitingCount ?? 0,
  };

  const members = data?.list ?? [];
  const total = data?.total ?? 0;
  const counts = data?.counts;
  const maxClaimedInPage = members.reduce((max, item) => Math.max(max, item.totalClaimedCount), 4);
  const selectedTaskName = baseTasks.find((t) => t.baseTaskId === baseTaskId)?.name ?? "";
  const selectedSortLabel =
    OVERVIEW_SORT_OPTIONS.find((opt) => opt.value === sortBy)?.label ?? "按可提交从多到少";
  const returnState = { listReturnTo: location.pathname + location.search };

  function handleOpenClaimedTasks(member: OrgOverviewMemberVO): void {
    setClaimedTaskTab("ALL");
    setClaimedTaskMember(member);
  }

  return (
    <section ref={sectionRef} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold tracking-tight text-foreground">成员当前任务</h2>
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground tabular-nums">
            {total}
          </span>
          {selectedTaskName && (
            <button
              type="button"
              onClick={() => onBaseTaskIdChange("")}
              className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-primary/30 bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
            >
              <span>环节：{selectedTaskName}</span>
              <X className="size-3" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-xs bg-primary" aria-hidden="true" />
            可提交
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="size-2 rounded-xs border border-muted-foreground/50 bg-muted"
              aria-hidden="true"
            />
            等前置
          </span>
        </div>
      </div>

      <FilterToolbar
        searchValue={searchDraft}
        searchPlaceholder="搜索昵称 / 用户名"
        onSearchChange={onSearchDraftChange}
        onSearchSubmit={onSearchSubmit}
        onSearchClear={onSearchClear}
      >
        <div
          role="group"
          aria-label="任务状态筛选"
          className="inline-flex h-9 items-center rounded-full border border-border/80 bg-muted/50 p-0.5"
        >
          {OVERVIEW_LOAD_STATES.map((item) => {
            const active = loadState === item.value;
            const count = loadCountForState(item.value, counts);
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                onClick={() => onLoadStateChange(item.value)}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center gap-1 rounded-full px-3 text-xs font-medium transition-colors",
                  active
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span>{item.label}</span>
                <span className="text-[11px] text-muted-foreground tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>

        <Select
          value={baseTaskId || ALL_TASKS_VALUE}
          onValueChange={(val) => onBaseTaskIdChange(!val || val === ALL_TASKS_VALUE ? "" : val)}
        >
          <SelectTrigger
            aria-label="按环节筛选成员"
            className="h-9 w-[144px] rounded-full border-border/80 bg-card text-xs"
          >
            <SelectValue placeholder="全部环节">{selectedTaskName || "全部环节"}</SelectValue>
          </SelectTrigger>
          <FilterSelectContent>
            <SelectItem value={ALL_TASKS_VALUE}>全部环节</SelectItem>
            {baseTasks.map((task) => (
              <SelectItem key={task.baseTaskId} value={task.baseTaskId}>
                {task.name}
              </SelectItem>
            ))}
          </FilterSelectContent>
        </Select>

        <Select
          value={sortBy}
          onValueChange={(val) => {
            if (val) onSortByChange(val as OrgOverviewMemberSortBy);
          }}
        >
          <SelectTrigger
            aria-label="成员排序方式"
            className="h-9 w-[164px] rounded-full border-border/80 bg-card text-xs"
          >
            <SelectValue>{selectedSortLabel}</SelectValue>
          </SelectTrigger>
          <FilterSelectContent>
            {OVERVIEW_SORT_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </FilterSelectContent>
        </Select>
      </FilterToolbar>

      <div className="overflow-hidden rounded-xl border border-border/80 bg-card">
        {loading && members.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">正在加载成员情况...</div>
        ) : members.length === 0 ? (
          <EmptyState
            title="没有符合条件的成员"
            description="可以调整状态、环节或关键词筛选条件。"
          />
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[210px] pl-5">成员</TableHead>
                <TableHead className="w-[280px]">当前接取</TableHead>
                <TableHead className="w-[100px]">最久未交</TableHead>
                <TableHead>本期完成</TableHead>
                <TableHead className="w-[110px]">最近提交</TableHead>
                <TableHead className="w-[168px] pr-5 text-right">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((member) => {
                const displayName = member.nickname || member.username;
                const staleDays = member.maxStaleDays;
                const isDangerStale = staleDays != null && staleDays >= 7;
                const isWarnStale = staleDays != null && staleDays >= 3 && staleDays < 7;
                const showBlockerLink = canViewOrgBlockers && staleDays != null && staleDays >= 3;

                return (
                  <TableRow key={member.memberId} className="hover:bg-muted/25">
                    <TableCell className="py-3 pl-5">
                      <div className="flex items-center gap-2.5">
                        {member.avatarUrl ? (
                          <RemoteImage
                            src={member.avatarUrl}
                            alt=""
                            className="size-7 shrink-0 rounded-full ring-1 ring-border"
                            fallback={
                              <span className="text-xs font-medium">{displayName.slice(0, 1)}</span>
                            }
                          />
                        ) : (
                          <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
                            {displayName.slice(0, 1)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-foreground">
                            {displayName}
                          </div>
                          {member.username && member.username !== displayName && (
                            <div className="truncate text-xs text-muted-foreground">
                              @{member.username}
                            </div>
                          )}
                        </div>
                      </div>
                    </TableCell>

                    <TableCell className="py-3">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2.5">
                          <MemberLoadBar
                            submittable={member.submittableCount}
                            waiting={member.waitingCount}
                            scaleMax={maxClaimedInPage}
                            patternId={hatchPatternId}
                          />
                          <div className="inline-flex items-center gap-2 whitespace-nowrap text-xs tabular-nums">
                            {member.totalClaimedCount === 0 ? (
                              <span className="text-muted-foreground">空闲</span>
                            ) : (
                              <>
                                <span className="text-foreground">
                                  可提交 {member.submittableCount}
                                </span>
                                <span aria-hidden="true" className="h-3 w-px bg-border" />
                                <span className="text-muted-foreground">
                                  等前置 {member.waitingCount}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        {member.fixedAssignmentCount > 0 && (
                          <div className="text-[11px] text-muted-foreground tabular-nums">
                            固定分工 {member.fixedAssignmentCount} 项
                          </div>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="py-3 text-xs tabular-nums">
                      {staleDays == null ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <span
                          className={cn(
                            "font-medium",
                            isDangerStale
                              ? "text-destructive"
                              : isWarnStale
                                ? "text-status-warning"
                                : "text-foreground",
                          )}
                        >
                          {staleDays === 0 ? "< 1 天" : `${staleDays} 天`}
                        </span>
                      )}
                    </TableCell>

                    <TableCell className="py-3">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs tabular-nums">
                        <span className="font-medium text-foreground">
                          {member.periodCompletedCount}
                        </span>
                        {member.taskBreakdown.map((task) => (
                          <span
                            key={task.baseTaskId}
                            className="rounded-md bg-muted/70 px-1.5 py-0.5 text-[11px] text-muted-foreground"
                          >
                            {task.baseTaskName} {task.count}
                          </span>
                        ))}
                      </div>
                    </TableCell>

                    <TableCell className="py-3 text-xs text-muted-foreground tabular-nums">
                      {formatRelativeSubmittedAt(member.lastSubmittedAt)}
                    </TableCell>

                    <TableCell className="py-3 pr-5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {showBlockerLink && (
                          <Link
                            to={`/dashboard/workshop/blockers?scope=ORG&blockerType=CLAIMED_STALE&assigneeId=${member.userId}`}
                            state={returnState}
                            className="inline-flex h-7 items-center gap-1 rounded-full border border-status-warning/40 bg-status-warning-soft px-2.5 text-xs font-medium text-status-warning transition-colors hover:opacity-90"
                          >
                            <AlertTriangle className="size-3" aria-hidden="true" />
                            <span>阻塞</span>
                          </Link>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 rounded-full px-2.5 text-xs tabular-nums"
                          onClick={() => handleOpenClaimedTasks(member)}
                        >
                          <span>{member.totalClaimedCount} 项</span>
                          <ChevronRight
                            className="size-3.5 text-muted-foreground"
                            aria-hidden="true"
                          />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {total > 0 && (
        <PaginationBar
          variant="page"
          unit="位成员"
          page={page}
          pageSize={ORGANIZATION_ADMIN_PAGE_SIZE}
          total={total}
          onPageChange={onPageChange}
        />
      )}

      <Dialog
        open={claimedTaskMember !== null}
        onOpenChange={(open) => !open && setClaimedTaskMember(null)}
      >
        <DialogContent className="grid-cols-[minmax(0,1fr)] overflow-hidden sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {claimedTaskMember
                ? `${claimedTaskMember.nickname || claimedTaskMember.username}的接取任务`
                : "接取任务"}
            </DialogTitle>
          </DialogHeader>
          {claimedTasksQuery.isError && !claimedTasksQuery.data ? (
            <Button variant="outline" onClick={() => void claimedTasksQuery.refetch()}>
              加载失败，重试
            </Button>
          ) : claimedTasksQuery.isLoading ? (
            <div className="flex min-h-24 items-center justify-center text-sm text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin" />
              正在加载任务...
            </div>
          ) : (
            <Tabs
              value={claimedTaskTab}
              onValueChange={(value) => setClaimedTaskTab(value as ClaimedTaskTab)}
              className="min-w-0"
            >
              <TabsList className="grid w-full min-w-0 max-w-full grid-cols-3">
                {CLAIMED_TASK_TABS.map((tab) => (
                  <TabsTrigger key={tab.value} value={tab.value} className="min-w-0">
                    {tab.label}
                    <span className="text-muted-foreground tabular-nums">
                      {claimedTaskTabCount(tab.value, claimedTaskCounts)}
                    </span>
                  </TabsTrigger>
                ))}
              </TabsList>
              {CLAIMED_TASK_TABS.map((tab) => {
                const tasks = filterClaimedTasks(claimedTasks, tab.value);
                return (
                  <TabsContent key={tab.value} value={tab.value} className="min-w-0">
                    {tasks.length === 0 ? (
                      <p className="py-6 text-center text-sm text-muted-foreground">暂无任务</p>
                    ) : (
                      <div className="flex max-h-80 min-w-0 flex-col gap-2 overflow-x-hidden overflow-y-auto p-1">
                        {tasks.map((task) => {
                          const waitingLabel = claimedTaskWaitingLabel(task);
                          return (
                            <Link
                              key={task.instanceId}
                              to={claimedTaskPath(task)}
                              state={returnState}
                              className="group flex min-w-0 items-center gap-3 rounded-xl border border-border px-3 py-2.5 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                              aria-label={`查看任务：${claimedTaskTitle(task)}，${task.projectName ?? ""}`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-medium text-foreground">
                                  {claimedTaskTitle(task)}
                                </div>
                                <div className="truncate text-xs text-muted-foreground">
                                  {task.projectName}
                                </div>
                              </div>
                              <div className="flex shrink-0 flex-col items-end gap-1">
                                {waitingLabel ? (
                                  <Badge variant="secondary" className="max-w-full truncate">
                                    {waitingLabel}
                                  </Badge>
                                ) : null}
                                <span className="text-xs text-muted-foreground tabular-nums">
                                  接取于 {formatDate(task.claimedAt)}
                                </span>
                              </div>
                              <ChevronRight
                                className="size-4 shrink-0 text-muted-foreground group-hover:text-foreground"
                                aria-hidden="true"
                              />
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </TabsContent>
                );
              })}
            </Tabs>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
