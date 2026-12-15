import { useState } from "react";
import { Link, useLocation } from "react-router";
import { Check, Clock3, ExternalLink, X } from "lucide-react";

import { reviewDeletionRequest } from "@/api/organizationAdmin";
import CenteredLoading from "@/components/CenteredLoading";
import EmptyState from "@/components/EmptyState";
import ListPageLayout from "@/components/ListPageLayout";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
import PaginationBar from "@/components/PaginationBar";
import { $tip } from "@/components/tip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { trackEvent } from "@/lib/analytics";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  ORGANIZATION_ADMIN_PAGE_SIZE as PAGE_SIZE,
  organizationDeletionRequestsQuery,
} from "@/queries/organizationAdmin";
import type { DeletionRequestVO } from "@/types/organizationAdmin";

function targetPath(request: DeletionRequestVO): string {
  if (request.targetType === "ITEM") {
    return `/dashboard/planning/${request.projectId}/items/${request.targetId}`;
  }
  return `/dashboard/planning/${request.projectId}`;
}

function DeletionRequestsContent() {
  const location = useLocation();
  const confirm = useConfirm();
  const [page, setPage] = usePageQuery();
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const listQuery = useApiQuery(organizationDeletionRequestsQuery(page));
  const requests = listQuery.data?.list ?? [];
  const total = listQuery.data?.total ?? 0;
  const reviewMutation = useApiMutation({
    mutationFn: (input: { id: string; status: "APPROVED" | "REJECTED" }) =>
      reviewDeletionRequest(input.id, { status: input.status }),
    invalidate: [["deletionRequests"], ["projects"], ["items"], ["workshop"], ["plaza"]],
  });

  function toggleReason(id: string): void {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function review(
    request: DeletionRequestVO,
    status: "APPROVED" | "REJECTED",
  ): Promise<void> {
    if (status === "APPROVED") {
      const targetLabel = request.targetType === "ITEM" ? "项目" : "企划";
      const requestTitle = request.title?.trim() || "未命名";
      const reasonText = request.reason?.trim();
      const confirmed = await confirm({
        title: `通过删除${targetLabel}申请？`,
        description: reasonText
          ? `通过后将永久删除${targetLabel}「${requestTitle}」。申请原因：${reasonText}`
          : `通过后将永久删除${targetLabel}「${requestTitle}」。`,
        confirmText: "通过并删除",
        variant: "destructive",
      });
      if (!confirmed) return;
    }
    try {
      await reviewMutation.mutateAsync({ id: request.id, status });
      trackEvent("org_admin_review", {
        action: status === "APPROVED" ? "approve_delete" : "reject_delete",
      });
      $tip(status === "APPROVED" ? "已通过并删除" : "已拒绝删除申请", "success");
      if (requests.length === 1 && page > 1) setPage(page - 1);
    } catch {
      /* QueryClient 统一显示最终错误。 */
    }
  }

  return (
    <ListPageLayout className="gap-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">删除请求</h1>
      </div>
      {listQuery.isError && !listQuery.data ? (
        <Button variant="outline" className="w-fit" onClick={() => void listQuery.refetch()}>
          加载失败，重试
        </Button>
      ) : listQuery.isLoading ? (
        <CenteredLoading message="正在加载删除请求..." />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={<Clock3 className="size-5 text-muted-foreground" />}
          title="暂无删除请求"
          description="当前没有待审核的删除申请。"
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
            <Table className="min-w-[54rem] table-fixed">
              <TableHeader>
                <TableRow className="bg-muted/35 hover:bg-muted/35">
                  <TableHead className="w-[10%] pl-5 text-xs font-medium text-muted-foreground">
                    类型
                  </TableHead>
                  <TableHead className="w-[20%] text-xs font-medium text-muted-foreground">
                    名称
                  </TableHead>
                  <TableHead className="w-[28%] text-xs font-medium text-muted-foreground">
                    原因
                  </TableHead>
                  <TableHead className="w-[12%] text-xs font-medium text-muted-foreground">
                    申请人
                  </TableHead>
                  <TableHead className="w-[16%] text-xs font-medium text-muted-foreground">
                    申请时间
                  </TableHead>
                  <TableHead className="w-[14%] pr-5 text-right text-xs font-medium text-muted-foreground">
                    操作
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((request) => {
                  const requestTitle = request.title?.trim() || "—";
                  const reasonText = request.reason?.trim() || "";
                  const requesterName = request.requesterName?.trim() || "—";
                  const canExpandReason = reasonText.length > 60;
                  const isReasonExpanded = expandedIds.has(request.id);
                  return (
                    <TableRow key={request.id} className="hover:bg-muted/25">
                      <TableCell className="py-3.5 pl-5">
                        <Badge
                          variant="outline"
                          className="border-border bg-muted/60 text-foreground"
                        >
                          {request.targetType === "ITEM" ? "项目" : "企划"}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className="max-w-48 truncate py-3.5 font-medium text-foreground"
                        title={requestTitle}
                      >
                        {requestTitle}
                      </TableCell>
                      <TableCell className="max-w-80 py-3.5 whitespace-normal text-muted-foreground">
                        {reasonText ? (
                          <div className="flex flex-col items-start gap-1">
                            <p
                              title={reasonText}
                              className={cn("wrap-anywhere", !isReasonExpanded && "line-clamp-2")}
                            >
                              {reasonText}
                            </p>
                            {canExpandReason ? (
                              <button
                                type="button"
                                className="cursor-pointer text-xs font-medium text-primary underline-offset-4 hover:underline"
                                onClick={() => toggleReason(request.id)}
                              >
                                {isReasonExpanded ? "收起" : "展开"}
                              </button>
                            ) : null}
                          </div>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell
                        className="max-w-36 truncate py-3.5 text-muted-foreground"
                        title={requesterName}
                      >
                        {requesterName}
                      </TableCell>
                      <TableCell className="py-3.5 text-muted-foreground tabular-nums">
                        {formatDate(request.createdAt)}
                      </TableCell>
                      <TableCell className="py-3.5 pr-5 text-right">
                        <div className="flex justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="sm"
                            nativeButton={false}
                            render={
                              <Link
                                to={targetPath(request)}
                                state={{
                                  ...location.state,
                                  listReturnTo: location.pathname + location.search,
                                }}
                              />
                            }
                          >
                            <ExternalLink className="size-4" />
                            查看
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={reviewMutation.isPending}
                            onClick={() => void review(request, "APPROVED")}
                          >
                            <Check className="size-4" />
                            通过
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            disabled={reviewMutation.isPending}
                            onClick={() => void review(request, "REJECTED")}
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
            disabled={listQuery.isLoading}
            onPageChange={setPage}
          />
        </>
      )}
    </ListPageLayout>
  );
}

export default function OrganizationDeletionRequestsPage() {
  return (
    <OrganizationAdminGuard>
      <DeletionRequestsContent />
    </OrganizationAdminGuard>
  );
}
