import { Compass, Hammer, SlidersHorizontal, type LucideIcon } from "lucide-react";

export interface PrimaryNavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}

export const DASHBOARD_NAV_ITEMS: readonly PrimaryNavItem[] = [
  { to: "/dashboard/planning", label: "广场", icon: Compass },
  { to: "/dashboard/workshop", label: "工坊", icon: Hammer },
  { to: "/dashboard/org-admin", label: "管理", icon: SlidersHorizontal, adminOnly: true },
];

export function isPrimaryNavActive(pathname: string, targetPath: string): boolean {
  if (
    targetPath === "/dashboard/planning" &&
    (pathname === "/dashboard/task-plaza" || pathname === "/dashboard/sites")
  ) {
    return true;
  }
  return pathname === targetPath || pathname.startsWith(`${targetPath}/`);
}
