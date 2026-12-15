import { useEffect, useId, useRef, useState, type ReactElement } from "react";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { Bell, ChevronRight, Loader2 } from "lucide-react";
import { useNavigate } from "react-router";

import { markAllNotificationsRead, markNotificationRead } from "@/api/notifications";
import RemoteImage from "@/components/RemoteImage";
import { Button } from "@/components/ui/button";
import { useApiMutation, useSessionSnapshot } from "@/hooks/queries/useApiQuery";
import { useNotificationInbox, useNotificationStatus } from "@/hooks/useNotificationInbox";
import { trackEvent } from "@/lib/analytics";
import { formatNumber } from "@/lib/format";
import {
  compareNotifications,
  formatNotificationTime,
  notificationAvatarMark,
  notificationPresentation,
  notificationTarget,
} from "@/lib/notification";
import { isScopeCurrent, scopedKey } from "@/lib/queryKeys";
import type { SessionSnapshot } from "@/lib/session";
import { cn } from "@/lib/utils";
import type {
  NotificationCursor,
  NotificationPageVO,
  NotificationStatusVO,
  NotificationVO,
} from "@/types/notifications";

type InboxData = InfiniteData<NotificationPageVO, NotificationCursor | null>;
interface NotificationPanelProps {
  panelId: string;
  onClose: () => void;
}

