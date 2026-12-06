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
import { ArrowUpRight, Check, Copy, Globe, Pin, Search, SlidersHorizontal, X } from "lucide-react";
import { Link, useLocation, useSearchParams } from "react-router";

import EmptyState from "@/components/EmptyState";
import ListPageLayout from "@/components/ListPageLayout";
import PageLoading from "@/components/PageLoading";
import PaginationBar from "@/components/PaginationBar";
import SiteLucideIcon from "@/components/SiteLucideIcon";
import { $tip } from "@/components/tip";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useSlidingPill } from "@/hooks/useSlidingPill";
import { hasOrgSiteManageAccess } from "@/lib/organizationRole";
import {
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
    <div className="flex flex-col gap-2.5 rounded-2xl border border-border bg-card/80 p-2 shadow-[0_1px_2px_rgb(0_0_0/0.03)] sm:flex-row sm:items-center sm:justify-between dark:shadow-none">
      <div
        ref={groupNavRef}
        role="group"
        aria-label="站点分组筛选"
        className="relative isolate flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
              onClick={() => onGroupChange(option.key)}
              className={cn(
                "relative z-10 inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs transition-colors duration-200 ease-smooth outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? groupPillReady
                    ? "border-transparent font-medium text-accent-soft-foreground"
                    : "border-accent-soft-border bg-accent-soft font-medium text-accent-soft-foreground"
                  : "border-transparent bg-transparent text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
              )}
            >
              <span>{option.label}</span>
              {option.count !== undefined && (
                <span className="tabular-nums opacity-65">{option.count}</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <form
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            onSearchSubmit(keyword);
          }}
          className="flex h-9 min-w-0 flex-1 items-center gap-1 rounded-full border border-border/80 bg-background/80 pl-3 pr-1 transition-colors focus-within:border-foreground/30 focus-within:bg-background hover:border-foreground/20 sm:w-64 lg:w-72 dark:bg-background/60"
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
            <div className="hidden h-4 w-px shrink-0 bg-border/80 sm:block" aria-hidden="true" />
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

export default function OrganizationSitesPage(): ReactElement {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { role, permissions } = useCurrentUser();
  const canManageSites = hasOrgSiteManageAccess(role, permissions);

  const { selectedGroup, keyword: submittedKeyword } = readSiteListView(searchParams);
  const sitesQuery = useApiQuery(organizationSitesQuery());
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
    const counts = new Map<string, number>();
    const orderedKeys: string[] = [];
    for (const site of sites) {
      const key = resolveSiteGroupKey(site.groupName);
      if (!counts.has(key)) {
        counts.set(key, 0);
        orderedKeys.push(key);
      }
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    orderedKeys.sort((a, b) => {
      if (a === "__ungrouped__") return 1;
      if (b === "__ungrouped__") return -1;
      return 0;
    });
    const list: GroupOption[] = [{ key: "all", label: "全部" }];
    for (const key of orderedKeys) {
      list.push({
        key,
        label: resolveSiteGroupLabel(key),
        count: counts.get(key),
      });
    }
    if (selectedGroup !== "all" && !counts.has(selectedGroup)) {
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
  const isDefaultOverview = !hasActiveFilters;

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

  const residentSites = useMemo(
    () => (isDefaultOverview ? filteredSites.filter((site) => Boolean(site.resident)) : []),
    [filteredSites, isDefaultOverview],
  );

  const groupedLedgerEntries = useMemo(() => {
    const residentIdSet = new Set(residentSites.map((site) => site.id));
    const ledgerSource = isDefaultOverview
      ? filteredSites.filter((site) => !residentIdSet.has(site.id))
      : filteredSites;

    const map = new Map<string, OrganizationSiteVO[]>();
    for (const site of ledgerSource) {
      const key = resolveSiteGroupKey(site.groupName);
      const list = map.get(key) ?? [];
      list.push(site);
      map.set(key, list);
    }

    return Array.from(map.entries())
      .sort(([keyA], [keyB]) => {
        if (keyA === "__ungrouped__") return 1;
        if (keyB === "__ungrouped__") return -1;
        return 0;
      })
      .map(([key, items]) => ({
        key,
        label: resolveSiteGroupLabel(key),
        items,
      }));
  }, [filteredSites, isDefaultOverview, residentSites]);

  const residentGridClassName =
    residentSites.length === 1
      ? "grid-cols-1"
      : residentSites.length === 2
        ? "grid-cols-1 md:grid-cols-2"
        : "grid-cols-1 md:grid-cols-2 xl:grid-cols-3";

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
          <div className="flex flex-col gap-6">
            {residentSites.length > 0 && (
              <section
                aria-label="常驻"
                className="space-y-2.5 rounded-2xl border border-border bg-muted/45 p-2.5 dark:bg-muted/25"
              >
                <div className="flex items-center gap-1.5 px-2 pt-0.5 text-xs font-medium text-muted-foreground">
                  <Pin aria-hidden="true" className="size-3.5" />
                  <h2>常驻</h2>
                </div>

                <div className={cn("motion-stagger-grid grid gap-2.5", residentGridClassName)}>
                  {residentSites.map((site) => {
                    const host = formatSiteHost(site.url);
                    const groupLabel = resolveSiteGroupLabel(resolveSiteGroupKey(site.groupName));
                    const isCopied = copiedId === site.id;

                    return (
                      <article
                        key={site.id}
                        className="motion-card-lift group/resident relative flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-4 shadow-[0_1px_3px_rgb(0_0_0/0.04)] transition-colors hover:border-foreground/20 dark:shadow-none dark:hover:border-foreground/24"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-accent-soft-border bg-accent-soft text-accent-soft-foreground">
                              <SiteLucideIcon
                                iconName={site.icon}
                                aria-hidden="true"
                                className="size-4.5 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-spring-pop motion-safe:group-hover/resident:scale-110"
                              />
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`复制链接：${site.name}`}
                                title="复制链接"
                                onClick={(event) => void handleCopyUrl(event, site)}
                                className="relative z-10 flex size-7 cursor-pointer items-center justify-center rounded-full text-muted-foreground opacity-0 transition-[opacity,background-color,color] group-hover/resident:opacity-100 hover:bg-secondary hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                {isCopied ? (
                                  <Check aria-hidden="true" className="size-3.5" />
                                ) : (
                                  <Copy aria-hidden="true" className="size-3.5" />
                                )}
                              </button>

                              <span
                                aria-hidden="true"
                                className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-muted-foreground transition-colors duration-150 group-hover/resident:bg-accent-soft group-hover/resident:text-accent-soft-foreground"
                              >
                                <span>直达</span>
                                <ArrowUpRight className="size-3.5 motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-hover/resident:translate-x-0.5 motion-safe:group-hover/resident:-translate-y-0.5" />
                              </span>
                            </div>
                          </div>

                          <div>
                            <h3 className="truncate text-base font-medium leading-6 tracking-[-0.01em] text-foreground">
                              <a
                                href={site.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
                              >
                                {site.name}
                              </a>
                            </h3>
                            {site.description ? (
                              <p className="mt-1 line-clamp-2 text-[13px] leading-5 text-muted-foreground">
                                {site.description}
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="truncate font-mono">{host}</span>
                          <span aria-hidden="true">·</span>
                          <span className="shrink-0">{groupLabel}</span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {groupedLedgerEntries.map((group) => {
              const isOdd = group.items.length % 2 === 1;
              return (
                <section key={group.key} aria-label={group.label} className="space-y-2">
                  <div className="flex items-center gap-2 px-1">
                    <h2 className="text-xs font-medium text-muted-foreground">{group.label}</h2>
                    <span className="text-xs tabular-nums text-muted-foreground/70">
                      {group.items.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_3px_rgb(0_0_0/0.04)] md:grid-cols-2 dark:shadow-none">
                    {group.items.map((site, index) => {
                      const isLast = index === group.items.length - 1;
                      const isSecondLastEven = !isOdd && index === group.items.length - 2;
                      const isLeftColumn = index % 2 === 0;
                      const host = formatSiteHost(site.url);
                      const isCopied = copiedId === site.id;

                      return (
                        <article
                          key={site.id}
                          className={cn(
                            "group/ledger relative flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-muted/45",
                            !isLast &&
                              (isSecondLastEven
                                ? "border-b border-border md:border-b-0"
                                : "border-b border-border"),
                            isLeftColumn &&
                              group.items.length > 1 &&
                              "md:border-r md:border-border",
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                              <SiteLucideIcon
                                iconName={site.icon}
                                aria-hidden="true"
                                className="size-4"
                              />
                            </div>

                            <div className="min-w-0">
                              <div className="flex min-w-0 items-center gap-2">
                                <h3 className="truncate text-sm font-medium text-foreground">
                                  <a
                                    href={site.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
                                  >
                                    {site.name}
                                  </a>
                                </h3>
                                {site.resident && !isDefaultOverview && (
                                  <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-soft-foreground">
                                    常驻
                                  </span>
                                )}
                                <span className="hidden truncate font-mono text-xs text-muted-foreground/80 sm:inline">
                                  {host}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                                {site.description || host}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              aria-label={`复制链接：${site.name}`}
                              title="复制链接"
                              onClick={(event) => void handleCopyUrl(event, site)}
                              className="relative z-10 flex size-7 cursor-pointer items-center justify-center rounded-lg text-muted-foreground opacity-0 transition-[opacity,background-color,color] group-hover/ledger:opacity-100 hover:bg-secondary hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {isCopied ? (
                                <Check aria-hidden="true" className="size-3.5" />
                              ) : (
                                <Copy aria-hidden="true" className="size-3.5" />
                              )}
                            </button>
                            <span
                              aria-hidden="true"
                              className="flex size-7 items-center justify-center text-muted-foreground transition-colors group-hover/ledger:text-foreground"
                            >
                              <ArrowUpRight className="size-4 motion-safe:transition-transform motion-safe:duration-150 motion-safe:group-hover/ledger:translate-x-0.5 motion-safe:group-hover/ledger:-translate-y-0.5" />
                            </span>
                          </div>
                        </article>
                      );
                    })}
                    {isOdd && group.items.length > 1 && <div className="hidden md:block" />}
                  </div>
                </section>
              );
            })}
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
