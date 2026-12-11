import { useState, type ReactElement } from "react";
import { Popover } from "@base-ui/react/popover";
import { Building2, ChevronDown, ChevronRight, Plus } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { firstGraphemes } from "@/lib/format";
import { readCachedOrgMeta } from "@/lib/orgMetaCache";
import { getUserId } from "@/lib/session";
import { cn } from "@/lib/utils";
import type { UseOrganizationSwitcherResult } from "@/hooks/useOrganizationSwitcher";
import type { OrganizationSimpleInfoVO } from "@/types/user";

interface OrganizationIdentityProps {
  switcher: UseOrganizationSwitcherResult;
  onMore: () => void;
  onJoin: () => void;
}

export function declaredOrganization(
  organizations: readonly OrganizationSimpleInfoVO[],
  declaredOrgId: string | null,
): OrganizationSimpleInfoVO | null {
  if (!declaredOrgId) return null;
  return organizations.find((item) => item.id === declaredOrgId) ?? null;
}

export default function OrganizationIdentity({
  switcher,
  onMore,
  onJoin,
}: OrganizationIdentityProps): ReactElement {
  const [isOpen, setIsOpen] = useState(false);
  const organization = declaredOrganization(switcher.organizations, switcher.currentOrgId);
  const cachedOrg = organization ? null : readCachedOrgMeta(getUserId(), switcher.currentOrgId);
  const displayName = organization?.name ?? cachedOrg?.name ?? "组织";
  const displayAvatar = organization?.avatarUrl ?? cachedOrg?.avatarUrl;

  return (
    <Popover.Root open={isOpen} onOpenChange={setIsOpen}>
      <Popover.Trigger
        openOnHover
        delay={150}
        closeDelay={200}
        aria-label="切换组织"
        className="group hover:bg-muted/70 data-[popup-open]:bg-muted/70 focus-visible:ring-ring flex max-w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-xl px-2 py-1.5 outline-none transition-colors focus-visible:ring-2"
      >
        <Avatar className="size-7 rounded-lg ring-1 ring-border after:rounded-lg">
          <AvatarImage src={displayAvatar} alt="" className="rounded-lg" />
          <AvatarFallback className="rounded-lg">
            {firstGraphemes(organization?.name ?? cachedOrg?.name, 1, "") || (
              <Building2 className="size-3.5" />
            )}
          </AvatarFallback>
        </Avatar>
        <span
          className="text-foreground truncate text-sm font-semibold tracking-tight"
          title={displayName}
        >
          {displayName}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "text-muted-foreground size-3.5 shrink-0 motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-spring-pop",
            isOpen && "rotate-180",
          )}
        />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={8} className="isolate z-50">
          <Popover.Popup className="motion-floating-popup border-border bg-popover text-popover-foreground w-64 max-w-[calc(100vw-2rem)] origin-top-left rounded-2xl border shadow-[0_10px_28px_rgb(0_0_0/0.08)] outline-none dark:shadow-none">
            <div className="space-y-0.5 p-1.5">
              <Popover.Title className="text-muted-foreground px-2.5 py-1.5 text-[11px] font-medium">
                最近切换
              </Popover.Title>
              {switcher.isLoading ? (
                <p className="text-muted-foreground px-2.5 py-3 text-sm">加载中...</p>
              ) : switcher.error ? (
                <div className="space-y-2 px-2.5 py-2">
                  <p className="text-muted-foreground text-sm">组织列表加载失败</p>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void switcher.refreshOrganizations()}
                  >
                    重试
                  </Button>
                </div>
              ) : switcher.recentOrganizations.length === 0 ? (
                <p className="text-muted-foreground px-2.5 py-3 text-sm">暂无最近切换的组织</p>
              ) : (
                switcher.recentOrganizations.map((item) => {
                  const isCurrent = item.id === switcher.currentOrgId;
                  return (
                    <Button
                      key={item.id}
                      variant="ghost"
                      className={cn(
                        "h-auto w-full justify-start gap-2.5 rounded-xl px-2.5 py-2",
                        isCurrent &&
                          "bg-accent-soft text-accent-soft-foreground ring-1 ring-accent-soft-border disabled:opacity-100",
                      )}
                      disabled={isCurrent || switcher.switchingOrgId !== null}
                      onClick={() => void switcher.switchOrganization(item.id)}
                    >
                      <Avatar size="sm" className="ring-1 ring-border">
                        <AvatarImage src={item.avatarUrl} alt="" />
                        <AvatarFallback>
                          {firstGraphemes(item.name, 1, "") || <Building2 className="size-3.5" />}
                        </AvatarFallback>
                      </Avatar>
                      <span className="min-w-0 flex-1 truncate text-left" title={item.name}>
                        {item.name}
                      </span>
                      {switcher.switchingOrgId === item.id ? (
                        <span className="text-muted-foreground shrink-0 text-xs">切换中...</span>
                      ) : (
                        isCurrent && (
                          <span className="shrink-0 rounded-full bg-background/80 px-2 py-0.5 text-[11px] font-medium text-accent-soft-foreground ring-1 ring-accent-soft-border">
                            当前
                          </span>
                        )
                      )}
                    </Button>
                  );
                })
              )}
              <Button
                variant="ghost"
                className="mt-1 h-9 w-full justify-between rounded-lg px-2.5 text-muted-foreground hover:text-foreground"
                onClick={() => {
                  setIsOpen(false);
                  onMore();
                }}
              >
                更多
                <ChevronRight aria-hidden="true" className="size-4" />
              </Button>
            </div>
            <Separator />
            <div className="p-1.5">
              <Button
                variant="ghost"
                className="h-9 w-full justify-start gap-2.5 rounded-lg px-2.5 text-muted-foreground hover:text-foreground"
                onClick={() => {
                  setIsOpen(false);
                  onJoin();
                }}
              >
                <Plus aria-hidden="true" className="size-4" />
                加入组织
              </Button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
