import type { ReactElement } from "react";
import { Bell, Building2, RotateCw, UserRound } from "lucide-react";
import { NavLink } from "react-router";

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
    "group flex min-w-0 items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-[color,background-color,transform] duration-200 ease-smooth motion-safe:active:scale-[0.985]",
    isActive
      ? "bg-accent-soft font-medium text-accent-soft-foreground ring-1 ring-accent-soft-border"
      : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
  );

export default function SettingsSidebar(): ReactElement {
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
    <aside
      aria-label="设置导航"
      className="border-border bg-sidebar flex h-full w-56 shrink-0 flex-col gap-5 overflow-y-auto border-r px-3 py-3"
    >
      <nav aria-label="个人设置" className="flex flex-col gap-0.5">
        <div className="mb-1.5 px-3 text-[11px] font-medium tracking-wider text-muted-foreground/80">
          个人设置
        </div>
        <NavLink to="/dashboard/settings/account" className={navLinkClass}>
          <span className="flex min-w-0 items-center gap-2.5">
            <UserRound aria-hidden="true" className="size-4 shrink-0" />
            <span className="truncate">账号与安全</span>
          </span>
        </NavLink>
        <NavLink to="/dashboard/settings/notifications" className={navLinkClass}>
          <span className="flex min-w-0 items-center gap-2.5">
            <Bell aria-hidden="true" className="size-4 shrink-0" />
            <span className="truncate">全局通知</span>
          </span>
          {globalMuted ? (
            <span
              aria-label="全局邮件通知已关闭"
              className="size-1.5 shrink-0 rounded-full bg-status-warning"
            />
          ) : null}
        </NavLink>
      </nav>

      {orgsQuery.isError ? (
        <div className="border-border flex flex-col gap-2 border-t pt-4">
          <div className="px-3 text-[11px] font-medium tracking-wider text-muted-foreground/80">
            组织设置
          </div>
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
        <nav aria-label="组织设置" className="border-border flex flex-col gap-0.5 border-t pt-4">
          <div className="mb-1.5 px-3 text-[11px] font-medium tracking-wider text-muted-foreground/80">
            组织设置
          </div>
          {memberOrgs.map((org) => {
            const orgMuted = config ? getOrgMutedSummary(config, org.id) !== null : false;
            return (
              <NavLink
                key={org.id}
                to={`/dashboard/settings/organizations/${org.id}`}
                className={navLinkClass}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Avatar className="size-5 shrink-0 ring-1 ring-border">
                    <AvatarImage src={org.avatarUrl} alt="" />
                    <AvatarFallback className="text-xs">
                      <Building2 aria-hidden="true" className="size-3" />
                    </AvatarFallback>
                  </Avatar>
                  <span className="truncate" title={org.name}>
                    {org.name}
                  </span>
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
        </nav>
      ) : null}
    </aside>
  );
}
