import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";

import { cn } from "@/lib/utils";

interface HorizontalScrollStripProps {
  children: ReactNode;
  ariaLabel?: string;
  className?: string;
  contentClassName?: string;
  fadeFromClassName?: string;
  scrollStep?: number;
}

/**
 * PC 友好横向滚动胶囊条：超出时自动显示左右渐变遮罩与翻页箭头按钮。
 */
export default function HorizontalScrollStrip({
  children,
  ariaLabel,
  className,
  contentClassName,
  fadeFromClassName = "from-card",
  scrollStep = 240,
}: HorizontalScrollStripProps): ReactElement {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const syncScrollState = useCallback((): void => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanLeft(el.scrollLeft > 2);
    setCanRight(maxScroll - el.scrollLeft > 2);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    syncScrollState();

    const handleScroll = (): void => syncScrollState();
    el.addEventListener("scroll", handleScroll, { passive: true });

    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncScrollState) : null;
    observer?.observe(el);
    if (el.firstElementChild) observer?.observe(el.firstElementChild);

    return () => {
      el.removeEventListener("scroll", handleScroll);
      observer?.disconnect();
    };
  }, [syncScrollState, children]);

  function scrollByDirection(direction: -1 | 1): void {
    const el = scrollerRef.current;
    if (!el) return;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({
      left: direction * scrollStep,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  }

  return (
    <div className={cn("relative flex min-w-0 items-center", className)}>
      <div
        ref={scrollerRef}
        aria-label={ariaLabel}
        className={cn(
          "min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          canLeft && "pl-7",
          canRight && "pr-7",
          contentClassName,
        )}
      >
        {children}
      </div>

      {canLeft && (
        <>
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r to-transparent",
              fadeFromClassName,
            )}
          />
          <button
            type="button"
            aria-label="向左滚动"
            onClick={() => scrollByDirection(-1)}
            className="absolute left-0 z-10 flex size-6 items-center justify-center rounded-full border border-border bg-card/95 text-muted-foreground shadow-xs transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronLeft className="size-3.5" aria-hidden="true" />
          </button>
        </>
      )}

      {canRight && (
        <>
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l to-transparent",
              fadeFromClassName,
            )}
          />
          <button
            type="button"
            aria-label="向右滚动"
            onClick={() => scrollByDirection(1)}
            className="absolute right-0 z-10 flex size-6 items-center justify-center rounded-full border border-border bg-card/95 text-muted-foreground shadow-xs transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}
