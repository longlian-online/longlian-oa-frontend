import type { UploadBizType } from "@/types/file";
import type { AppTheme } from "./theme";
import { getSessionSnapshot, subscribeSession } from "./session";

export type AttachmentPreviewSource =
  | "project_attachment"
  | "workflow_task"
  | "file_upload"
  | "org_files"
  | "workshop_submission";

export type FileSizeBucket = "<1MB" | "1-10MB" | "10-50MB" | ">50MB" | "unknown";

export type StageCountBucket = "1-2" | "3-5" | "6+";

export type BatchCountBucket = "1-10" | "11-50" | "50+";

export type AttachmentPreviewOrigin = "remote" | "local";

export type PreviewFailStage = "precheck" | "load" | "render";

export type PreviewFailReason =
  | "unsupported"
  | "archive_too_large"
  | "resolve_url_failed"
  | "network_error"
  | "http_error"
  | "render_error"
  | "unknown";

export type AuthLoginMethod = "password" | "email_code";

export type AuthLoginResult = "success" | "captcha_fail" | "auth_fail";

export type AuthRegisterMode = "create_org" | "join_org";

export type EmailNotificationLandResult =
  | "success"
  | "need_login"
  | "invalid_link"
  | "switch_failed";

export type FileUploadMode = "single" | "multipart";

export type FileUploadFailStage = "validate" | "init" | "upload" | "complete";

export type AttachmentPreviewActionType =
  | "dock_right"
  | "maximize"
  | "open_archive_entry"
  | "switch_encoding"
  | "fallback_download";

export type OrgFilesBatchDownloadFailReason =
  | "no_directory"
  | "permission_denied"
  | "empty"
  | "partial_fail"
  | "error";

export type WorkshopBlockerAnalyticsType =
  | "unclaimed"
  | "claimed_stale"
  | "ready_to_complete"
  | "mixed";

export interface AnalyticsTenantContext {
  org_id: string;
  role: string;
}

export interface AttachmentPreviewBasePayload {
  source: AttachmentPreviewSource;
  file_ext: string;
  size_bucket: FileSizeBucket;
  origin: AttachmentPreviewOrigin;
}

export interface AttachmentPreviewFailPayload extends AttachmentPreviewBasePayload {
  stage: PreviewFailStage;
  reason: PreviewFailReason;
}

/**
 * 所有允许上报的用户端事件字典（唯一真相源）。
 * 新增埋点时先在此声明事件名与低基数属性，公共租户字段（org_id / role）由封装层自动附加。
 */
