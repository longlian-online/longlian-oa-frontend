import { Navigate } from "react-router";

import { hasAnyOrgAdminAccess } from "@/lib/organizationRole";
import { useCurrentUser } from "@/hooks/useCurrentUser";

interface OrganizationAdminGuardProps {
  children: React.ReactNode;
}

export default function OrganizationAdminGuard({ children }: OrganizationAdminGuardProps) {
  const { role, permissions, isLoading } = useCurrentUser();

  if (isLoading) return null;

  if (!hasAnyOrgAdminAccess(role, permissions)) {
    return <Navigate to="/dashboard/workshop" replace />;
  }

  return <>{children}</>;
}
