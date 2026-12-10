import { useId, useState, type ReactElement } from "react";
import { Info, LoaderCircle, RotateCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useNotificationPreferences } from "@/hooks/useNotificationPreferences";
import { isGlobalEmailEnabled, isGlobalKindEnabled } from "@/lib/notificationPreferences";
import { cn } from "@/lib/utils";

export function NotificationHint({ label, text }: { label: string; text: string }): ReactElement {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger
        id={id}
        closeOnClick={false}
        onClick={() => setOpen(true)}
        render={<Button variant="ghost" size="icon-xs" aria-label={`${label}说明`} />}
      >
        <Info aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent side="bottom">{text}</TooltipContent>
    </Tooltip>
  );
}

export default function NotificationPreferences(): ReactElement {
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

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-1">
            <span id="email-notifications-label" className="text-sm font-medium">
              邮件通知
            </span>
            <NotificationHint label="邮件通知" text="关闭后，所有组织和类型都不再发送邮件。" />
          </span>
          <Switch
            aria-labelledby="email-notifications-label"
            aria-busy={save.isPending}
            checked={globalOn}
            disabled={busy}
            onCheckedChange={(enabled) =>
              save.mutate({ config: { emailNotificationsEnabled: enabled } })
            }
          />
        </div>
        <div
          className={cn(
            "ml-2.5 flex flex-col gap-3 border-l border-border/80 pl-3.5",
            !globalOn && "opacity-60",
          )}
        >
          {kinds.map((item) => (
            <div key={item.kind} className="flex items-center justify-between gap-3 py-0.5">
              <span className="flex min-w-0 items-center gap-1.5">
                <span id={`${item.kind}-label`} className="text-sm text-foreground">
                  {item.label}
                </span>
                <NotificationHint label={item.label} text={item.hint} />
                {!globalOn ? (
                  <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11px] whitespace-nowrap text-muted-foreground">
                    总闸已关
                  </span>
                ) : null}
              </span>
              <Switch
                aria-labelledby={`${item.kind}-label`}
                aria-busy={save.isPending}
                checked={isGlobalKindEnabled(config, item.kind)}
                disabled={busy || !globalOn}
                onCheckedChange={(enabled) =>
                  save.mutate({ config: { notificationKinds: { [item.kind]: enabled } } })
                }
              />
            </div>
          ))}
        </div>
      </div>
    </TooltipProvider>
  );
}
