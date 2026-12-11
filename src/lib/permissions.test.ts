// @vitest-environment happy-dom
import { describe, expect, it } from "vite-plus/test";

import {
  ORG_PERMISSIONS,
  evaluateOrgPermission,
  isOrgOwnerRole,
  isRootAdminRole,
} from "@/lib/permissions";
import { firstAccessibleOrgAdminPath, matchRoutePermissionRequirement } from "@/lib/routeAccess";

describe("permissions", () => {
  it("grants all permissions to ORG_OWNER", () => {
    expect(isOrgOwnerRole("ORG_OWNER")).toBe(true);
    expect(evaluateOrgPermission({ role: "ORG_OWNER", permissions: [] }, { ownerOnly: true })).toBe(
      true,
    );
    expect(
      evaluateOrgPermission(
        { role: "ORG_OWNER", permissions: [] },
        { permission: ORG_PERMISSIONS.OVERVIEW },
      ),
    ).toBe(true);
    expect(
      evaluateOrgPermission({ role: "ORG_OWNER", permissions: null }, { anyOrgAdmin: true }),
    ).toBe(true);
  });

  it("evaluates ORG_USER strictly by permissions array without legacy ORG_ADMIN fallback", () => {
    expect(
      evaluateOrgPermission(
        { role: "ORG_USER", permissions: [ORG_PERMISSIONS.TASKS] },
        { permission: ORG_PERMISSIONS.TASKS },
      ),
    ).toBe(true);
    expect(
      evaluateOrgPermission(
        { role: "ORG_USER", permissions: [ORG_PERMISSIONS.TASKS] },
        { permission: ORG_PERMISSIONS.MEMBERS },
      ),
    ).toBe(false);
    expect(
      evaluateOrgPermission(
        { role: "ORG_USER", permissions: [ORG_PERMISSIONS.TASKS] },
        { ownerOnly: true },
      ),
    ).toBe(false);
    expect(
      evaluateOrgPermission({ role: "ORG_ADMIN", permissions: undefined }, { anyOrgAdmin: true }),
    ).toBe(false);
  });

  it("matches route access requirements and resolves first accessible org-admin path", () => {
    expect(matchRoutePermissionRequirement("/dashboard/workshop/tasks")).toEqual({
      permission: ORG_PERMISSIONS.TASKS,
    });
    expect(matchRoutePermissionRequirement("/dashboard/org-admin/roles")).toEqual({
      ownerOnly: true,
    });
    expect(matchRoutePermissionRequirement("/dashboard/planning")).toBeNull();

    expect(
      firstAccessibleOrgAdminPath({ role: "ORG_USER", permissions: [ORG_PERMISSIONS.SITES] }),
    ).toBe("/dashboard/org-admin/sites");
    expect(firstAccessibleOrgAdminPath({ role: "ORG_USER", permissions: [] })).toBeNull();
  });

  it("recognizes root admin role case-insensitively", () => {
    expect(isRootAdminRole("root")).toBe(true);
    expect(isRootAdminRole("ROOT")).toBe(true);
    expect(isRootAdminRole("normal")).toBe(false);
    expect(isRootAdminRole(null)).toBe(false);
  });
});
