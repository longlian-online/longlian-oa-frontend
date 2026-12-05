import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";

export interface UseSlidingPillResult<T extends HTMLElement> {
  containerRef: RefObject<T | null>;
  indicatorRef: RefObject<HTMLSpanElement | null>;
  ready: boolean;
}

const ANIMATION_PROTECT_MS = 380;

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
  const hasMeasuredRef = useRef<boolean>(false);
  const prevKeyRef = useRef<string | null>(null);
  const animatingUntilRef = useRef<number>(0);
  const [ready, setReady] = useState<boolean>(false);

  const resetIndicator = useCallback((): void => {
    hasMeasuredRef.current = false;
    prevKeyRef.current = null;
    animatingUntilRef.current = 0;
    setReady((current) => (current ? false : current));
  }, []);

  const positionIndicator = useCallback(
    (animate: boolean): void => {
      const container = containerRef.current;
      const indicator = indicatorRef.current;

      if (!container || !indicator || activeKey === null || isReducedMotionEnabled()) {
        resetIndicator();
        return;
      }

      const activeElement = container.querySelector<HTMLElement>('[data-pill-active="true"]');
      if (!activeElement) {
        resetIndicator();
        return;
      }

      const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = activeElement;
      if (offsetWidth <= 0 || offsetHeight <= 0) {
        resetIndicator();
        return;
      }

      const nextTransform = `translate3d(${offsetLeft}px, ${offsetTop}px, 0)`;
      const nextWidth = `${offsetWidth}px`;
      const nextHeight = `${offsetHeight}px`;

      if (!animate) {
        indicator.setAttribute("data-pill-instant", "true");
        indicator.style.transform = nextTransform;
        indicator.style.width = nextWidth;
        indicator.style.height = nextHeight;
        void indicator.offsetWidth;
        indicator.removeAttribute("data-pill-instant");
      } else {
        indicator.removeAttribute("data-pill-instant");
        animatingUntilRef.current = Date.now() + ANIMATION_PROTECT_MS;
        indicator.style.transform = nextTransform;
        indicator.style.width = nextWidth;
        indicator.style.height = nextHeight;
      }

      hasMeasuredRef.current = true;
      prevKeyRef.current = activeKey;
      setReady((current) => (current ? current : true));
    },
    [activeKey, resetIndicator],
  );

  useLayoutEffect(() => {
    const shouldAnimate =
      hasMeasuredRef.current && prevKeyRef.current !== null && prevKeyRef.current !== activeKey;
    positionIndicator(shouldAnimate);

    const container = containerRef.current;
    let observer: ResizeObserver | null = null;
    if (container && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        positionIndicator(Date.now() < animatingUntilRef.current);
      });
      observer.observe(container);
    }

    const handleResize = (): void => {
      positionIndicator(false);
    };
    window.addEventListener("resize", handleResize);

    const mediaQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    const handleMotionChange = (): void => {
      positionIndicator(false);
    };
    mediaQuery?.addEventListener?.("change", handleMotionChange);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", handleResize);
      mediaQuery?.removeEventListener?.("change", handleMotionChange);
    };
  }, [activeKey, itemCount, positionIndicator]);

  return { containerRef, indicatorRef, ready };
}
