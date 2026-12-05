import type {
  TaskDetailField,
  TaskSubmissionPerson,
  TaskSubmissionStatus,
} from "./workflowInstance";

export type MySubmissionSortDirection = "DESC" | "ASC";

export type MySubmissionStatusFilter = "ALL" | TaskSubmissionStatus;

export interface MySubmissionListDTO {
  status?: TaskSubmissionStatus;
  keyword?: string;
  pageNum?: number;
  pageSize?: number;
  sortDirection?: MySubmissionSortDirection;
}

export interface MySubmissionVO {
  submissionId: string;
  instanceId: string;
  itemId: string;
  projectId: string;
  projectName: string;
  itemTitle: string;
  nodeName: string;
  stageSort: number;
  slotIndex?: number | null;
  slotTotal?: number | null;
  serialStep?: number | null;
  versionNo: number;
  status: TaskSubmissionStatus;
  submittedAt: string;
  reviewedAt?: string | null;
  reviewer?: TaskSubmissionPerson | null;
  reviewComment?: string | null;
  fields: TaskDetailField[];
  unreadable: boolean;
}

export interface MySubmissionPage {
  list: MySubmissionVO[];
  total: number;
}
