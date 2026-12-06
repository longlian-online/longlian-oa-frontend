export const UNGROUPED_SITE_KEY = "__ungrouped__";
export const UNGROUPED_SITE_LABEL = "其他";

export interface SiteListView {
  selectedGroup: string;
  keyword: string;
}

export function readSiteListView(searchParams: URLSearchParams): SiteListView {
  const rawGroup = searchParams.get("group")?.trim() ?? "";
  const rawKeyword = searchParams.get("keyword")?.trim() ?? "";
  return {
    selectedGroup: rawGroup || "all",
    keyword: rawKeyword,
  };
}

export function withSiteListFilters(
  searchParams: URLSearchParams,
  next: Partial<SiteListView>,
): URLSearchParams {
  const params = new URLSearchParams(searchParams);
  const current = readSiteListView(searchParams);
  const selectedGroup = (next.selectedGroup ?? current.selectedGroup).trim() || "all";
  const keyword = (next.keyword ?? current.keyword).trim();

  if (selectedGroup === "all") {
    params.delete("group");
  } else {
    params.set("group", selectedGroup);
  }

  if (!keyword) {
    params.delete("keyword");
  } else {
    params.set("keyword", keyword);
  }

  return params;
}

export function resolveSiteGroupKey(groupName?: string | null): string {
  const trimmed = groupName?.trim();
  return trimmed ? trimmed : UNGROUPED_SITE_KEY;
}

export function resolveSiteGroupLabel(groupKey: string): string {
  return groupKey === UNGROUPED_SITE_KEY ? UNGROUPED_SITE_LABEL : groupKey;
}

export function formatSiteHost(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export function isSafeHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return (parsed.protocol === "http:" || parsed.protocol === "https:") && Boolean(parsed.host);
  } catch {
    return false;
  }
}
