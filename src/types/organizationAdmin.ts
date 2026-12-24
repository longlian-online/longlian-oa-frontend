import type { TaskFormField } from "./task";

export type OrganizationResourceStatus = "ENABLED" | "DISABLED";

export type OrganizationMemberRole = "ORG_OWNER" | "ORG_ADMIN" | "ORG_USER";

export interface OrganizationInfoVO {
  id: string;
  name: string;
  description?: string;
  avatarUrl?: string;
  avatarFileId?: string;
}

export interface OrganizationUpdateDTO {
  avatarFileId: string;
  name: string;
  description: string;
}

export interface OrganizationMemberListDTO {
  pageNum?: number;
  pageSize?: number;
  keyword?: string;
  startJoinedTime?: string;
  endJoinedTime?: string;
  orderDir?: "DESC" | "ASC";
}

export interface OrgRoleBriefVO {
  id: string;
  name: string;
}

export interface OrgPermissionVO {
  code: string;
  name: string;
  groupName: string;
  description?: string | null;
}

export interface OrgRoleVO {
  id: string;
  name: string;
  description?: string | null;
  permissions: OrgPermissionVO[];
  memberCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface OrgRoleSaveDTO {
  name: string;
  description?: string;
  permissionCodes: string[];
}

export interface OrgMemberAssignRolesDTO {
  roleIds: string[];
}

export interface OrganizationMemberVO {
  id: string;
  userId: string;
  username?: string;
  nickname?: string;
  avatarUrl?: string;
  orgRole?: OrganizationMemberRole;
  roles?: OrgRoleBriefVO[];
  status: OrganizationResourceStatus;
  joinedAt?: string;
  lastSubmittedAt?: string;
  submitCount: number;
  claimedTaskCount: number;
}

export type MemberClaimedTaskBucket = "SUBMITTABLE" | "WAITING";

export interface MemberClaimedTaskItemVO {
  instanceId: string;
  itemId: string;
  projectId: string;
  itemTitle?: string;
  projectName?: string;
  nodeName?: string;
  slotIndex?: number | null;
  slotTotal?: number | null;
  serialStep?: number | null;
  claimedAt?: string;
  bucket: MemberClaimedTaskBucket;
  waitingStageName?: string | null;
  waitingSlotIndex?: number | null;
  waitingSlotTotal?: number | null;
  waitingSerialStep?: number | null;
}

export interface MemberClaimedTaskVO {
  memberId: string;
  userId: string;
  totalCount: number;
  submittableCount: number;
  waitingCount: number;
  list: MemberClaimedTaskItemVO[];
}

export interface MemberSubmitCountVO {
  baseTaskId: string;
  baseTaskName?: string;
  submitCount: number;
}

export interface MemberSubmitCountsVO {
  memberId: string;
  userId: string;
  totalSubmitCount: number;
  list: MemberSubmitCountVO[];
}

export interface JoinApplicationListDTO {
  pageNum?: number;
  pageSize?: number;
  keyword?: string;
  startApplyTime?: string;
  endApplyTime?: string;
  orderDir?: "DESC" | "ASC";
}

export interface JoinApplicationVO {
  id: string;
  userId: string;
  username?: string;
  nickname?: string;
  avatarUrl?: string;
  appliedAt?: string;
}

export type JoinApplicationStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface JoinApplicationReviewDTO {
  applicationStatus: JoinApplicationStatus;
  reviewRemark?: string;
}

export interface InviteCodeVO {
  id?: string;
  inviteCode?: string;
  maxUses?: number | null;
  expireAt?: string;
}

export interface GenerateInviteCodeDTO {
  expiredAt: string;
}

export interface GenerateJoinInviteCodeDTO {
  expiredAt: string;
  maxUses?: number;
}

export type JoinInviteCodeStatus = "PENDING" | "USED";

export interface JoinInviteCodeListDTO {
  pageNum?: number;
  pageSize?: number;
  status?: JoinInviteCodeStatus;
}

export interface JoinInviteCodeVO {
  id: string;
  inviteCode: string;
  useCount: number;
  maxUses?: number | null;
  expiredAt?: string;
  status: JoinInviteCodeStatus;
  createdAt?: string;
}

export interface OrganizationPageResult<T> {
  list: T[];
  total: number;
}

export type DeletionTargetType = "PROJECT" | "ITEM";

export interface DeletionRequestVO {
  id: string;
  targetType: DeletionTargetType;
  targetId: string;
  projectId: string;
  title: string;
  reason: string;
  requesterName: string;
  createdAt?: string;
}

export interface DeletionRequestReviewDTO {
  status: "APPROVED" | "REJECTED";
}

export interface ProjectTypeListDTO {
  pageNum?: number;
  pageSize?: number;
  keyword?: string;
  orderDir?: "DESC" | "ASC";
}

export interface ProjectTypeCustomFieldDTO {
  presetFieldId?: string | null;
  name: string;
  required: boolean;
}

export interface ProjectTypeCustomFieldVO {
  presetFieldId?: string | null;
  name: string;
  required: boolean;
}

export interface ProjectTypeCreateDTO {
  name: string;
  priority?: number;
  customFields?: ProjectTypeCustomFieldDTO[];
}

export interface ProjectTypeUpdateDTO {
  name: string;
  priority?: number;
  customFields?: ProjectTypeCustomFieldDTO[];
}

export interface ProjectTypeVO {
  id: string;
  name: string;
  priority: number;
  refCount: number;
  status: OrganizationResourceStatus;
  creatorId?: string;
  creatorNickname?: string;
  createdAt?: string;
  customFields?: ProjectTypeCustomFieldVO[];
}

export interface OrganizationPresetTagListDTO {
  pageNum?: number;
  pageSize?: number;
  keyword?: string;
  orderDir?: "DESC" | "ASC";
}

export interface OrganizationPresetTagWriteDTO {
  name: string;
  color?: string | null;
  priority?: number;
}

export interface OrganizationPresetTagVO {
  id: string;
  name: string;
  color?: string | null;
  priority: number;
}

export interface OrganizationPresetFieldListDTO {
  pageNum?: number;
  pageSize?: number;
  keyword?: string;
  orderDir?: "DESC" | "ASC";
}

export interface OrganizationPresetFieldWriteDTO {
  name: string;
}

export interface OrganizationPresetFieldVO {
  id: string;
  name: string;
  createdAt?: string;
  creatorNickname?: string | null;
}

export interface OrganizationProjectListDTO {
  pageNum?: number;
  pageSize?: number;
  keyword?: string;
  typeId?: string;
  startCreatedTime?: string;
  endCreatedTime?: string;
  orderDir?: "DESC" | "ASC";
}

export type OrganizationProjectStatus = "进行中" | "已完成" | "已归档";

export interface OrganizationProjectVO {
  id: string;
  title?: string;
  typeId?: string;
  typeName?: string;
  status?: OrganizationProjectStatus;
  resourceStatus?: OrganizationResourceStatus;
  creatorId?: string;
  creatorNickname?: string;
  createdAt?: string;
}

export interface OrganizationBaseTaskCreateDTO {
  name: string;
  description?: string;
  icon?: string;
  submitFields: TaskFormField[];
}

export interface OrganizationBaseTaskListDTO {
  pageNum?: number;
  pageSize?: number;
  keyword?: string;
  status?: OrganizationResourceStatus;
  startCreatedTime?: string;
  endCreatedTime?: string;
  sortBy?: "CREATED_AT" | "REF_COUNT";
  orderDir?: "DESC" | "ASC";
}

export interface OrganizationBaseTaskVO {
  id: string;
  name?: string;
  description?: string;
  icon?: string;
  submitFields: TaskFormField[];
  refCount: number;
  status: OrganizationResourceStatus;
  createdAt?: string;
}

export interface OrganizationTaskTemplateNodeDTO {
  baseTaskId: string;
  sort: number;
  parallelSort?: number;
}

export interface OrganizationTaskTemplateCreateDTO {
  name: string;
  description?: string;
  nodes: OrganizationTaskTemplateNodeDTO[];
}

export interface OrganizationTaskTemplateListDTO {
  pageNum?: number;
  pageSize?: number;
  keyword?: string;
  status?: OrganizationResourceStatus;
  startCreatedTime?: string;
  endCreatedTime?: string;
  sortBy?: "CREATED_AT" | "REF_COUNT";
  orderDir?: "DESC" | "ASC";
}

export interface OrganizationTaskTemplatePreviewNodeVO {
  baseTaskId?: string;
  baseTaskName?: string;
  baseTaskIcon?: string;
  sort?: number;
  parallelSort?: number;
}

export interface OrganizationTaskTemplateNodeVO extends OrganizationTaskTemplatePreviewNodeVO {
  id?: string;
  submitFields: TaskFormField[];
}

export interface OrganizationTaskTemplateVO {
  id: string;
  name?: string;
  description?: string;
  creatorId?: string;
  creatorNickname?: string;
  refCount: number;
  status: OrganizationResourceStatus;
  createdAt?: string;
  taskCount: number;
  nodes: OrganizationTaskTemplatePreviewNodeVO[];
}

export interface OrganizationTaskTemplateDetailVO extends Omit<
  OrganizationTaskTemplateVO,
  "nodes" | "taskCount"
> {
  nodes: OrganizationTaskTemplateNodeVO[];
}

export type OrgFileEntryKind = "FOLDER" | "FILE";

export type OrgFileSortBy = "DEFAULT" | "NAME" | "CREATED_AT" | "RECENT_SUBMISSION";
export type OrgFileSortDirection = "ASC" | "DESC";

export interface OrgFileSortParams {
  sortBy: OrgFileSortBy;
  orderDir: OrgFileSortDirection;
}

export interface OrgFileEntryVO {
  id: string;
  kind: OrgFileEntryKind;
  name: string;
  subtitle?: string;
  taskInstanceId?: string;
  taskName?: string;
  fieldKey?: string;
  fieldLabel?: string;
  fileId?: string;
  fileSize?: number | null;
  fileMime?: string | null;
  availability?: "available" | "unavailable";
  submitterName?: string;
  submittedAt?: string;
  versionNo?: number | null;
}

export interface OrgFileProjectOption {
  projectId: string;
  projectTitle: string;
  typeId: string;
  typeName: string;
  sortTime?: string | null;
}

export interface OrgFileProjectQuery {
  keyword: string;
  sortBy: "NAME" | "RECENT_SUBMISSION" | "CREATED_AT";
  orderDir: OrgFileSortDirection;
  pageNum: number;
  pageSize: number;
}

export interface OrgFileEntriesVO {
  typeId?: string | null;
  typeName?: string | null;
  projectId?: string | null;
  projectTitle?: string | null;
  itemId?: string | null;
  itemTitle?: string | null;
  taskId?: string | null;
  taskName?: string | null;
  total: number;
  entries: OrgFileEntryVO[];
}

export type OrgFileExpansionTarget =
  | { kind: "FILE"; taskInstanceId: string; fileId: string; fieldKey: string }
  | { kind: "ITEM"; itemId: string }
  | { kind: "PROJECT"; projectId: string }
  | { kind: "TYPE"; typeId: string }
  | { kind: "TASK"; projectId: string; taskId: string };

export interface OrgFileBatchFileVO {
  taskInstanceId: string;
  fieldKey: string;
  fileId: string;
  fileName: string;
  fileSize: number;
  typeName?: string | null;
  projectTitle?: string | null;
  itemTitle?: string | null;
  taskName?: string | null;
  fieldLabel?: string | null;
  versionNo?: number | null;
}

export interface OrgFileExpansionVO {
  files: OrgFileBatchFileVO[];
}

export interface OrganizationSiteListDTO {
  keyword?: string;
  pageNum?: number;
  pageSize?: number;
}

export interface OrganizationSiteGroupSaveDTO {
  name: string;
  priority?: number;
}

export interface OrganizationSiteGroupVO {
  id: string;
  name: string;
  priority: number;
  siteCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface OrganizationSiteSaveDTO {
  name: string;
  url: string;
  groupId?: string | null;
  icon?: string;
  iconFileId?: string;
  description?: string;
  priority?: number;
}

export interface OrganizationSiteAdminVO {
  id: string;
  groupId?: string | null;
  groupName?: string | null;
  groupPriority?: number | null;
  name: string;
  url: string;
  icon?: string | null;
  iconFileId?: string | null;
  iconUrl?: string | null;
  description?: string | null;
  priority: number;
  status: OrganizationResourceStatus;
  createdAt?: string;
  updatedAt?: string;
}

export interface OrganizationSiteSettingsVO {
  enabled: boolean;
}

export interface OrganizationSiteSettingsDTO {
  enabled: boolean;
}

export interface OrgOverviewOptionVO {
  id: string;
  name: string;
}

export interface OrgOverviewTrendPointVO {
  label: string;
  startDate: string;
  endDate: string;
  completedTaskCount: number;
  createdItemCount: number;
  completedItemCount: number;
}

export interface OrgOverviewSummaryVO {
  startDate: string;
  endDate: string;
  days: number;
  completedItemCount: number;
  createdItemCount: number;
  completedTaskCount: number;
  touchedProjectCount: number;
  firstPassRate?: number | null;
  unclaimedSlotCount: number;
  staleOver7DaysCount: number;
  activeMemberCount: number;
  enabledMemberCount: number;
  trend: OrgOverviewTrendPointVO[];
  projectTypes: OrgOverviewOptionVO[];
}

export interface OrgOverviewBaseTaskVO {
  baseTaskId: string;
  name: string;
  icon?: string | null;
  unclaimedCount: number;
  inProgressCount: number;
  activeMemberCount: number;
  holdingMemberCount: number;
  completedCount: number;
  firstPassRate?: number | null;
  singleContributor: boolean;
}

export type OrgOverviewMemberLoadState = "ALL" | "SUBMITTABLE" | "WAITING_ONLY" | "IDLE";

export type OrgOverviewMemberSortBy =
  | "SUBMITTABLE_DESC"
  | "STALE_DESC"
  | "COMPLETED_DESC"
  | "RECENT_DESC";

export interface OrgOverviewMemberLoadCountsVO {
  allCount: number;
  submittableCount: number;
  waitingOnlyCount: number;
  idleCount: number;
}

export interface OrgOverviewMemberTaskCountVO {
  baseTaskId: string;
  baseTaskName: string;
  count: number;
}

export interface OrgOverviewMemberVO {
  memberId: string;
  userId: string;
  nickname: string;
  username: string;
  avatarUrl?: string | null;
  submittableCount: number;
  waitingCount: number;
  totalClaimedCount: number;
  maxStaleDays?: number | null;
  fixedAssignmentCount: number;
  periodCompletedCount: number;
  taskBreakdown: OrgOverviewMemberTaskCountVO[];
  lastSubmittedAt?: string | null;
}

export interface OrgOverviewMemberPageVO {
  counts: OrgOverviewMemberLoadCountsVO;
  total: number;
  list: OrgOverviewMemberVO[];
}

export interface OrgOverviewRangeQuery {
  startDate?: string;
  endDate?: string;
  typeId?: string;
}

export interface OrgOverviewMemberListDTO extends OrgOverviewRangeQuery {
  baseTaskId?: string;
  loadState?: OrgOverviewMemberLoadState;
  keyword?: string;
  sortBy?: OrgOverviewMemberSortBy;
  pageNum: number;
  pageSize: number;
}
