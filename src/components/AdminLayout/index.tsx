import { Popover } from "@base-ui/react/popover";
import { useState, type ReactNode } from "react";
import {
  Building2,
  CalendarClock,
  Check,
  HardDrive,
  LogOut,
  MonitorCog,
  Network,
  ScrollText,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";
import { Navigate, NavLink, useLocation, useNavigate } from "react-router";

import { getSessionSnapshot } from "@/lib/session";
import { useApiMutation, useSessionSnapshot } from "@/hooks/queries/useApiQuery";
import { adminLogout } from "@/api/auth";
import { $tip } from "@/components/tip";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import PageTransition from "@/components/layout/PageTransition";
import { useTheme } from "@/hooks/useTheme";
import { clearAdminSession, getAdminRole, getAdminUsername } from "@/lib/session";
import { cn } from "@/lib/utils";

interface AdminLayoutProps {
  children: ReactNode;
  title: string;
}

const navItems = [
  { to: "/admin/admins", label: "管理员", icon: Users },
  { to: "/admin/users", label: "用户安全", icon: ShieldCheck },
  { to: "/admin/organizations", label: "组织", icon: Building2 },
  { to: "/admin/storage-stats", label: "存储", icon: HardDrive },
  { to: "/admin/scheduled-tasks", label: "定时任务", icon: CalendarClock },
  { to: "/admin/system-info", label: "系统信息", icon: MonitorCog },
  { to: "/admin/product-releases", label: "产品版本", icon: ScrollText },
] as const;

const themeOptions = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "pink", label: "Pink" },
] as const;

export default function AdminLayout({ children, title }: AdminLayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const [isAdminMenuOpen, setIsAdminMenuOpen] = useState(false);
  const token = useSessionSnapshot().adminToken;
  const logoutMutation = useApiMutation({ scope: "admin", mutationFn: adminLogout });

  if (!token) {
    return <Navigate to="/admin/login" replace />;
  }

  async function handleLogout(): Promise<void> {
    const started = getSessionSnapshot();
    try {
      await logoutMutation.mutateAsync();
      $tip("管理员已退出登录", "success");
    } catch {
      /* 全局处理退出失败。 */
    } finally {
      if (getSessionSnapshot().adminScope === started.adminScope) {
        clearAdminSession();
        void navigate("/admin/login", { replace: true });
      }
    }
  }

  return (
    <div className="flex h-svh overflow-hidden bg-background text-foreground">
      <aside className="border-border bg-sidebar flex h-full w-56 shrink-0 flex-col border-r">
        <NavLink
          to="/admin"
          className="flex h-14 items-center gap-2.5 border-b border-border px-4 transition-colors hover:bg-muted/40"
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-soft-foreground ring-1 ring-accent-soft-border">
            <Network aria-hidden="true" className="size-4" />
          </span>
          <span className="text-foreground truncate text-sm font-semibold tracking-tight">
            平台管理
          </span>
        </NavLink>
        <nav aria-label="平台管理导航" className="flex-1 space-y-0.5 px-3 py-3">
          {navItems.map(({ to, label, icon: Icon }) => {
            const isActive = location.pathname === to || location.pathname.startsWith(`${to}/`);
            return (
              <NavLink
                key={to}
                to={to}
                className={cn(
                  "group flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-[color,background-color,transform] duration-200 ease-smooth motion-safe:active:scale-[0.985]",
                  isActive
                    ? "bg-accent-soft font-medium text-accent-soft-foreground ring-1 ring-accent-soft-border"
                    : "text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                )}
              >
                <Icon
                  aria-hidden="true"
                  className={cn(
                    "size-4 shrink-0 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-lively motion-safe:group-hover:scale-105",
                    isActive ? "text-accent-soft-foreground" : "text-muted-foreground/80",
                  )}
                />
                {label}
              </NavLink>
            );
          })}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="border-border bg-sidebar flex h-14 shrink-0 items-center justify-end border-b px-4">
          <div className="flex items-center justify-end gap-1">
            <ThemeToggle />
            <div className="ml-1 border-l border-border pl-3">
              <Popover.Root open={isAdminMenuOpen} onOpenChange={setIsAdminMenuOpen}>
                <Popover.Trigger
                  aria-label="打开管理员菜单"
                  className="block cursor-pointer rounded-full outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <Avatar className="ring-1 ring-border transition-colors hover:ring-foreground/25">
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
                    className="isolate z-50"
                  >
                    <Popover.Popup
                      initialFocus={false}
                      className="motion-floating-popup w-60 max-w-[calc(100vw-2rem)] origin-top-right rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-[0_10px_28px_rgb(0_0_0/0.08)] outline-none dark:shadow-none"
                    >
                      <div className="flex items-center gap-3 rounded-xl px-2.5 py-2.5">
                        <Avatar className="ring-1 ring-border">
                          <AvatarFallback>
                            <UserRound className="h-4 w-4" />
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-foreground">
                            {getAdminUsername() ?? "管理员"}
                          </div>
                          <div className="mt-0.5 truncate text-xs text-muted-foreground">
                            {getAdminRole() ?? "ADMIN"}
                          </div>
                        </div>
                      </div>
                      <div className="my-1 border-t border-border" />
                      <div className="px-2 py-2">
                        <div className="mb-1.5 px-0.5 text-[11px] font-medium text-muted-foreground">
                          主题
                        </div>
                        <div className="grid grid-cols-3 gap-0.5 rounded-lg bg-muted/70 p-0.5">
                          {themeOptions.map((option) => (
                            <button
                              key={option.value}
                              type="button"
                              className={cn(
                                "flex cursor-pointer items-center justify-center gap-1 rounded-md px-1.5 py-1.5 text-xs transition-colors",
                                theme === option.value
                                  ? "bg-accent-soft font-medium text-accent-soft-foreground ring-1 ring-accent-soft-border"
                                  : "text-muted-foreground hover:text-foreground",
                              )}
                              onClick={() => setTheme(option.value)}
                            >
                              {theme === option.value && <Check className="size-3 shrink-0" />}
                              {option.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="my-1 border-t border-border" />
                      <button
                        type="button"
                        className="flex h-9 w-full cursor-pointer items-center justify-start gap-2.5 rounded-lg px-2.5 text-sm text-foreground transition-colors hover:bg-muted/70"
                        onClick={() => {
                          setIsAdminMenuOpen(false);
                          void navigate("/admin/security");
                        }}
                      >
                        <ShieldCheck aria-hidden="true" className="size-4 shrink-0" />
                        账号安全
                      </button>
                      <button
                        type="button"
                        className="flex h-9 w-full cursor-pointer items-center justify-start gap-2.5 rounded-lg px-2.5 text-sm text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive disabled:pointer-events-none disabled:opacity-50"
                        disabled={logoutMutation.isPending}
                        onClick={() => {
                          setIsAdminMenuOpen(false);
                          void handleLogout();
                        }}
                      >
                        <LogOut aria-hidden="true" className="size-4 shrink-0" />
                        退出管理端
                      </button>
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
            </div>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto px-4 py-4 md:px-6 md:py-6 lg:px-8 lg:py-7">
          <PageTransition className="@container min-h-full">
            <div className="mb-5 shrink-0">
              <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
            </div>
            {children}
          </PageTransition>
        </main>
      </div>
    </div>
  );
}
