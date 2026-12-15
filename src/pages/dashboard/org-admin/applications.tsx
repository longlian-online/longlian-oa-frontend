import { useState, type ComponentProps, type ComponentType } from "react";
import { Check, Clock3, UserRound, X } from "lucide-react";

import { useApiQuery, useApiMutation } from "@/hooks/queries/useApiQuery";
import { usePageQuery } from "@/hooks/usePageQuery";
import { useListQueryState, useListSearchDraft } from "@/hooks/useListQueryState";
import { reviewJoinApplication } from "@/api/organizationAdmin";
import CenteredLoading from "@/components/CenteredLoading";
import EmptyState from "@/components/EmptyState";
import KeywordSearch from "@/components/KeywordSearch";
import ListPageLayout from "@/components/ListPageLayout";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DOC_TEXTAREA_CLASS } from "@/lib/formStyles";
import { trackEvent } from "@/lib/analytics";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

import {
  ORGANIZATION_ADMIN_PAGE_SIZE as PAGE_SIZE,
  organizationApplicationsQuery,
} from "@/queries/organizationAdmin";
import type { JoinApplicationReviewDTO, JoinApplicationVO } from "@/types/organizationAdmin";

const ClearableKeywordSearch: ComponentType<
  ComponentProps<typeof KeywordSearch> & { onClear?: () => void }
> = KeywordSearch;

function applicationName(application: JoinApplicationVO): string {
  return application.nickname?.trim() || application.username?.trim() || application.userId;
}

type ReviewAction = Extract<JoinApplicationReviewDTO["applicationStatus"], "APPROVED" | "REJECTED">;

