import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
} from "react";
import { ArrowUpRight, Check, Copy, Globe, Search, SlidersHorizontal, X } from "lucide-react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router";

import EmptyState from "@/components/EmptyState";
import HorizontalScrollStrip from "@/components/HorizontalScrollStrip";
import ListPageLayout from "@/components/ListPageLayout";
import PageLoading from "@/components/PageLoading";
import PaginationBar from "@/components/PaginationBar";
import SiteIcon from "@/components/SiteIcon";
import { $tip } from "@/components/tip";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useSlidingPill } from "@/hooks/useSlidingPill";
import { trackEvent } from "@/lib/analytics";
import { formatNumber } from "@/lib/format";
import { hasOrgSiteManageAccess } from "@/lib/organizationRole";
import {
  UNGROUPED_SITE_KEY,
  formatSiteHost,
  isSafeHttpUrl,
  readSiteListView,
  resolveSiteGroupKey,
  resolveSiteGroupLabel,
  withSiteListFilters,
} from "@/lib/siteListView";
import { cn } from "@/lib/utils";
import { organizationSitesQuery } from "@/queries/site";

import type { OrganizationSiteVO } from "@/types/site";

interface GroupOption {
  key: string;
  label: string;
  count?: number;
}

interface GroupBucket {
  key: string;
  label: string;
  groupPriority: number;
  orderIndex: number;
  items: OrganizationSiteVO[];
}

function compareGroupMeta(
  a: { key: string; groupPriority: number; orderIndex: number },
  b: { key: string; groupPriority: number; orderIndex: number },
): number {
  const aUngrouped = a.key === UNGROUPED_SITE_KEY;
  const bUngrouped = b.key === UNGROUPED_SITE_KEY;
  if (aUngrouped !== bUngrouped) {
    return aUngrouped ? 1 : -1;
  }
  if (b.groupPriority !== a.groupPriority) {
    return b.groupPriority - a.groupPriority;
  }
  return a.orderIndex - b.orderIndex;
}

interface SiteFilterBarProps {
  submittedKeyword: string;
  selectedGroup: string;
  groupOptions: readonly GroupOption[];
  canManageSites: boolean;
  onSearchSubmit: (keyword: string) => void;
  onGroupChange: (group: string) => void;
}

