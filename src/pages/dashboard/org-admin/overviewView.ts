import type {
  OrgOverviewMemberLoadState,
  OrgOverviewMemberSortBy,
} from "@/types/organizationAdmin";

export type OverviewQuickPreset = "this_year" | "7d" | "30d" | "90d" | "180d";
export type OverviewRangeMode = OverviewQuickPreset | "day" | "week" | "month" | "year" | "custom";
export type OverviewChartMode = "tasks" | "items";

export interface OverviewUrlState {
  mode: OverviewRangeMode;
  startDate: string;
  endDate: string;
  typeId: string;
  chartMode: OverviewChartMode;
  onlyBottleneck: boolean;
  loadState: OrgOverviewMemberLoadState;
  baseTaskId: string;
  sortBy: OrgOverviewMemberSortBy;
  keyword: string;
  page: number;
}

export const OVERVIEW_QUICK_PRESETS: readonly { value: OverviewQuickPreset; label: string }[] = [
  { value: "this_year", label: "今年" },
  { value: "7d", label: "近 7 天" },
  { value: "30d", label: "近 30 天" },
  { value: "90d", label: "近 90 天" },
  { value: "180d", label: "近 180 天" },
];

export const OVERVIEW_LOAD_STATES: readonly {
  value: OrgOverviewMemberLoadState;
  label: string;
}[] = [
  { value: "ALL", label: "全部" },
  { value: "SUBMITTABLE", label: "有可提交" },
  { value: "WAITING_ONLY", label: "仅等前置" },
  { value: "IDLE", label: "空闲" },
];

export const OVERVIEW_SORT_OPTIONS: readonly {
  value: OrgOverviewMemberSortBy;
  label: string;
}[] = [
  { value: "SUBMITTABLE_DESC", label: "按可提交从多到少" },
  { value: "STALE_DESC", label: "按未交最久" },
  { value: "COMPLETED_DESC", label: "按本期完成" },
  { value: "RECENT_DESC", label: "按最近提交" },
];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const RANGE_MODES = new Set<OverviewRangeMode>([
  "this_year",
  "7d",
  "30d",
  "90d",
  "180d",
  "day",
  "week",
  "month",
  "year",
  "custom",
]);
const LOAD_STATES = new Set<OrgOverviewMemberLoadState>([
  "ALL",
  "SUBMITTABLE",
  "WAITING_ONLY",
  "IDLE",
]);
const SORT_OPTIONS = new Set<OrgOverviewMemberSortBy>([
  "SUBMITTABLE_DESC",
  "STALE_DESC",
  "COMPLETED_DESC",
  "RECENT_DESC",
]);

export function formatIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseIsoDate(value: string | null | undefined): Date | null {
  if (!value || !ISO_DATE_RE.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  if (!y || !m || !d) return null;
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) {
    return null;
  }
  return date;
}

export function shiftDays(base: Date, delta: number): Date {
  const next = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  next.setDate(next.getDate() + delta);
  return next;
}

export function diffDaysInclusive(startIso: string, endIso: string): number {
  const s = parseIsoDate(startIso);
  const e = parseIsoDate(endIso);
  if (!s || !e) return 1;
  return Math.max(1, Math.round((e.getTime() - s.getTime()) / 86_400_000) + 1);
}

export function resolveQuickPresetRange(
  preset: OverviewQuickPreset,
  today: Date = new Date(),
): { startDate: string; endDate: string } {
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const endDate = formatIsoDate(end);
  switch (preset) {
    case "this_year":
      return { startDate: `${end.getFullYear()}-01-01`, endDate };
    case "7d":
      return { startDate: formatIsoDate(shiftDays(end, -6)), endDate };
    case "30d":
      return { startDate: formatIsoDate(shiftDays(end, -29)), endDate };
    case "90d":
      return { startDate: formatIsoDate(shiftDays(end, -89)), endDate };
    case "180d":
      return { startDate: formatIsoDate(shiftDays(end, -179)), endDate };
  }
}

