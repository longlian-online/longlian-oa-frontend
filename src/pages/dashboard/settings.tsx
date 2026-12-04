import type { ReactElement } from "react";
import { Bell, Building2, RotateCw, UserRound } from "lucide-react";
import { NavLink, Outlet } from "react-router";

import { getUserConfig } from "@/api/user";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { USER_CONFIG_KEY } from "@/hooks/useNotificationPreferences";
import { getOrgMutedSummary, isGlobalEmailEnabled } from "@/lib/notificationPreferences";
import { cn } from "@/lib/utils";
import { organizationsQuery } from "@/queries/session";

const navLinkClass = ({ isActive }: { isActive: boolean }): string =>
  cn(
    "flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm whitespace-nowrap transition-colors",
    isActive
      ? "bg-secondary font-medium text-foreground"
      : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
  );

export default function SettingsLayout(): ReactElement {
  const orgsQuery = useApiQuery(organizationsQuery);
  const configQuery = useApiQuery({
    key: USER_CONFIG_KEY,
    queryFn: getUserConfig,
    scope: "account",
  });

  const memberOrgs = orgsQuery.data ?? [];
  const config = configQuery.data?.config;
  const globalMuted = config ? !isGlobalEmailEnabled(config) : false;

  return (
    <div className="flex w-full max-w-4xl flex-col gap-6 md:flex-row md:items-start">
      <aside aria-label="设置导航" className="flex w-full shrink-0 flex-col gap-5 md:w-52">
        <nav aria-label="个人设置" className="flex flex-col gap-1">
          <div className="px-3 text-xs font-medium text-muted-foreground">个人设置</div>
          <div className="flex gap-1 overflow-x-auto pb-1 md:flex-col md:pb-0">
            <NavLink to="/dashboard/settings/account" className={navLinkClass}>
              <span className="flex items-center gap-2">
                <UserRound aria-hidden="true" className="size-4 shrink-0" />
                <span>账号与安全</span>
              </span>
            </NavLink>
            <NavLink to="/dashboard/settings/notifications" className={navLinkClass}>
              <span className="flex items-center gap-2">
                <Bell aria-hidden="true" className="size-4 shrink-0" />
                <span>全局通知</span>
              </span>
              {globalMuted ? (
                <span
                  aria-label="全局邮件通知已关闭"
                  className="size-1.5 shrink-0 rounded-full bg-status-warning"
                />
              ) : null}
            </NavLink>
          </div>
        </nav>

        {orgsQuery.isError ? (
          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <div className="px-3 text-xs font-medium text-muted-foreground">组织设置</div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mx-3 w-fit"
              disabled={orgsQuery.isFetching}
              onClick={() => void orgsQuery.refetch()}
            >
              <RotateCw aria-hidden="true" className="size-3.5" />
              重试
            </Button>
          </div>
        ) : memberOrgs.length > 0 ? (
          <nav
            aria-label="组织设置"
            className="flex flex-col gap-1 md:border-t md:border-border md:pt-4"
          >
            <div className="px-3 text-xs font-medium text-muted-foreground">组织设置</div>
            <div className="flex gap-1 overflow-x-auto pb-1 md:flex-col md:pb-0">
              {memberOrgs.map((org) => {
                const orgMuted = config ? getOrgMutedSummary(config, org.id) !== null : false;
                return (
                  <NavLink
                    key={org.id}
                    to={`/dashboard/settings/organizations/${org.id}`}
                    className={navLinkClass}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <Avatar className="size-5 shrink-0">
                        <AvatarImage src={org.avatarUrl} alt="" />
                        <AvatarFallback className="text-xs">
                          <Building2 aria-hidden="true" className="size-3" />
                        </AvatarFallback>
                      </Avatar>
                      <span className="truncate">{org.name}</span>
                    </span>
                    {orgMuted ? (
                      <span
                        aria-label={`${org.name}已关闭部分邮件通知`}
                        className="size-1.5 shrink-0 rounded-full bg-status-warning"
                      />
                    ) : null}
                  </NavLink>
                );
              })}
            </div>
          </nav>
        ) : null}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <Outlet />
      </div>
    </div>
  );
}
