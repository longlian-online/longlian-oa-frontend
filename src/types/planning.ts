export type ProjectStatus =
  | "IN_PROGRESS"
  | "COMPLETED"
  | "ARCHIVED"
  | "进行中"
  | "已完成"
  | "已归档";

export interface ProjectTypeCustomFieldVO {
  presetFieldId?: string | null;
  name: string;
  required: boolean;
}

export interface ProjectTypeInfoVO {
  id: string;
  name: string;
  customFields?: ProjectTypeCustomFieldVO[];
}

export interface PresetTagVO {
  id: string;
  name: string;
  color?: string | null;
}

export interface PresetFieldVO {
  id: string;
  name: string;
}

export interface ProjectInfoVO {
  id: number;
  title: string;
  description?: string;
  coverUrl?: string;
  projectType: string;
  projectStatus: ProjectStatus;
  metadata?: string;
  creatorAvatarUrl?: string;
  creatorNickname?: string | null;
  creatorLastSubmittedAt?: string | null;
}

export interface ProjectDetailInfoVO {
  id: number;
  title: string;
  alias?: string;
  coverUrl?: string;
  thumbnailUrl?: string;
  typeName: string;
  metadata?: string;
  description?: string;
  status: ProjectStatus;
  progressPercent: number;
  claimedTaskCount: number;
  pendingTaskCount: number;
  inWorkshop: boolean;
  leaderId?: string;
  isCreator: boolean;
  isLeader?: boolean;
  isMaintainer?: boolean;
  /** 可执行企划日常维护操作（负责人、维护者或具备企划代管权限的成员）。旧接口没有该字段时按 isLeader / isCreator。 */
  canManage?: boolean;
  /** 可执行企划主权管理操作（删除企划、转移负责人、管理维护者）。仅负责人或具备企划代管权限的成员为 true。 */
  canAdminister?: boolean;
  hasItems: boolean;
  createdAt?: string;
}

export interface ProjectMemberVO {
  userId: string;
  nickname: string;
  avatarUrl?: string | null;
  isCreator: boolean;
  isLeader?: boolean;
  isMaintainer?: boolean;
  /** 当前仍有效的提交里最晚的时间。没有有效提交时为空。 */
  lastSubmittedAt?: string | null;
  /** 当前仍有效的提交所对应的任务数，同一任务只计一次。 */
  completedCount?: number;
}

export interface ProjectMaintainerVO {
  userId: string;
  nickname: string;
  avatarUrl?: string | null;
  createdAt?: string | null;
}

export interface ProjectMaintainerListVO {
  list: ProjectMaintainerVO[];
  maxCount: number;
}

export interface ProjectTaskAssigneeVO {
  baseTaskId: string;
  baseTaskName: string;
  baseTaskIcon?: string | null;
  userId: string;
  nickname: string;
  avatarUrl?: string | null;
}

export interface ProjectWorkflowPresetVO {
  defaultTaskTemplateId?: string | null;
  defaultTaskTemplateName?: string | null;
  templateUsable?: boolean;
  assignees: ProjectTaskAssigneeVO[];
}

export interface ProjectTaskAssigneeDTO {
  baseTaskId: string;
  userId: string;
}

export interface ProjectWorkflowPresetUpdateDTO {
  defaultTaskTemplateId?: string | null;
  assignees: ProjectTaskAssigneeDTO[];
}

export interface ProjectListDTO {
  keyword?: string;
  projectType?: string;
  pageNum?: number;
  pageSize?: number;
  /** 绝对偏移量；后端传入后按它取窗口，供首页条数与其他页不同的分页使用 */
  offset?: number;
  sortByTime?: "CREATE" | "UPDATE" | "RECENT_SUBMISSION";
  orderDir?: "DESC" | "ASC";
}

export interface ProjectCreateDTO {
  title: string;
  alias: string;
  typeId: string;
  metadata: string;
  description: string;
  coverFileId: string;
  thumbnailFileId?: string;
}

export interface ProjectUpdateDTO {
  title: string;
  alias: string;
  typeId: string;
  metadata: string;
  description: string;
  coverFileId?: string;
  thumbnailFileId?: string;
  status?: ProjectStatus;
}

export interface PageResult<T> {
  list: T[];
  total: number;
  pageNum: number;
  pageSize: number;
  hasNext: boolean;
}

export interface ApiResult<T> {
  code: number;
  msg?: string;
  data?: T;
}
