import { Compass, Hammer, SlidersHorizontal, type LucideIcon } from "lucide-react";

export interface PrimaryNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}

export function resolvePlazaEntryPath(siteNavigationEnabled = false): string {
  return siteNavigationEnabled ? "/dashboard/sites" : "/dashboard/planning";
}

export function resolveDashboardNavItems(siteNavigationEnabled = false): readonly PrimaryNavItem[] {
  return [
    { to: resolvePlazaEntryPath(siteNavigationEnabled), label: "广场", icon: Compass },
    { to: "/dashboard/workshop", label: "工坊", icon: Hammer },
    { to: "/dashboard/org-admin", label: "管理", icon: SlidersHorizontal, adminOnly: true },
  ];
}

export const DASHBOARD_NAV_ITEMS: readonly PrimaryNavItem[] = resolveDashboardNavItems(false);

const PLAZA_PATHS = new Set(["/dashboard/sites", "/dashboard/planning", "/dashboard/task-plaza"]);

export function isPrimaryNavActive(pathname: string, targetPath: string): boolean {
  if (pathname === "/dashboard") {
    return targetPath === "/dashboard/workshop";
  }
  if (
    (targetPath === "/dashboard/sites" || targetPath === "/dashboard/planning") &&
    (PLAZA_PATHS.has(pathname) || pathname.startsWith("/dashboard/planning/"))
  ) {
    return true;
  }
  return pathname === targetPath || pathname.startsWith(`${targetPath}/`);
}
