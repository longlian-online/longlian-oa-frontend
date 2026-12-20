import { Popover } from "@base-ui/react/popover";
import { useEffect, useState, type ReactElement } from "react";
import { BookOpen, Check, LogOut, ScrollText, Settings, Ticket, UserRound } from "lucide-react";
import { Link, useNavigate } from "react-router";

import { hasAnyOrgAdminAccess } from "@/lib/organizationRole";
import { useApiMutation, useApiQuery } from "@/hooks/queries/useApiQuery";
import { logout } from "@/api/auth";
import { getInviteInfo, joinOrganizationByInvite } from "@/api/user";
import { $tip } from "@/components/tip";
import StableButtonLabel from "@/components/StableButtonLabel";
import ThemeToggle from "@/components/theme/ThemeToggle";
import NotificationCenter from "@/components/NotificationCenter";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DocFieldRow } from "@/components/DocForm";
import { Input } from "@/components/ui/input";
import { DOC_INPUT_CLASS } from "@/lib/formStyles";
import { usePendingPathname } from "@/hooks/usePendingPathname";
import { useSlidingPill } from "@/hooks/useSlidingPill";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { useTheme } from "@/hooks/useTheme";
import { clearSession, getSessionSnapshot } from "@/lib/session";
import { trackEvent } from "@/lib/analytics";
import { cn } from "@/lib/utils";
import { resolveDashboardNavItems, isPrimaryNavActive } from "./navigation";
import OrganizationIdentity from "./OrganizationIdentity";

import type { UseOrganizationSwitcherResult } from "@/hooks/useOrganizationSwitcher";

const ROLE_LABELS: Record<string, string> = {
  ORG_OWNER: "组织所有者",
  ORG_ADMIN: "组织管理",
  ORG_USER: "平台用户",
};

const themeOptions = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "pink", label: "Pink" },
] as const;

interface AppHeaderProps {
  switcher: UseOrganizationSwitcherResult;
  onMore: () => void;
}

