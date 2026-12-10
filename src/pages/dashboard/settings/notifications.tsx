import type { ReactElement } from "react";
import { Building2, ChevronRight } from "lucide-react";
import { Link } from "react-router";

import { getUserConfig } from "@/api/user";
import NotificationPreferences from "@/components/settings/NotificationPreferences";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useApiQuery } from "@/hooks/queries/useApiQuery";
import { USER_CONFIG_KEY } from "@/hooks/useNotificationPreferences";
import { getOrgMutedSummary } from "@/lib/notificationPreferences";
import { organizationsQuery } from "@/queries/session";

export default function GlobalNotificationSettingsPage(): ReactElement {
  const orgsQuery = useApiQuery(organizationsQuery);
  const configQuery = useApiQuery({
    key: USER_CONFIG_KEY,
    queryFn: getUserConfig,
    scope: "account",
  });

  const memberOrgs = orgsQuery.data ?? [];
  const config = configQuery.data?.config;

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-xl font-semibold tracking-tight text-foreground">全局通知</h1>

      <section className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
        <NotificationPreferences />
      </section>

      {memberOrgs.length > 0 ? (
        <section className="flex flex-col gap-3.5 rounded-2xl border border-border bg-card p-5 shadow-[0_1px_3px_rgb(0_0_0/0.04)] dark:shadow-none">
          <h2 className="text-base font-medium text-foreground">组织通知</h2>
          <div className="flex flex-col gap-2">
            {memberOrgs.map((org) => {
              const summary = config ? getOrgMutedSummary(config, org.id) : null;
              return (
                <Link
                  key={org.id}
                  to={`/dashboard/settings/organizations/${org.id}#notifications`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/50 px-3.5 py-2.5 transition-colors hover:bg-secondary/60 motion-reduce:transition-none"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Avatar className="size-6 shrink-0 ring-1 ring-border">
                      <AvatarImage src={org.avatarUrl} alt="" />
                      <AvatarFallback className="text-xs">
                        <Building2 aria-hidden="true" className="size-3.5" />
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate text-sm font-medium text-foreground" title={org.name}>
                      {org.name}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                    <span>{summary ?? "全部开启"}</span>
                    <ChevronRight aria-hidden="true" className="size-3.5" />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
