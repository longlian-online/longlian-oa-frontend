import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import {
  dismissReleaseNotice,
  refreshFrontend,
  subscribeReleaseNotice,
} from "@/lib/frontendReleaseWatch";

import type { ReactElement, ReactNode } from "react";

export default function FrontendReleaseNotice(): ReactElement | null {
  const [buildTime, setBuildTime] = useState<string | null>(null);

  useEffect(() => subscribeReleaseNotice(setBuildTime), []);

  if (buildTime === null) return null;

  const bar: ReactNode = (
    <div
      role="status"
      className="motion-panel-enter fixed right-5 bottom-5 z-50 flex max-w-[calc(100vw-2.5rem)] origin-bottom-right items-center gap-3 rounded-2xl border border-border bg-popover/95 px-4 py-2.5 text-sm text-popover-foreground shadow-[0_10px_28px_rgb(0_0_0/0.08)] backdrop-blur-sm dark:shadow-none"
    >
      <p className="min-w-0 text-center">页面已更新，刷新后继续使用</p>
      <div className="flex shrink-0 items-center gap-2">
        <Button type="button" size="sm" onClick={refreshFrontend}>
          刷新
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="关闭"
          onClick={() => dismissReleaseNotice(buildTime)}
        >
          <X />
        </Button>
      </div>
    </div>
  );

  return typeof document === "undefined" ? bar : createPortal(bar, document.body);
}