export function isQuickPreset(mode: OverviewRangeMode): mode is OverviewQuickPreset {
  return (
    mode === "this_year" || mode === "7d" || mode === "30d" || mode === "90d" || mode === "180d"
  );
}

export function readOverviewUrlState(
  params: URLSearchParams,
  today: Date = new Date(),
): OverviewUrlState {
  const todayClean = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const todayIso = formatIsoDate(todayClean);

  const rawMode = params.get("mode");
  const mode: OverviewRangeMode =
    rawMode && RANGE_MODES.has(rawMode as OverviewRangeMode)
      ? (rawMode as OverviewRangeMode)
      : "this_year";

  let startDate: string;
  let endDate: string;
  if (isQuickPreset(mode)) {
    const resolved = resolveQuickPresetRange(mode, todayClean);
    startDate = resolved.startDate;
    endDate = resolved.endDate;
  } else {
    const parsedStart = parseIsoDate(params.get("startDate"));
    const parsedEnd = parseIsoDate(params.get("endDate"));
    if (
      parsedStart &&
      parsedEnd &&
      parsedStart.getTime() <= parsedEnd.getTime() &&
      formatIsoDate(parsedEnd) <= todayIso
    ) {
      startDate = formatIsoDate(parsedStart);
      endDate = formatIsoDate(parsedEnd);
    } else {
      const fallback = resolveQuickPresetRange("this_year", todayClean);
      startDate = fallback.startDate;
      endDate = fallback.endDate;
    }
  }

  const rawTypeId = params.get("typeId")?.trim() ?? "";
  const rawChart = params.get("chart");
  const chartMode: OverviewChartMode = rawChart === "items" ? "items" : "tasks";
  const onlyBottleneck = params.get("bottleneck") === "1";

  const rawLoad = params.get("load");
  const loadState: OrgOverviewMemberLoadState =
    rawLoad && LOAD_STATES.has(rawLoad as OrgOverviewMemberLoadState)
      ? (rawLoad as OrgOverviewMemberLoadState)
      : "ALL";

  const baseTaskId = params.get("baseTaskId")?.trim() ?? "";
  const rawSort = params.get("sort");
  const sortBy: OrgOverviewMemberSortBy =
    rawSort && SORT_OPTIONS.has(rawSort as OrgOverviewMemberSortBy)
      ? (rawSort as OrgOverviewMemberSortBy)
      : "SUBMITTABLE_DESC";

  const keyword = params.get("keyword") ?? "";
  const rawPage = Number(params.get("page"));
  const page = Number.isInteger(rawPage) && rawPage > 1 ? rawPage : 1;

  return {
    mode:
      isQuickPreset(mode) || (params.get("startDate") && params.get("endDate"))
        ? mode
        : "this_year",
    startDate,
    endDate,
    typeId: rawTypeId,
    chartMode,
    onlyBottleneck,
    loadState,
    baseTaskId,
    sortBy,
    keyword,
    page,
  };
}

export function buildOverviewSearchParams(state: OverviewUrlState): URLSearchParams {
  const next = new URLSearchParams();
  if (state.mode !== "this_year") {
    next.set("mode", state.mode);
  }
  if (!isQuickPreset(state.mode)) {
    next.set("startDate", state.startDate);
    next.set("endDate", state.endDate);
  }
  if (state.typeId) next.set("typeId", state.typeId);
  if (state.chartMode !== "tasks") next.set("chart", state.chartMode);
  if (state.onlyBottleneck) next.set("bottleneck", "1");
  if (state.loadState !== "ALL") next.set("load", state.loadState);
  if (state.baseTaskId) next.set("baseTaskId", state.baseTaskId);
  if (state.sortBy !== "SUBMITTABLE_DESC") next.set("sort", state.sortBy);
  if (state.keyword.trim()) next.set("keyword", state.keyword.trim());
  if (state.page > 1) next.set("page", String(state.page));
  return next;
}

