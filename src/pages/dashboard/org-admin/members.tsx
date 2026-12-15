import { useEffect, useState, type ComponentProps, type ComponentType } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { useListQueryState, useListSearchDraft } from "@/hooks/useListQueryState";
import {
  MEMBER_LIST_DEFAULTS,
  MEMBER_LIST_CHOICES,
  readMemberListFilters,
} from "./orgAdminListView";
import {
  Ban,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Loader2,
  ShieldCheck,
  Users,
} from "lucide-react";

import CenteredLoading from "@/components/CenteredLoading";
import {
  canEditOrganizationMemberRole,
  isOrganizationOwnerRole,
  organizationMemberRoleLabel,
} from "@/lib/organizationRole";
import { getSessionSnapshot, saveCurrentOrganization } from "@/lib/session";
import { cn } from "@/lib/utils";
import { useApiQuery, useApiMutation } from "@/hooks/queries/useApiQuery";
import { usePageQuery } from "@/hooks/usePageQuery";
import { usePermission } from "@/hooks/usePermission";
import {
  assignOrganizationMemberRoles,
  changeMemberStatus,
  getMemberSubmitCounts,
  listOrgRoles,
} from "@/api/organizationAdmin";
import DateTimeField from "@/components/DateTimeField";
import KeywordSearch from "@/components/KeywordSearch";
import EmptyState from "@/components/EmptyState";
import FilterSelectContent from "@/components/FilterSelectContent";
import ListPageLayout from "@/components/ListPageLayout";
import PaginationBar from "@/components/PaginationBar";
import RemoteImage from "@/components/RemoteImage";
import StableButtonLabel from "@/components/StableButtonLabel";
import { $tip } from "@/components/tip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { useConfirm } from "@/hooks/useConfirm";
import { firstGraphemes, formatDate, formatNumber } from "@/lib/format";
import {
  memberClaimedTasksQuery,
  ORGANIZATION_ADMIN_PAGE_SIZE as PAGE_SIZE,
  organizationMembersQuery,
} from "@/queries/organizationAdmin";
import type { OrganizationMemberVO } from "@/types/organizationAdmin";

import {
  claimedTaskPath,
  claimedTaskTabCount,
  claimedTaskTitle,
  claimedTaskWaitingLabel,
  CLAIMED_TASK_TABS,
  filterClaimedTasks,
  type ClaimedTaskTab,
} from "./memberClaimedTasks";
import {
  commitMemberListFilters,
  MEMBER_SEARCH_DEBOUNCE_MS,
  type MemberListFilters,
} from "./memberListFilters";

const ClearableKeywordSearch: ComponentType<
  ComponentProps<typeof KeywordSearch> & { onClear?: () => void }
> = KeywordSearch;

function memberName(member: OrganizationMemberVO): string {
  return member.nickname?.trim() || member.username?.trim() || member.userId;
}

function submitTaskDisplayName(baseTaskName: string | undefined, baseTaskId: string): string {
  return baseTaskName?.trim() || baseTaskId;
}

