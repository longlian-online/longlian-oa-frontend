export type WorkshopBlockerScope = "MINE" | "ORG";

export type WorkshopBlockerType = "ALL" | "UNCLAIMED" | "CLAIMED_STALE" | "READY_TO_COMPLETE";

export type WorkshopBlockerSortBy = "STALE_DESC" | "STALE_ASC";

export type WorkshopBlockerMinDays = 0 | 3 | 7 | 14;

export interface WorkshopBlockerListDTO {
  pageNum: number;
  pageSize: number;
  scope: WorkshopBlockerScope;
  blockerType: WorkshopBlockerType;
  minStaleDays: number;
  onlyRejected: boolean;
  projectType?: string;
  assigneeId?: string;
  keyword?: string;
  sortBy: WorkshopBlockerSortBy;
}

export interface WorkshopBlockerSlotVO {
  instanceId?: string | null;
  kind: Exclude<WorkshopBlockerType, "ALL">;
  nodeName?: string | null;
  slotIndex?: number | null;
  slotTotal?: number | null;
  serialStep?: number | null;
  assigneeId?: string | null;
  assigneeNickname?: string | null;
  assigneeAvatarUrl?: string | null;
  blockedSince: string;
  staleHours: number;
  staleDays: number;
  wasRejected: boolean;
  draftUpdatedAt?: string | null;
}

export interface WorkshopBlockerItemVO {
  itemId: string;
  itemTitle: string;
  stageIndex: number;
  stageTotal: number;
  stageCompletedCount: number;
  stageNodeCount: number;
  allCompleted: boolean;
  maxStaleHours: number;
  maxStaleDays: number;
  slots: WorkshopBlockerSlotVO[];
}

export interface WorkshopBlockerProjectVO {
  projectId: string;
  title: string;
  typeName?: string | null;
  thumbnailUrl?: string | null;
  leaderId?: string | null;
  leaderNickname?: string | null;
  leaderAvatarUrl?: string | null;
  mine: boolean;
  maxStaleHours: number;
  maxStaleDays: number;
  items: WorkshopBlockerItemVO[];
}

export interface WorkshopBlockerSummaryVO {
  allItemCount: number;
  unclaimedItemCount: number;
  claimedStaleItemCount: number;
  readyToCompleteItemCount: number;
}

export interface WorkshopBlockerPageVO {
  canViewOrg: boolean;
  summary: WorkshopBlockerSummaryVO;
  total: number;
  list: WorkshopBlockerProjectVO[];
}
