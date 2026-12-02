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
