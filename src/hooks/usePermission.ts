import { useCallback, useSyncExternalStore } from "react";

import { useCurrentUser } from "@/hooks/useCurrentUser";
import {
  evaluateOrgPermission,
  isOrgOwnerRole,
  isRootAdminRole,
  type PermissionRequirement,
} from "@/lib/permissions";
import { getAdminRole, getSessionSnapshot, subscribeSession } from "@/lib/session";

export function usePermission() {
  const { role, permissions, isLoading } = useCurrentUser();

  const can = useCallback(
    (requirement: PermissionRequirement): boolean =>
      evaluateOrgPermission({ role, permissions }, requirement),
    [role, permissions],
  );

  const isOwner = isOrgOwnerRole(role);
  const hasAnyAdminAccess = evaluateOrgPermission({ role, permissions }, { anyOrgAdmin: true });

  return {
    role,
    permissions,
    isLoading,
    isOwner,
    hasAnyAdminAccess,
    can,
  };
}

export function useAdminPermission() {
  const session = useSyncExternalStore(subscribeSession, getSessionSnapshot, getSessionSnapshot);
  const adminRole = session.adminToken ? getAdminRole() : null;
  return {
    adminRole,
    isRootAdmin: isRootAdminRole(adminRole),
  };
}
