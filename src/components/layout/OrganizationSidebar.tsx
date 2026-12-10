import { ArrowLeft, Building2 } from "lucide-react";
import type { ReactElement } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { firstGraphemes, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { UseOrganizationSwitcherResult } from "@/hooks/useOrganizationSwitcher";

interface OrganizationSidebarProps {
  switcher: UseOrganizationSwitcherResult;
  onBack: () => void;
}

export default function OrganizationSidebar({
  switcher,
  onBack,
}: OrganizationSidebarProps): ReactElement {
  return (
    <aside className="border-border bg-sidebar flex h-full w-56 shrink-0 flex-col border-r">
      <div className="border-border space-y-2 border-b px-3 py-3">
        <div className="flex items-center justify-between gap-2 px-2">
          <h2 className="text-sm font-semibold text-foreground">组织列表</h2>
          {switcher.organizations.length > 0 && (
            <span className="shrink-0 rounded-full bg-secondary/70 px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground ring-1 ring-border/70">
              {formatNumber(switcher.organizations.length)}
            </span>
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start text-muted-foreground hover:text-foreground"
          onClick={onBack}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          返回导航
        </Button>
      </div>
      <nav aria-label="组织列表" className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-3">
        {switcher.isLoading ? (
          <p className="text-muted-foreground px-2 py-3 text-sm">加载中...</p>
        ) : switcher.error ? (
          <div className="space-y-2 px-2 py-3">
            <p className="text-muted-foreground text-sm">组织列表加载失败</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void switcher.refreshOrganizations()}
            >
              重试
            </Button>
          </div>
        ) : switcher.organizations.length === 0 ? (
          <p className="text-muted-foreground px-2 py-3 text-sm">暂无已加入的组织</p>
        ) : (
          switcher.organizations.map((organization) => {
            const isCurrent = organization.id === switcher.currentOrgId;
            return (
              <Button
                key={organization.id}
                variant="ghost"
                className={cn(
                  "h-auto w-full justify-start gap-2.5 rounded-xl px-2.5 py-2.5",
                  isCurrent &&
                    "bg-accent-soft text-accent-soft-foreground ring-1 ring-accent-soft-border disabled:opacity-100",
                )}
                disabled={isCurrent || switcher.switchingOrgId !== null}
                onClick={() => void switcher.switchOrganization(organization.id)}
              >
                <Avatar size="sm" className="ring-1 ring-border">
                  <AvatarImage src={organization.avatarUrl} alt="" />
                  <AvatarFallback>
                    {firstGraphemes(organization.name, 1, "") || <Building2 className="size-3.5" />}
                  </AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1 truncate text-left" title={organization.name}>
                  {organization.name}
                </span>
                {switcher.switchingOrgId === organization.id ? (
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
      </nav>
    </aside>
  );
}
