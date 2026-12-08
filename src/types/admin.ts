import type { OrganizationResourceStatus } from "@/types/organizationAdmin";

export interface AdminListDTO {
  pageNum?: number;
  pageSize?: number;
}

export interface AdminCreateDTO {
  username: string;
  password: string;
}

export interface AdminVO {
  id: string;
  username: string;
  role: string;
  createdAt?: string;
  lastLoginAt?: string;
  mfaEnabled?: boolean;
}

export interface AdminOrganizationListDTO {
  orgName?: string;
  startCreateTime?: string;
  endCreateTime?: string;
  pageNum?: number;
  pageSize?: number;
  orderDir?: "DESC" | "ASC";
}

export interface AdminOrganizationVO {
  id: string;
  name: string;
  avatarUrl?: string;
  status: OrganizationResourceStatus;
  createdAt?: string;
}

export interface AdminPageResult<T> {
  list: T[];
  total: number;
}

export interface AdminInviteCodeVO {
  inviteCode?: string;
  expireAt?: string;
}

export interface ScheduledTaskVO {
  taskName: string;
  description?: string;
  cronExpression?: string;
  enabled: boolean;
}

export interface ScheduleTriggerDTO {
  executeTime?: string;
}

export interface StorageStatsQueryDTO {
  orgName?: string;
  pageNum?: number;
  pageSize?: number;
}

export interface StorageStateStatsVO {
  count: number;
  bytes: number;
}

export interface StorageCategoryStatsVO {
  unbound: StorageStateStatsVO;
  active: StorageStateStatsVO;
  retention: StorageStateStatsVO;
  recycled: StorageStateStatsVO;
}

export interface StorageStatsVO {
  id: string;
  name: string;
  status: OrganizationResourceStatus;
  occupiedBytes: number;
  reclaimedBytes: number;
  cover: StorageCategoryStatsVO;
  thumbnail: StorageCategoryStatsVO;
  taskSubmit: StorageCategoryStatsVO;
}

export interface MfaStatusVO {
  enabled: boolean;
  enabledAt?: string | null;
  methods: string[];
  remainingRecoveryCodes: number;
}

export interface MfaTotpInitVO {
  setupToken: string;
  otpauthUri: string;
  manualSecret: string;
}

export interface MfaRecoveryCodesVO {
  recoveryCodes: string[];
}

export interface AdminMfaDisableVO {
  token: string;
}

export interface AdminUserListDTO {
  keyword?: string;
  pageNum?: number;
  pageSize?: number;
}

export interface AdminUserSecurityVO {
  id: string;
  username: string;
  nickname?: string | null;
  email?: string | null;
  status?: number | null;
  mfaEnabled: boolean;
  createdAt?: string;
}
