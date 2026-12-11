import { useEffect, useRef, type ReactElement } from "react";
import {
  BarChart3,
  BookOpen,
  FolderKanban,
  FolderOpen,
  GitBranch,
  Globe,
  ListChecks,
  Magnet,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  Tags,
  Ticket,
  Trash2,
  UserPlus,
  Users,
  Webhook,
  type LucideIcon,
} from "lucide-react";
import { Link } from "react-router";

import {
  ORG_PERMISSIONS,
  evaluateOrgPermission,
  type PermissionRequirement,
} from "@/lib/permissions";
import { firstAccessibleOrgAdminPath as resolveFirstAccessibleOrgAdminPath } from "@/lib/routeAccess";
import { prefetchApiQuery } from "@/lib/routeQuery";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { usePendingPathname } from "@/hooks/usePendingPathname";
import { useSlidingPill } from "@/hooks/useSlidingPill";
import { cn } from "@/lib/utils";
import {
  plazaListQuery,
  plazaTaskTypesQuery,
  projectListQuery,
  projectTypesQuery,
} from "@/queries/planning";
import { organizationSitesQuery } from "@/queries/site";

interface SidebarItem {
  to: string;
  label: string;
  icon?: LucideIcon;
  activePrefixes: readonly string[];
  requirement?: PermissionRequirement;
}

interface SidebarSection {
  title?: string;
  items: readonly SidebarItem[];
}

const planningItems: readonly SidebarItem[] = [
  {
    to: "/dashboard/sites",
    label: "站点导航",
    icon: Globe,
    activePrefixes: ["/dashboard/sites"],
  },
  {
    to: "/dashboard/planning",
    label: "企划",
    icon: BookOpen,
    activePrefixes: ["/dashboard/planning"],
  },
  {
    to: "/dashboard/task-plaza",
    label: "任务大厅",
    icon: Magnet,
    activePrefixes: ["/dashboard/task-plaza"],
  },
];

const orgAdminSections: readonly SidebarSection[] = [
  {
    title: "内容与配置",
    items: [
      {
        to: "/dashboard/org-admin/projects",
        label: "企划",
        icon: FolderKanban,
        activePrefixes: ["/dashboard/org-admin/projects"],
        requirement: { permission: ORG_PERMISSIONS.PROJECTS },
      },
      {
        to: "/dashboard/org-admin/files",
        label: "文件",
        icon: FolderOpen,
        activePrefixes: ["/dashboard/org-admin/files"],
        requirement: { permission: ORG_PERMISSIONS.FILES },
      },
      {
        to: "/dashboard/org-admin/project-types",
        label: "企划类型",
        icon: Tags,
        activePrefixes: ["/dashboard/org-admin/project-types"],
        requirement: { permission: ORG_PERMISSIONS.PROJECT_TYPES },
      },
      {
        to: "/dashboard/org-admin/preset-tags",
        label: "标签",
        icon: Tag,
        activePrefixes: ["/dashboard/org-admin/preset-tags"],
        requirement: { permission: ORG_PERMISSIONS.PRESET_TAGS },
      },
      {
        to: "/dashboard/org-admin/preset-fields",
        label: "表单字段",
        icon: SlidersHorizontal,
        activePrefixes: ["/dashboard/org-admin/preset-fields"],
        requirement: { permission: ORG_PERMISSIONS.PRESET_FIELDS },
      },
    ],
  },
  {
    title: "成员与审核",
    items: [
      {
        to: "/dashboard/org-admin/members",
        label: "成员",
        icon: Users,
        activePrefixes: ["/dashboard/org-admin/members"],
        requirement: { permission: ORG_PERMISSIONS.MEMBERS },
      },
      {
        to: "/dashboard/org-admin/overview",
        label: "协作概况",
        icon: BarChart3,
        activePrefixes: ["/dashboard/org-admin/overview"],
        requirement: { permission: ORG_PERMISSIONS.OVERVIEW },
      },
      {
        to: "/dashboard/org-admin/roles",
        label: "角色",
        icon: ShieldCheck,
        activePrefixes: ["/dashboard/org-admin/roles"],
        requirement: { ownerOnly: true },
      },
      {
        to: "/dashboard/org-admin/invites",
        label: "邀请码",
        icon: Ticket,
        activePrefixes: ["/dashboard/org-admin/invites"],
        requirement: { permission: ORG_PERMISSIONS.INVITES },
      },
      {
        to: "/dashboard/org-admin/applications",
        label: "入组申请",
        icon: UserPlus,
        activePrefixes: ["/dashboard/org-admin/applications"],
        requirement: { permission: ORG_PERMISSIONS.APPLICATIONS },
      },
      {
        to: "/dashboard/org-admin/deletion-requests",
        label: "删除请求",
        icon: Trash2,
        activePrefixes: ["/dashboard/org-admin/deletion-requests"],
        requirement: { permission: ORG_PERMISSIONS.DELETION_REQUESTS },
      },
    ],
  },
  {
    title: "流程与组织",
    items: [
      {
        to: "/dashboard/org-admin/tasks",
        label: "任务",
        icon: ListChecks,
        activePrefixes: ["/dashboard/org-admin/tasks"],
        requirement: { permission: ORG_PERMISSIONS.TASKS },
      },
      {
        to: "/dashboard/org-admin/workflows",
        label: "工作流",
        icon: GitBranch,
        activePrefixes: ["/dashboard/org-admin/workflows", "/dashboard/org-admin/create"],
        requirement: { permission: ORG_PERMISSIONS.WORKFLOWS },
      },
      {
        to: "/dashboard/org-admin/webhooks",
        label: "Webhook",
        icon: Webhook,
        activePrefixes: ["/dashboard/org-admin/webhooks"],
        requirement: { permission: ORG_PERMISSIONS.WEBHOOKS },
      },
      {
        to: "/dashboard/org-admin/settings",
        label: "组织设置",
        icon: Settings,
        activePrefixes: ["/dashboard/org-admin/settings"],
        requirement: { permission: ORG_PERMISSIONS.SETTINGS },
      },
    ],
  },
  {
    title: "可选模块",
    items: [
      {
        to: "/dashboard/org-admin/sites",
        label: "站点导航",
        icon: Globe,
        activePrefixes: ["/dashboard/org-admin/sites"],
        requirement: { permission: ORG_PERMISSIONS.SITES },
      },
    ],
  },
];

