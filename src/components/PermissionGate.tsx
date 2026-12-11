import type { ReactNode } from "react";

import { usePermission } from "@/hooks/usePermission";
import type { PermissionRequirement } from "@/lib/permissions";

interface PermissionGateProps {
  require: PermissionRequirement;
  fallback?: ReactNode;
  children: ReactNode;
}

export default function PermissionGate({
  require,
  fallback = null,
  children,
}: PermissionGateProps) {
  const { can } = usePermission();
  return can(require) ? <>{children}</> : <>{fallback}</>;
}
