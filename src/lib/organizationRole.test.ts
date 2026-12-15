import { expect, test } from "vite-plus/test";

import {
  canEditOrganizationMemberRole,
  hasAnyOrgAdminAccess,
  hasOrgFileManageAccess,
  hasOrgPermission,
  hasOrgPlanningOverrideAccess,
  isOrganizationOwnerRole,
  organizationMemberRoleLabel,
} from "@/lib/organizationRole";
import { ORG_PERMISSIONS } from "@/lib/permissions";

test("permission-driven org admin access evaluates owner and permissions strictly", (): void => {
  expect(hasAnyOrgAdminAccess("ORG_OWNER", [])).toBe(true);
  expect(hasAnyOrgAdminAccess("ORG_USER", [ORG_PERMISSIONS.FILES])).toBe(true);
  expect(hasAnyOrgAdminAccess("ORG_USER", [])).toBe(false);
  expect(hasOrgPermission([ORG_PERMISSIONS.FILES], ORG_PERMISSIONS.FILES, "ORG_USER")).toBe(true);
  expect(hasOrgPermission([ORG_PERMISSIONS.FILES], ORG_PERMISSIONS.PROJECTS, "ORG_USER")).toBe(
    false,
  );
  expect(hasOrgFileManageAccess("ORG_USER", [ORG_PERMISSIONS.FILES])).toBe(true);
  expect(hasOrgFileManageAccess("ORG_USER", [ORG_PERMISSIONS.PROJECTS])).toBe(false);
  expect(hasOrgPlanningOverrideAccess("ORG_USER", [ORG_PERMISSIONS.PLANNING_OVERRIDE])).toBe(true);
  expect(hasOrgPlanningOverrideAccess("ORG_USER", undefined)).toBe(false);
  expect(hasOrgPlanningOverrideAccess("ORG_OWNER", undefined)).toBe(true);
});

test("only an owner can edit another member role", (): void => {
  expect(isOrganizationOwnerRole("ORG_OWNER")).toBe(true);
  expect(canEditOrganizationMemberRole("ORG_OWNER", "ORG_USER")).toBe(true);
  expect(canEditOrganizationMemberRole("ORG_OWNER", "ORG_OWNER")).toBe(false);
  expect(canEditOrganizationMemberRole("ORG_USER", "ORG_USER")).toBe(false);
});

test("member role labels distinguish owner and member", (): void => {
  expect(organizationMemberRoleLabel("ORG_OWNER")).toBe("组织所有者");
  expect(organizationMemberRoleLabel("ORG_USER")).toBe("普通成员");
  expect(organizationMemberRoleLabel(undefined)).toBe("普通成员");
});
