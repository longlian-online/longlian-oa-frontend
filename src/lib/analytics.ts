import { getSessionSnapshot, subscribeSession } from "./session";

export type AttachmentPreviewSource =
  | "project_attachment"
  | "workflow_task"
  | "file_upload"
  | "org_files"
  | "workshop_submission";

export type FileSizeBucket = "<1MB" | "1-10MB" | "10-50MB" | ">50MB" | "unknown";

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

export function trackEvent<K extends keyof AnalyticsEventMap>(
  event: K,
  payload: AnalyticsEventMap[K],
): void {
  if (isPlatformAdminOnlySession()) return;
  const tracker = getUmamiTracker();
  if (!tracker?.track) return;
  const context = getAnalyticsTenantContext();
  const data: UmamiEventData = {
    ...context,
    ...payload,
  };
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
