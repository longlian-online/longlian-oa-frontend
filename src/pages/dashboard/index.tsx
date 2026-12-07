import { Navigate } from "react-router";

import { resolvePlazaEntryPath } from "@/components/layout/navigation";
import { useCurrentUser } from "@/hooks/useCurrentUser";

export default function DashboardIndex() {
  const { isLoading, siteNavigationEnabled } = useCurrentUser();
  if (isLoading) return null;
  return <Navigate to={resolvePlazaEntryPath(siteNavigationEnabled)} replace />;
}