function OrganizationApplicationsContent() {
  const reviewJoinApplicationMutation = useApiMutation<
    Awaited<ReturnType<typeof reviewJoinApplication>>,
    Parameters<typeof reviewJoinApplication>
  >({
    mutationFn: (args) => reviewJoinApplication(...args),
    invalidate: [["applications"], ["members"], ["memberSubmitCounts"], ["currentUser"]],
  });
  const [{ keyword }, update] = useListQueryState({ keyword: "" });
  const [searchText, setSearchText] = useListSearchDraft(keyword);
  const [page, setPage] = usePageQuery();
  const [reviewing, setReviewing] = useState<JoinApplicationVO | null>(null);
  const [reviewAction, setReviewAction] = useState<ReviewAction>("APPROVED");
  const [reviewRemark, setReviewRemark] = useState("");
  const reviewLoading = reviewJoinApplicationMutation.isPending;

  const listQuery = useApiQuery(organizationApplicationsQuery(keyword, page));
  const applications = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const loading = listQuery.isLoading;

  function handleSearch(): void {
    update({ keyword: searchText.trim() });
  }

  function handleClearSearch(): void {
    setSearchText("");
    update({ keyword: "" });
  }

  function openReview(application: JoinApplicationVO, action: ReviewAction): void {
    setReviewing(application);
    setReviewAction(action);
    setReviewRemark("");
  }

  async function handleReview(): Promise<void> {
    try {
      if (!reviewing) return;
      await reviewJoinApplicationMutation.mutateAsync([
        reviewing.id,
        {
          applicationStatus: reviewAction,
          reviewRemark: reviewRemark.trim() || undefined,
        },
      ]);
      trackEvent("org_admin_review", {
        action: reviewAction === "APPROVED" ? "approve_join" : "reject_join",
      });
      $tip(reviewAction === "APPROVED" ? "已通过入组申请" : "已拒绝入组申请", "success");
      setReviewing(null);
    } catch {
      /* QueryClient 统一显示最终错误，草稿保留。 */
    }
  }

  return (
    <ListPageLayout className="gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">入组申请</h1>
        <div className="flex items-center gap-2">
          <ClearableKeywordSearch
            value={searchText}
            placeholder="搜索申请人"
            onChange={setSearchText}
            onSearch={handleSearch}
            onClear={handleClearSearch}
          />
        </div>
      </div>

      {listQuery.isError && !listQuery.data ? (
        <Button variant="outline" className="w-fit" onClick={() => void listQuery.refetch()}>
          加载失败，重试
        </Button>
      ) : loading ? (
        <CenteredLoading message="正在加载申请..." />
      ) : applications.length === 0 ? (
        <EmptyState
          icon={<Clock3 className="size-5 text-muted-foreground" />}
          title="暂无入组申请"
          description="当前没有待审核的入组申请。"
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
            <Table className="min-w-[40rem] table-fixed">
              <TableHeader>
                <TableRow className="bg-muted/35 hover:bg-muted/35">
                  <TableHead className="w-[40%] pl-5 text-xs font-medium text-muted-foreground">
                    申请人
                  </TableHead>
                  <TableHead className="w-[24%] text-xs font-medium text-muted-foreground">
                    申请时间
                  </TableHead>
                  <TableHead className="w-[14%] text-xs font-medium text-muted-foreground">
                    状态
                  </TableHead>
                  <TableHead className="w-[22%] pr-5 text-right text-xs font-medium text-muted-foreground">
                    操作
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {applications.map((application) => {
                  const displayName = applicationName(application);
                  const subLabel = application.username?.trim() || application.userId;
                  return (
                    <TableRow key={application.id} className="hover:bg-muted/25">
                      <TableCell className="max-w-52 py-3.5 pl-5">
                        <div className="flex min-w-0 items-center gap-3">
                          {application.avatarUrl ? (
                            <RemoteImage
                              src={application.avatarUrl}
                              alt=""
                              className="size-7 shrink-0 rounded-full ring-1 ring-border"
                              fallback={<UserRound className="size-4" />}
                            />
                          ) : (
                            <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
                              <UserRound className="size-4" />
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
                      <TableCell className="py-3.5 text-muted-foreground tabular-nums">
                        {formatDate(application.appliedAt)}
                      </TableCell>
                      <TableCell className="py-3.5">
                        <Badge
                          variant="outline"
                          className="border-status-warning/25 bg-status-warning-soft text-status-warning"
                        >
                          待审核
                        </Badge>
                      </TableCell>
                      <TableCell className="py-3.5 pr-5 text-right">
                        <div className="flex justify-end gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => openReview(application, "APPROVED")}
                          >
                            <Check className="size-4" />
                            通过
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => openReview(application, "REJECTED")}
                          >
                            <X className="size-4" />
                            拒绝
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
            unit="条申请"
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            disabled={loading}
            onPageChange={setPage}
          />
        </>
      )}

      <Dialog open={reviewing !== null} onOpenChange={(open) => !open && setReviewing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {reviewAction === "APPROVED" ? "通过入组申请" : "拒绝入组申请"}
            </DialogTitle>
            {reviewing ? (
              <DialogDescription className="wrap-anywhere">
                申请人：{applicationName(reviewing)}
                {reviewing.username?.trim() &&
                reviewing.username.trim() !== applicationName(reviewing)
                  ? `（@${reviewing.username.trim()}）`
                  : ""}
              </DialogDescription>
            ) : null}
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Textarea
              value={reviewRemark}
              aria-label="审核备注"
              className={cn(DOC_TEXTAREA_CLASS, "min-h-24")}
              maxLength={200}
              onChange={(event) => setReviewRemark(event.target.value)}
            />
            <div className="text-right text-xs text-muted-foreground tabular-nums">
              {reviewRemark.length} / 200
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={() => setReviewing(null)}
            >
              取消
            </Button>
            <Button
              type="button"
              variant={reviewAction === "REJECTED" ? "destructive" : "default"}
              className="rounded-full"
              disabled={reviewLoading}
              onClick={() => void handleReview()}
            >
              <StableButtonLabel
                active={`确认${reviewAction === "APPROVED" ? "通过" : "拒绝"}`}
                loading={reviewLoading}
              />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ListPageLayout>
  );
}

export default function OrganizationApplicationsPage() {
  return (
    <OrganizationAdminGuard>
      <OrganizationApplicationsContent />
    </OrganizationAdminGuard>
  );
}
