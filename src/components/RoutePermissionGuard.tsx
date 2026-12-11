import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";

import { usePermission } from "@/hooks/usePermission";
import { firstAccessibleOrgAdminPath, matchRoutePermissionRequirement } from "@/lib/routeAccess";

interface RoutePermissionGuardProps {
  children: ReactNode;
}

/**
 * 布局级细粒度路由权限守卫：根据 routeAccess 声明表统一拦截全部组织管理与受控工坊页面。
 */
export default function RoutePermissionGuard({ children }: RoutePermissionGuardProps) {
  const { pathname } = useLocation();
  const { role, permissions, isLoading, can } = usePermission();

  const requirement = matchRoutePermissionRequirement(pathname);
  if (!requirement) {
    return <>{children}</>;
  }

  if (isLoading) {
    return null;
  }

  if (!can(requirement)) {
    const fallback = pathname.startsWith("/dashboard/org-admin")
      ? (firstAccessibleOrgAdminPath({ role, permissions }) ?? "/dashboard/planning")
      : "/dashboard/workshop";
    return <Navigate to={fallback} replace />;
  }

  return <>{children}</>;
}
