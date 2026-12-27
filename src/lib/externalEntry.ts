import type { NotificationReadBySourceParams } from "@/types/notifications";

const ID = /^[1-9]\d*$/;
const NOTIFICATION_KIND = /^[A-Z][A-Z0-9_]*$/;

export type ExternalEntry =
  | {
      type: "TARGET";
      orgId: string;
      target: string;
      notificationId?: string;
      source?: NotificationReadBySourceParams;
    }
  | {
      type: "TASK_READY" | "TASK_ASSIGNED" | "TASK_REJECTED" | "ITEM_COMPLETED";
      orgId: string;
      projectId: string;
      itemId: string;
      taskInstanceId?: string;
      notificationId?: string;
    }
  | { type: "JOIN_APPLICATION"; orgId: string; applicationId: string; notificationId?: string }
  | { type: "DELETION_REQUEST"; orgId: string; requestId: string; notificationId?: string };

function notificationIdOf(params: URLSearchParams): { notificationId: string } | undefined {
  const notificationId = params.get("notificationId");
  return notificationId && ID.test(notificationId) ? { notificationId } : undefined;
}

function sourceOf(params: URLSearchParams): { source: NotificationReadBySourceParams } | undefined {
  const kind = params.get("kind");
  const sourceId = params.get("sourceId");
  return kind && NOTIFICATION_KIND.test(kind) && sourceId && ID.test(sourceId)
    ? { source: { kind, sourceId } }
    : undefined;
}

function safeDashboardTarget(value: string | null): string | null {
  if (!value?.startsWith("/dashboard/") || /[\\\s]|:\/\//.test(value)) return null;
  try {
    const url = new URL(value, "http://local.invalid");
    if (url.origin !== "http://local.invalid" || !url.pathname.startsWith("/dashboard/")) {
      return null;
    }
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}

export function parseExternalEntry(search: string): ExternalEntry | null {
  const params = new URLSearchParams(search);
  const orgId = params.get("orgId");
  if (!orgId || !ID.test(orgId)) return null;
  const notification = notificationIdOf(params);
  if (params.has("target")) {
    const target = safeDashboardTarget(params.get("target"));
    const source = notification ? undefined : sourceOf(params);
    return target ? { type: "TARGET", orgId, target, ...notification, ...source } : null;
  }
  const type = params.get("type");
  if (type === "JOIN_APPLICATION") {
    const applicationId = params.get("applicationId");
    if (!applicationId || !ID.test(applicationId)) return null;
    return { type, orgId, applicationId, ...notification };
  }
  if (type === "DELETION_REQUEST") {
    const requestId = params.get("requestId");
    if (!requestId || !ID.test(requestId)) return null;
    return { type, orgId, requestId, ...notification };
  }
  const projectId = params.get("projectId");
  const itemId = params.get("itemId");
  if (!projectId || !itemId || !ID.test(projectId) || !ID.test(itemId)) return null;
  if (type === "ITEM_COMPLETED") return { type, orgId, projectId, itemId, ...notification };
  const taskInstanceId = params.get("taskInstanceId");
  if (
    (type !== "TASK_READY" && type !== "TASK_ASSIGNED" && type !== "TASK_REJECTED") ||
    !taskInstanceId ||
    !ID.test(taskInstanceId)
  )
    return null;
  return { type, orgId, projectId, itemId, taskInstanceId, ...notification };
}

export function externalEntryPath(entry: ExternalEntry): string {
  if (entry.type === "TARGET") return entry.target;
  if (entry.type === "JOIN_APPLICATION") return "/dashboard/org-admin/applications";
  if (entry.type === "DELETION_REQUEST") return "/dashboard/org-admin/deletion-requests";
  const path = `/dashboard/planning/${entry.projectId}/items/${entry.itemId}`;
  return entry.type === "ITEM_COMPLETED" ? path : `${path}?taskInstanceId=${entry.taskInstanceId}`;
}

/** 登录后只回到校验通过的 /go，避免把 next 当成任意站内地址。 */
export function loginResumePath(next: string | null): string | null {
  if (!next || !next.startsWith("/go?") || /[\\\s]|:\/\//.test(next)) return null;
  try {
    const url = new URL(next, "http://local.invalid");
    if (url.origin !== "http://local.invalid" || url.pathname !== "/go" || url.hash !== "")
      return null;
    if (!parseExternalEntry(url.search)) return null;
    return url.pathname + url.search;
  } catch {
    return null;
  }
}
