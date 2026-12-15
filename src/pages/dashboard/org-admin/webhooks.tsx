import { useState, type ReactElement } from "react";
import { Plus, Webhook } from "lucide-react";

import { ApiError } from "@/api/apiError";
import {
  deleteOrgWebhook,
  rotateOrgWebhookSecret,
  testOrgWebhook,
  updateOrgWebhook,
} from "@/api/orgWebhook";
import CenteredLoading from "@/components/CenteredLoading";
import EmptyState from "@/components/EmptyState";
import ListPageLayout from "@/components/ListPageLayout";
import StableButtonLabel from "@/components/StableButtonLabel";
import OrganizationAdminGuard from "@/components/OrganizationAdminGuard";
import WebhookDeliveriesDialog from "@/components/org-webhook/WebhookDeliveriesDialog";
import WebhookFormDialog from "@/components/org-webhook/WebhookFormDialog";
import WebhookSecretDialog, {
  type RevealedWebhookSecret,
} from "@/components/org-webhook/WebhookSecretDialog";
import { $tip } from "@/components/tip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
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
import { trackEvent } from "@/lib/analytics";
import { formatDate, formatDurationMs, formatNumber, middleTruncate } from "@/lib/format";
import { ORG_WEBHOOKS_QUERY_KEY, orgWebhooksQuery } from "@/queries/orgWebhook";
import {
  WEBHOOK_ALL_EVENT_LABELS,
  type OrgWebhookEndpointVO,
  type WebhookEndpointStatus,
} from "@/types/orgWebhook";

const ENDPOINT_STATUS_META: Record<WebhookEndpointStatus, { label: string; badgeClass: string }> = {
  ENABLED: {
    label: "启用",
    badgeClass: "border-status-success/20 bg-status-success-soft text-status-success",
  },
  DISABLED: {
    label: "停用",
    badgeClass: "border-border bg-muted/70 text-muted-foreground",
  },
  CIRCUIT_OPEN: {
    label: "连续失败熔断",
    badgeClass: "border-status-danger/25 bg-status-danger-soft text-status-danger",
  },
};

const INITIAL_VISIBLE_ENDPOINTS = 30;

const FALLBACK_ENDPOINT_STATUS_META = {
  label: "未知状态",
  badgeClass: "border-border bg-muted/70 text-muted-foreground",
};
function showFailure(error: unknown, fallback: string): void {
  if (error instanceof ApiError) {
    error.silence();
    $tip(error.message, "error");
  } else {
    $tip(fallback, "error");
  }
}