export function formatShortRangePill(startDate: string, endDate: string): string {
  const s = parseIsoDate(startDate);
  const e = parseIsoDate(endDate);
  if (!s || !e) return `${startDate} – ${endDate}`;
  const sy = s.getFullYear();
  const ey = e.getFullYear();
  const sm = String(s.getMonth() + 1).padStart(2, "0");
  const sd = String(s.getDate()).padStart(2, "0");
  const em = String(e.getMonth() + 1).padStart(2, "0");
  const ed = String(e.getDate()).padStart(2, "0");
  if (startDate === endDate) {
    return `${sy}/${sm}/${sd}`;
  }
  if (sy === ey) {
    return `${sy}/${sm}/${sd} – ${em}/${ed}`;
  }
  return `${sy}/${sm}/${sd} – ${ey}/${em}/${ed}`;
}

export function formatCustomTriggerLabel(state: OverviewUrlState): string {
  if (isQuickPreset(state.mode)) return "指定区间";
  const s = parseIsoDate(state.startDate);
  const e = parseIsoDate(state.endDate);
  if (!s || !e) return "指定区间";
  const sy = s.getFullYear();
  const sm = s.getMonth() + 1;
  const sd = s.getDate();
  const ey = e.getFullYear();
  const em = e.getMonth() + 1;
  const ed = e.getDate();

  if (state.mode === "day") {
    return `${sy}/${String(sm).padStart(2, "0")}/${String(sd).padStart(2, "0")}`;
  }
  if (state.mode === "month") {
    return `${sy}年${sm}月`;
  }
  if (state.mode === "year") {
    return `${sy} 年`;
  }
  if (state.mode === "week") {
    return `${String(sm).padStart(2, "0")}/${String(sd).padStart(2, "0")}–${String(em).padStart(2, "0")}/${String(ed).padStart(2, "0")}`;
  }
  if (sy === ey) {
    return `${String(sm).padStart(2, "0")}/${String(sd).padStart(2, "0")} ~ ${String(em).padStart(2, "0")}/${String(ed).padStart(2, "0")}`;
  }
  return `${sy}/${String(sm).padStart(2, "0")}/${String(sd).padStart(2, "0")} ~ ${ey}/${String(em).padStart(2, "0")}/${String(ed).padStart(2, "0")}`;
}

export interface NaturalWeekOption {
  weekNumber: number;
  startDate: string;
  endDate: string;
  title: string;
  rangeLabel: string;
  disabled: boolean;
}

export function listNaturalWeeksOfYear(
  year: number,
  today: Date = new Date(),
): NaturalWeekOption[] {
  const todayClean = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const todayIso = formatIsoDate(todayClean);
  const jan1 = new Date(year, 0, 1);
  const dec31 = new Date(year, 11, 31);
  const dayOfWeek = jan1.getDay(); // 0=Sun..6=Sat
  const offsetToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  let cursor = shiftDays(jan1, offsetToMonday);
  const weeks: NaturalWeekOption[] = [];
  let weekNum = 1;
  while (cursor.getTime() <= dec31.getTime()) {
    const rawStart = cursor.getTime() < jan1.getTime() ? jan1 : cursor;
    const rawEnd = shiftDays(cursor, 6);
    const clampedEnd = rawEnd.getTime() > dec31.getTime() ? dec31 : rawEnd;
    const startIso = formatIsoDate(rawStart);
    const effectiveEnd =
      clampedEnd.getTime() > todayClean.getTime() && startIso <= todayIso ? todayClean : clampedEnd;
    const endIso = formatIsoDate(effectiveEnd);
    const disabled = startIso > todayIso;
    const sm = String(rawStart.getMonth() + 1).padStart(2, "0");
    const sd = String(rawStart.getDate()).padStart(2, "0");
    const em = String(effectiveEnd.getMonth() + 1).padStart(2, "0");
    const ed = String(effectiveEnd.getDate()).padStart(2, "0");
    weeks.push({
      weekNumber: weekNum,
      startDate: startIso,
      endDate: endIso,
      title: `第 ${weekNum} 周`,
      rangeLabel: `${sm}/${sd} – ${em}/${ed}`,
      disabled,
    });
    cursor = shiftDays(cursor, 7);
    weekNum++;
  }
  return weeks;
}
