import type { ReactElement } from "react";
import { Link } from "react-router";

import { useCurrentUser } from "@/hooks/useCurrentUser";
import { usePendingPathname } from "@/hooks/usePendingPathname";
import { hasAnyOrgAdminAccess } from "@/lib/organizationRole";
import { cn } from "@/lib/utils";
import { isPrimaryNavActive, resolveDashboardNavItems } from "./navigation";

export default function MobileBottomNav(): ReactElement {
  const pathname = usePendingPathname();
  const { role, permissions, siteNavigationEnabled = false } = useCurrentUser();
  const isManager = hasAnyOrgAdminAccess(role, permissions);
  const items = resolveDashboardNavItems(siteNavigationEnabled).filter(
    (item) => !item.adminOnly || isManager,
  );

  return (
    <nav
      aria-label="底部主导航"
      className="border-border bg-sidebar flex shrink-0 items-stretch border-t pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {items.map(({ to, label, icon: Icon }) => {
        const isActive = isPrimaryNavActive(pathname, to);
        return (
          <Link
            key={to}
            to={to}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-xs transition-colors duration-150",
              isActive ? "font-medium text-foreground" : "text-muted-foreground",
            )}
          >
            <span
              className={cn(
                "flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-150",
                isActive && "bg-accent-soft text-accent-soft-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <span className="truncate">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
