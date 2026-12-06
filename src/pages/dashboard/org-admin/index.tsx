import { Navigate } from "react-router";

import { firstAccessibleOrgAdminPath } from "@/components/layout/AppSidebar";
import { useCurrentUser } from "@/hooks/useCurrentUser";

export default function OrganizationAdminPage() {
  const { role, permissions, isLoading } = useCurrentUser();

  if (isLoading) return null;

  const target = firstAccessibleOrgAdminPath(role, permissions) ?? "/dashboard/planning";
  return <Navigate to={target} replace />;
}
