/**
 * 组织管理端权限码常量（与后端 OrgPermission 枚举保持一一对应）。
 */
export const ORG_PERMISSIONS = {
  PROJECTS: "org:projects",
  FILES: "org:files",
  PROJECT_TYPES: "org:project-types",
  PRESET_TAGS: "org:preset-tags",
  PRESET_FIELDS: "org:preset-fields",
  SITES: "org:sites",
  MEMBERS: "org:members",
  OVERVIEW: "org:overview",
  INVITES: "org:invites",
  APPLICATIONS: "org:applications",
  DELETION_REQUESTS: "org:deletion-requests",
  TASKS: "org:tasks",
  WORKFLOWS: "org:workflows",
  WEBHOOKS: "org:webhooks",
  SETTINGS: "org:settings",
  PLANNING_OVERRIDE: "org:planning-override",
} as const;

export type OrgPermissionCode = (typeof ORG_PERMISSIONS)[keyof typeof ORG_PERMISSIONS];

export type PermissionRequirement =
  | { readonly permission: OrgPermissionCode }
  | { readonly anyOf: readonly OrgPermissionCode[] }
  | { readonly ownerOnly: true }
  | { readonly anyOrgAdmin: true };

export interface OrgPermissionContext {
  readonly role?: string | null;
  readonly permissions?: readonly string[] | null;
}

export function isOrgOwnerRole(role: string | null | undefined): boolean {
  return role?.trim().toUpperCase() === "ORG_OWNER";
}

export function evaluateOrgPermission(
  ctx: OrgPermissionContext,
  requirement: PermissionRequirement,
): boolean {
  if ("ownerOnly" in requirement) {
    return isOrgOwnerRole(ctx.role);
  }
  if (isOrgOwnerRole(ctx.role)) {
    return true;
  }
  const permissions = ctx.permissions;
  if (!permissions || permissions.length === 0) {
    return false;
  }
  if ("anyOrgAdmin" in requirement) {
    return permissions.length > 0;
  }
  if ("permission" in requirement) {
    return permissions.includes(requirement.permission);
  }
  return requirement.anyOf.some((code) => permissions.includes(code));
}

export function isRootAdminRole(adminRole: string | null | undefined): boolean {
  return adminRole?.trim().toLowerCase() === "root";
}