export default function AppHeader({ switcher, onMore }: AppHeaderProps): ReactElement {
  const pathname = usePendingPathname();
  const navigate = useNavigate();
  const { user, role, permissions, siteNavigationEnabled = false } = useCurrentUser();
  const { theme, setTheme } = useTheme();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isJoinOpen, setIsJoinOpen] = useState(false);
  const [isInviteConfirmOpen, setIsInviteConfirmOpen] = useState(false);
  const [inviteCode, setInviteCode] = useState("");
  const [queriedInvite, setQueriedInvite] = useState("");
  const inviteQuery = useApiQuery({
    scope: "account",
    key: ["inviteInfo", queriedInvite],
    queryFn: () => getInviteInfo(queriedInvite),
    enabled: Boolean(queriedInvite),
  });
  const inviteInfo = queriedInvite ? inviteQuery.data : undefined;
  const isLoadingInviteInfo = inviteQuery.isFetching;
  const joinMutation = useApiMutation({
    scope: "account",
    mutationFn: joinOrganizationByInvite,
    invalidate: [["organizations"], ["currentUser"]],
  });
  const isJoining = joinMutation.isPending;
  const logoutMutation = useApiMutation({ scope: "account", mutationFn: logout });
  const isLoggingOut = logoutMutation.isPending;

  useEffect((): void => {
    if (
      isJoinOpen &&
      queriedInvite &&
      inviteQuery.isSuccess &&
      inviteQuery.data &&
      !inviteQuery.isFetching
    ) {
      setIsJoinOpen(false);
      setIsInviteConfirmOpen(true);
    }
  }, [isJoinOpen, queriedInvite, inviteQuery.isSuccess, inviteQuery.data, inviteQuery.isFetching]);

  const handleJoinOrganization = async (): Promise<void> => {
    const normalizedInviteCode = inviteCode.trim();
    if (!normalizedInviteCode) {
      $tip("请输入邀请码", "error");
      return;
    }

    if (queriedInvite === normalizedInviteCode) await inviteQuery.refetch();
    else setQueriedInvite(normalizedInviteCode);
  };

  const handleConfirmJoinOrganization = async (): Promise<void> => {
    if (!inviteInfo || !inviteCode.trim()) return;

    try {
      await joinMutation.mutateAsync({ inviteCode: inviteCode.trim() });
      trackEvent("org_switch", { action: "join_by_invite" });
      $tip("已加入组织", "success");
      setInviteCode("");
      setQueriedInvite("");
      setIsInviteConfirmOpen(false);
    } catch {
      /* 共享 Mutation 负责提示。 */
    }
  };

  const handleLogout = async (): Promise<void> => {
    const started = getSessionSnapshot();
    try {
      await logoutMutation.mutateAsync();
      $tip("已退出登录", "success");
    } catch {
      /* 全局处理退出失败。 */
    } finally {
      if (getSessionSnapshot().appScope === started.appScope) {
        clearSession();
        void navigate("/login", { replace: true });
      }
    }
  };

  const visibleNavItems = resolveDashboardNavItems(siteNavigationEnabled).filter(
    (item) => !item.adminOnly || hasAnyOrgAdminAccess(role, permissions),
  );
  const activeNavTo =
    visibleNavItems.find((item) => isPrimaryNavActive(pathname, item.to))?.to ?? null;
  const {
    containerRef: navRef,
    indicatorRef: navIndicatorRef,
    ready: navPillReady,
  } = useSlidingPill<HTMLElement>(activeNavTo, visibleNavItems.length);

  return (
    <header className="border-border bg-sidebar flex h-14 shrink-0 items-center justify-between gap-2 border-b px-3 md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:px-4">
      <div className="min-w-0">
        <OrganizationIdentity
          switcher={switcher}
          onMore={onMore}
          onJoin={() => {
            setQueriedInvite("");
            setIsJoinOpen(true);
          }}
        />
      </div>

      <nav
        ref={navRef}
        aria-label="主导航"
        className="relative isolate hidden items-center gap-1 md:flex"
      >
        <span
          ref={navIndicatorRef}
          aria-hidden="true"
          className={cn(
            "motion-sliding-pill pointer-events-none absolute top-0 left-0 z-0 rounded-full bg-accent-soft",
            navPillReady ? "opacity-100" : "opacity-0",
          )}
        />
        {visibleNavItems.map(({ to, label }) => {
          const active = isPrimaryNavActive(pathname, to);
          return (
            <Link
              key={to}
              to={to}
              aria-current={active ? "page" : undefined}
              data-pill-active={active ? "true" : undefined}
              className={cn(
                "relative z-10 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors duration-200 ease-smooth",
                active
                  ? navPillReady
                    ? "text-accent-soft-foreground"
                    : "bg-accent-soft text-accent-soft-foreground"
                  : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
              )}
            >
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="flex shrink-0 items-center justify-end gap-1">
        <span className="hidden md:inline-flex">
          <ThemeToggle />
        </span>
        <NotificationCenter />
        <div className="ml-1 border-l border-border pl-2 md:pl-3">
          <Popover.Root open={isUserMenuOpen} onOpenChange={setIsUserMenuOpen}>
            <Popover.Trigger
              aria-label="打开个人菜单"
              className="block rounded-full outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <Avatar>
                <AvatarImage src={user?.avatarUrl} alt="" />
                <AvatarFallback>
                  <UserRound className="h-4 w-4" />
                </AvatarFallback>
              </Avatar>
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner
                side="bottom"
                align="end"
                sideOffset={8}
                collisionPadding={16}
                className="z-50"
              >
                <Popover.Popup
                  initialFocus={false}
                  className="motion-floating-popup w-56 max-w-[calc(100vw-2rem)] origin-top-right rounded-2xl border border-border bg-popover p-2 text-popover-foreground shadow-[0_10px_28px_rgb(0_0_0/0.08)] outline-none dark:shadow-none"
                >
                  <div className="flex items-center gap-3 px-2 py-2.5">
                    <Avatar>
                      <AvatarImage src={user?.avatarUrl} alt="" />
                      <AvatarFallback>
                        <UserRound className="h-4 w-4" />
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div
                        className="truncate text-sm font-medium text-foreground"
                        title={user?.nickname || user?.username || "用户"}
                      >
                        {user?.nickname || user?.username || "用户"}
                      </div>
                      <div
                        className="mt-0.5 truncate text-xs text-muted-foreground"
                        title={
                          (role ? (ROLE_LABELS[role.toUpperCase()] ?? role) : "") || "平台用户"
                        }
                      >
                        {(role ? (ROLE_LABELS[role.toUpperCase()] ?? role) : "") || "平台用户"}
                      </div>
                    </div>
                  </div>
                  <div className="my-1 border-t border-border" />
                  <div className="px-2 py-2">
                    <div className="mb-1.5 text-xs text-muted-foreground">主题</div>
                    <div className="grid grid-cols-3 gap-1">
                      {themeOptions.map((option) => (
                        <button
                          key={option.value}
                          type="button"
                          className={cn(
                            "flex items-center justify-center gap-1 rounded-md px-1.5 py-1.5 text-xs transition-colors",
                            theme === option.value
                              ? "bg-secondary font-medium text-foreground"
                              : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                          )}
                          onClick={() => setTheme(option.value)}
                        >
                          {theme === option.value && <Check className="h-3 w-3" />}
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <Link
                    to="/dashboard/settings"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="flex w-full items-center justify-start gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <Settings className="h-4 w-4" />
                    个人设置
                  </Link>
                  <Button
                    variant="ghost"
                    className="w-full justify-start gap-2 text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      void navigate("/dashboard/updates");
                    }}
                  >
                    <ScrollText className="h-4 w-4" />
                    更新记录
                  </Button>
                  <Link
                    to="/docs/"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="flex w-full items-center justify-start gap-2 rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <BookOpen className="h-4 w-4" />
                    使用帮助
                  </Link>
                  <Button
                    variant="ghost"
                    className="w-full justify-start gap-2 text-muted-foreground hover:text-foreground"
                    disabled={isLoggingOut}
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      void handleLogout();
                    }}
                  >
                    <LogOut className="h-4 w-4" />
                    退出登录
                  </Button>
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </div>
      </div>

      <Dialog open={isJoinOpen} onOpenChange={setIsJoinOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>加入组织</DialogTitle>
          </DialogHeader>
          <div className="@container">
            <DocFieldRow
              label="邀请码"
              htmlFor="invite-code"
              icon={<Ticket className="size-3.5" />}
              required
              compact
            >
              <Input
                id="invite-code"
                value={inviteCode}
                className={DOC_INPUT_CLASS}
                onChange={(event) => {
                  setInviteCode(event.target.value);
                  setQueriedInvite("");
                }}
              />
            </DocFieldRow>
          </div>
          <DialogFooter>
            <Button variant="outline" className="rounded-full" onClick={() => setIsJoinOpen(false)}>
              取消
            </Button>
            <Button
              className="rounded-full"
              onClick={handleJoinOrganization}
              disabled={isJoining || isLoadingInviteInfo}
            >
              <StableButtonLabel
                active={isLoadingInviteInfo ? "查询中..." : "下一步"}
                labels={["下一步", "查询中..."]}
              />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isInviteConfirmOpen}
        onOpenChange={(open) => {
          setIsInviteConfirmOpen(open);
          if (!open) setQueriedInvite("");
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>确认加入组织</DialogTitle>
          </DialogHeader>
          <p className="flex items-baseline gap-3">
            <span className="min-w-0 flex-1 wrap-anywhere text-base font-medium text-foreground">
              {inviteInfo?.orgName ?? "—"}
            </span>
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
              {inviteInfo?.orgId ?? "—"}
            </span>
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              className="rounded-full"
              onClick={() => {
                setQueriedInvite("");
                setIsInviteConfirmOpen(false);
                setIsJoinOpen(true);
              }}
            >
              返回修改
            </Button>
            <Button
              className="rounded-full"
              onClick={() => void handleConfirmJoinOrganization()}
              disabled={isJoining}
            >
              <StableButtonLabel
                active={isJoining ? "加入中..." : "确认加入"}
                labels={["确认加入", "加入中..."]}
              />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </header>
  );
}
