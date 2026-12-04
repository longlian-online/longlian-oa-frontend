// @vitest-environment happy-dom
import { StrictMode, act, useState, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { useSlidingPill } from "@/hooks/useSlidingPill";

let root: Root | undefined;
let container: HTMLDivElement | undefined;

interface PillFixtureProps {
  initial?: string | null;
}

function PillFixture({ initial = "a" }: PillFixtureProps): ReactElement {
  const [active, setActive] = useState<string | null>(initial);
  const [count, setCount] = useState<number>(2);
  const { containerRef, indicatorRef, ready } = useSlidingPill<HTMLDivElement>(active, count);

  return (
    <div ref={containerRef} data-ready={String(ready)}>
      <span ref={indicatorRef} data-slot="pill-indicator" />
      <button
        type="button"
        data-pill-active={active === "a" ? "true" : undefined}
        onClick={() => setActive("a")}
      >
        项A
      </button>
      <button
        type="button"
        data-pill-active={active === "b" ? "true" : undefined}
        onClick={() => setActive("b")}
      >
        项B
      </button>
      <button type="button" onClick={() => setActive(null)}>
        清空
      </button>
      <button type="button" onClick={() => setCount((value) => value + 1)}>
        增项
      </button>
    </div>
  );
}

function stubButtonBox(
  element: HTMLElement,
  box: { left: number; top: number; width: number; height: number },
): void {
  Object.defineProperty(element, "offsetLeft", { configurable: true, get: () => box.left });
  Object.defineProperty(element, "offsetTop", { configurable: true, get: () => box.top });
  Object.defineProperty(element, "offsetWidth", { configurable: true, get: () => box.width });
  Object.defineProperty(element, "offsetHeight", { configurable: true, get: () => box.height });
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("默认未测得尺寸时保持未就绪，回退到按钮静态激活样式", async () => {
  await act(async () => root?.render(<PillFixture />));
  const wrapper = container!.firstElementChild as HTMLElement;
  expect(wrapper.getAttribute("data-ready")).toBe("false");
});

test("在 StrictMode 与动态增项后仍可正常平滑切换坐标，清空激活项后自动隐藏", async () => {
  await act(async () =>
    root?.render(
      <StrictMode>
        <PillFixture />
      </StrictMode>,
    ),
  );
  const wrapper = container!.firstElementChild as HTMLElement;
  const indicator = wrapper.querySelector<HTMLSpanElement>('[data-slot="pill-indicator"]')!;
  const buttons = wrapper.querySelectorAll("button");

  stubButtonBox(buttons[0]!, { left: 8, top: 4, width: 64, height: 32 });
  stubButtonBox(buttons[1]!, { left: 80, top: 4, width: 72, height: 32 });

  const setAttributeSpy = vi.spyOn(indicator, "setAttribute");

  await act(async () => {
    window.dispatchEvent(new Event("resize"));
  });

  expect(wrapper.getAttribute("data-ready")).toBe("true");
  expect(indicator.style.transform).toBe("translate3d(8px, 4px, 0)");
  expect(indicator.style.width).toBe("64px");
  expect(indicator.style.height).toBe("32px");
  expect(indicator.hasAttribute("data-pill-instant")).toBe(false);

  // 异步选项增加（itemCount 变化但 activeKey 未变）不会破坏后续切换动画
  await act(async () => buttons[3]!.click());
  setAttributeSpy.mockClear();

  await act(async () => buttons[1]!.click());
  expect(setAttributeSpy).not.toHaveBeenCalledWith("data-pill-instant", "true");
  expect(indicator.style.transform).toBe("translate3d(80px, 4px, 0)");
  expect(indicator.style.width).toBe("72px");

  await act(async () => buttons[2]!.click());
  expect(wrapper.getAttribute("data-ready")).toBe("false");
});

test("命中 prefers-reduced-motion: reduce 时自动停用滑动指示器", async () => {
  vi.spyOn(window, "matchMedia").mockReturnValue({
    matches: true,
    media: "(prefers-reduced-motion: reduce)",
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  });

  await act(async () => root?.render(<PillFixture />));
  const wrapper = container!.firstElementChild as HTMLElement;
  const buttons = wrapper.querySelectorAll("button");
  stubButtonBox(buttons[0]!, { left: 8, top: 4, width: 64, height: 32 });

  await act(async () => {
    window.dispatchEvent(new Event("resize"));
  });

  expect(wrapper.getAttribute("data-ready")).toBe("false");
});
