import { firstGraphemes } from "@/lib/format";
import { formatSlotLabel } from "@/lib/slotLabel";
import type { NotificationVO } from "@/types/notifications";

interface NotificationPresentation {
  label: string;
  message: string;
  targetPath: string | null;
}

const NOTIFICATION_LABELS: Record<string, string> = {
  TASK_READY: "可以开始",
  TASK_ASSIGNED: "任务分配",
  TASK_REJECTED: "任务打回",
  ITEM_COMPLETED: "项目完成",
  JOIN_APPLICATION: "入组申请",
  DELETION_REQUEST: "删除申请",
  PROJECT_LEADER_TRANSFERRED: "负责人转移",
  PROJECT_MAINTAINER_GRANTED: "企划维护者任命",
  PROJECT_MAINTAINER_REVOKED: "企划维护者移除",
};

export function notificationPresentation(notification: NotificationVO): NotificationPresentation {
  const label =
    notification.label?.trim() || NOTIFICATION_LABELS[notification.kind] || notification.kind;
  if (typeof notification.message === "string" && notification.message.trim() !== "") {
    return {
      label,
      message: notification.message,
      targetPath: notification.targetPath ?? null,
    };
  }
  const source = notification.source ?? null;
  if (source === null) {
    return { label, message: "通知关联内容已不可访问", targetPath: null };
  }
  switch (notification.kind) {
    case "TASK_READY":
    case "TASK_ASSIGNED": {
      const title = `「${source.projectTitle ?? ""} · ${source.itemTitle ?? ""}」`;
      const itemPath = `/dashboard/planning/${source.projectId}/items/${source.itemId}`;
      const slot = source.taskSlot ? formatSlotLabel(source.taskSlot) : "";
      const action =
        notification.kind === "TASK_READY"
          ? `的前置步骤已完成，你接取的「${slot}」可以开始了。`
          : `的「${slot}」已分配给你，无需手动领取。`;
      return {
        label,
        message: `${title}${action}`,
        targetPath: `${itemPath}?taskInstanceId=${notification.sourceId}`,
      };
    }
    case "TASK_REJECTED": {
      const title = `「${source.projectTitle ?? ""} · ${source.itemTitle ?? ""}」`;
      const slot = source.taskSlot ? formatSlotLabel(source.taskSlot) : "";
      const comment = truncateComment(source.reviewComment);
      const reason = comment ? `打回意见：${comment}` : "请修改后重新提交。";
      return {
        label,
        message: `${title}的「${slot}」已被打回，${reason}`,
        targetPath: source.taskInstanceId
          ? `/dashboard/planning/${source.projectId}/items/${source.itemId}?taskInstanceId=${source.taskInstanceId}`
          : null,
      };
    }
    case "ITEM_COMPLETED": {
      return {
        label,
        message: `「${source.projectTitle ?? ""} · ${source.itemTitle ?? ""}」的全部任务已完成。`,
        targetPath: `/dashboard/planning/${source.projectId}/items/${source.itemId}`,
      };
    }
    case "JOIN_APPLICATION":
      return {
        label,
        message: `「${source.applicantName ?? ""}」申请加入组织。`,
        targetPath: "/dashboard/org-admin/applications",
      };
    case "DELETION_REQUEST": {
      const target = source.targetType === "PROJECT" ? "企划" : "项目";
      return {
        label,
        message: `「${source.requesterName ?? ""}」申请删除${target}「${source.targetTitle ?? ""}」。`,
        targetPath: "/dashboard/org-admin/deletion-requests",
      };
    }
    case "PROJECT_LEADER_TRANSFERRED":
      return {
        label,
        message: `你已成为企划「${source.projectTitle ?? ""}」的负责人。`,
        targetPath: source.projectId ? `/dashboard/planning/${source.projectId}` : null,
      };
    case "PROJECT_MAINTAINER_GRANTED":
      return {
        label,
        message: `你已被任命为企划「${source.projectTitle ?? ""}」的维护者。`,
        targetPath: source.projectId ? `/dashboard/planning/${source.projectId}` : null,
      };
    case "PROJECT_MAINTAINER_REVOKED":
      return {
        label,
        message: `你在企划「${source.projectTitle ?? ""}」的维护者权限已被移除。`,
        targetPath: source.projectId ? `/dashboard/planning/${source.projectId}` : null,
      };
    default:
      return { label, message: "通知关联内容已不可访问", targetPath: null };
  }
}

/** 无头像时优先使用服务端下发的兜底文字，兼容旧结构回退。 */
export function notificationAvatarMark(notification: NotificationVO): string | null {
  if (typeof notification.avatarFallback === "string") {
    return firstGraphemes(notification.avatarFallback, 1, "") || null;
  }
  if (notification.kind !== "JOIN_APPLICATION" || !notification.source) return null;
  return firstGraphemes(notification.source.applicantName, 1, "") || null;
}

/** 站内信列表空间有限，打回意见在任务详情里完整展示，这里只截断展示开头。 */
function truncateComment(comment: string | null | undefined): string {
  const trimmed = comment?.trim();
  if (!trimmed) return "";
  const chars = Array.from(trimmed);
  return chars.length > 40 ? `${chars.slice(0, 40).join("")}…` : trimmed;
}

export function notificationTarget(value: string | null): string | null {
  if (!value?.startsWith("/dashboard/") || /[\\\s]|:\/\//.test(value)) return null;
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin || !url.pathname.startsWith("/dashboard/"))
      return null;
    return url.pathname + url.search + url.hash;
  } catch {
    return null;
  }
}

export function formatNotificationTime(value: string, now: number = Date.now()): string {
  if (!value?.trim()) return "";
  const date = new Date(value.replace(" ", "T"));
  if (!Number.isFinite(date.getTime())) return "";
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.getTime() >= today.getTime()) {
    const minutes = Math.max(0, Math.floor((now - date.getTime()) / 60_000));
    if (minutes < 1) return "刚刚";
    if (minutes < 60) return `${minutes} 分钟前`;
    return `${Math.floor(minutes / 60)} 小时前`;
  }
  if (date.getTime() >= yesterday.getTime()) return "昨天";
  if (date.getFullYear() !== today.getFullYear()) {
    return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
  }
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

export function compareNotifications(left: NotificationVO, right: NotificationVO): number {
  const unread = Number(right.readAt === null) - Number(left.readAt === null);
  if (unread !== 0) return unread;
  if (left.createdAt !== right.createdAt) return left.createdAt < right.createdAt ? 1 : -1;
  if (/^\d+$/.test(left.id) && /^\d+$/.test(right.id)) {
    const leftId = BigInt(left.id);
    const rightId = BigInt(right.id);
    if (leftId === rightId) return 0;
    return leftId < rightId ? 1 : -1;
  }
  return right.id.localeCompare(left.id);
}
