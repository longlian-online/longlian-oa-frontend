import { request } from "@/api/request";
import type {
  CollaborationNotificationKindVO,
  NotificationCursor,
  NotificationPageVO,
  NotificationReadVO,
  NotificationReadAllVO,
  NotificationReadBySourceParams,
  NotificationReadBySourceVO,
  NotificationStatusVO,
} from "@/types/notifications";

export async function getCollaborationNotificationKinds(): Promise<
  CollaborationNotificationKindVO[]
> {
  return request("/notifications/collaboration-kinds");
}

export async function getNotificationStatus(): Promise<NotificationStatusVO> {
  return request("/notifications/status");
}

export async function getNotifications(
  cursor: NotificationCursor | null,
): Promise<NotificationPageVO> {
  const query = cursor
    ? `?${new URLSearchParams({
        beforeCreatedAt: cursor.createdAt,
        beforeId: cursor.id,
        beforeUnread: String(cursor.unread),
      })}`
    : "";
  return request(`/notifications${query}`);
}

export async function markNotificationRead(id: string): Promise<NotificationReadVO> {
  return request(`/notifications/${id}/read`, { method: "PUT" });
}

export async function markAllNotificationsRead(): Promise<NotificationReadAllVO> {
  return request("/notifications/read-all", { method: "PUT" });
}

export async function markNotificationReadBySource(
  params: NotificationReadBySourceParams,
): Promise<NotificationReadBySourceVO> {
  return request("/notifications/read-by-source", {
    method: "PUT",
    body: JSON.stringify(params),
  });
}
