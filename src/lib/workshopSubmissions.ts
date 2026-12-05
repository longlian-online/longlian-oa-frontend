import { readPage } from "@/lib/pageQuery";
import type {
  MySubmissionSortDirection,
  MySubmissionStatusFilter,
  MySubmissionVO,
} from "@/types/mySubmission";

export interface MySubmissionsView {
  status: MySubmissionStatusFilter;
  keyword: string;
  sortDirection: MySubmissionSortDirection;
  page: number;
}

export function readMySubmissionsView(params: URLSearchParams): MySubmissionsView {
  const rawStatus = params.get("status");
  const status: MySubmissionStatusFilter =
    rawStatus === "SUBMITTED" || rawStatus === "REJECTED" || rawStatus === "RESET"
      ? rawStatus
      : "ALL";
  return {
    status,
    keyword: params.get("keyword")?.trim() ?? "",
    sortDirection: params.get("sort") === "ASC" ? "ASC" : "DESC",
    page: readPage(params),
  };
}

export function formatSubmissionNodeTitle(
  item: Pick<MySubmissionVO, "nodeName" | "serialStep">,
): string {
  if (item.serialStep != null && item.serialStep > 0) {
    return `${item.nodeName}（第 ${item.serialStep} 步）`;
  }
  return item.nodeName;
}

export function formatSubmissionMonthGroup(submittedAt?: string | null): string {
  if (!submittedAt) return "更早";
  const match = /^(\d{4})-(\d{2})/.exec(submittedAt);
  if (!match) return "更早";
  return `${match[1]} 年 ${Number(match[2])} 月`;
}

export function formatSubmissionCompactTime(submittedAt?: string | null): string {
  if (!submittedAt) return "";
  const match = /^\d{4}-(\d{2}-\d{2})\s+(\d{2}:\d{2})/.exec(submittedAt);
  if (match) return `${match[1]} ${match[2]}`;
  return submittedAt;
}
