import { readPage, withPage } from "@/lib/pageQuery";
import type { OrgFileSortBy, OrgFileSortDirection } from "@/types/organizationAdmin";

import type { OrgFileLocation } from "./fileLocation";

export type OrgFileScope = "search" | "types" | "projects" | "items" | "tasks" | "files";

export type OrgFileSortId =
  | "DEFAULT:ASC"
  | "NAME:ASC"
  | "NAME:DESC"
  | "CREATED_AT:DESC"
  | "CREATED_AT:ASC"
  | "RECENT_SUBMISSION:DESC"
  | "RECENT_SUBMISSION:ASC";

export interface OrgFileSortChoice {
  id: OrgFileSortId;
  label: string;
  sortBy: OrgFileSortBy;
  orderDir: OrgFileSortDirection;
}

const DEFAULT_SORT: OrgFileSortChoice = {
  id: "DEFAULT:ASC",
  label: "默认顺序",
  sortBy: "DEFAULT",
  orderDir: "ASC",
};

const NAME_ASC: OrgFileSortChoice = {
  id: "NAME:ASC",
  label: "名称 A-Z",
  sortBy: "NAME",
  orderDir: "ASC",
};

const NAME_DESC: OrgFileSortChoice = {
  id: "NAME:DESC",
  label: "名称 Z-A",
  sortBy: "NAME",
  orderDir: "DESC",
};

const NEWEST_CREATED: OrgFileSortChoice = {
  id: "CREATED_AT:DESC",
  label: "最新创建",
  sortBy: "CREATED_AT",
  orderDir: "DESC",
};

const OLDEST_CREATED: OrgFileSortChoice = {
  id: "CREATED_AT:ASC",
  label: "最早创建",
  sortBy: "CREATED_AT",
  orderDir: "ASC",
};

const RECENT_SUBMISSION: OrgFileSortChoice = {
  id: "RECENT_SUBMISSION:DESC",
  label: "最近提交",
  sortBy: "RECENT_SUBMISSION",
  orderDir: "DESC",
};

const OLDEST_SUBMISSION: OrgFileSortChoice = {
  id: "RECENT_SUBMISSION:ASC",
  label: "最早提交",
  sortBy: "RECENT_SUBMISSION",
  orderDir: "ASC",
};

const FOLDER_SORTS: readonly OrgFileSortChoice[] = [
  DEFAULT_SORT,
  NAME_ASC,
  NAME_DESC,
  NEWEST_CREATED,
  OLDEST_CREATED,
];

const SCOPE_OPTIONS: Record<OrgFileScope, readonly OrgFileSortChoice[]> = {
  types: FOLDER_SORTS,
  search: FOLDER_SORTS,
  projects: FOLDER_SORTS,
  items: FOLDER_SORTS,
  tasks: FOLDER_SORTS,
  files: [DEFAULT_SORT, RECENT_SUBMISSION, OLDEST_SUBMISSION],
};

export const ORG_FILE_SEARCH_PARAM = "q";
export const ORG_FILE_SEARCH_PAGE_PARAM = "qPage";
export const ORG_FILE_SEARCH_SORT_PARAM = "qSort";
export const ORG_FILE_BROWSE_SORT_PARAM = "sort";

export function orgFileScope(location: OrgFileLocation, searchActive: boolean): OrgFileScope {
  if (searchActive) return "search";
  if (!location.typeId) return "types";
  if (!location.projectId) return "projects";
  if (location.view === "task") return location.taskId ? "files" : "tasks";
  return location.itemId ? "files" : "items";
}

export function orgFileSortOptions(scope: OrgFileScope): readonly OrgFileSortChoice[] {
  return SCOPE_OPTIONS[scope];
}

export function resolveOrgFileSort(
  scope: OrgFileScope,
  selectedId: string | null | undefined,
): OrgFileSortChoice {
  const options = SCOPE_OPTIONS[scope];
  if (selectedId) {
    const matched = options.find((item) => item.id === selectedId);
    if (matched) return matched;
  }
  return options[0]!;
}

export function readOrgFileSearchKeyword(params: URLSearchParams): string {
  return params.get(ORG_FILE_SEARCH_PARAM)?.trim() ?? "";
}

export function readOrgFileSearchPage(params: URLSearchParams): number {
  return readPage(params, ORG_FILE_SEARCH_PAGE_PARAM);
}

export function readOrgFileSort(params: URLSearchParams, scope: OrgFileScope): OrgFileSortChoice {
  const paramKey = scope === "search" ? ORG_FILE_SEARCH_SORT_PARAM : ORG_FILE_BROWSE_SORT_PARAM;
  return resolveOrgFileSort(scope, params.get(paramKey));
}

export function withOrgFileBrowseSort(
  params: URLSearchParams,
  scope: Exclude<OrgFileScope, "search">,
  sortId: OrgFileSortId,
): URLSearchParams {
  const next = new URLSearchParams(params);
  const resolved = resolveOrgFileSort(scope, sortId);
  if (resolved.id === SCOPE_OPTIONS[scope][0]!.id) {
    next.delete(ORG_FILE_BROWSE_SORT_PARAM);
  } else {
    next.set(ORG_FILE_BROWSE_SORT_PARAM, resolved.id);
  }
  next.delete("page");
  return next;
}

export function withOrgFileSearch(params: URLSearchParams, keyword: string): URLSearchParams {
  const trimmed = keyword.trim();
  const next = new URLSearchParams(params);
  if (!trimmed) {
    next.delete(ORG_FILE_SEARCH_PARAM);
    next.delete(ORG_FILE_SEARCH_PAGE_PARAM);
    next.delete(ORG_FILE_SEARCH_SORT_PARAM);
    return next;
  }
  next.set(ORG_FILE_SEARCH_PARAM, trimmed);
  next.delete(ORG_FILE_SEARCH_PAGE_PARAM);
  return next;
}

export function withOrgFileSearchSort(
  params: URLSearchParams,
  sortId: OrgFileSortId,
): URLSearchParams {
  const next = new URLSearchParams(params);
  const resolved = resolveOrgFileSort("search", sortId);
  if (resolved.id === SCOPE_OPTIONS.search[0]!.id) {
    next.delete(ORG_FILE_SEARCH_SORT_PARAM);
  } else {
    next.set(ORG_FILE_SEARCH_SORT_PARAM, resolved.id);
  }
  next.delete(ORG_FILE_SEARCH_PAGE_PARAM);
  return next;
}

export function withOrgFileSearchPage(params: URLSearchParams, page: number): URLSearchParams {
  return withPage(params, page, ORG_FILE_SEARCH_PAGE_PARAM);
}

export function withoutOrgFileSearch(params: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(params);
  next.delete(ORG_FILE_SEARCH_PARAM);
  next.delete(ORG_FILE_SEARCH_PAGE_PARAM);
  next.delete(ORG_FILE_SEARCH_SORT_PARAM);
  return next;
}