export interface AnalyticsEventMap {
  attachment_preview_click: AttachmentPreviewBasePayload;
  attachment_preview_fail: AttachmentPreviewFailPayload;
  attachment_preview_action: {
    action: AttachmentPreviewActionType;
    file_ext: string;
  };
  attachment_download: {
    source: AttachmentPreviewSource;
    file_ext: string;
    size_bucket: FileSizeBucket;
  };
  file_upload_complete: {
    biz_type: UploadBizType;
    mode: FileUploadMode;
    file_ext: string;
    size_bucket: FileSizeBucket;
    webp_converted: boolean;
    retried: boolean;
  };
  file_upload_fail: {
    biz_type: UploadBizType;
    mode: FileUploadMode | "unknown";
    file_ext: string;
    size_bucket: FileSizeBucket;
    stage: FileUploadFailStage;
  };
  org_files_batch_download: {
    status: "start" | "complete" | "fail";
    view_mode: "item" | "task";
    count_bucket: BatchCountBucket | "unknown";
    fail_reason?: OrgFilesBatchDownloadFailReason;
  };
  org_files_remote_delete: {
    count_bucket: BatchCountBucket;
  };
  auth_login: {
    method: AuthLoginMethod;
    result: AuthLoginResult;
  };
  auth_register: {
    mode: AuthRegisterMode;
    result: "success" | "fail";
  };
  org_switch: {
    action: "switch" | "join_by_invite";
  };
  email_notification_land: {
    result: EmailNotificationLandResult;
    switched_org: boolean;
  };
  inbox_notification_action: {
    action: "open_item" | "mark_all_read";
  };
  task_claim: {
    source: "task_plaza" | "item_flow";
    stage_unlocked: boolean;
  };
  task_draft_save: {
    has_file: boolean;
    has_handover_note: boolean;
  };
  task_submit: {
    source: "workshop" | "item_flow";
    from_draft: boolean;
    has_file: boolean;
    has_handover_note: boolean;
  };
  task_abandon: {
    stage_unlocked: boolean;
  };
  task_reject: {
    actor: "next_assignee" | "manager";
  };
  task_manage_action: {
    action: "assign" | "proxy_submit" | "owner_cancel" | "reset";
  };
  planning_create: {
    has_cover: boolean;
    custom_thumb: boolean;
    has_tags: boolean;
  };
  planning_preset_save: {
    has_default_template: boolean;
    has_fixed_members: boolean;
  };
  project_item_create: {
    used_preset_template: boolean;
    has_preassigned: boolean;
    stage_count_bucket: StageCountBucket;
    has_parallel: boolean;
  };
  project_item_workflow_edit: {
    stage_count_bucket: StageCountBucket;
    has_parallel: boolean;
  };
  project_item_complete: {
    stage_count_bucket: StageCountBucket;
  };
  participant_roster_copy: {
    stage_count_bucket: StageCountBucket;
  };
  deletion_request_trigger: {
    target: "planning" | "item";
    mode: "direct_delete" | "request_review";
  };
  workshop_blocker_drilldown: {
    scope: "mine" | "org";
    blocker_type: WorkshopBlockerAnalyticsType;
    target: "planning" | "item" | "slot";
  };
  workshop_history_action: {
    action: "expand_versions" | "jump_to_task";
  };
  workflow_template_save: {
    scope: "org" | "personal";
    mode: "create" | "update";
    has_parallel: boolean;
    stage_count_bucket: StageCountBucket;
  };
  base_task_save: {
    mode: "create" | "update";
    has_file_field: boolean;
  };
  openapi_key_action: {
    action: "create" | "revoke";
  };
  org_webhook_action: {
    action: "create" | "update" | "delete" | "rotate_secret" | "test" | "replay_delivery";
  };
  site_nav_action: {
    action: "open_site" | "copy_url";
  };
  org_overview_action: {
    action: "change_range" | "filter_type" | "jump_stale_members";
  };
  org_admin_review: {
    action: "create_invite" | "approve_join" | "reject_join" | "approve_delete" | "reject_delete";
  };
  theme_change: {
    theme: AppTheme;
  };
  docs_search_select: {
    has_query: boolean;
  };
  product_release_action: {
    action: "ack" | "view_history";
  };
}

type UmamiEventData = Record<string, string | number | boolean>;

interface UmamiTracker {
  track?: (event: string, data?: UmamiEventData) => void;
  identify?: (data: UmamiEventData) => void;
}

declare global {
  interface Window {
    umami?: UmamiTracker;
  }
}

const ONE_MB = 1024 * 1024;
const TEN_MB = 10 * ONE_MB;
const FIFTY_MB = 50 * ONE_MB;
const MAX_EXTENSION_LENGTH = 16;