function isOrgAdminItemAccessible(
  item: SidebarItem,
  role: string | null | undefined,
  permissions: readonly string[] | undefined,
): boolean {
  if (!item.requirement) return true;
  return evaluateOrgPermission({ role, permissions }, item.requirement);
}

function visibleOrgAdminSections(
  role: string | null | undefined,
  permissions: readonly string[] | undefined,
): readonly SidebarSection[] {
  return orgAdminSections
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => isOrgAdminItemAccessible(item, role, permissions)),
    }))
    .filter((section) => section.items.length > 0);
}

export function firstAccessibleOrgAdminPath(
  role: string | null | undefined,
  permissions: readonly string[] | undefined,
): string | null {
  return resolveFirstAccessibleOrgAdminPath({ role, permissions });
}

function isSidebarItemActive(
  pathname: string,
  item: SidebarItem,
  siteNavigationEnabled: boolean,
): boolean {
  const matched = item.activePrefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  if (matched) {
    return true;
  }
  const plazaEntry = siteNavigationEnabled ? "/dashboard/sites" : "/dashboard/planning";
  if (pathname === "/dashboard" && item.to === plazaEntry) return true;
  return pathname === "/dashboard/org-admin" && item.to === "/dashboard/org-admin/projects";
}

function sidebarSections(
  pathname: string,
  role: string | null | undefined,
  permissions: readonly string[] | undefined,
  siteNavigationEnabled: boolean,
): readonly SidebarSection[] {
  if (pathname.startsWith("/dashboard/workshop")) return [];
  if (pathname === "/dashboard/settings" || pathname.startsWith("/dashboard/settings/")) return [];
  if (pathname.startsWith("/dashboard/org-admin")) {
    return visibleOrgAdminSections(role, permissions);
  }
  const visiblePlanningItems = siteNavigationEnabled
    ? planningItems
    : planningItems.filter((item) => item.to !== "/dashboard/sites");
  return [{ items: visiblePlanningItems }];
}

function sidebarItems(
  pathname: string,
  role: string | null | undefined,
  permissions: readonly string[] | undefined,
  siteNavigationEnabled: boolean,
): readonly SidebarItem[] {
  return sidebarSections(pathname, role, permissions, siteNavigationEnabled).flatMap(
    (section) => section.items,
  );
}

function prefetchSidebarTarget(target: string): void {
  if (target === "/dashboard/planning") {
    prefetchApiQuery(projectListQuery());
    prefetchApiQuery(projectTypesQuery());
  } else if (target === "/dashboard/task-plaza") {
    prefetchApiQuery(plazaListQuery("ALL"));
    prefetchApiQuery(projectTypesQuery());
    prefetchApiQuery(plazaTaskTypesQuery());
  } else if (target === "/dashboard/sites") {
    prefetchApiQuery(organizationSitesQuery());
  }
}

