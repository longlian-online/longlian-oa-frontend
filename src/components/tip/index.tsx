import type { ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, CheckCircle2, Info, LoaderCircle, X, XCircle } from "lucide-react";

import { ApiError } from "@/api/apiError";
import { useNotifications } from "@/hooks/useNotifications";
import { AUTH_EXPIRED_EVENT, AUTH_EXPIRED_MESSAGE, AuthExpiredError } from "@/lib/authError";
import { cn } from "@/lib/utils";
import { GATEWAY_ERROR_MESSAGE, NETWORK_ERROR_MESSAGE } from "@/services/notification";
import {
  showTip,
  subscribeTip,
  type TipIcon,
  type TipItem,
  type TipListener,
  type TipType,
} from "@/components/tip/store";

export type { TipIcon, TipType };

const typeClassName: Record<TipType, string> = {
  success:
    "border-status-success/25 bg-card/95 text-foreground shadow-black/5 dark:border-status-success/30 dark:bg-card/95 dark:shadow-none",
  error:
    "border-status-danger/25 bg-card/95 text-foreground shadow-black/5 dark:border-status-danger/30 dark:bg-card/95 dark:shadow-none",
  warning:
    "border-status-warning/25 bg-card/95 text-foreground shadow-black/5 dark:border-status-warning/30 dark:bg-card/95 dark:shadow-none",
  info: "border-status-info/25 bg-card/95 text-foreground shadow-black/5 dark:border-status-info/30 dark:bg-card/95 dark:shadow-none",
  loading: "border-border bg-card/95 text-foreground shadow-black/5 dark:shadow-none",
};

const defaultIcon: Record<TipType, ReactNode> = {
  success: <CheckCircle2 className="size-4 text-status-success" />,
  error: <XCircle className="size-4 text-status-danger" />,
  warning: <AlertCircle className="size-4 text-status-warning" />,
  info: <Info className="size-4 text-status-info" />,
  loading: <LoaderCircle className="size-4 animate-spin text-muted-foreground" />,
};

export function $tip(message: string, type: TipType = "info", icon?: TipIcon, time = 2400): number {
  if (
    message === AUTH_EXPIRED_MESSAGE ||
    message === GATEWAY_ERROR_MESSAGE ||
    message === NETWORK_ERROR_MESSAGE
  ) {
    return 0;
  }
  return showTip(message, type, icon, time);
}

declare global {
  interface Window {
    $tip: typeof $tip;
  }
}

if (typeof window !== "undefined") {
  window.$tip = $tip;
  window.addEventListener(AUTH_EXPIRED_EVENT, (): void => {
    showTip(AUTH_EXPIRED_MESSAGE, "error");
  });
  window.addEventListener("unhandledrejection", (event: PromiseRejectionEvent): void => {
    if (event.reason instanceof ApiError || event.reason instanceof AuthExpiredError) {
      event.preventDefault();
    }
  });
}

const TIP_EXIT_MS = 200;

interface RenderedTip extends TipItem {
  leaving?: boolean;
}

export default function TipProvider() {
  const [tips, setTips] = useState<RenderedTip[]>([]);
  useNotifications();

  const dismissTip = useCallback((id: TipItem["id"]): void => {
    setTips((currentTips) =>
      currentTips.map((item) => (item.id === id ? { ...item, leaving: true } : item)),
    );
    window.setTimeout(() => {
      setTips((currentTips) => currentTips.filter((item) => item.id !== id));
    }, TIP_EXIT_MS);
  }, []);

  useEffect(() => {
    const addTip: TipListener = (tip) => {
      setTips((currentTips) => [...currentTips, tip]);

      if (tip.time > 0) {
        window.setTimeout(() => dismissTip(tip.id), tip.time);
      }
    };

    return subscribeTip(addTip);
  }, [dismissTip]);

  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div className="pointer-events-none fixed left-1/2 top-16 z-[100] flex w-[min(92vw,420px)] -translate-x-1/2 flex-col items-center gap-2">
      {tips.map((tip) => {
        const icon = tip.icon === false ? null : (tip.icon ?? defaultIcon[tip.type]);

        return (
          <div
            key={tip.id}
            role="status"
            data-leaving={tip.leaving || undefined}
            className={cn(
              "motion-toast pointer-events-auto flex min-h-10 max-w-full items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium shadow-lg backdrop-blur",
              typeClassName[tip.type],
            )}
          >
            {icon && <span className="flex shrink-0 items-center">{icon}</span>}
            <span className="min-w-0 whitespace-pre-wrap wrap-anywhere">{tip.message}</span>
            <button
              type="button"
              aria-label="关闭提示"
              className="ml-1 shrink-0 rounded-md p-0.5 opacity-60 transition-opacity hover:opacity-100"
              onClick={() => dismissTip(tip.id)}
            >
              <X className="size-3.5" />
            </button>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}
