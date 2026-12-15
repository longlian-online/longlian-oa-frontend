import { useState } from "react";
import { Copy, Hash, Repeat, Ticket, TicketX } from "lucide-react";

import { createJoinInviteCode, revokeJoinInviteCode } from "@/api/organizationAdmin";
import CenteredLoading from "@/components/CenteredLoading";
import { DocFieldRow } from "@/components/DocForm";
import EmptyState from "@/components/EmptyState";
import FilterSelectContent from "@/components/FilterSelectContent";
import InviteExpiryField from "@/components/InviteExpiryField";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
import ListPageLayout from "@/components/ListPageLayout";
import PaginationBar from "@/components/PaginationBar";
import StableButtonLabel from "@/components/StableButtonLabel";
import { $tip } from "@/components/tip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useApiMutation, useApiQuery } from "@/hooks/queries/useApiQuery";
import { useConfirm } from "@/hooks/useConfirm";
import { usePageQuery } from "@/hooks/usePageQuery";
import { useListQueryState } from "@/hooks/useListQueryState";
import { DOC_INPUT_CLASS, DOC_SELECT_TRIGGER_CLASS } from "@/lib/formStyles";
import { trackEvent } from "@/lib/analytics";
import { formatDate, formatNumber, middleTruncate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { defaultInviteExpiry, toInviteExpiredAt } from "@/lib/inviteExpiry";
import {
  ORGANIZATION_ADMIN_PAGE_SIZE as PAGE_SIZE,
  organizationInviteCodesQuery,
} from "@/queries/organizationAdmin";
import type { JoinInviteCodeStatus, JoinInviteCodeVO } from "@/types/organizationAdmin";

type UsageMode = "unlimited" | "limited";
type StatusFilter = JoinInviteCodeStatus | "";

const MAX_INVITE_USES = 2_147_483_647;

function usageLabel(invite: JoinInviteCodeVO): string {
  if (invite.maxUses == null) {
    return invite.useCount > 0 ? `已用 ${formatNumber(invite.useCount)} 次 · 不限` : "不限次数";
  }
  return `${formatNumber(invite.useCount)} / ${formatNumber(invite.maxUses)}`;
}

function OrganizationInvitesContent(): React.JSX.Element {
  const confirm = useConfirm();
  const [page, setPage] = usePageQuery();
  const [{ status }, update] = useListQueryState<{ status: StatusFilter }>(
    { status: "" },
    { status: ["", "PENDING", "USED"] },
  );
  const [usageMode, setUsageMode] = useState<UsageMode>("limited");
  const [maxUses, setMaxUses] = useState("1");
  const [expiredAt, setExpiredAt] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [copyingId, setCopyingId] = useState<string | null>(null);
  const listQuery = useApiQuery(organizationInviteCodesQuery(status, page));
  const invites = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;
  const createMutation = useApiMutation<
    Awaited<ReturnType<typeof createJoinInviteCode>>,
    Parameters<typeof createJoinInviteCode>
  >({
    mutationFn: (args) => createJoinInviteCode(...args),
    invalidate: [["joinInviteCodes"]],
  });
  const revokeMutation = useApiMutation<
    Awaited<ReturnType<typeof revokeJoinInviteCode>>,
    Parameters<typeof revokeJoinInviteCode>
  >({
    mutationFn: (args) => revokeJoinInviteCode(...args),
    invalidate: [["joinInviteCodes"]],
  });

  function handleCreateOpenChange(open: boolean): void {
    if (createMutation.isPending) return;
    if (open) {
      setUsageMode("limited");
      setMaxUses("1");
      setExpiredAt(defaultInviteExpiry());
    }
    setCreateOpen(open);
  }

  async function handleCreate(): Promise<void> {
    const selectedExpiry = toInviteExpiredAt(expiredAt);
    if (!selectedExpiry) {
      $tip("请选择晚于当前时间的到期时间", "error");
      return;
    }
    const limited = usageMode === "limited";
    const parsed = Number(maxUses);
    if (limited && (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_INVITE_USES)) {
      $tip("使用次数必须为有效正整数", "error");
      return;
    }
    try {
      const created = await createMutation.mutateAsync([
        limited ? { expiredAt: selectedExpiry, maxUses: parsed } : { expiredAt: selectedExpiry },
      ]);
      trackEvent("org_admin_review", { action: "create_invite" });
      $tip(
        created.inviteCode
          ? `邀请码 ${middleTruncate(created.inviteCode, 20, 6)} 已生成`
          : "邀请码已生成",
        "success",
      );
      setPage(1);
      setCreateOpen(false);
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  async function handleCopy(invite: JoinInviteCodeVO): Promise<void> {
    setCopyingId(invite.id);
    try {
      await navigator.clipboard.writeText(invite.inviteCode);
      $tip("邀请码已复制", "success");
    } catch {
      $tip("复制失败，请手动复制邀请码", "error");
    } finally {
      setCopyingId(null);
    }
  }

  async function handleRevoke(invite: JoinInviteCodeVO): Promise<void> {
    const confirmed = await confirm({
      title: "失效邀请码？",
      description: `失效后「${invite.inviteCode}」会从列表移除，不能再用于加入组织，也不能恢复。`,
      confirmText: "失效",
      variant: "destructive",
    });
    if (!confirmed) return;
    try {
      await revokeMutation.mutateAsync([invite.id]);
      $tip("邀请码已失效", "success");
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  return (
    <ListPageLayout className="gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">邀请码</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={status || "ALL"}
            onValueChange={(value) => {
              if (value !== "ALL" && value !== "PENDING" && value !== "USED") return;
              update({ status: value === "ALL" ? "" : value });
            }}
          >
            <SelectTrigger aria-label="状态" className="w-36">
              <SelectValue>
                {status === "PENDING" ? "待使用" : status === "USED" ? "已用尽" : "全部状态"}
              </SelectValue>
            </SelectTrigger>
            <FilterSelectContent>
              <SelectItem value="ALL">全部状态</SelectItem>
              <SelectItem value="PENDING">待使用</SelectItem>
              <SelectItem value="USED">已用尽</SelectItem>
            </FilterSelectContent>
          </Select>
          <Button onClick={() => handleCreateOpenChange(true)}>
            <Ticket className="size-4" />
            生成邀请码
          </Button>
        </div>
      </div>

      <Dialog open={createOpen} onOpenChange={handleCreateOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>生成邀请码</DialogTitle>
          </DialogHeader>
          <div className="@container flex flex-col gap-0.5">
            <DocFieldRow
              label="使用规则"
              htmlFor="invite-usage-mode"
              icon={<Repeat className="size-3.5" />}
              compact
            >
              <Select
                value={usageMode}
                disabled={createMutation.isPending}
                onValueChange={(value) => {
                  if (value !== "unlimited" && value !== "limited") return;
                  setUsageMode(value);
                }}
              >
                <SelectTrigger
                  id="invite-usage-mode"
                  className={cn(DOC_SELECT_TRIGGER_CLASS, "w-full")}
                >
                  <SelectValue>{usageMode === "limited" ? "指定次数" : "不限次数"}</SelectValue>
                </SelectTrigger>
                <FilterSelectContent>
                  <SelectItem value="unlimited">不限次数</SelectItem>
                  <SelectItem value="limited">指定次数</SelectItem>
                </FilterSelectContent>
              </Select>
            </DocFieldRow>
            {usageMode === "limited" ? (
              <DocFieldRow
                label="使用次数"
                htmlFor="invite-max-uses"
                icon={<Hash className="size-3.5" />}
                compact
              >
                <Input
                  id="invite-max-uses"
                  inputMode="numeric"
                  maxLength={9}
                  value={maxUses}
                  disabled={createMutation.isPending}
                  className={cn(DOC_INPUT_CLASS, "tabular-nums")}
                  onChange={(event) => setMaxUses(event.target.value.replace(/\D/g, ""))}
                />
              </DocFieldRow>
            ) : null}
            <InviteExpiryField
              value={expiredAt}
              disabled={createMutation.isPending}
              onChange={setExpiredAt}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-full"
              disabled={createMutation.isPending}
              onClick={() => handleCreateOpenChange(false)}
            >
              取消
            </Button>
            <Button
              className="rounded-full"
              disabled={createMutation.isPending}
              onClick={() => void handleCreate()}
            >
              <StableButtonLabel active="生成邀请码" loading={createMutation.isPending} />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {listQuery.isError && !listQuery.data ? (
        <Button variant="outline" onClick={() => void listQuery.refetch()}>
          加载失败，重试
        </Button>
      ) : loading ? (
        <CenteredLoading message="正在加载邀请码..." />
      ) : invites.length === 0 ? (
        <EmptyState
          icon={<Ticket className="size-5 text-muted-foreground" />}
          title="暂无邀请码"
          description="生成后会显示在这里。手动失效的邀请码不再展示。"
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
            <Table className="min-w-[48rem] table-fixed">
              <TableHeader>
                <TableRow className="bg-muted/35 hover:bg-muted/35">
                  <TableHead className="w-[20%] pl-5 text-xs font-medium text-muted-foreground">
                    邀请码
                  </TableHead>
                  <TableHead className="w-[14%] text-xs font-medium text-muted-foreground">
                    使用情况
                  </TableHead>
                  <TableHead className="w-[20%] text-xs font-medium text-muted-foreground">
                    到期时间
                  </TableHead>
                  <TableHead className="w-[12%] text-xs font-medium text-muted-foreground">
                    状态
                  </TableHead>
                  <TableHead className="w-[20%] text-xs font-medium text-muted-foreground">
                    创建时间
                  </TableHead>
                  <TableHead className="w-[14%] pr-5 text-right text-xs font-medium text-muted-foreground">
                    操作
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invites.map((invite) => (
                  <TableRow key={invite.id} className="hover:bg-muted/25">
                    <TableCell className="py-3.5 pl-5">
                      <code
                        title={invite.inviteCode}
                        className="rounded-md bg-muted/60 px-2 py-0.5 font-mono font-semibold tracking-wider text-foreground tabular-nums"
                      >
                        {middleTruncate(invite.inviteCode, 22, 6)}
                      </code>
                    </TableCell>
                    <TableCell className="py-3.5 text-muted-foreground tabular-nums">
                      {usageLabel(invite)}
                    </TableCell>
                    <TableCell className="py-3.5 text-muted-foreground tabular-nums">
                      {formatDate(invite.expiredAt)}
                    </TableCell>
                    <TableCell className="py-3.5">
                      <Badge
                        variant="outline"
                        className={
                          invite.status === "USED"
                            ? "border-border bg-muted/70 text-muted-foreground"
                            : "border-status-success/20 bg-status-success-soft text-status-success"
                        }
                      >
                        {invite.status === "USED" ? "已用尽" : "待使用"}
                      </Badge>
                    </TableCell>
                    <TableCell className="py-3.5 text-muted-foreground tabular-nums">
                      {formatDate(invite.createdAt)}
                    </TableCell>
                    <TableCell className="py-3.5 pr-5 text-right">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={copyingId === invite.id}
                          onClick={() => void handleCopy(invite)}
                        >
                          <Copy className="size-4" />
                          复制
                        </Button>
                        {invite.status === "PENDING" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            disabled={revokeMutation.isPending}
                            onClick={() => void handleRevoke(invite)}
                          >
                            <TicketX className="size-4" />
                            失效
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <PaginationBar
            variant="page"
            unit="个邀请码"
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            disabled={loading}
            onPageChange={setPage}
          />
        </>
      )}
    </ListPageLayout>
  );
}

export default function OrganizationInvitesPage(): React.JSX.Element {
  return (
    <OrganizationAdminGuard>
      <OrganizationInvitesContent />
    </OrganizationAdminGuard>
  );
}
