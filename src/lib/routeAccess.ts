import {
  ORG_PERMISSIONS,
  evaluateOrgPermission,
  type OrgPermissionContext,
  type PermissionRequirement,
} from "@/lib/permissions";
import { readCachedOrgMeta } from "@/lib/orgMetaCache";
import { queryClient } from "@/lib/queryClient";
import { scopedKey } from "@/lib/queryKeys";
import { getSessionSnapshot } from "@/lib/session";
import type { OrganizationSimpleInfoVO } from "@/types/user";

export interface RouteAccessRule {
  readonly pathPrefix: string;
  readonly requirement: PermissionRequirement;
}

/**
 * 组织管理端侧边栏默认跳转顺序（与 AppSidebar 顺序一致）。
 */
export const ORG_ADMIN_DEFAULT_ROUTES: readonly RouteAccessRule[] = [
  {
    pathPrefix: "/dashboard/org-admin/projects",
    requirement: { permission: ORG_PERMISSIONS.PROJECTS },
  },
  { pathPrefix: "/dashboard/org-admin/files", requirement: { permission: ORG_PERMISSIONS.FILES } },
  {
    pathPrefix: "/dashboard/org-admin/project-types",
    requirement: { permission: ORG_PERMISSIONS.PROJECT_TYPES },
  },
  {
    pathPrefix: "/dashboard/org-admin/preset-tags",
    requirement: { permission: ORG_PERMISSIONS.PRESET_TAGS },
  },
  {
    pathPrefix: "/dashboard/org-admin/preset-fields",
    requirement: { permission: ORG_PERMISSIONS.PRESET_FIELDS },
  },
  {
    pathPrefix: "/dashboard/org-admin/members",
    requirement: { permission: ORG_PERMISSIONS.MEMBERS },
  },
  {
    pathPrefix: "/dashboard/org-admin/overview",
    requirement: { permission: ORG_PERMISSIONS.OVERVIEW },
  },
  { pathPrefix: "/dashboard/org-admin/roles", requirement: { ownerOnly: true } },
  {
    pathPrefix: "/dashboard/org-admin/invites",
    requirement: { permission: ORG_PERMISSIONS.INVITES },
  },
  {
    pathPrefix: "/dashboard/org-admin/applications",
    requirement: { permission: ORG_PERMISSIONS.APPLICATIONS },
  },
  {
    pathPrefix: "/dashboard/org-admin/deletion-requests",
    requirement: { permission: ORG_PERMISSIONS.DELETION_REQUESTS },
  },
  { pathPrefix: "/dashboard/org-admin/tasks", requirement: { permission: ORG_PERMISSIONS.TASKS } },
  {
    pathPrefix: "/dashboard/org-admin/workflows",
    requirement: { permission: ORG_PERMISSIONS.WORKFLOWS },
  },
  {
    pathPrefix: "/dashboard/org-admin/webhooks",
    requirement: { permission: ORG_PERMISSIONS.WEBHOOKS },
  },
  {
    pathPrefix: "/dashboard/org-admin/settings",
    requirement: { permission: ORG_PERMISSIONS.SETTINGS },
  },
  { pathPrefix: "/dashboard/org-admin/sites", requirement: { permission: ORG_PERMISSIONS.SITES } },
];

/**
 * 全部受 RBAC 保护的路由权限表（按前缀从长到短匹配）。
 */
export const ROUTE_ACCESS_RULES: readonly RouteAccessRule[] = [
  ...ORG_ADMIN_DEFAULT_ROUTES,
  {
    pathPrefix: "/dashboard/org-admin/create",
    requirement: { permission: ORG_PERMISSIONS.WORKFLOWS },
  },
  { pathPrefix: "/dashboard/org-admin", requirement: { anyOrgAdmin: true } },
  { pathPrefix: "/dashboard/workshop/tasks", requirement: { permission: ORG_PERMISSIONS.TASKS } },
];

export function matchRoutePermissionRequirement(pathname: string): PermissionRequirement | null {
  for (const rule of ROUTE_ACCESS_RULES) {
    if (pathname === rule.pathPrefix || pathname.startsWith(`${rule.pathPrefix}/`)) {
      return rule.requirement;
    }
  }
  return null;
}

export function firstAccessibleOrgAdminPath(ctx: OrgPermissionContext): string | null {
  for (const item of ORG_ADMIN_DEFAULT_ROUTES) {
    if (evaluateOrgPermission(ctx, item.requirement)) {
      return item.pathPrefix;
    }
  }
  return null;
}

/**
 * 供 React Router Loader 同步判定当前会话是否具备对应路由预取权限。
 * 优先读取 QueryClient 里的最新组织列表，其次回退 sessionStorage 缓存。
 */
export function resolveLoaderPermissionContext(): OrgPermissionContext {
  const session = getSessionSnapshot();
  const organizations = session.userId
    ? queryClient.getQueryData<OrganizationSimpleInfoVO[]>(
        scopedKey(["organizations"], "account", session),
      )
    : undefined;
  const currentOrg =
    session.orgId && organizations
      ? organizations.find((org) => org.id === session.orgId)
      : undefined;
  const cachedMeta = readCachedOrgMeta(session.userId, session.orgId);

  return {
    role: currentOrg?.role ?? session.role,
    permissions: currentOrg?.permissions ?? cachedMeta?.permissions,
  };
}

export function canAccessInRouteLoader(requirement: PermissionRequirement): boolean {
  return evaluateOrgPermission(resolveLoaderPermissionContext(), requirement);
}
