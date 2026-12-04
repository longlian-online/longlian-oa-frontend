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
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-foreground">全局通知</h1>

      <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4">
        <NotificationPreferences />
      </section>

      {memberOrgs.length > 0 ? (
        <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
          <h2 className="text-base font-medium">组织通知</h2>
          <div className="flex flex-col gap-2">
            {memberOrgs.map((org) => {
              const summary = config ? getOrgMutedSummary(config, org.id) : null;
              return (
                <Link
                  key={org.id}
                  to={`/dashboard/settings/organizations/${org.id}#notifications`}
                  className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 transition-colors hover:bg-secondary/60"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Avatar className="size-6 shrink-0">
                      <AvatarImage src={org.avatarUrl} alt="" />
                      <AvatarFallback className="text-xs">
                        <Building2 aria-hidden="true" className="size-3.5" />
                      </AvatarFallback>
                    </Avatar>
                    <span className="truncate text-sm">{org.name}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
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
