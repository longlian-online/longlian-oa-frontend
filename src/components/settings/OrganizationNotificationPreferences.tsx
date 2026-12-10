import type { ReactElement } from "react";
import { LoaderCircle, RotateCw } from "lucide-react";
import { Link } from "react-router";

import { NotificationHint } from "@/components/settings/NotificationPreferences";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useNotificationPreferences } from "@/hooks/useNotificationPreferences";
import {
  hasOrgNotificationConfig,
  isGlobalEmailEnabled,
  isGlobalKindEnabled,
  isOrgEmailEnabled,
  isOrgKindEnabled,
} from "@/lib/notificationPreferences";
import { cn } from "@/lib/utils";

export default function OrganizationNotificationPreferences({
  orgId,
}: {
  orgId: string;
}): ReactElement {
  const { preference, kindsQuery, save, config, kinds, busy } = useNotificationPreferences();

  if (preference.isError || kindsQuery.isError) {
    return (
      <Button
        variant="outline"
        disabled={preference.isFetching || kindsQuery.isFetching}
        onClick={() => {
          if (preference.isError) void preference.refetch();
          if (kindsQuery.isError) void kindsQuery.refetch();
        }}
      >
        <RotateCw aria-hidden="true" />
        通知设置加载失败，重试
      </Button>
    );
  }

  if (!config || !kinds) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        正在读取通知设置
      </p>
    );
  }

  const globalOn = isGlobalEmailEnabled(config);
  const orgOn = isOrgEmailEnabled(config, orgId);
  const hasOrgConfig = hasOrgNotificationConfig(config, orgId);
  const disabledGlobalKindsCount = kinds.filter(
    (item) => !isGlobalKindEnabled(config, item.kind),
  ).length;

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-3">
        {!globalOn ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
            <span>全局邮件通知已关闭</span>
            <Link
              to="/dashboard/settings/notifications"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              前往全局通知
            </Link>
          </div>
        ) : disabledGlobalKindsCount > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground tabular-nums">
            <span>{disabledGlobalKindsCount} 项类型已在全局关闭</span>
            <Link
              to="/dashboard/settings/notifications"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              前往全局通知
            </Link>
          </div>
        ) : null}

        <div className={cn("flex flex-col gap-3", !globalOn && "opacity-60")}>
          <div className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2">
              <span id={`org-${orgId}-email-notifications-label`} className="text-sm font-medium">
                本组织邮件通知
              </span>
              {hasOrgConfig ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={busy}
                  onClick={() =>
                    save.mutate({ config: { organizationNotifications: { [orgId]: null } } })
                  }
                >
                  全部恢复开启
                </Button>
              ) : null}
            </span>
            <Switch
              aria-labelledby={`org-${orgId}-email-notifications-label`}
              aria-busy={save.isPending}
              checked={orgOn}
              disabled={busy || !globalOn}
              onCheckedChange={(enabled) =>
                save.mutate({
                  config: {
                    organizationNotifications: {
                      [orgId]: { emailNotificationsEnabled: enabled },
                    },
                  },
                })
              }
            />
          </div>

          <div className="ml-2.5 flex flex-col gap-3 border-l border-border/80 pl-3.5">
            {kinds.map((item) => {
              const globalKindOn = isGlobalKindEnabled(config, item.kind);
              const blockedByGlobal = !globalOn;
              const blockedByGlobalKind = globalOn && !globalKindOn;
              const blockedByOrg = globalOn && globalKindOn && !orgOn;
              const disabled = busy || blockedByGlobal || blockedByGlobalKind || blockedByOrg;
              const statusTag = blockedByGlobal
                ? "全局总闸已关"
                : blockedByGlobalKind
                  ? "全局已关"
                  : blockedByOrg
                    ? "该组织已关"
                    : null;

              return (
                <div
                  key={item.kind}
                  className={cn(
                    "flex items-center justify-between gap-3 py-0.5",
                    (blockedByGlobal || blockedByGlobalKind || blockedByOrg) && "opacity-60",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      id={`org-${orgId}-${item.kind}-label`}
                      className="text-sm text-foreground"
                    >
                      {item.label}
                    </span>
                    <NotificationHint label={item.label} text={item.hint} />
                    {statusTag ? (
                      <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11px] whitespace-nowrap text-muted-foreground">
                        {statusTag}
                      </span>
                    ) : null}
                  </span>
                  <Switch
                    aria-labelledby={`org-${orgId}-${item.kind}-label`}
                    aria-busy={save.isPending}
                    checked={isOrgKindEnabled(config, orgId, item.kind)}
                    disabled={disabled}
                    onCheckedChange={(enabled) =>
                      save.mutate({
                        config: {
                          organizationNotifications: {
                            [orgId]: {
                              notificationKinds: {
                                [item.kind]: enabled,
                              },
                            },
                          },
                        },
                      })
                    }
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}
