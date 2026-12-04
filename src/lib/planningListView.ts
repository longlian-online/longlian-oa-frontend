import { readPage, withPage } from "@/lib/pageQuery";
import { DEFAULT_PROJECT_TIME_SORT } from "@/queries/planning";
import type { ProjectListDTO } from "@/types/planning";

export interface PlanningListView {
  pageNum: number;
  keyword: string;
  selectedType: string;
  timeSort: Required<Pick<ProjectListDTO, "sortByTime" | "orderDir">>;
}

type PlanningListFilters = Partial<Omit<PlanningListView, "pageNum">>;

function normalizePlanningTimeSort(
  sortByTime: string | null | undefined,
  orderDir: string | null | undefined,
): PlanningListView["timeSort"] {
  const resolvedSortByTime: PlanningListView["timeSort"]["sortByTime"] =
    sortByTime === "CREATE" || sortByTime === "UPDATE" || sortByTime === "RECENT_SUBMISSION"
      ? sortByTime
      : DEFAULT_PROJECT_TIME_SORT.sortByTime;

  if (resolvedSortByTime !== "CREATE") {
    return {
      sortByTime: resolvedSortByTime,
      orderDir: "DESC",
    };
  }

  return {
    sortByTime: resolvedSortByTime,
    orderDir:
      orderDir === "ASC" || orderDir === "DESC" ? orderDir : DEFAULT_PROJECT_TIME_SORT.orderDir,
  };
}

export function readPlanningListView(params: URLSearchParams): PlanningListView {
  return {
    pageNum: readPage(params),
    keyword: params.get("keyword")?.trim() ?? "",
    selectedType: params.get("projectType")?.trim() || "all",
    timeSort: normalizePlanningTimeSort(params.get("sortByTime"), params.get("orderDir")),
  };
}

// 筛选与页码一次性更新，避免新筛选条件搭配旧页码发起请求。
export function withPlanningListFilters(
  params: URLSearchParams,
  filters: PlanningListFilters,
): URLSearchParams {
  const current = readPlanningListView(params);
  const view = { ...current, ...filters };
  const normalizedTimeSort = normalizePlanningTimeSort(
    view.timeSort.sortByTime,
    view.timeSort.orderDir,
  );
  const next = withPage(params, 1);
  const values = {
    keyword: view.keyword.trim(),
    projectType: view.selectedType === "all" ? "" : view.selectedType,
    sortByTime:
      normalizedTimeSort.sortByTime === DEFAULT_PROJECT_TIME_SORT.sortByTime
        ? ""
        : normalizedTimeSort.sortByTime,
    orderDir:
      normalizedTimeSort.orderDir === DEFAULT_PROJECT_TIME_SORT.orderDir
        ? ""
        : normalizedTimeSort.orderDir,
  };
  for (const [key, value] of Object.entries(values)) {
    if (value) next.set(key, value);
    else next.delete(key);
  }
  return next;
}