export function normalizeFileExtension(fileName: string): string {
  const path = fileName.split(/[?#]/)[0] ?? fileName;
  const slash = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  const base = slash >= 0 ? path.slice(slash + 1) : path;
  const dot = base.lastIndexOf(".");
  if (dot <= 0) return "none";
  const ext = base
    .slice(dot + 1)
    .trim()
    .toLowerCase();
  if (ext === "") return "none";
  return ext.slice(0, MAX_EXTENSION_LENGTH);
}

export function formatFileSizeBucket(fileSize: number | undefined): FileSizeBucket {
  if (typeof fileSize !== "number" || !Number.isFinite(fileSize) || fileSize < 0) {
    return "unknown";
  }
  if (fileSize < ONE_MB) return "<1MB";
  if (fileSize < TEN_MB) return "1-10MB";
  if (fileSize <= FIFTY_MB) return "10-50MB";
  return ">50MB";
}

export function formatStageCountBucket(stageCount: number): StageCountBucket {
  if (stageCount <= 2) return "1-2";
  if (stageCount <= 5) return "3-5";
  return "6+";
}

export function formatBatchCountBucket(count: number): BatchCountBucket {
  if (count <= 10) return "1-10";
  if (count <= 50) return "11-50";
  return "50+";
}

export function summarizeWorkflowStages(nodes: ReadonlyArray<{ sort: number }>): {
  stage_count_bucket: StageCountBucket;
  has_parallel: boolean;
} {
  const stageCounts = new Map<number, number>();
  for (const node of nodes) {
    stageCounts.set(node.sort, (stageCounts.get(node.sort) ?? 0) + 1);
  }
  let hasParallel = false;
  for (const count of stageCounts.values()) {
    if (count > 1) {
      hasParallel = true;
      break;
    }
  }
  return {
    stage_count_bucket: formatStageCountBucket(stageCounts.size),
    has_parallel: hasParallel,
  };
}

export function hasSubmittedFileValue(values: Record<string, unknown>): boolean {
  return Object.values(values).some(
    (val) =>
      typeof val === "object" &&
      val !== null &&
      "fileId" in val &&
      typeof (val as { fileId?: unknown }).fileId === "string" &&
      (val as { fileId: string }).fileId.trim() !== "",
  );
}

export function getAnalyticsTenantContext(): AnalyticsTenantContext {
  const snapshot = getSessionSnapshot();
  return {
    org_id: snapshot.orgId ?? "none",
    role: snapshot.role ?? "unknown",
  };
}

function isPlatformAdminOnlySession(): boolean {
  const snapshot = getSessionSnapshot();
  return !snapshot.token && Boolean(snapshot.adminToken);
}

function getUmamiTracker(): UmamiTracker | null {
  if (typeof window === "undefined") return null;
  return window.umami ?? null;
}

function stripUndefinedFields(record: Record<string, unknown>): UmamiEventData {
  const clean: UmamiEventData = {};
  for (const [key, value] of Object.entries(record)) {
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      clean[key] = value;
    }
  }
  return clean;
}

export function trackEvent<K extends keyof AnalyticsEventMap>(
  event: K,
  payload: AnalyticsEventMap[K],
): void {
  if (isPlatformAdminOnlySession()) return;
  const tracker = getUmamiTracker();
  if (!tracker?.track) return;
  const context = getAnalyticsTenantContext();
  const data = stripUndefinedFields({
    ...context,
    ...payload,
  });
  try {
    tracker.track(event, data);
  } catch {
    /* 埋点失败静默降级，不影响业务交互。 */
  }
}

let lastIdentifiedKey: string | null = null;

export function identifyAnalyticsSession(force = false): boolean {
  const snapshot = getSessionSnapshot();
  if (!snapshot.token) {
    lastIdentifiedKey = null;
    return false;
  }
  const tracker = getUmamiTracker();
  if (!tracker?.identify) return false;

  const context: AnalyticsTenantContext = {
    org_id: snapshot.orgId ?? "none",
    role: snapshot.role ?? "unknown",
  };
  const key = `${context.org_id}:${context.role}`;
  if (!force && lastIdentifiedKey === key) return false;

  try {
    tracker.identify({ ...context });
    lastIdentifiedKey = key;
    return true;
  } catch {
    return false;
  }
}

export function resetAnalyticsSessionState(): void {
  lastIdentifiedKey = null;
}

export function startAnalyticsSessionSync(): () => void {
  identifyAnalyticsSession();
  const unsubscribe = subscribeSession(() => {
    identifyAnalyticsSession();
  });

  if (typeof window === "undefined" || typeof window.addEventListener !== "function") {
    return unsubscribe;
  }

  const onLoad = (): void => {
    identifyAnalyticsSession();
  };
  window.addEventListener("load", onLoad, { once: true });

  return (): void => {
    unsubscribe();
    window.removeEventListener("load", onLoad);
  };
}