function NotificationPanel({ panelId, onClose }: NotificationPanelProps): ReactElement {
  const session = useSessionSnapshot();
  const inbox = useNotificationInbox();
  const client = useQueryClient();
  const navigate = useNavigate();
  const pending = useRef(false);
  const [reading, setReading] = useState(false);
  const [now] = useState(() => Date.now());
  const key = scopedKey(["notifications"], "org", session);
  const unreadCount = inbox.data?.pages[0]?.unreadCount ?? 0;
  const rows = [...(inbox.data?.pages.flatMap((page) => page.list) ?? [])].sort(
    compareNotifications,
  );
  const initialLoading = Boolean(session.orgId) && !inbox.data && !inbox.isError;
  const busy = reading || inbox.isFetchingNextPage;

  function patchRead(id: string | null, readAt: string, captured: InboxData | undefined): void {
    if (!isScopeCurrent("org", session)) return;
    const current = client.getQueryData<InboxData>(key) ?? captured;
    if (!current) return;
    const wasUnread =
      id !== null &&
      current.pages.some((page) => page.list.some((row) => row.id === id && row.readAt === null));
    const count = id === null ? 0 : Math.max(0, current.pages[0].unreadCount - (wasUnread ? 1 : 0));
    client.setQueryData<InboxData>(
      key,
      (data) =>
        data && {
          ...data,
          pages: data.pages.map((page, index) => ({
            ...page,
            ...(index === 0 ? { unreadCount: count } : {}),
            list: page.list.map((row) =>
              (id === null || row.id === id) && row.readAt === null ? { ...row, readAt } : row,
            ),
          })),
        },
    );
    client.setQueryData<NotificationStatusVO>(scopedKey(["notificationStatus"], "org", session), {
      hasUnread: count > 0,
    });
  }

  const read = useApiMutation({
    scope: "org",
    invalidate: [],
    mutationFn: async (id: string) => {
      const captured = client.getQueryData<InboxData>(key);
      const result = await markNotificationRead(id);
      // 缓存在 mutationFn 成功时更新；面板关闭不能丢掉服务器已完成的已读结果。
      patchRead(id, result.readAt, captured);
      return result;
    },
  });
  const readAll = useApiMutation({
    scope: "org",
    invalidate: [],
    mutationFn: async () => {
      const captured = client.getQueryData<InboxData>(key);
      const result = await markAllNotificationsRead();
      patchRead(null, result.readAt, captured);
      return result;
    },
  });

  async function openNotification(row: NotificationVO): Promise<void> {
    if (pending.current || !isScopeCurrent("org", session)) return;
    pending.current = true;
    setReading(true);
    try {
      if (row.readAt === null) await read.mutateAsync(row.id);
      trackEvent("inbox_notification_action", { action: "open_item" });
      if (!isScopeCurrent("org", session)) return;
      const target = notificationTarget(notificationPresentation(row).targetPath);
      if (target) {
        onClose();
        void navigate(target);
      }
    } catch {
      // 共享 Mutation 提示失败；保留当前面板和未读标记。
    } finally {
      pending.current = false;
      setReading(false);
    }
  }

  async function markAllRead(): Promise<void> {
    if (pending.current || unreadCount === 0) return;
    pending.current = true;
    setReading(true);
    try {
      await readAll.mutateAsync();
      trackEvent("inbox_notification_action", { action: "mark_all_read" });
    } catch {
      // 共享 Mutation 负责错误提示。
    } finally {
      pending.current = false;
      setReading(false);
    }
  }

  async function loadMore(): Promise<void> {
    if (pending.current) return;
    pending.current = true;
    setReading(true);
    try {
      await inbox.fetchNextPage();
    } finally {
      pending.current = false;
      setReading(false);
    }
  }

  return (
    <div
      id={panelId}
      role="dialog"
      aria-busy={initialLoading}
      aria-labelledby={`${panelId}-title`}
      className="motion-panel-enter fixed right-4 top-14 z-50 w-[min(23.5rem,calc(100vw-2rem))] origin-top-right overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-[0_10px_28px_rgb(0_0_0/0.08)] dark:shadow-none sm:absolute sm:right-0 sm:top-full sm:mt-2"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <h2 id={`${panelId}-title`} className="text-sm font-semibold text-foreground">
            通知
          </h2>
          {unreadCount > 0 && (
            <span
              title={`未读 ${formatNumber(unreadCount)} 条`}
              aria-label={`未读 ${formatNumber(unreadCount)} 条`}
              className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium tabular-nums text-accent-soft-foreground ring-1 ring-accent-soft-border"
            >
              {unreadCount > 99 ? "99+" : formatNumber(unreadCount)}
            </span>
          )}
        </div>
        <Button
          variant="ghost"
          size="xs"
          className="rounded-full px-2.5 text-muted-foreground hover:text-foreground"
          disabled={busy || unreadCount === 0}
          onClick={() => void markAllRead()}
        >
          全部已读
        </Button>
      </div>
      <div className="max-h-[min(22rem,calc(100dvh-9rem))] overflow-y-auto overscroll-contain p-1.5">
        {!session.orgId ? (
          <p className="px-3 py-10 text-center text-sm text-muted-foreground">
            请选择组织后查看通知
          </p>
        ) : !inbox.data ? (
          inbox.isError ? (
            <div className="space-y-2 px-3 py-10 text-center text-sm">
              <p className="text-muted-foreground">通知加载失败</p>
              <Button variant="outline" size="sm" onClick={() => void inbox.refetch()}>
                重试
              </Button>
            </div>
          ) : (
            <p className="flex items-center justify-center gap-2 px-3 py-10 text-sm text-muted-foreground">
              <Loader2 aria-hidden="true" className="size-4 animate-spin" />
              正在加载通知…
            </p>
          )
        ) : rows.length === 0 ? (
          <p className="px-3 py-10 text-center text-sm text-muted-foreground">暂无通知</p>
        ) : (
          <>
            <ul className="space-y-0.5">
              {rows.map((row) => {
                const presentation = notificationPresentation(row);
                const mark = notificationAvatarMark(row);
                const isUnread = row.readAt === null;
                const hasTarget = Boolean(notificationTarget(presentation.targetPath));
                const formattedTime = formatNotificationTime(row.createdAt, now);
                return (
                  <li key={row.id}>
                    <button
                      type="button"
                      disabled={busy}
                      className={cn(
                        "group flex w-full cursor-pointer items-start gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring disabled:cursor-wait",
                        isUnread
                          ? "bg-accent-soft/45 hover:bg-accent-soft/75"
                          : "hover:bg-muted/70",
                      )}
                      onClick={() => void openNotification(row)}
                    >
                      <span
                        aria-hidden
                        className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-sm font-medium text-muted-foreground ring-1 ring-inset ring-foreground/8"
                      >
                        {row.thumbnailUrl ? (
                          <RemoteImage
                            src={row.thumbnailUrl}
                            alt=""
                            className="size-full bg-muted"
                            fallback={mark ?? undefined}
                          />
                        ) : (
                          mark
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          {isUnread && (
                            <span className="size-1.5 shrink-0 rounded-full bg-destructive" />
                          )}
                          <span
                            title={presentation.label}
                            className="truncate text-xs font-medium text-foreground"
                          >
                            {presentation.label}
                          </span>
                          {formattedTime ? (
                            <time
                              dateTime={row.createdAt.replace(" ", "T")}
                              className="ml-auto shrink-0 text-[11px] tabular-nums text-muted-foreground"
                            >
                              {formattedTime}
                            </time>
                          ) : null}
                        </span>
                        <span
                          title={presentation.message}
                          className={cn(
                            "mt-1 line-clamp-3 wrap-anywhere text-[13px] leading-5",
                            isUnread ? "text-foreground" : "text-muted-foreground",
                          )}
                        >
                          {isUnread && <span className="sr-only">未读，</span>}
                          {presentation.message}
                        </span>
                      </span>
                      {hasTarget && (
                        <ChevronRight
                          aria-hidden="true"
                          className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/60 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="mt-1 border-t border-border px-2 py-2 text-center text-xs text-muted-foreground">
              {inbox.hasNextPage ? (
                <Button variant="ghost" size="sm" disabled={busy} onClick={() => void loadMore()}>
                  {inbox.isFetchingNextPage
                    ? "加载中…"
                    : inbox.isFetchNextPageError
                      ? "加载失败，重试"
                      : "加载更多"}
                </Button>
              ) : (
                "没有更多通知了"
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function NotificationCenter(): ReactElement {
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const session = useSessionSnapshot();
  const status = useNotificationStatus();
  const client = useQueryClient();
  const [openedSession, setOpenedSession] = useState<SessionSnapshot | null>(null);
  const open =
    openedSession !== null &&
    openedSession.appScope === session.appScope &&
    openedSession.orgId === session.orgId;

  useEffect(() => {
    if (openedSession && !open) setOpenedSession(null);
  }, [openedSession, open]);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent): void {
      if (!rootRef.current?.contains(event.target as Node)) setOpenedSession(null);
    }
    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key !== "Escape") return;
      setOpenedSession(null);
      rootRef.current?.querySelector("button")?.focus();
    }
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  function toggle(): void {
    if (open) {
      setOpenedSession(null);
      return;
    }
    const captured = session;
    const key = scopedKey(["notifications"], "org", captured);
    // 先打开面板。取消进行中的列表不能挡住这一次点击。
    void client.cancelQueries({ queryKey: key, exact: true });
    client.removeQueries({ queryKey: key, exact: true });
    if (isScopeCurrent("org", captured)) setOpenedSession(captured);
  }

  const label = status.data
    ? status.data.hasUnread
      ? "通知，有未读通知"
      : "通知"
    : status.isError
      ? "通知，未读状态暂不可用"
      : session.token && session.orgId
        ? "通知，正在检查未读状态"
        : "通知";
  return (
    <div ref={rootRef} className="relative">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        className="relative"
        onClick={toggle}
      >
        <Bell className="h-4 w-4" />
        {status.data?.hasUnread && (
          <span className="motion-badge-pop absolute right-1 top-1 size-1.5 rounded-full bg-destructive ring-2 ring-sidebar" />
        )}
      </Button>
      {open && <NotificationPanel panelId={panelId} onClose={() => setOpenedSession(null)} />}
    </div>
  );
}
