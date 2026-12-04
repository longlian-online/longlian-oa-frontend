import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";

export interface UseSlidingPillResult<T extends HTMLElement> {
  containerRef: RefObject<T | null>;
  indicatorRef: RefObject<HTMLSpanElement | null>;
  ready: boolean;
  animated: boolean;
}

function isReducedMotionEnabled(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useSlidingPill<T extends HTMLElement>(
  activeKey: string | null,
  itemCount?: number,
): UseSlidingPillResult<T> {
  const containerRef = useRef<T | null>(null);
  const indicatorRef = useRef<HTMLSpanElement | null>(null);
  const readyRef = useRef<boolean>(false);
  const rafRef = useRef<number | null>(null);
  const [ready, setReady] = useState<boolean>(false);
  const [animated, setAnimated] = useState<boolean>(false);

  const cancelPendingFrame = useCallback((): void => {
    if (rafRef.current !== null && typeof window !== "undefined") {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const syncIndicator = useCallback((): void => {
    const container = containerRef.current;
    const indicator = indicatorRef.current;

    if (!container || !indicator || activeKey === null || isReducedMotionEnabled()) {
      cancelPendingFrame();
      if (readyRef.current) {
        readyRef.current = false;
        setReady(false);
        setAnimated(false);
      }
      return;
    }

    const activeElement = container.querySelector<HTMLElement>('[data-pill-active="true"]');
    if (!activeElement) {
      cancelPendingFrame();
      if (readyRef.current) {
        readyRef.current = false;
        setReady(false);
        setAnimated(false);
      }
      return;
    }

    const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = activeElement;
    if (offsetWidth <= 0 || offsetHeight <= 0) {
      cancelPendingFrame();
      if (readyRef.current) {
        readyRef.current = false;
        setReady(false);
        setAnimated(false);
      }
      return;
    }

    indicator.style.setProperty("--pill-x", `${offsetLeft}px`);
    indicator.style.setProperty("--pill-y", `${offsetTop}px`);
    indicator.style.setProperty("--pill-w", `${offsetWidth}px`);
    indicator.style.setProperty("--pill-h", `${offsetHeight}px`);

    if (!readyRef.current) {
      readyRef.current = true;
      setReady(true);
      cancelPendingFrame();
      if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = null;
          setAnimated(true);
        });
      }
    }
  }, [activeKey, cancelPendingFrame]);

  useLayoutEffect(() => {
    syncIndicator();

    const container = containerRef.current;
    let observer: ResizeObserver | null = null;
    if (container && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        syncIndicator();
      });
      observer.observe(container);
    }

    const handleResize = (): void => {
      syncIndicator();
    };
    window.addEventListener("resize", handleResize);

    const mediaQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    const handleMotionChange = (): void => {
      syncIndicator();
    };
    mediaQuery?.addEventListener?.("change", handleMotionChange);

    return () => {
      cancelPendingFrame();
      observer?.disconnect();
      window.removeEventListener("resize", handleResize);
      mediaQuery?.removeEventListener?.("change", handleMotionChange);
    };
  }, [activeKey, itemCount, syncIndicator, cancelPendingFrame]);

  return { containerRef, indicatorRef, ready, animated };
}