export default function AppSidebar() {
  const pathname = usePendingPathname();
  const { role, permissions, siteNavigationEnabled = false } = useCurrentUser();
  const sections = sidebarSections(pathname, role, permissions, siteNavigationEnabled);
  const items = sidebarItems(pathname, role, permissions, siteNavigationEnabled);
  const activeItemTo =
    items.find((item) => isSidebarItemActive(pathname, item, siteNavigationEnabled))?.to ?? null;
  const {
    containerRef: sidebarNavRef,
    indicatorRef: sidebarIndicatorRef,
    ready: sidebarPillReady,
  } = useSlidingPill<HTMLElement>(activeItemTo, items.length);

  if (sections.length === 0) return null;

  return (
    <aside className="border-border bg-sidebar flex h-full w-56 shrink-0 flex-col overflow-y-auto border-r">
      <nav
        ref={sidebarNavRef}
        aria-label="侧栏"
        className="relative isolate flex-1 space-y-4 px-3 py-3"
      >
        <span
          ref={sidebarIndicatorRef}
          aria-hidden="true"
          className={cn(
            "motion-sliding-pill pointer-events-none absolute top-0 left-0 z-0 rounded-lg bg-accent-soft ring-1 ring-accent-soft-border",
            sidebarPillReady ? "opacity-100" : "opacity-0",
          )}
        />
        {sections.map((section, index) => (
          <div
            key={section.title ?? `section-${index}`}
            className={cn("space-y-0.5", index > 0 && "border-t border-border pt-3.5")}
          >
            {section.title && (
              <div className="mb-1.5 px-3 text-[11px] font-medium tracking-wider text-muted-foreground/80">
                {section.title}
              </div>
            )}
            {section.items.map((item) => {
              const isActive = isSidebarItemActive(pathname, item, siteNavigationEnabled);
              const Icon = item.icon;

              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={isActive ? "page" : undefined}
                  data-pill-active={isActive ? "true" : undefined}
                  onMouseEnter={() => {
                    if (!isActive) prefetchSidebarTarget(item.to);
                  }}
                  onFocus={() => {
                    if (!isActive) prefetchSidebarTarget(item.to);
                  }}
                  className={cn(
                    "group relative z-10 flex min-w-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-[color,background-color,transform] duration-200 ease-smooth motion-safe:active:scale-[0.985]",
                    isActive
                      ? sidebarPillReady
                        ? "font-medium text-accent-soft-foreground"
                        : "bg-accent-soft font-medium text-accent-soft-foreground ring-1 ring-accent-soft-border"
                      : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                  )}
                >
                  {Icon && (
                    <Icon
                      aria-hidden="true"
                      className={cn(
                        "size-4 shrink-0 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-spring-pop motion-safe:group-hover:scale-110",
                        isActive ? "text-accent-soft-foreground" : "text-muted-foreground/80",
                      )}
                    />
                  )}
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
    </aside>
  );
}

export function MobileSubNav(): ReactElement | null {
  const pathname = usePendingPathname();
  const { role, permissions, siteNavigationEnabled = false } = useCurrentUser();
  const items = sidebarItems(pathname, role, permissions, siteNavigationEnabled);
  const activeRef = useRef<HTMLAnchorElement>(null);
  const activeItemTo =
    items.find((item) => isSidebarItemActive(pathname, item, siteNavigationEnabled))?.to ?? null;
  const {
    containerRef: mobileNavRef,
    indicatorRef: mobileIndicatorRef,
    ready: mobilePillReady,
  } = useSlidingPill<HTMLElement>(activeItemTo, items.length);

  useEffect(() => {
    activeRef.current?.scrollIntoView?.({ block: "nearest", inline: "center" });
  }, [pathname]);

  if (items.length === 0) return null;

  return (
    <nav
      ref={mobileNavRef}
      aria-label="子导航"
      className="border-border bg-sidebar relative isolate flex h-11 shrink-0 items-center gap-1 overflow-x-auto border-b px-3 [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden"
    >
      <span
        ref={mobileIndicatorRef}
        aria-hidden="true"
        className={cn(
          "motion-sliding-pill pointer-events-none absolute top-0 left-0 z-0 rounded-full bg-accent-soft ring-1 ring-accent-soft-border",
          mobilePillReady ? "opacity-100" : "opacity-0",
        )}
      />
      {items.map((item) => {
        const isActive = isSidebarItemActive(pathname, item, siteNavigationEnabled);
        const Icon = item.icon;

        return (
          <Link
            key={item.to}
            ref={isActive ? activeRef : undefined}
            to={item.to}
            aria-current={isActive ? "page" : undefined}
            data-pill-active={isActive ? "true" : undefined}
            onFocus={() => {
              if (!isActive) prefetchSidebarTarget(item.to);
            }}
            className={cn(
              "relative z-10 flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs whitespace-nowrap transition-colors duration-200 ease-smooth",
              isActive
                ? mobilePillReady
                  ? "font-medium text-accent-soft-foreground"
                  : "bg-accent-soft font-medium text-accent-soft-foreground ring-1 ring-accent-soft-border"
                : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
            )}
          >
            {Icon && <Icon aria-hidden="true" className="size-3.5 shrink-0" />}
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
