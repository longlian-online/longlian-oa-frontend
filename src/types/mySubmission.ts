import type { TaskDetailField, TaskSubmissionPerson } from "./workflowInstance";

export type MySubmissionSortDirection = "DESC" | "ASC";

export interface MySubmissionListDTO {
  keyword?: string;
  pageNum?: number;
  pageSize?: number;
  sortDirection?: MySubmissionSortDirection;
}

export interface MySubmissionEntryVO {
  submissionId: string;
  versionNo: number;
  submittedAt: string;
  reviewedAt?: string | null;
  reviewer?: TaskSubmissionPerson | null;
  reviewComment?: string | null;
  fields: TaskDetailField[];
  unreadable: boolean;
}

export interface MySubmissionVO {
  instanceId: string;
  itemId: string;
  projectId: string;
  projectName: string;
  itemTitle: string;
  nodeName: string;
  latestSubmittedAt: string;
  submissionCount: number;
  submissions: MySubmissionEntryVO[];
}

export interface MySubmissionPage {
  list: MySubmissionVO[];
  total: number;
}
