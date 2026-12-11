import {
  ORG_PERMISSIONS,
  evaluateOrgPermission,
  isOrgOwnerRole,
  type OrgPermissionCode,
} from "@/lib/permissions";

export function isOrganizationOwnerRole(role: string | null | undefined): boolean {
  return isOrgOwnerRole(role);
}

export function hasOrgPermission(
  permissions: readonly string[] | null | undefined,
  code: OrgPermissionCode,
  role?: string | null,
): boolean {
  return evaluateOrgPermission({ role, permissions }, { permission: code });
}

export function hasAnyOrgAdminAccess(
  role: string | null | undefined,
  permissions?: readonly string[] | null,
): boolean {
  return evaluateOrgPermission({ role, permissions }, { anyOrgAdmin: true });
}

export function hasOrgFileManageAccess(
  role: string | null | undefined,
  permissions?: readonly string[] | null,
): boolean {
  return hasOrgPermission(permissions, ORG_PERMISSIONS.FILES, role);
}

export function hasOrgPlanningOverrideAccess(
  role: string | null | undefined,
  permissions?: readonly string[] | null,
): boolean {
  return hasOrgPermission(permissions, ORG_PERMISSIONS.PLANNING_OVERRIDE, role);
}

export function hasOrgSiteManageAccess(
  role: string | null | undefined,
  permissions?: readonly string[] | null,
): boolean {
  return hasOrgPermission(permissions, ORG_PERMISSIONS.SITES, role);
}

export function hasOrgOverviewAccess(
  role: string | null | undefined,
  permissions?: readonly string[] | null,
): boolean {
  return hasOrgPermission(permissions, ORG_PERMISSIONS.OVERVIEW, role);
}

export function organizationMemberRoleLabel(role: string | null | undefined): string {
  if (isOrgOwnerRole(role)) return "组织所有者";
  return "普通成员";
}

export function canEditOrganizationMemberRole(
  actorRole: string | null | undefined,
  targetRole: string | null | undefined,
): boolean {
  return isOrgOwnerRole(actorRole) && !isOrgOwnerRole(targetRole);
}
