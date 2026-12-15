import { Fragment, useState, type ReactElement } from "react";
import { RotateCw } from "lucide-react";

import { ApiError } from "@/api/apiError";
import { replayOrgWebhookDelivery } from "@/api/orgWebhook";
import CenteredLoading from "@/components/CenteredLoading";
import PaginationBar from "@/components/PaginationBar";
import { $tip } from "@/components/tip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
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
import { useApiMutation, useApiQuery } from "@/hooks/queries/useApiQuery";
import { trackEvent } from "@/lib/analytics";
import { formatDate, formatDurationMs, formatNumber } from "@/lib/format";
import { orgWebhookDeliveriesQuery } from "@/queries/orgWebhook";
import {
  WEBHOOK_ALL_EVENT_LABELS,
  WEBHOOK_EVENT_GROUPS,
  type OrgWebhookDeliveryVO,
  type OrgWebhookEndpointVO,
  type WebhookDeliveryStatus,
} from "@/types/orgWebhook";

const PAGE_SIZE = 10;

const DELIVERY_STATUS_META: Record<WebhookDeliveryStatus, { label: string; badgeClass: string }> = {
  PENDING: {
    label: "待投递",
    badgeClass: "border-status-warning/25 bg-status-warning-soft text-status-warning",
  },
  PROCESSING: {
    label: "投递中",
    badgeClass: "border-status-info/25 bg-status-info-soft text-status-info",
  },
  SENT: {
    label: "已投递",
    badgeClass: "border-status-success/20 bg-status-success-soft text-status-success",
  },
  FAILED: {
    label: "投递失败",
    badgeClass: "border-status-danger/25 bg-status-danger-soft text-status-danger",
  },
  SKIPPED: {
    label: "已跳过",
    badgeClass: "border-border bg-muted/70 text-muted-foreground",
  },
};

const FALLBACK_DELIVERY_STATUS_META = {
  label: "未知状态",
  badgeClass: "border-border bg-muted/70 text-muted-foreground",
};

const ALL_EVENT_OPTIONS = WEBHOOK_EVENT_GROUPS.flatMap((group) => group.options);

