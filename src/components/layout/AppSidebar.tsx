import { useEffect, useRef, type ReactElement } from "react";
import { BookOpen, type LucideIcon, Magnet } from "lucide-react";
import { Link } from "react-router";

import { isOrganizationManagerRole } from "@/lib/organizationRole";
import { prefetchApiQuery } from "@/lib/routeQuery";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { usePendingPathname } from "@/hooks/usePendingPathname";
import { cn } from "@/lib/utils";
import {
  plazaListQuery,
  plazaTaskTypesQuery,
  projectListQuery,
  projectTypesQuery,
} from "@/queries/planning";

interface SidebarItem {
  to: string;
  label: string;
  icon?: LucideIcon;
  activePrefixes: readonly string[];
}

const planningItems: readonly SidebarItem[] = [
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

const orgAdminItems: readonly SidebarItem[] = [
  {
    to: "/dashboard/org-admin/projects",
    label: "企划",
    activePrefixes: ["/dashboard/org-admin/projects"],
  },
  {
    to: "/dashboard/org-admin/files",
    label: "文件",
    activePrefixes: ["/dashboard/org-admin/files"],
  },
  {
    to: "/dashboard/org-admin/project-types",
    label: "企划类型",
    activePrefixes: ["/dashboard/org-admin/project-types"],
  },
  {
    to: "/dashboard/org-admin/preset-tags",
    label: "标签",
    activePrefixes: ["/dashboard/org-admin/preset-tags"],
  },
  {
    to: "/dashboard/org-admin/preset-fields",
    label: "表单字段",
    activePrefixes: ["/dashboard/org-admin/preset-fields"],
  },
  {
    to: "/dashboard/org-admin/members",
    label: "成员",
    activePrefixes: ["/dashboard/org-admin/members"],
  },
  {
    to: "/dashboard/org-admin/invites",
    label: "邀请码",
    activePrefixes: ["/dashboard/org-admin/invites"],
  },
  {
    to: "/dashboard/org-admin/applications",
    label: "入组申请",
    activePrefixes: ["/dashboard/org-admin/applications"],
  },
  {
    to: "/dashboard/org-admin/deletion-requests",
    label: "删除请求",
    activePrefixes: ["/dashboard/org-admin/deletion-requests"],
  },
  {
    to: "/dashboard/org-admin/tasks",
    label: "任务",
    activePrefixes: ["/dashboard/org-admin/tasks"],
  },
  {
    to: "/dashboard/org-admin/workflows",
    label: "工作流",
    activePrefixes: ["/dashboard/org-admin/workflows", "/dashboard/org-admin/create"],
  },
  {
    to: "/dashboard/org-admin/webhooks",
    label: "Webhook",
    activePrefixes: ["/dashboard/org-admin/webhooks"],
  },
  {
    to: "/dashboard/org-admin/settings",
    label: "组织设置",
    activePrefixes: ["/dashboard/org-admin/settings"],
  },
];

function isSidebarItemActive(pathname: string, item: SidebarItem): boolean {
  const matched = item.activePrefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  if (matched) {
    return true;
  }
  if (pathname === "/dashboard" && item.to === "/dashboard/planning") return true;
  return pathname === "/dashboard/org-admin" && item.to === "/dashboard/org-admin/projects";
}

function sidebarItems(pathname: string, isOrgAdmin: boolean): readonly SidebarItem[] {
  if (pathname.startsWith("/dashboard/workshop")) return [];
  if (pathname === "/dashboard/settings" || pathname.startsWith("/dashboard/settings/")) return [];
  if (pathname.startsWith("/dashboard/org-admin")) return isOrgAdmin ? orgAdminItems : [];
  return planningItems;
}

function prefetchSidebarTarget(target: string): void {
  if (target === "/dashboard/planning") {
    prefetchApiQuery(projectListQuery());
    prefetchApiQuery(projectTypesQuery());
  } else if (target === "/dashboard/task-plaza") {
    prefetchApiQuery(plazaListQuery("ALL"));
    prefetchApiQuery(projectTypesQuery());
    prefetchApiQuery(plazaTaskTypesQuery());
  }
}

export default function AppSidebar() {
  const pathname = usePendingPathname();
  const { role } = useCurrentUser();
  const items = sidebarItems(pathname, isOrganizationManagerRole(role));

  if (items.length === 0) return null;

  return (
    <aside className="border-border bg-sidebar flex h-full w-56 shrink-0 flex-col overflow-y-auto border-r">
      <nav aria-label="侧栏" className="flex-1 space-y-0.5 px-3 py-3">
        {items.map((item) => {
          const isActive = isSidebarItemActive(pathname, item);
          const Icon = item.icon;

          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={isActive ? "page" : undefined}
              onMouseEnter={() => {
                if (!isActive) prefetchSidebarTarget(item.to);
              }}
              onFocus={() => {
                if (!isActive) prefetchSidebarTarget(item.to);
              }}
              className={cn(
                "group flex min-w-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-[color,background-color,transform] duration-200 ease-smooth motion-safe:active:scale-[0.985]",
                isActive
                  ? "bg-accent-soft font-medium text-accent-soft-foreground"
                  : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
              )}
            >
              {Icon && (
                <Icon className="h-4 w-4 shrink-0 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-lively motion-safe:group-hover:scale-105" />
              )}
              {item.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

export function MobileSubNav(): ReactElement | null {
  const pathname = usePendingPathname();
  const { role } = useCurrentUser();
  const items = sidebarItems(pathname, isOrganizationManagerRole(role));
  const activeRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView?.({ block: "nearest", inline: "center" });
  }, [pathname]);

  if (items.length === 0) return null;

  return (
    <nav
      aria-label="子导航"
      className="border-border bg-sidebar flex h-11 shrink-0 items-center gap-1 overflow-x-auto border-b px-3 [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden"
    >
      {items.map((item) => {
        const isActive = isSidebarItemActive(pathname, item);
        const Icon = item.icon;

        return (
          <Link
            key={item.to}
            ref={isActive ? activeRef : undefined}
            to={item.to}
            aria-current={isActive ? "page" : undefined}
            onFocus={() => {
              if (!isActive) prefetchSidebarTarget(item.to);
            }}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs whitespace-nowrap transition-colors duration-150",
              isActive
                ? "bg-accent-soft font-medium text-accent-soft-foreground"
                : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
            )}
          >
            {Icon && <Icon className="size-3.5 shrink-0" />}
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
