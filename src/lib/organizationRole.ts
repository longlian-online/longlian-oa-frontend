export function isOrganizationManagerRole(role: string | null | undefined): boolean {
  const normalized = role?.trim().toUpperCase();
  return normalized === "ORG_ADMIN" || normalized === "ORG_OWNER";
}

export function isOrganizationOwnerRole(role: string | null | undefined): boolean {
  return role?.trim().toUpperCase() === "ORG_OWNER";
}

export function hasOrgPermission(
  permissions: readonly string[] | null | undefined,
  code: string,
  role?: string | null,
): boolean {
  if (permissions !== undefined && permissions !== null) {
    return permissions.includes(code);
  }
  return isOrganizationManagerRole(role);
}

export function hasAnyOrgAdminAccess(
  role: string | null | undefined,
  permissions?: readonly string[] | null,
): boolean {
  if (isOrganizationOwnerRole(role)) return true;
  if (permissions !== undefined && permissions !== null) {
    return permissions.length > 0;
  }
  return isOrganizationManagerRole(role);
}

export function hasOrgFileManageAccess(
  role: string | null | undefined,
  permissions?: readonly string[] | null,
): boolean {
  return hasOrgPermission(permissions, "org:files", role);
}

export function hasOrgPlanningOverrideAccess(
  role: string | null | undefined,
  permissions?: readonly string[] | null,
): boolean {
  return hasOrgPermission(permissions, "org:planning-override", role);
}

export function hasOrgSiteManageAccess(
  role: string | null | undefined,
  permissions?: readonly string[] | null,
): boolean {
  return hasOrgPermission(permissions, "org:sites", role);
}

export function hasOrgOverviewAccess(
  role: string | null | undefined,
  permissions?: readonly string[] | null,
): boolean {
  return hasOrgPermission(permissions, "org:overview", role);
}

export function organizationMemberRoleLabel(role: string | null | undefined): string {
  const normalized = role?.trim().toUpperCase();
  if (normalized === "ORG_OWNER") return "组织所有者";
  if (normalized === "ORG_ADMIN") return "组织管理员";
  return "普通用户";
}

export function canEditOrganizationMemberRole(
  actorRole: string | null | undefined,
  targetRole: string | null | undefined,
): boolean {
  return isOrganizationOwnerRole(actorRole) && !isOrganizationOwnerRole(targetRole);
}