const SiteFilterBar = memo(function SiteFilterBar({
  submittedKeyword,
  selectedGroup,
  groupOptions,
  canManageSites,
  onSearchSubmit,
  onGroupChange,
}: SiteFilterBarProps): ReactElement {
  const [keyword, setKeyword] = useState(submittedKeyword);
  useEffect(() => {
    setKeyword(submittedKeyword);
  }, [submittedKeyword]);

  const hasClearableSearch = Boolean(keyword || submittedKeyword);

  function handleClearSearch(): void {
    setKeyword("");
    if (submittedKeyword) {
      onSearchSubmit("");
    }
  }

  const {
    containerRef: groupNavRef,
    indicatorRef: groupIndicatorRef,
    ready: groupPillReady,
  } = useSlidingPill<HTMLDivElement>(selectedGroup, groupOptions.length);

  return (
    <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card/80 p-2 shadow-[0_1px_2px_rgb(0_0_0/0.03)] @min-[48rem]:flex-row @min-[48rem]:items-center @min-[48rem]:justify-between dark:shadow-none">
      <HorizontalScrollStrip
        className="min-w-0 flex-1"
        contentClassName="py-0.5"
        fadeFromClassName="from-card"
      >
        <div
          ref={groupNavRef}
          role="group"
          aria-label="站点分组筛选"
          className="relative isolate inline-flex items-center gap-1"
        >
          <span
            ref={groupIndicatorRef}
            aria-hidden="true"
            className={cn(
              "motion-sliding-pill pointer-events-none absolute top-0 left-0 z-0 rounded-full border border-accent-soft-border bg-accent-soft",
              groupPillReady ? "opacity-100" : "opacity-0",
            )}
          />
          {groupOptions.map((option) => {
            const active = selectedGroup === option.key;
            return (
              <button
                key={option.key}
                type="button"
                aria-pressed={active}
                data-pill-active={active ? "true" : undefined}
                title={option.label}
                onClick={() => onGroupChange(option.key)}
                className={cn(
                  "relative z-10 inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors duration-200 ease-smooth outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? groupPillReady
                      ? "border-transparent text-accent-soft-foreground"
                      : "border-accent-soft-border bg-accent-soft text-accent-soft-foreground"
                    : "border-transparent bg-transparent text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
                )}
              >
                <span className="max-w-44 truncate">{option.label}</span>
                {option.count !== undefined && (
                  <span className="shrink-0 tabular-nums opacity-65">
                    {formatNumber(option.count)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </HorizontalScrollStrip>

      <div className="flex shrink-0 items-center gap-2">
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            onSearchSubmit(keyword);
          }}
          className="flex h-9 min-w-0 flex-1 items-center gap-1 rounded-full border border-border/80 bg-background/80 pl-3 pr-1 transition-colors focus-within:border-foreground/30 focus-within:bg-background hover:border-foreground/20 @min-[48rem]:w-64 @min-[48rem]:flex-none @min-[64rem]:w-72 dark:bg-background/60"
        >
          <Search
            aria-hidden="true"
            className="pointer-events-none size-3.5 shrink-0 text-muted-foreground"
          />
          <Input
            aria-label="搜索站点"
            placeholder="搜索站点..."
            value={keyword}
            onChange={(event: ChangeEvent<HTMLInputElement>) => setKeyword(event.target.value)}
            onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
              if (event.key === "Enter") {
                event.preventDefault();
                onSearchSubmit(keyword);
              }
            }}
            className="h-7 min-w-0 flex-1 border-0 bg-transparent px-1.5 text-sm shadow-none focus-visible:ring-0"
          />
          {hasClearableSearch && (
            <button
              type="button"
              aria-label="清空搜索"
              title="清空搜索"
              onClick={handleClearSearch}
              className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X aria-hidden="true" className="size-3.5" />
            </button>
          )}
          <button
            type="submit"
            aria-label="搜索"
            className="h-7 shrink-0 cursor-pointer rounded-full bg-transparent px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            搜索
          </button>
        </form>

        {canManageSites && (
          <>
            <div
              className="hidden h-4 w-px shrink-0 bg-border/80 @min-[48rem]:block"
              aria-hidden="true"
            />
            <Link
              to="/dashboard/org-admin/sites"
              className={cn(
                buttonVariants({ variant: "outline", size: "default" }),
                "rounded-full px-3 text-xs",
              )}
            >
              <SlidersHorizontal className="size-3.5" aria-hidden="true" />
              <span>管理站点</span>
            </Link>
          </>
        )}
      </div>
    </div>
  );
});

export default function OrganizationSitesPage(): ReactElement | null {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    role,
    permissions,
    isLoading: userLoading,
    siteNavigationEnabled = false,
  } = useCurrentUser();
  const canManageSites = hasOrgSiteManageAccess(role, permissions);

  const { selectedGroup, keyword: submittedKeyword } = readSiteListView(searchParams);
  const sitesQuery = useApiQuery({
    ...organizationSitesQuery(),
    enabled: !userLoading && siteNavigationEnabled,
  });
  const sites = useMemo(
    () => (sitesQuery.data ?? []).filter((site) => isSafeHttpUrl(site.url)),
    [sitesQuery.data],
  );
  const loading = sitesQuery.isLoading;

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyUrl = useCallback(
    async (event: MouseEvent<HTMLButtonElement>, site: OrganizationSiteVO): Promise<void> => {
      event.preventDefault();
      event.stopPropagation();
      try {
        await navigator.clipboard.writeText(site.url);
        trackEvent("site_nav_action", { action: "copy_url" });
        setCopiedId(site.id);
        $tip("已复制站点链接", "success");
        if (copyTimerRef.current !== null) {
          window.clearTimeout(copyTimerRef.current);
        }
        copyTimerRef.current = window.setTimeout(() => {
          copyTimerRef.current = null;
          setCopiedId(null);
        }, 1500);
      } catch {
        $tip("复制链接失败", "error");
      }
    },
    [],
  );

  const groupOptions = useMemo<readonly GroupOption[]>(() => {
    const metaMap = new Map<
      string,
      { key: string; count: number; groupPriority: number; orderIndex: number }
    >();
    let nextOrder = 0;

    for (const site of sites) {
      const key = resolveSiteGroupKey(site.groupName);
      const priority = site.groupPriority ?? 0;
      const existing = metaMap.get(key);
      if (!existing) {
        metaMap.set(key, {
          key,
          count: 1,
          groupPriority: priority,
          orderIndex: nextOrder++,
        });
      } else {
        existing.count += 1;
        if (priority > existing.groupPriority) {
          existing.groupPriority = priority;
        }
      }
    }

    const sortedGroups = Array.from(metaMap.values()).sort(compareGroupMeta);
    const list: GroupOption[] = [
      { key: "all", label: "全部", count: sites.length > 0 ? sites.length : undefined },
    ];
    for (const item of sortedGroups) {
      list.push({
        key: item.key,
        label: resolveSiteGroupLabel(item.key),
        count: item.count,
      });
    }
    if (selectedGroup !== "all" && !metaMap.has(selectedGroup)) {
      list.push({
        key: selectedGroup,
        label: resolveSiteGroupLabel(selectedGroup),
        count: 0,
      });
    }
    return list;
  }, [selectedGroup, sites]);

  const handleSearchSubmit = useCallback(
    (nextKeyword: string): void => {
      setSearchParams(withSiteListFilters(searchParams, { keyword: nextKeyword }), {
        preventScrollReset: true,
        state: location.state,
      });
      if (submittedKeyword === nextKeyword.trim()) {
        void sitesQuery.refetch();
      }
    },
    [location.state, searchParams, setSearchParams, sitesQuery, submittedKeyword],
  );

  const handleGroupChange = useCallback(
    (nextGroup: string): void => {
      setSearchParams(withSiteListFilters(searchParams, { selectedGroup: nextGroup }), {
        preventScrollReset: true,
        state: location.state,
      });
    },
    [location.state, searchParams, setSearchParams],
  );

  const handleResetFilters = useCallback((): void => {
    setSearchParams(withSiteListFilters(searchParams, { keyword: "", selectedGroup: "all" }), {
      preventScrollReset: true,
      state: location.state,
    });
  }, [location.state, searchParams, setSearchParams]);

  const hasActiveFilters = Boolean(submittedKeyword || selectedGroup !== "all");

  const filteredSites = useMemo(() => {
    const kw = submittedKeyword.toLowerCase();
    return sites.filter((site) => {
      const groupKey = resolveSiteGroupKey(site.groupName);
      if (selectedGroup !== "all" && groupKey !== selectedGroup) {
        return false;
      }
      if (!kw) return true;
      return (
        site.name.toLowerCase().includes(kw) ||
        (site.description ?? "").toLowerCase().includes(kw) ||
        formatSiteHost(site.url).toLowerCase().includes(kw) ||
        resolveSiteGroupLabel(groupKey).toLowerCase().includes(kw)
      );
    });
  }, [selectedGroup, sites, submittedKeyword]);

  const groupedEntries = useMemo<readonly GroupBucket[]>(() => {
    const map = new Map<string, GroupBucket>();
    let nextOrder = 0;

    for (const site of filteredSites) {
      const key = resolveSiteGroupKey(site.groupName);
      const priority = site.groupPriority ?? 0;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          label: resolveSiteGroupLabel(key),
          groupPriority: priority,
          orderIndex: nextOrder++,
          items: [site],
        });
      } else {
        existing.items.push(site);
        if (priority > existing.groupPriority) {
          existing.groupPriority = priority;
        }
      }
    }

    return Array.from(map.values())
      .sort(compareGroupMeta)
      .map((bucket) => ({
        ...bucket,
        items: bucket.items
          .map((item, idx) => ({ item, idx }))
          .sort((a, b) => {
            const diff = (b.item.priority ?? 0) - (a.item.priority ?? 0);
            return diff !== 0 ? diff : a.idx - b.idx;
          })
          .map(({ item }) => item),
      }));
  }, [filteredSites]);

  if (userLoading) return null;
  if (!siteNavigationEnabled) {
    return <Navigate to="/dashboard/planning" replace />;
  }

  return (
    <ListPageLayout className="gap-6" aria-busy={sitesQuery.isFetching || undefined}>
      {(sites.length > 0 || hasActiveFilters || canManageSites) && (
        <SiteFilterBar
          submittedKeyword={submittedKeyword}
          selectedGroup={selectedGroup}
          groupOptions={groupOptions}
          canManageSites={canManageSites}
          onSearchSubmit={handleSearchSubmit}
          onGroupChange={handleGroupChange}
        />
      )}

      {sitesQuery.isError && !sitesQuery.data ? (
        <div role="alert" className="my-auto flex flex-col items-center gap-3 text-sm">
          {sitesQuery.error.message}
          <Button className="rounded-full" onClick={() => void sitesQuery.refetch()}>
            重试
          </Button>
        </div>
      ) : loading ? (
        <PageLoading message="正在加载站点..." className="flex-1" />
      ) : filteredSites.length === 0 ? (
        hasActiveFilters ? (
          <EmptyState
            icon={<Search className="size-5 text-muted-foreground" />}
            title="没有匹配的站点"
            description="可以调整关键词或切换分组后再试。"
            action={
              <Button variant="outline" className="rounded-full" onClick={handleResetFilters}>
                重置筛选
              </Button>
            }
            className="my-auto"
          />
        ) : (
          <EmptyState
            icon={<Globe className="size-5 text-muted-foreground" />}
            title="还没有站点导航"
            description={
              canManageSites
                ? "添加组织常用的外部站点后，成员即可从这里直达。"
                : "当前组织尚未配置外部站点。"
            }
            action={
              canManageSites ? (
                <Link
                  to="/dashboard/org-admin/sites"
                  className={cn(buttonVariants({ variant: "default" }), "rounded-full px-4")}
                >
                  管理站点
                </Link>
              ) : undefined
            }
            className="my-auto"
          />
        )
      ) : (
        <>
          <div className="flex flex-col gap-7">
            {groupedEntries.map((group) => (
              <section key={group.key} aria-label={group.label} className="space-y-3">
                <div className="flex items-baseline gap-2 px-1">
                  <h2 className="min-w-0 wrap-anywhere text-sm font-semibold tracking-tight text-foreground">
                    {group.label}
                  </h2>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {formatNumber(group.items.length)}
                  </span>
                </div>

                <div
                  className={cn(
                    filteredSites.length <= 40 && "motion-stagger-grid",
                    "grid grid-cols-[repeat(auto-fill,minmax(min(100%,15.5rem),1fr))] gap-3.5",
                  )}
                >
                  {group.items.map((site) => {
                    const host = formatSiteHost(site.url);
                    const isCopied = copiedId === site.id;

                    return (
                      <article
                        key={site.id}
                        className="motion-card-lift group/site relative flex flex-col justify-between overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] transition-colors hover:border-foreground/20 dark:shadow-none dark:hover:border-foreground/24"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
                            <SiteIcon
                              iconName={site.icon}
                              iconUrl={site.iconUrl}
                              alt={site.name}
                              variant="card"
                              className="motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-spring-pop motion-safe:group-hover/site:scale-105"
                            />

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`复制链接：${site.name}`}
                                title="复制链接"
                                onClick={(event) => void handleCopyUrl(event, site)}
                                className="relative z-10 flex size-7 cursor-pointer items-center justify-center rounded-full text-muted-foreground opacity-0 transition-[opacity,background-color,color] group-hover/site:opacity-100 hover:bg-secondary hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                {isCopied ? (
                                  <Check aria-hidden="true" className="size-3.5" />
                                ) : (
                                  <Copy aria-hidden="true" className="size-3.5" />
                                )}
                              </button>

                              <span
                                aria-hidden="true"
                                className="flex size-7 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors duration-150 group-hover/site:border-accent-soft-border group-hover/site:bg-accent-soft group-hover/site:text-accent-soft-foreground"
                              >
                                <ArrowUpRight className="size-3.5 motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-hover/site:translate-x-0.5 motion-safe:group-hover/site:-translate-y-0.5" />
                              </span>
                            </div>
                          </div>

                          <div className="px-4 pb-3">
                            <h3
                              title={site.name}
                              className="truncate text-sm font-medium tracking-[-0.01em] text-foreground"
                            >
                              <a
                                href={site.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={site.name}
                                onClick={() =>
                                  trackEvent("site_nav_action", { action: "open_site" })
                                }
                                className="outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
                              >
                                {site.name}
                              </a>
                            </h3>
                            <p
                              title={site.description || undefined}
                              className="mt-1 line-clamp-2 min-h-10 wrap-anywhere text-xs leading-5 text-muted-foreground"
                            >
                              {site.description ?? ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 px-4 pb-3.5">
                          <span
                            title={site.url}
                            className="inline-flex max-w-full items-center gap-1.5 truncate rounded-full bg-muted px-2.5 py-0.5 font-mono text-xs text-muted-foreground"
                          >
                            <span
                              aria-hidden="true"
                              className="size-1.5 shrink-0 rounded-full bg-primary/45"
                            />
                            <span className="truncate">{host}</span>
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>

          <PaginationBar
            variant="page"
            unit="个站点"
            page={1}
            pageSize={Math.max(filteredSites.length, 1)}
            total={filteredSites.length}
            onPageChange={() => undefined}
          />
        </>
      )}
    </ListPageLayout>
  );
}
