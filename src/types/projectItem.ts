import type { TaskInstanceStatus } from "./workflowInstance";

export type ProjectItemListFilter = "IN_PROGRESS" | "COMPLETED";

export type ProjectItemNodeState = "COMPLETED" | "IN_PROGRESS" | "LOCKED";

export type ProjectItemSortBy =
  | "MANUAL"
  | "CREATED_ASC"
  | "CREATED_DESC"
  | "UPDATED_ASC"
  | "UPDATED_DESC";

export interface ProjectItemOrderEntryVO {
  id: string;
  title: string;
}

export interface ProjectItemReorderDTO {
  expectedItemIds: string[];
  itemIds: string[];
}

export interface ProjectItemNodeCreateDTO {
  baseTaskId: string;
  sort: number;
  parallelSort: number;
  name?: string;
  assigneeId?: string;
}

export interface ProjectItemCreateDTO {
  title: string;
  taskTemplateId: string;
  nodes?: ProjectItemNodeCreateDTO[];
}

export interface ProjectItemUpdateDTO {
  title: string;
}

export interface ProjectItemListDTO {
  pageNum?: number;
  pageSize?: number;
  keyword?: string;
  status?: ProjectItemListFilter | "";
  sortBy?: ProjectItemSortBy;
}

export interface ProjectItemListVO {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  progressPercent: number;
  currentNodeName?: string;
  hasSubmissionRecord?: boolean;
  nodes: ProjectItemNodeVO[];
}

export interface ProjectItemNodeVO {
  name: string;
  baseTaskIcon?: string | null;
  sort: number;
  parallelSort: number;
  state: ProjectItemNodeState;
  taskStatus?: TaskInstanceStatus | null;
  parallelCount: number;
}

export interface TaskTemplateOptionNodeVO {
  baseTaskId: string;
  baseTaskName?: string;
  baseTaskStatus?: "ENABLED" | "DISABLED";
  sort: number;
  parallelSort?: number;
}

export interface TaskTemplateOptionVO {
  id: string;
  name: string;
  nodes?: TaskTemplateOptionNodeVO[];
}
