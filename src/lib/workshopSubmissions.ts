import { readPage } from "@/lib/pageQuery";
import type { MySubmissionSortDirection } from "@/types/mySubmission";

export interface MySubmissionsView {
  keyword: string;
  sortDirection: MySubmissionSortDirection;
  page: number;
}

export function readMySubmissionsView(params: URLSearchParams): MySubmissionsView {
  return {
    keyword: params.get("keyword")?.trim() ?? "",
    sortDirection: params.get("sort") === "ASC" ? "ASC" : "DESC",
    page: readPage(params),
  };
}

export function formatSubmissionMonthGroup(submittedAt?: string | null): string {
  if (!submittedAt) return "更早";
  const match = /^(\d{4})-(\d{2})/.exec(submittedAt);
  if (!match) return "更早";
  return `${match[1]} 年 ${Number(match[2])} 月`;
}

export function formatSubmissionCompactTime(submittedAt?: string | null): string {
  if (!submittedAt) return "";
  const match = /^\d{4}-(\d{2}-\d{2})[\sT]+(\d{2}:\d{2})/.exec(submittedAt);
  if (match) return `${match[1]} ${match[2]}`;
  return submittedAt;
}
