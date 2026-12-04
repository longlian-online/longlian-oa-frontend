import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { useListQueryState, useListSearchDraft } from "@/hooks/useListQueryState";
import {
  MEMBER_LIST_DEFAULTS,
  MEMBER_LIST_CHOICES,
  readMemberListFilters,
} from "./orgAdminListView";
import {
  Ban,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Loader2,
  ShieldCheck,
  Users,
} from "lucide-react";

import CenteredLoading from "@/components/CenteredLoading";
import { canEditOrganizationMemberRole, organizationMemberRoleLabel } from "@/lib/organizationRole";
import { getSessionSnapshot, saveCurrentOrganization } from "@/lib/session";
import { useApiQuery, useApiMutation } from "@/hooks/queries/useApiQuery";
import { usePageQuery } from "@/hooks/usePageQuery";
import {
  changeMemberRole,
  changeMemberStatus,
  getMemberSubmitCounts,
  type OrgMemberRole,
} from "@/api/organizationAdmin";
import DateTimeField from "@/components/DateTimeField";
import KeywordSearch from "@/components/KeywordSearch";
import EmptyState from "@/components/EmptyState";
import FilterSelectContent from "@/components/FilterSelectContent";
import ListPageLayout from "@/components/ListPageLayout";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
import PaginationBar from "@/components/PaginationBar";
import RemoteImage from "@/components/RemoteImage";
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

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { formatDate } from "@/lib/format";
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

function memberName(member: OrganizationMemberVO): string {
  return member.nickname || member.username || member.userId;
}

