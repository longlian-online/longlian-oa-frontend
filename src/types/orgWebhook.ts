export type WebhookEndpointStatus = "ENABLED" | "DISABLED" | "CIRCUIT_OPEN";

export type WebhookDeliveryStatus = "PENDING" | "PROCESSING" | "SENT" | "FAILED" | "SKIPPED";

export interface OrgWebhookEndpointVO {
  id: string;
  name: string;
  url: string;
  allowHttp: boolean;
  events: string[];
  status: WebhookEndpointStatus;
  consecutiveFailures: number;
  firstFailureAt: string | null;
  lastDeliveredAt: string | null;
  lastStatusCode: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrgWebhookSecretVO {
  id: string;
  secret: string;
}

export interface OrgWebhookTestResultVO {
  success: boolean;
  httpStatus: number | null;
  durationMs: number | null;
  responseSnippet: string | null;
  errorMessage: string | null;
}

export interface OrgWebhookDeliveryVO {
  id: string;
  endpointId: string;
  eventId: string;
  eventType: string;
  status: WebhookDeliveryStatus;
  attemptCount: number;
  httpStatus: number | null;
  durationMs: number | null;
  responseSnippet: string | null;
  lastError: string | null;
  nextRetryAt: string | null;
  deliveredAt: string | null;
  createdAt: string;
  payload: string | null;
}

export interface OrgWebhookCreateDTO {
  name: string;
  url: string;
  allowHttp: boolean;
  events: string[];
}

export interface OrgWebhookUpdateDTO {
  name: string;
  url: string;
  allowHttp: boolean;
  events: string[];
  enabled?: boolean;
}

export interface OrgWebhookDeliveryListDTO {
  status?: WebhookDeliveryStatus;
  eventType?: string;
  pageNum?: number;
  pageSize?: number;
}

export interface WebhookEventOption {
  value: string;
  label: string;
}

export interface WebhookEventGroup {
  group: string;
  options: readonly WebhookEventOption[];
}

export const WEBHOOK_WILDCARD_EVENT = "*";

export const WEBHOOK_EVENT_GROUPS: readonly WebhookEventGroup[] = [
  {
    group: "任务流转",
    options: [
      { value: "task.claimed", label: "任务接取 (task.claimed)" },
      { value: "task.unlocked", label: "任务解锁 (task.unlocked)" },
      { value: "task.submitted", label: "任务提交 (task.submitted)" },
      { value: "task.rejected", label: "任务打回 (task.rejected)" },
      { value: "task.abandoned", label: "任务放弃 (task.abandoned)" },
    ],
  },
  {
    group: "企划与项目",
    options: [
      { value: "project.created", label: "新建企划 (project.created)" },
      { value: "item.created", label: "新建项目 (item.created)" },
      { value: "item.completed", label: "项目完成 (item.completed)" },
    ],
  },
  {
    group: "组织治理",
    options: [
      { value: "member.join_applied", label: "入组申请 (member.join_applied)" },
      { value: "deletion.requested", label: "删除申请 (deletion.requested)" },
    ],
  },
];

export const WEBHOOK_ALL_EVENT_LABELS: Readonly<Record<string, string>> = {
  "*": "全部事件",
  "webhook.ping": "连通性测试",
  "task.claimed": "任务接取",
  "task.unlocked": "任务解锁",
  "task.submitted": "任务提交",
  "task.rejected": "任务打回",
  "task.abandoned": "任务放弃",
  "project.created": "新建企划",
  "item.created": "新建项目",
  "item.completed": "项目完成",
  "member.join_applied": "入组申请",
  "deletion.requested": "删除申请",
};
