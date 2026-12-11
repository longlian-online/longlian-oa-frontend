import { useEffect, useRef, useState, useSyncExternalStore, type ReactElement } from "react";
import { Building2 } from "lucide-react";
import { Outlet, useLocation } from "react-router";
import AppBreadcrumb from "./AppBreadcrumb";
import AppHeader from "./AppHeader";
import AppSidebar, { MobileSubNav } from "./AppSidebar";
import MobileBottomNav from "./MobileBottomNav";
import PageContainer from "./PageContainer";
import PageTransition from "./PageTransition";
import RoutePermissionGuard from "@/components/RoutePermissionGuard";
import OrganizationSidebar from "@/components/layout/OrganizationSidebar";
import SettingsSidebar from "@/components/layout/SettingsSidebar";
import PageLoading from "@/components/PageLoading";
import AttachmentPreviewHost from "@/components/AttachmentPreview";
import {
  getAttachmentPreviewDocked,
  subscribeAttachmentPreviewDocked,
} from "@/components/AttachmentPreview/previewSession";
import ProductReleaseNotice from "@/components/ProductReleaseNotice";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useOrganizationSwitcher } from "@/hooks/useOrganizationSwitcher";
import { usePageLoadingVisible } from "@/hooks/usePendingPathname";
import { firstGraphemes } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CurrentUserProvider } from "@/hooks/useCurrentUser";

export function centeredPageContainerClassName(pathname: string): string | undefined {
  if (
    pathname === "/dashboard/settings" ||
    pathname.startsWith("/dashboard/settings/") ||
    pathname === "/dashboard/updates"
  ) {
    return "mx-auto max-w-2xl";
  }
  if (pathname === "/dashboard/org-admin/settings") {
    return "mx-auto max-w-4xl";
  }
  if (
    pathname === "/dashboard/planning/create" ||
    /^\/dashboard\/planning\/[^/]+\/edit$/.test(pathname)
  ) {
    return "mx-auto max-w-5xl";
  }
  return undefined;
}

export default function AppLayout(): ReactElement {
  const { pathname } = useLocation();
  const showPageLoading = usePageLoadingVisible();
  const mainRef = useRef<HTMLElement>(null);
  const isWorkshop = pathname.startsWith("/dashboard/workshop");
  const isSettings =
    pathname === "/dashboard/settings" || pathname.startsWith("/dashboard/settings/");
  const isFluidLayout =
    pathname === "/dashboard/org-admin/create" || pathname === "/dashboard/workshop/create";
  const switcher = useOrganizationSwitcher();
  const [isOrganizationListOpen, setIsOrganizationListOpen] = useState(false);
  const [isMobileOrgDialogOpen, setIsMobileOrgDialogOpen] = useState(false);
  const isPreviewDocked = useSyncExternalStore(
    subscribeAttachmentPreviewDocked,
    getAttachmentPreviewDocked,
    getAttachmentPreviewDocked,
  );
  const isSidebarHidden = isWorkshop && !isOrganizationListOpen;

  useEffect(() => {
    setIsOrganizationListOpen(false);
    setIsMobileOrgDialogOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (showPageLoading) mainRef.current?.scrollTo(0, 0);
  }, [showPageLoading]);

  function handleMoreOrganizations(): void {
    if (window.matchMedia?.("(max-width: 767px)").matches) {
      setIsMobileOrgDialogOpen(true);
      return;
    }
    setIsOrganizationListOpen(true);
  }

  return (
    <CurrentUserProvider>
      <div className="bg-background flex h-svh flex-col overflow-hidden">
        <ProductReleaseNotice />
        <AttachmentPreviewHost />
        <AppHeader switcher={switcher} onMore={handleMoreOrganizations} />
        <MobileSubNav />
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* 宽度立即切换。对 width 做过渡会在收起过程中逐帧重排主区域。 */}
          <div
            aria-hidden={isSidebarHidden}
            className={cn(
              "hidden h-full shrink-0 overflow-hidden md:block",
              isSidebarHidden ? "pointer-events-none w-0" : "w-56",
            )}
            inert={isSidebarHidden}
          >
            {isOrganizationListOpen ? (
              <OrganizationSidebar
                switcher={switcher}
                onBack={() => setIsOrganizationListOpen(false)}
              />
            ) : isSettings ? (
              <SettingsSidebar />
            ) : (
              <AppSidebar />
            )}
          </div>
          <main
            ref={mainRef}
            className="min-w-0 flex-1 overflow-y-auto px-4 py-4 [scrollbar-gutter:stable] md:px-6 md:py-6 lg:px-8 lg:py-7"
          >
            {showPageLoading ? (
              <PageLoading message="页面加载中..." className="h-full" />
            ) : (
              <PageContainer
                size={isFluidLayout ? "fluid" : "wide"}
                className={centeredPageContainerClassName(pathname)}
              >
                <AppBreadcrumb />
                <PageTransition>
                  <RoutePermissionGuard>
                    <Outlet />
                  </RoutePermissionGuard>
                </PageTransition>
              </PageContainer>
            )}
          </main>
          {isPreviewDocked && (
            <div
              aria-hidden="true"
              className="hidden w-[calc(min(40rem,44vw)_+_1.25rem)] min-w-92 shrink-0 lg:block"
            />
          )}
        </div>
        <MobileBottomNav />

        <Dialog open={isMobileOrgDialogOpen} onOpenChange={setIsMobileOrgDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>切换组织</DialogTitle>
            </DialogHeader>
            <div className="max-h-[60svh] space-y-1 overflow-y-auto">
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
                      onClick={async () => {
                        await switcher.switchOrganization(organization.id);
                        setIsMobileOrgDialogOpen(false);
                      }}
                    >
                      <Avatar size="sm" className="ring-1 ring-border">
                        <AvatarImage src={organization.avatarUrl} alt="" />
                        <AvatarFallback>
                          {firstGraphemes(organization.name, 1, "") || (
                            <Building2 className="size-3.5" />
                          )}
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
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </CurrentUserProvider>
  );
}
