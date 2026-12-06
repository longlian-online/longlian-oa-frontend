import { expect, test } from "vite-plus/test";

import {
  canEditOrganizationMemberRole,
  hasAnyOrgAdminAccess,
  hasOrgFileManageAccess,
  hasOrgPermission,
  hasOrgPlanningOverrideAccess,
  isOrganizationManagerRole,
  isOrganizationOwnerRole,
  organizationMemberRoleLabel,
} from "@/lib/organizationRole";

test("owner and admin can enter organization management", (): void => {
  expect(isOrganizationManagerRole("ORG_OWNER")).toBe(true);
  expect(isOrganizationManagerRole(" org_admin ")).toBe(true);
  expect(isOrganizationManagerRole("ORG_USER")).toBe(false);
  expect(isOrganizationManagerRole(null)).toBe(false);
});

test("permission-driven org admin access checks permissions when present", (): void => {
  expect(hasAnyOrgAdminAccess("ORG_OWNER", [])).toBe(true);
  expect(hasAnyOrgAdminAccess("ORG_USER", ["org:files"])).toBe(true);
  expect(hasAnyOrgAdminAccess("ORG_USER", [])).toBe(false);
  expect(hasOrgPermission(["org:files"], "org:files", "ORG_USER")).toBe(true);
  expect(hasOrgPermission(["org:files"], "org:projects", "ORG_USER")).toBe(false);
  expect(hasOrgFileManageAccess("ORG_USER", ["org:files"])).toBe(true);
  expect(hasOrgFileManageAccess("ORG_USER", ["org:projects"])).toBe(false);
  expect(hasOrgPlanningOverrideAccess("ORG_USER", ["org:planning-override"])).toBe(true);
  expect(hasOrgPlanningOverrideAccess("ORG_ADMIN", ["org:files"])).toBe(false);
  expect(hasOrgPlanningOverrideAccess("ORG_ADMIN", undefined)).toBe(true);
  expect(hasOrgPlanningOverrideAccess("ORG_USER", undefined)).toBe(false);
});

test("only an owner can edit another member role", (): void => {
  expect(isOrganizationOwnerRole("ORG_OWNER")).toBe(true);
  expect(canEditOrganizationMemberRole("ORG_OWNER", "ORG_ADMIN")).toBe(true);
  expect(canEditOrganizationMemberRole("ORG_OWNER", "ORG_USER")).toBe(true);
  expect(canEditOrganizationMemberRole("ORG_OWNER", "ORG_OWNER")).toBe(false);
  expect(canEditOrganizationMemberRole("ORG_ADMIN", "ORG_USER")).toBe(false);
  expect(canEditOrganizationMemberRole("ORG_USER", "ORG_ADMIN")).toBe(false);
});

test("member role labels stay distinct", (): void => {
  expect(organizationMemberRoleLabel("ORG_OWNER")).toBe("组织所有者");
  expect(organizationMemberRoleLabel("ORG_ADMIN")).toBe("组织管理员");
  expect(organizationMemberRoleLabel("ORG_USER")).toBe("普通用户");
  expect(organizationMemberRoleLabel(undefined)).toBe("普通用户");
});