function OrganizationMembersContent() {
  const { role: actorRole } = usePermission();
  const currentUserId = getSessionSnapshot().userId;
  const confirm = useConfirm();
  const location = useLocation();
  const [params] = useSearchParams();
  const [, update] = useListQueryState(MEMBER_LIST_DEFAULTS, MEMBER_LIST_CHOICES);
  const appliedFilters = readMemberListFilters(params);
  const source = location.key + JSON.stringify(appliedFilters);
  const [searchText, setSearchText] = useListSearchDraft(appliedFilters.keyword);
  const [draft, setDraft] = useState({ source, values: appliedFilters });
  const filters = {
    ...(draft.source === source ? draft.values : appliedFilters),
    keyword: searchText,
  };
  function setFilters(change: (current: MemberListFilters) => MemberListFilters): void {
    const values = change(filters);
    setSearchText(values.keyword);
    setDraft({ source, values });
  }
  const assignMemberRolesMutation = useApiMutation<
    Awaited<ReturnType<typeof assignOrganizationMemberRoles>>,
    Parameters<typeof assignOrganizationMemberRoles>
  >({
    mutationFn: (args) => assignOrganizationMemberRoles(...args),
    invalidate: [["members"], ["orgRoles"], ["organizations"], ["currentUser"]],
  });
  const changeMemberStatusMutation = useApiMutation<
    Awaited<ReturnType<typeof changeMemberStatus>>,
    Parameters<typeof changeMemberStatus>
  >({
    mutationFn: (args) => changeMemberStatus(...args),
    invalidate: [["members"], ["applications"], ["memberSubmitCounts"], ["currentUser"]],
  });
  const [page, setPage] = usePageQuery();
  const mutatingId = changeMemberStatusMutation.isPending
    ? String(changeMemberStatusMutation.variables?.[0] ?? "new")
    : null;
  const [detailMember, setDetailMember] = useState<OrganizationMemberVO | null>(null);
  const detailQuery = useApiQuery({
    key: ["memberSubmitCounts", detailMember?.id],
    queryFn: () => getMemberSubmitCounts(detailMember!.id),
    enabled: Boolean(detailMember),
  });
  const submitCounts = detailQuery.data?.list ?? [];
  const detailLoading = detailQuery.isLoading;
  const totalSubmitCount = detailQuery.data?.totalSubmitCount ?? detailMember?.submitCount ?? 0;
  const enabledBreakdownTotal = submitCounts.reduce((sum, item) => sum + item.submitCount, 0);
  const submitTaskNameCounts = new Map<string, number>();
  for (const item of submitCounts) {
    const label = submitTaskDisplayName(item.baseTaskName, item.baseTaskId);
    submitTaskNameCounts.set(label, (submitTaskNameCounts.get(label) ?? 0) + 1);
  }
  const [claimedTaskMember, setClaimedTaskMember] = useState<OrganizationMemberVO | null>(null);
  const [claimedTaskTab, setClaimedTaskTab] = useState<ClaimedTaskTab>("ALL");
  const claimedTasksQuery = useApiQuery(memberClaimedTasksQuery(claimedTaskMember?.id ?? null));
  const claimedTasks = claimedTasksQuery.data?.list ?? [];
  const claimedTaskCounts = {
    totalCount: claimedTasksQuery.data?.totalCount ?? 0,
    submittableCount: claimedTasksQuery.data?.submittableCount ?? 0,
    waitingCount: claimedTasksQuery.data?.waitingCount ?? 0,
  };
  const claimedTasksLoading = claimedTasksQuery.isLoading;
  const [roleMember, setRoleMember] = useState<OrganizationMemberVO | null>(null);
  const [selectedRoleIds, setSelectedRoleIds] = useState<Set<string>>(new Set());
  const [roleSearch, setRoleSearch] = useState("");
  const orgRolesQuery = useApiQuery({
    key: ["orgRoles"],
    queryFn: listOrgRoles,
    enabled: Boolean(roleMember),
  });
  const orgRoles = orgRolesQuery.data ?? [];
  const trimmedRoleSearch = roleSearch.trim().toLowerCase();
  const filteredOrgRoles = trimmedRoleSearch
    ? orgRoles.filter(
        (roleItem) =>
          roleItem.name.toLowerCase().includes(trimmedRoleSearch) ||
          (roleItem.description?.toLowerCase().includes(trimmedRoleSearch) ?? false),
      )
    : orgRoles;
  const savingRole = assignMemberRolesMutation.isPending;

  useEffect(() => {
    const next = commitMemberListFilters(appliedFilters, filters);
    if (!next) return;
    const timer = window.setTimeout(() => {
      update(next);
    }, MEMBER_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [filters, source]);

  const listQuery = useApiQuery(organizationMembersQuery(appliedFilters, page));
  const members = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;

  async function handleStatusChange(member: OrganizationMemberVO): Promise<void> {
    try {
      const disabled = member.status === "DISABLED";
      const confirmed = await confirm({
        title: disabled ? "启用成员？" : "禁用成员？",
        description: disabled
          ? `启用后「${memberName(member)}」可以继续参与组织工作。`
          : `禁用后「${memberName(member)}」将无法继续参与组织工作。`,
        confirmText: disabled ? "启用" : "禁用",
        variant: disabled ? "default" : "destructive",
      });
      if (!confirmed) return;

      await changeMemberStatusMutation.mutateAsync([member.id, disabled ? "ENABLED" : "DISABLED"]);
      if (!disabled && member.userId === getSessionSnapshot().userId)
        saveCurrentOrganization("", null);
      $tip(disabled ? "成员已启用" : "成员已禁用", "success");
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  function handleOpenSubmitCounts(member: OrganizationMemberVO): void {
    setDetailMember(member);
  }

  function handleOpenClaimedTasks(member: OrganizationMemberVO): void {
    setClaimedTaskTab("ALL");
    setClaimedTaskMember(member);
  }

  function openRoleDialog(member: OrganizationMemberVO): void {
    setRoleMember(member);
    setSelectedRoleIds(new Set((member.roles ?? []).map((r) => r.id)));
    setRoleSearch("");
  }

  function toggleRoleSelection(roleId: string): void {
    setSelectedRoleIds((prev) => {
      const next = new Set(prev);
      if (next.has(roleId)) next.delete(roleId);
      else next.add(roleId);
      return next;
    });
  }

  async function handleRoleChange(): Promise<void> {
    try {
      if (!roleMember) return;
      await assignMemberRolesMutation.mutateAsync([
        roleMember.id,
        { roleIds: Array.from(selectedRoleIds) },
      ]);
      $tip("角色已修改", "success");
      setRoleMember(null);
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  return (
    <ListPageLayout className="gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">成员管理</h1>
        <div className="flex flex-wrap items-center gap-2">
          <ClearableKeywordSearch
            value={filters.keyword}
            placeholder="搜索成员"
            onChange={(value) => setFilters((current) => ({ ...current, keyword: value }))}
            onSearch={() => setFilters((current) => ({ ...current }))}
            onClear={() => {
              setFilters((current) => ({ ...current, keyword: "" }));
              update({ keyword: "" });
            }}
          />
          <DateTimeField
            id="member-start-joined"
            mode="date"
            ariaLabel="入组开始日期"
            value={filters.startJoinedTime}
            className="w-36"
            onChange={(next) => setFilters((current) => ({ ...current, startJoinedTime: next }))}
          />
          <DateTimeField
            id="member-end-joined"
            mode="date"
            ariaLabel="入组结束日期"
            value={filters.endJoinedTime}
            className="w-36"
            onChange={(next) => setFilters((current) => ({ ...current, endJoinedTime: next }))}
          />
          <Select
            value={filters.orderDir}
            onValueChange={(value) => {
              if (value !== "ASC" && value !== "DESC") return;
              setFilters((current) => ({
                ...current,
                orderDir: value,
              }));
            }}
          >
            <SelectTrigger className="w-28" aria-label="排序方式">
              <SelectValue>{filters.orderDir === "ASC" ? "正序" : "倒序"}</SelectValue>
            </SelectTrigger>
            <FilterSelectContent>
              <SelectItem value="DESC">倒序</SelectItem>
              <SelectItem value="ASC">正序</SelectItem>
            </FilterSelectContent>
          </Select>
        </div>
      </div>

      {listQuery.isError && !listQuery.data ? (
        <Button variant="outline" className="w-fit" onClick={() => void listQuery.refetch()}>
          加载失败，重试
        </Button>
      ) : loading ? (
        <CenteredLoading message="正在加载成员..." />
      ) : members.length === 0 ? (
        <EmptyState
          icon={<Users className="size-5 text-muted-foreground" />}
          title="暂无成员"
          description="当前没有符合条件的组织成员。"
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
            <Table className="min-w-[60rem] table-fixed">
              <TableHeader>
                <TableRow className="bg-muted/35 hover:bg-muted/35">
                  <TableHead className="w-[18%] pl-5 text-xs font-medium text-muted-foreground">
                    成员
                  </TableHead>
                  <TableHead className="w-[10%] text-xs font-medium text-muted-foreground">
                    角色
                  </TableHead>
                  <TableHead className="w-[15%] text-xs font-medium text-muted-foreground">
                    入组时间
                  </TableHead>
                  <TableHead className="w-[15%] text-xs font-medium text-muted-foreground">
                    最近活跃
                  </TableHead>
                  <TableHead className="w-[9%] text-xs font-medium text-muted-foreground">
                    任务提交数
                  </TableHead>
                  <TableHead className="w-[9%] text-xs font-medium text-muted-foreground">
                    接取任务
                  </TableHead>
                  <TableHead className="w-[8%] text-xs font-medium text-muted-foreground">
                    状态
                  </TableHead>
                  <TableHead className="w-[16%] pr-5 text-right text-xs font-medium text-muted-foreground">
                    操作
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((member) => {
                  const disabled = member.status === "DISABLED";
                  const displayName = memberName(member);
                  const subLabel = member.username?.trim() || member.userId;
                  const avatarInitial = firstGraphemes(displayName, 1, "?");
                  const customRoles = member.roles ?? [];
                  const visibleRoles = customRoles.slice(0, 2);
                  const hiddenRolesCount = customRoles.length - visibleRoles.length;
                  return (
                    <TableRow key={member.id} className="hover:bg-muted/25">
                      <TableCell className="max-w-52 py-3.5 pl-5">
                        <div className="flex min-w-0 items-center gap-3">
                          {member.avatarUrl ? (
                            <RemoteImage
                              src={member.avatarUrl}
                              alt=""
                              className="size-7 shrink-0 rounded-full ring-1 ring-border"
                              fallback={
                                <span className="text-xs font-medium">{avatarInitial}</span>
                              }
                            />
                          ) : (
                            <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
                              {avatarInitial}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div
                              className="truncate font-medium text-foreground"
                              title={displayName}
                            >
                              {displayName}
                            </div>
                            <div
                              className="truncate text-xs text-muted-foreground"
                              title={subLabel}
                            >
                              {subLabel}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="max-w-64 py-3.5 whitespace-normal text-muted-foreground">
                        {isOrganizationOwnerRole(member.orgRole) ? (
                          <Badge variant="secondary">
                            {organizationMemberRoleLabel(member.orgRole)}
                          </Badge>
                        ) : customRoles.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1">
                            {visibleRoles.map((r) => (
                              <Badge
                                key={r.id}
                                variant="outline"
                                className="max-w-32"
                                title={r.name}
                              >
                                <span className="truncate">{r.name}</span>
                              </Badge>
                            ))}
                            {hiddenRolesCount > 0 ? (
                              <Badge
                                variant="secondary"
                                className="shrink-0 tabular-nums"
                                title={customRoles.map((r) => r.name).join("、")}
                              >
                                +{formatNumber(hiddenRolesCount)}
                              </Badge>
                            ) : null}
                          </div>
                        ) : (
                          organizationMemberRoleLabel(member.orgRole)
                        )}
                      </TableCell>
                      <TableCell className="py-3.5 text-muted-foreground tabular-nums">
                        {formatDate(member.joinedAt)}
                      </TableCell>
                      <TableCell className="py-3.5 text-muted-foreground tabular-nums">
                        {formatDate(member.lastSubmittedAt)}
                      </TableCell>
                      <TableCell className="py-3.5 font-medium tabular-nums text-foreground">
                        {formatNumber(member.submitCount)}
                      </TableCell>
                      <TableCell className="py-3.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-w-24 justify-between gap-2 rounded-full"
                          aria-label={`查看${displayName}的 ${formatNumber(member.claimedTaskCount)} 项接取任务`}
                          aria-haspopup="dialog"
                          aria-expanded={claimedTaskMember?.id === member.id}
                          onClick={() => handleOpenClaimedTasks(member)}
                        >
                          <span className="tabular-nums">
                            {formatNumber(member.claimedTaskCount)} 项
                          </span>
                          <span className="text-muted-foreground">查看</span>
                          <ChevronRight data-icon="inline-end" aria-hidden="true" />
                        </Button>
                      </TableCell>
                      <TableCell className="py-3.5">
                        <Badge
                          variant="outline"
                          className={
                            disabled
                              ? "border-border bg-muted/70 text-muted-foreground"
                              : "border-status-success/20 bg-status-success-soft text-status-success"
                          }
                        >
                          {disabled ? "已禁用" : "已启用"}
                        </Badge>
                      </TableCell>
                      <TableCell className="py-3.5 pr-5 text-right">
                        <div className="flex justify-end gap-1">
                          {canEditOrganizationMemberRole(actorRole, member.orgRole) ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => openRoleDialog(member)}
                            >
                              <ShieldCheck className="size-4" />
                              角色
                            </Button>
                          ) : null}
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenSubmitCounts(member)}
                          >
                            <ClipboardList className="size-4" />
                            统计
                          </Button>
                          {!isOrganizationOwnerRole(member.orgRole) &&
                          member.userId !== currentUserId ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              aria-label={disabled ? "启用成员" : "禁用成员"}
                              title={disabled ? "启用成员" : "禁用成员"}
                              disabled={mutatingId === member.id}
                              className={
                                disabled
                                  ? "text-muted-foreground"
                                  : "text-destructive hover:bg-destructive/10 hover:text-destructive"
                              }
                              onClick={() => void handleStatusChange(member)}
                            >
                              {mutatingId === member.id ? (
                                <Loader2 className="size-4 animate-spin" />
                              ) : disabled ? (
                                <CheckCircle2 className="size-4" />
                              ) : (
                                <Ban className="size-4" />
                              )}
                              {disabled ? "启用" : "禁用"}
                            </Button>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <PaginationBar
            variant="page"
            unit="位成员"
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            disabled={loading}
            onPageChange={setPage}
          />
        </>
      )}

      <Dialog open={detailMember !== null} onOpenChange={(open) => !open && setDetailMember(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="truncate">
              {detailMember ? `${memberName(detailMember)}的提交统计` : "提交统计"}
            </DialogTitle>
            <DialogDescription>
              统计当前组织内仍有效的提交（已打回或已重置不计入）；分项仅含当前已启用的原子任务。
            </DialogDescription>
          </DialogHeader>
          {detailQuery.isError && !detailQuery.data ? (
            <Button variant="outline" className="w-fit" onClick={() => void detailQuery.refetch()}>
              加载失败，重试
            </Button>
          ) : detailLoading ? (
            <div className="flex min-h-24 items-center justify-center text-sm text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin" />
              正在加载统计...
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <dl className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-muted/35 px-3.5 py-2.5 text-sm">
                <div className="flex flex-col gap-0.5">
                  <dt className="text-xs text-muted-foreground">总有效提交</dt>
                  <dd className="font-semibold text-foreground tabular-nums">
                    {formatNumber(totalSubmitCount)} 次
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5 border-l border-border pl-3">
                  <dt className="text-xs text-muted-foreground">已启用分项合计</dt>
                  <dd className="font-semibold text-foreground tabular-nums">
                    {formatNumber(enabledBreakdownTotal)} 次
                  </dd>
                </div>
              </dl>
              {totalSubmitCount !== enabledBreakdownTotal ? (
                <p className="text-xs text-muted-foreground tabular-nums">
                  {totalSubmitCount > enabledBreakdownTotal
                    ? `差额 ${formatNumber(totalSubmitCount - enabledBreakdownTotal)} 次来自已停用或已删除的原子任务。`
                    : "总计与当前分项存在差异，以总有效提交为准。"}
                </p>
              ) : null}
              {submitCounts.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  暂无已启用原子任务的提交记录
                </p>
              ) : (
                <ul className="max-h-80 divide-y divide-border/70 overflow-y-auto rounded-xl border border-border bg-card">
                  {submitCounts.map((item) => {
                    const label = submitTaskDisplayName(item.baseTaskName, item.baseTaskId);
                    const hasDuplicateName = (submitTaskNameCounts.get(label) ?? 0) > 1;
                    return (
                      <li
                        key={item.baseTaskId}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="truncate text-foreground" title={label}>
                            {label}
                          </span>
                          {hasDuplicateName ? (
                            <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                              #{item.baseTaskId}
                            </span>
                          ) : null}
                        </div>
                        <span
                          className={
                            item.submitCount > 0
                              ? "shrink-0 font-medium text-foreground tabular-nums"
                              : "shrink-0 text-muted-foreground tabular-nums"
                          }
                        >
                          {formatNumber(item.submitCount)} 次
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={claimedTaskMember !== null}
        onOpenChange={(open) => !open && setClaimedTaskMember(null)}
      >
        <DialogContent className="grid-cols-[minmax(0,1fr)] overflow-hidden sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="truncate">
              {claimedTaskMember ? `${memberName(claimedTaskMember)}的接取任务` : "接取任务"}
            </DialogTitle>
          </DialogHeader>
          {claimedTasksQuery.isError && !claimedTasksQuery.data ? (
            <Button variant="outline" onClick={() => void claimedTasksQuery.refetch()}>
              加载失败，重试
            </Button>
          ) : claimedTasksLoading ? (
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
                    <span className="tabular-nums text-muted-foreground">
                      {formatNumber(claimedTaskTabCount(tab.value, claimedTaskCounts))}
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
                              state={{ listReturnTo: location.pathname + location.search }}
                              className="group flex min-w-0 items-center gap-3 rounded-xl border border-border px-3 py-2.5 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                              aria-label={`查看任务：${claimedTaskTitle(task)}，${task.projectName ?? ""}`}
                            >
                              <div className="min-w-0 flex-1">
                                <div
                                  className="truncate text-sm font-medium text-foreground"
                                  title={claimedTaskTitle(task)}
                                >
                                  {claimedTaskTitle(task)}
                                </div>
                                <div
                                  className="truncate text-xs text-muted-foreground"
                                  title={task.projectName ?? undefined}
                                >
                                  {task.projectName}
                                </div>
                              </div>
                              <div className="flex max-w-[45%] shrink-0 flex-col items-end gap-1">
                                {waitingLabel ? (
                                  <Badge
                                    variant="secondary"
                                    className="max-w-full"
                                    title={waitingLabel}
                                  >
                                    <span className="truncate">{waitingLabel}</span>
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

      <Dialog open={roleMember !== null} onOpenChange={(open) => !open && setRoleMember(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>分配成员角色</DialogTitle>
            <DialogDescription className="wrap-anywhere">
              {roleMember
                ? `为「${memberName(roleMember)}」勾选当前组织内的自定义角色（可多选，权限取并集）。`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <Label>组织角色</Label>
            {orgRolesQuery.isError && !orgRolesQuery.data ? (
              <div className="flex flex-col items-center justify-center gap-2.5 rounded-lg border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
                <span>角色列表加载失败</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={orgRolesQuery.isFetching}
                  onClick={() => void orgRolesQuery.refetch()}
                >
                  重试
                </Button>
              </div>
            ) : orgRolesQuery.isLoading ? (
              <div className="flex min-h-20 items-center justify-center text-sm text-muted-foreground">
                <Loader2 className="mr-2 size-4 animate-spin" />
                正在加载角色列表...
              </div>
            ) : orgRoles.length === 0 ? (
              <div className="rounded-lg border border-border bg-muted/40 p-4 text-center text-sm text-muted-foreground">
                当前组织还没有自定义角色，请先前往{" "}
                <Link
                  to="/dashboard/org-admin/roles"
                  className="font-medium text-foreground underline underline-offset-4"
                  onClick={() => setRoleMember(null)}
                >
                  角色管理
                </Link>{" "}
                创建。
              </div>
            ) : (
              <>
                {orgRoles.length > 10 ? (
                  <Input
                    value={roleSearch}
                    aria-label="筛选角色"
                    placeholder="筛选角色"
                    className="h-9"
                    onChange={(event) => setRoleSearch(event.target.value)}
                  />
                ) : null}
                {filteredOrgRoles.length === 0 ? (
                  <div className="rounded-lg border border-border bg-muted/30 p-4 text-center text-sm text-muted-foreground">
                    没有匹配的角色
                  </div>
                ) : (
                  <div className="flex max-h-72 flex-col gap-2 overflow-y-auto pr-1">
                    {filteredOrgRoles.map((roleItem) => {
                      const checked = selectedRoleIds.has(roleItem.id);
                      return (
                        <button
                          key={roleItem.id}
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          onClick={() => toggleRoleSelection(roleItem.id)}
                          className={cn(
                            "flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors",
                            checked
                              ? "border-primary/40 bg-accent-soft/60"
                              : "border-border bg-card hover:bg-muted/50",
                          )}
                        >
                          <span
                            className={cn(
                              "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded border transition-colors",
                              checked
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-background",
                            )}
                          >
                            {checked ? <Check className="size-3" aria-hidden="true" /> : null}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center justify-between gap-2">
                              <span
                                className="truncate text-sm font-medium text-foreground"
                                title={roleItem.name}
                              >
                                {roleItem.name}
                              </span>
                              <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                                {formatNumber(roleItem.permissions.length)} 项权限
                              </span>
                            </span>
                            {roleItem.description ? (
                              <span className="mt-0.5 block text-xs text-muted-foreground wrap-anywhere">
                                {roleItem.description}
                              </span>
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={() => setRoleMember(null)}
              disabled={savingRole}
            >
              取消
            </Button>
            <Button
              type="button"
              className="rounded-full"
              onClick={() => void handleRoleChange()}
              disabled={
                savingRole ||
                orgRolesQuery.isLoading ||
                (orgRolesQuery.isError && !orgRolesQuery.data)
              }
            >
              <StableButtonLabel active="保存" loading={savingRole} />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ListPageLayout>
  );
}

export default function OrganizationMembersPage() {
  return <OrganizationMembersContent />;
}
