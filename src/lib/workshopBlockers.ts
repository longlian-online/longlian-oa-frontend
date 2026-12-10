import { formatNumber } from "@/lib/format";
import { readPage } from "@/lib/pageQuery";
import type {
  WorkshopBlockerMinDays,
  WorkshopBlockerScope,
  WorkshopBlockerSlotVO,
  WorkshopBlockerSortBy,
  WorkshopBlockerType,
} from "@/types/workshopBlocker";

export interface WorkshopBlockersView {
  scope: WorkshopBlockerScope;
  blockerType: WorkshopBlockerType;
  minDays: WorkshopBlockerMinDays;
  onlyRejected: boolean;
  selectedType: string;
  assigneeId: string;
  keyword: string;
  sortBy: WorkshopBlockerSortBy;
  page: number;
}

const VALID_TYPES = new Set<WorkshopBlockerType>([
  "ALL",
  "UNCLAIMED",
  "CLAIMED_STALE",
  "READY_TO_COMPLETE",
]);

const VALID_MIN_DAYS = new Set<number>([0, 3, 7, 14]);
const POSITIVE_ID_PATTERN = /^[1-9]\d*$/;

export function readWorkshopBlockersView(params: URLSearchParams): WorkshopBlockersView {
  const rawScope = params.get("scope");
  const rawType = params.get("blockerType");
  const rawDays = Number(params.get("days") ?? "0");
  const rawSort = params.get("sort");
  const rawAssigneeId = params.get("assigneeId")?.trim() ?? "";

  const scope: WorkshopBlockerScope = rawScope === "ORG" ? "ORG" : "MINE";
  const blockerType: WorkshopBlockerType =
    rawType && VALID_TYPES.has(rawType as WorkshopBlockerType)
      ? (rawType as WorkshopBlockerType)
      : "ALL";
  const minDays: WorkshopBlockerMinDays = VALID_MIN_DAYS.has(rawDays)
    ? (rawDays as WorkshopBlockerMinDays)
    : 0;
  const sortBy: WorkshopBlockerSortBy = rawSort === "STALE_ASC" ? "STALE_ASC" : "STALE_DESC";
  const assigneeId =
    blockerType === "CLAIMED_STALE" && POSITIVE_ID_PATTERN.test(rawAssigneeId) ? rawAssigneeId : "";

  return {
    scope,
    blockerType,
    minDays,
    onlyRejected: params.get("rejected") === "1",
    selectedType: params.get("type")?.trim() || "all",
    assigneeId,
    keyword: params.get("keyword")?.trim() ?? "",
    sortBy,
    page: readPage(params),
  };
}

export function formatStaleDuration(staleHours: number, staleDays: number): string {
  if (staleDays >= 1) {
    return `${formatNumber(staleDays)} 天`;
  }
  if (staleHours >= 1) {
    return `${formatNumber(staleHours)} 小时`;
  }
  return "不足 1 小时";
}

export function formatSlotStaleLabel(slot: WorkshopBlockerSlotVO): string {
  const duration = formatStaleDuration(slot.staleHours, slot.staleDays);
  if (slot.kind === "CLAIMED_STALE") {
    return `已接 ${duration}`;
  }
  return `已等 ${duration}`;
}

export function formatSlotHoverTitle(slot: WorkshopBlockerSlotVO): string {
  const parts: string[] = [];
  if (slot.blockedSince) {
    parts.push(`起算时间：${slot.blockedSince}`);
  }
  if (slot.kind === "CLAIMED_STALE" && slot.draftUpdatedAt) {
    parts.push(`最近保存草稿：${slot.draftUpdatedAt}`);
  }
  if (slot.wasRejected) {
    parts.push("该任务曾被打回");
  }
  return parts.join(" · ");
}