function OrgWebhooksContent(): ReactElement {
  const confirm = useConfirm();
  const endpointsQuery = useApiQuery(orgWebhooksQuery());
  const endpoints = endpointsQuery.data ?? [];

  const [formOpen, setFormOpen] = useState(false);
  const [editingEndpoint, setEditingEndpoint] = useState<OrgWebhookEndpointVO | null>(null);
  const [revealedSecret, setRevealedSecret] = useState<RevealedWebhookSecret | null>(null);
  const [logsEndpoint, setLogsEndpoint] = useState<OrgWebhookEndpointVO | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_ENDPOINTS);
  const visibleEndpoints =
    endpoints.length > visibleCount ? endpoints.slice(0, visibleCount) : endpoints;
  const remainingEndpoints = endpoints.length - visibleEndpoints.length;

  const toggleMutation = useApiMutation({
    mutationFn: (input: { endpoint: OrgWebhookEndpointVO; enabled: boolean }) =>
      updateOrgWebhook(input.endpoint.id, {
        name: input.endpoint.name,
        url: input.endpoint.url,
        allowHttp: input.endpoint.allowHttp,
        events: input.endpoint.events,
        enabled: input.enabled,
      }),
    invalidate: [ORG_WEBHOOKS_QUERY_KEY],
  });

  const rotateMutation = useApiMutation({
    mutationFn: rotateOrgWebhookSecret,
    invalidate: [ORG_WEBHOOKS_QUERY_KEY],
  });

  const deleteMutation = useApiMutation({
    mutationFn: deleteOrgWebhook,
    invalidate: [ORG_WEBHOOKS_QUERY_KEY],
  });

  async function handleToggle(endpoint: OrgWebhookEndpointVO, nextEnabled: boolean): Promise<void> {
    try {
      await toggleMutation.mutateAsync({ endpoint, enabled: nextEnabled });
      trackEvent("org_webhook_action", { action: "update" });
      $tip(nextEnabled ? "已启用端点" : "已停用端点", "success");
    } catch (error) {
      showFailure(error, "状态切换失败，请稍后重试");
    }
  }

  async function handleRotateSecret(endpoint: OrgWebhookEndpointVO): Promise<void> {
    const confirmed = await confirm({
      title: "轮换签名密钥？",
      description: `轮换后「${endpoint.name}」的旧密钥立即失效，请同步更新接收端配置。`,
      confirmText: "轮换",
    });
    if (!confirmed) return;
    try {
      const result = await rotateMutation.mutateAsync(endpoint.id);
      trackEvent("org_webhook_action", { action: "rotate_secret" });
      setRevealedSecret({
        title: "新签名密钥已生成",
        endpointName: endpoint.name,
        secret: result.secret,
      });
    } catch (error) {
      showFailure(error, "轮换失败，请稍后重试");
    }
  }

  async function handleDelete(endpoint: OrgWebhookEndpointVO): Promise<void> {
    const confirmed = await confirm({
      title: "删除 Webhook 端点？",
      description: `删除后「${endpoint.name}」将停止接收所有事件推送。`,
      confirmText: "删除",
      variant: "destructive",
    });
    if (!confirmed) return;
    try {
      await deleteMutation.mutateAsync(endpoint.id);
      trackEvent("org_webhook_action", { action: "delete" });
      $tip("已删除端点", "success");
    } catch (error) {
      showFailure(error, "删除失败，请稍后重试");
    }
  }

  async function handleTest(endpoint: OrgWebhookEndpointVO): Promise<void> {
    setTestingId(endpoint.id);
    try {
      const result = await testOrgWebhook(endpoint.id);
      trackEvent("org_webhook_action", { action: "test" });
      if (result.success) {
        $tip(
          `测试成功 · HTTP ${result.httpStatus ?? 200}${result.durationMs !== null ? ` (${formatDurationMs(result.durationMs)})` : ""}`,
          "success",
        );
      } else {
        $tip(`测试失败：${result.errorMessage ?? `HTTP ${result.httpStatus ?? "-"}`}`, "error");
      }
    } catch (error) {
      showFailure(error, "测试请求失败，请稍后重试");
    } finally {
      setTestingId(null);
    }
  }

  return (
    <ListPageLayout className="gap-5">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Webhook</h1>
        <Button
          onClick={() => {
            setEditingEndpoint(null);
            setFormOpen(true);
          }}
        >
          <Plus aria-hidden="true" />
          新建端点
        </Button>
      </div>

      {endpointsQuery.isError && !endpointsQuery.data ? (
        <Button variant="outline" className="w-fit" onClick={() => void endpointsQuery.refetch()}>
          加载失败，重试
        </Button>
      ) : endpointsQuery.isLoading ? (
        <CenteredLoading message="正在加载 Webhook 端点..." />
      ) : endpoints.length === 0 ? (
        <EmptyState
          icon={<Webhook className="size-5 text-muted-foreground" />}
          title="暂无 Webhook 端点"
          description="创建组织级 Webhook 端点后，系统将在任务、企划或治理事件发生时异步推送通知。"
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
            <Table className="min-w-[54rem] table-fixed">
              <TableHeader>
                <TableRow className="bg-muted/35 hover:bg-muted/35">
                  <TableHead className="w-[14%] pl-5 text-xs font-medium text-muted-foreground">
                    名称
                  </TableHead>
                  <TableHead className="w-[20%] text-xs font-medium text-muted-foreground">
                    投递地址
                  </TableHead>
                  <TableHead className="w-[20%] text-xs font-medium text-muted-foreground">
                    订阅事件
                  </TableHead>
                  <TableHead className="w-[12%] text-xs font-medium text-muted-foreground">
                    状态
                  </TableHead>
                  <TableHead className="w-[14%] text-xs font-medium text-muted-foreground">
                    最近投递
                  </TableHead>
                  <TableHead className="w-[20%] pr-5 text-right text-xs font-medium text-muted-foreground">
                    操作
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleEndpoints.map((endpoint) => {
                  const statusMeta = ENDPOINT_STATUS_META[endpoint.status] ?? {
                    ...FALLBACK_ENDPOINT_STATUS_META,
                    label: endpoint.status || FALLBACK_ENDPOINT_STATUS_META.label,
                  };
                  const isEnabled = endpoint.status === "ENABLED";
                  return (
                    <TableRow key={endpoint.id} className="hover:bg-muted/25">
                      <TableCell
                        className="max-w-48 truncate py-3.5 pl-5 font-medium text-foreground"
                        title={endpoint.name}
                      >
                        {endpoint.name}
                      </TableCell>
                      <TableCell
                        className="max-w-60 truncate py-3.5 font-mono text-xs text-muted-foreground"
                        title={endpoint.url}
                      >
                        {middleTruncate(endpoint.url, 38, 14)}
                      </TableCell>
                      <TableCell className="py-3.5">
                        {endpoint.events.length === 0 ? (
                          <span className="text-xs text-muted-foreground">—</span>
                        ) : (
                          <div className="flex max-w-64 flex-wrap gap-1">
                            {endpoint.events.slice(0, 3).map((eventType) => {
                              const eventLabel = WEBHOOK_ALL_EVENT_LABELS[eventType] ?? eventType;
                              return (
                                <Badge
                                  key={eventType}
                                  variant="outline"
                                  title={eventLabel}
                                  className="max-w-48 truncate text-xs"
                                >
                                  {eventLabel}
                                </Badge>
                              );
                            })}
                            {endpoint.events.length > 3 ? (
                              <Badge variant="outline" className="text-xs tabular-nums">
                                +{formatNumber(endpoint.events.length - 3)}
                              </Badge>
                            ) : null}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="py-3.5">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            <Switch
                              checked={isEnabled}
                              disabled={toggleMutation.isPending}
                              aria-label={`切换 ${endpoint.name} 启用状态`}
                              onCheckedChange={(checked) => void handleToggle(endpoint, checked)}
                            />
                            <Badge variant="outline" className={statusMeta.badgeClass}>
                              {statusMeta.label}
                            </Badge>
                          </div>
                          {endpoint.status === "CIRCUIT_OPEN" &&
                          endpoint.consecutiveFailures > 0 ? (
                            <span className="text-xs text-status-danger tabular-nums">
                              连续失败 {formatNumber(endpoint.consecutiveFailures)} 次
                            </span>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="py-3.5 text-xs text-muted-foreground tabular-nums">
                        {endpoint.lastDeliveredAt
                          ? `${endpoint.lastStatusCode ?? "-"} · ${formatDate(endpoint.lastDeliveredAt)}`
                          : "暂无"}
                      </TableCell>
                      <TableCell className="py-3.5 pr-5 text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={testingId === endpoint.id}
                            onClick={() => void handleTest(endpoint)}
                          >
                            <StableButtonLabel
                              active={testingId === endpoint.id ? "测试中..." : "测试"}
                              labels={["测试", "测试中..."]}
                            />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setLogsEndpoint(endpoint)}
                          >
                            日志
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditingEndpoint(endpoint);
                              setFormOpen(true);
                            }}
                          >
                            编辑
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={rotateMutation.isPending}
                            onClick={() => void handleRotateSecret(endpoint)}
                          >
                            轮换密钥
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            disabled={deleteMutation.isPending}
                            onClick={() => void handleDelete(endpoint)}
                          >
                            删除
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {remainingEndpoints > 0 ? (
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={() => setVisibleCount((current) => current + INITIAL_VISIBLE_ENDPOINTS)}
              >
                加载更多（剩余 {formatNumber(remainingEndpoints)} 个端点）
              </Button>
            </div>
          ) : null}
        </>
      )}

      <WebhookFormDialog
        key={editingEndpoint ? `edit-${editingEndpoint.id}` : formOpen ? "create" : "closed"}
        open={formOpen}
        editingEndpoint={editingEndpoint}
        onClose={() => {
          setFormOpen(false);
          setEditingEndpoint(null);
        }}
        onCreatedSecret={(name, secret) =>
          setRevealedSecret({
            title: "Webhook 端点已创建",
            endpointName: name,
            secret,
          })
        }
      />

      <WebhookSecretDialog secretInfo={revealedSecret} onClose={() => setRevealedSecret(null)} />

      <WebhookDeliveriesDialog
        key={logsEndpoint?.id ?? "none"}
        endpoint={logsEndpoint}
        onClose={() => setLogsEndpoint(null)}
      />
    </ListPageLayout>
  );
}

export default function OrgAdminWebhooksPage(): ReactElement {
  return (
    <OrganizationAdminGuard>
      <OrgWebhooksContent />
    </OrganizationAdminGuard>
  );
}