function OrganizationMembersContent() {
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
  const changeMemberRoleMutation = useApiMutation<
    Awaited<ReturnType<typeof changeMemberRole>>,
    Parameters<typeof changeMemberRole>
  >({
    mutationFn: (args) => changeMemberRole(...args),
    invalidate: [["members"], ["applications"], ["memberSubmitCounts"], ["currentUser"]],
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
  const [selectedRole, setSelectedRole] = useState<OrgMemberRole>("ORG_USER");
  const savingRole = changeMemberRoleMutation.isPending;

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
    setSelectedRole(member.orgRole === "ORG_ADMIN" ? "ORG_ADMIN" : "ORG_USER");
  }

  async function handleRoleChange(): Promise<void> {
    try {
      if (!roleMember) return;
      await changeMemberRoleMutation.mutateAsync([roleMember.id, selectedRole]);
      if (roleMember.userId === getSessionSnapshot().userId)
        saveCurrentOrganization(getSessionSnapshot().orgId ?? "", selectedRole);
      $tip("角色已修改", "success");
      setRoleMember(null);
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  return (
    <ListPageLayout className="gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-foreground">成员管理</h1>
        <div className="flex flex-wrap items-center gap-2">
          <KeywordSearch
            value={filters.keyword}
            placeholder="搜索成员"
            onChange={(value) => setFilters((current) => ({ ...current, keyword: value }))}
            onSearch={() => setFilters((current) => ({ ...current }))}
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
        <Button variant="outline" onClick={() => void listQuery.refetch()}>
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
          <div className="overflow-x-auto rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>成员</TableHead>
                  <TableHead>Staff 署名</TableHead>
                  <TableHead>角色</TableHead>
                  <TableHead>入组时间</TableHead>
                  <TableHead>最近活跃</TableHead>
                  <TableHead>任务提交数</TableHead>
                  <TableHead>接取任务</TableHead>
                  <TableHead>状态</TableHead>
                  <TableHead className="text-right">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((member) => {
                  const disabled = member.status === "DISABLED";
                  return (
                    <TableRow key={member.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          {member.avatarUrl ? (
                            <RemoteImage
                              src={member.avatarUrl}
                              alt=""
                              className="size-6 rounded-full"
                              fallback={
                                <span className="text-sm font-medium">
                                  {memberName(member).slice(0, 1)}
                                </span>
                              }
                            />
                          ) : (
                            <div className="flex size-6 items-center justify-center rounded-full bg-muted text-sm font-medium text-muted-foreground">
                              {memberName(member).slice(0, 1)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="truncate font-medium text-foreground">
                              {memberName(member)}
                            </div>
                            <div className="truncate text-xs text-muted-foreground">
                              {member.username || member.userId}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {member.staffName?.trim() || "-"}
                      </TableCell>
                      <TableCell>{organizationMemberRoleLabel(member.orgRole)}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDate(member.joinedAt)}
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatDate(member.lastSubmittedAt)}
                      </TableCell>
                      <TableCell>{member.submitCount}</TableCell>
                      <TableCell>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="min-w-24 justify-between gap-2"
                          aria-label={`查看${memberName(member)}的 ${member.claimedTaskCount} 项接取任务`}
                          aria-haspopup="dialog"
                          aria-expanded={claimedTaskMember?.id === member.id}
                          onClick={() => handleOpenClaimedTasks(member)}
                        >
                          <span className="tabular-nums">{member.claimedTaskCount} 项</span>
                          <span className="text-muted-foreground">查看</span>
                          <ChevronRight data-icon="inline-end" aria-hidden="true" />
                        </Button>
                      </TableCell>
                      <TableCell>
                        <Badge variant={disabled ? "secondary" : "outline"}>
                          {disabled ? "已禁用" : "已启用"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {canEditOrganizationMemberRole(
                            getSessionSnapshot().role,
                            member.orgRole,
                          ) ? (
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
            <DialogTitle>
              {detailMember ? `${memberName(detailMember)}的提交统计` : "提交统计"}
            </DialogTitle>
          </DialogHeader>
          {detailQuery.isError && !detailQuery.data ? (
            <Button onClick={() => void detailQuery.refetch()}>加载失败，重试</Button>
          ) : detailLoading ? (
            <div className="flex min-h-24 items-center justify-center text-sm text-muted-foreground">
              <Loader2 className="mr-2 size-4 animate-spin" />
              正在加载统计...
            </div>
          ) : submitCounts.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">暂无提交记录</p>
          ) : (
            <div className="flex max-h-80 flex-col gap-2 overflow-y-auto">
              {submitCounts.map((item) => (
                <div key={item.baseTaskId} className="grid grid-cols-2 items-center gap-3 text-sm">
                  <span className="truncate text-foreground">
                    {item.baseTaskName || item.baseTaskId}
                  </span>
                  <span className="text-right tabular-nums text-muted-foreground">
                    {item.submitCount} 次
                  </span>
                </div>
              ))}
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
            <DialogTitle>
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
                              state={{ listReturnTo: location.pathname + location.search }}
                              className="flex min-w-0 items-center gap-3 rounded-lg border px-3 py-2 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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

      <Dialog open={roleMember !== null} onOpenChange={(open) => !open && setRoleMember(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>调整成员角色</DialogTitle>
            <DialogDescription>
              {roleMember ? `为「${memberName(roleMember)}」设置当前组织内的角色。` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4">
            <Label htmlFor="member-role">组织角色</Label>
            <Select
              value={selectedRole}
              onValueChange={(value) => {
                if (!value) return;
                setSelectedRole(value as OrgMemberRole);
              }}
            >
              <SelectTrigger id="member-role" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ORG_ADMIN">组织管理员</SelectItem>
                <SelectItem value="ORG_USER">普通用户</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setRoleMember(null)}
              disabled={savingRole}
            >
              取消
            </Button>
            <Button type="button" onClick={() => void handleRoleChange()} disabled={savingRole}>
              {savingRole && <Loader2 className="size-4 animate-spin" />}
              保存
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ListPageLayout>
  );
}

export default function OrganizationMembersPage() {
  return (
    <OrganizationAdminGuard>
      <OrganizationMembersContent />
    </OrganizationAdminGuard>
  );
}
