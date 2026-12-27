export interface NotificationStatusVO {
  hasUnread: boolean;
}

export interface CollaborationNotificationKindVO {
  kind: string;
  label: string;
  hint: string;
}

export interface NotificationTaskSlotVO {
  name: string;
  slotIndex: number;
  slotTotal: number;
  serialStep: number | null;
}

export interface NotificationSourceVO {
  projectId?: string | null;
  projectTitle?: string | null;
  itemId?: string | null;
  itemTitle?: string | null;
  taskSlot?: NotificationTaskSlotVO | null;
  taskInstanceId?: string | null;
  reviewComment?: string | null;
  applicantName?: string | null;
  requesterName?: string | null;
  targetType?: "PROJECT" | "ITEM" | null;
  targetTitle?: string | null;
}

export interface NotificationVO {
  id: string;
  kind: string;
  sourceId: string;
  createdAt: string;
  readAt: string | null;
  thumbnailUrl: string | null;
  label?: string | null;
  message?: string | null;
  targetPath?: string | null;
  avatarFallback?: string | null;
  /** @deprecated 仅用于旧版兼容，新代码请使用 label / message / targetPath / avatarFallback，待后端下线后一并移除。 */
  source?: NotificationSourceVO | null;
}

export interface NotificationCursor {
  createdAt: string;
  id: string;
  unread: boolean;
}

export interface NotificationPageVO {
  list: NotificationVO[];
  hasNext: boolean;
  unreadCount: number;
}

export interface NotificationReadVO {
  id: string;
  readAt: string;
}

export interface NotificationReadAllVO {
  readAt: string;
}

export interface NotificationReadBySourceParams {
  kind: string;
  sourceId: string;
}

export interface NotificationReadBySourceVO {
  readAt: string;
}