function formatJsonPreview(raw: string | null): string {
  if (!raw) return "-";
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export default function WebhookDeliveriesDialog({
  endpoint,
  onClose,
}: {
  endpoint: OrgWebhookEndpointVO | null;
  onClose: () => void;
}): ReactElement {
  const [statusFilter, setStatusFilter] = useState<WebhookDeliveryStatus | "ALL">("ALL");
  const [eventFilter, setEventFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const endpointId = endpoint?.id ?? "";
  const queryParams = {
    status: statusFilter === "ALL" ? undefined : statusFilter,
    eventType: eventFilter === "ALL" ? undefined : eventFilter,
    pageNum: page,
    pageSize: PAGE_SIZE,
  };
  const deliveriesQuery = useApiQuery({
    ...orgWebhookDeliveriesQuery(endpointId, queryParams),
    enabled: endpoint !== null,
  });

  const replayMutation = useApiMutation({
    mutationFn: replayOrgWebhookDelivery,
    invalidate: [["orgWebhookDeliveries", endpointId]],
  });

  const rows: OrgWebhookDeliveryVO[] = deliveriesQuery.data?.list ?? [];
  const total = deliveriesQuery.data?.total ?? 0;

  async function handleReplay(delivery: OrgWebhookDeliveryVO): Promise<void> {
    try {
      await replayMutation.mutateAsync(delivery.id);
      trackEvent("org_webhook_action", { action: "replay_delivery" });
      $tip("已重新加入投递队列", "success");
    } catch (error) {
      if (error instanceof ApiError) {
        error.silence();
        $tip(error.message, "error");
      } else {
        $tip("重放失败，请稍后重试", "error");
      }
    }
  }

  return (
    <Dialog
      open={endpoint !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{endpoint ? `${endpoint.name} · 投递日志` : "投递日志"}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={statusFilter}
            onValueChange={(value) => {
              setStatusFilter((value as WebhookDeliveryStatus | "ALL") ?? "ALL");
              setPage(1);
              setExpandedId(null);
            }}
          >
            <SelectTrigger className="w-36" aria-label="按投递状态筛选">
              <SelectValue>
                {statusFilter === "ALL"
                  ? "全部状态"
                  : (DELIVERY_STATUS_META[statusFilter]?.label ?? statusFilter)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">全部状态</SelectItem>
              <SelectItem value="PENDING">待投递</SelectItem>
              <SelectItem value="PROCESSING">投递中</SelectItem>
              <SelectItem value="SENT">已投递</SelectItem>
              <SelectItem value="FAILED">投递失败</SelectItem>
              <SelectItem value="SKIPPED">已跳过</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={eventFilter}
            onValueChange={(value) => {
              setEventFilter(value ?? "ALL");
              setPage(1);
              setExpandedId(null);
            }}
          >
            <SelectTrigger className="w-52" aria-label="按事件类型筛选">
              <SelectValue>
                {eventFilter === "ALL"
                  ? "全部事件"
                  : (WEBHOOK_ALL_EVENT_LABELS[eventFilter] ?? eventFilter)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">全部事件</SelectItem>
              {ALL_EVENT_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            variant="outline"
            size="sm"
            disabled={deliveriesQuery.isFetching}
            onClick={() => void deliveriesQuery.refetch()}
          >
            <RotateCw aria-hidden="true" />
            刷新
          </Button>
        </div>

        {deliveriesQuery.isLoading ? (
          <CenteredLoading message="正在加载投递日志..." />
        ) : deliveriesQuery.isError ? (
          <Button
            variant="outline"
            className="w-fit"
            onClick={() => void deliveriesQuery.refetch()}
          >
            加载失败，重试
          </Button>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">暂无投递记录</p>
        ) : (
          <div className="max-h-[60vh] overflow-auto rounded-2xl border border-border bg-card">
            <Table className="min-w-[48rem] table-fixed">
              <TableHeader>
                <TableRow className="bg-muted/35 hover:bg-muted/35">
                  <TableHead className="w-[18%] pl-4 text-xs font-medium text-muted-foreground">
                    时间
                  </TableHead>
                  <TableHead className="w-[26%] text-xs font-medium text-muted-foreground">
                    事件
                  </TableHead>
                  <TableHead className="w-[12%] text-xs font-medium text-muted-foreground">
                    状态
                  </TableHead>
                  <TableHead className="w-[10%] text-xs font-medium text-muted-foreground">
                    HTTP
                  </TableHead>
                  <TableHead className="w-[10%] text-xs font-medium text-muted-foreground">
                    耗时
                  </TableHead>
                  <TableHead className="w-[8%] text-xs font-medium text-muted-foreground">
                    次数
                  </TableHead>
                  <TableHead className="w-[16%] pr-4 text-right text-xs font-medium text-muted-foreground">
                    操作
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((delivery) => {
                  const statusMeta = DELIVERY_STATUS_META[delivery.status] ?? {
                    ...FALLBACK_DELIVERY_STATUS_META,
                    label: delivery.status || FALLBACK_DELIVERY_STATUS_META.label,
                  };
                  const isExpanded = expandedId === delivery.id;
                  const canReplay = delivery.status === "FAILED" || delivery.status === "SKIPPED";
                  return (
                    <Fragment key={delivery.id}>
                      <TableRow className="hover:bg-muted/25">
                        <TableCell className="py-3 pl-4 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                          {formatDate(delivery.createdAt)}
                        </TableCell>
                        <TableCell className="py-3">
                          <div className="flex flex-col">
                            <span className="text-sm font-medium text-foreground">
                              {WEBHOOK_ALL_EVENT_LABELS[delivery.eventType] ?? delivery.eventType}
                            </span>
                            <span className="font-mono text-xs text-muted-foreground">
                              {delivery.eventId}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="py-3">
                          <Badge variant="outline" className={statusMeta.badgeClass}>
                            {statusMeta.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-3 text-xs tabular-nums">
                          {delivery.httpStatus ?? "-"}
                        </TableCell>
                        <TableCell className="py-3 text-xs text-muted-foreground tabular-nums">
                          {formatDurationMs(delivery.durationMs)}
                        </TableCell>
                        <TableCell className="py-3 text-xs tabular-nums">
                          {formatNumber(delivery.attemptCount)}
                        </TableCell>
                        <TableCell className="py-3 pr-4 text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setExpandedId(isExpanded ? null : delivery.id)}
                            >
                              {isExpanded ? "收起" : "详情"}
                            </Button>
                            {canReplay ? (
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={replayMutation.isPending}
                                onClick={() => void handleReplay(delivery)}
                              >
                                重放
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                      {isExpanded ? (
                        <TableRow>
                          <TableCell colSpan={7} className="bg-muted/40 p-3 whitespace-normal">
                            <div className="flex min-w-0 flex-col gap-2 text-xs">
                              {delivery.lastError ? (
                                <div className="min-w-0">
                                  <span className="font-medium text-destructive">错误信息：</span>
                                  <span className="wrap-anywhere">{delivery.lastError}</span>
                                </div>
                              ) : null}
                              {delivery.nextRetryAt ? (
                                <div>
                                  <span className="font-medium text-muted-foreground">
                                    下次重试：
                                  </span>
                                  <span className="tabular-nums">
                                    {formatDate(delivery.nextRetryAt)}
                                  </span>
                                </div>
                              ) : null}
                              {delivery.responseSnippet ? (
                                <div className="min-w-0">
                                  <span className="font-medium text-muted-foreground">
                                    响应摘要：
                                  </span>
                                  <pre className="mt-1 max-h-28 max-w-full overflow-auto rounded bg-background p-2 font-mono text-xs whitespace-pre-wrap wrap-anywhere">
                                    {delivery.responseSnippet}
                                  </pre>
                                </div>
                              ) : null}
                              <div className="min-w-0">
                                <span className="font-medium text-muted-foreground">Payload：</span>
                                <pre className="mt-1 max-h-48 max-w-full overflow-auto rounded bg-background p-2 font-mono text-xs whitespace-pre-wrap wrap-anywhere">
                                  {formatJsonPreview(delivery.payload)}
                                </pre>
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      ) : null}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

        <PaginationBar page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
      </DialogContent>
    </Dialog>
  );
}
