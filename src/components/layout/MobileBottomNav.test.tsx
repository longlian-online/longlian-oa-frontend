// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { MobileSubNav } from "@/components/layout/AppSidebar";
import MobileBottomNav from "@/components/layout/MobileBottomNav";

const { currentState } = vi.hoisted(() => ({
  currentState: {
    role: "ORG_USER" as string | null,
    pathname: "/dashboard/planning",
  },
}));

vi.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: () => ({
    user: { id: "1", username: "member", nickname: "组员", email: null },
    role: currentState.role,
    isLoading: false,
    isAuthenticated: true,
    error: null,
    refresh: async () => undefined,
  }),
}));

vi.mock("@/hooks/usePendingPathname", () => ({
  usePendingPathname: () => currentState.pathname,
}));

let root: Root;
let container: HTMLDivElement;
let client: QueryClient;

beforeEach((): void => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  currentState.role = "ORG_USER";
  currentState.pathname = "/dashboard/planning";
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach((): void => {
  act(() => root.unmount());
  container.remove();
  client.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function mount(): Promise<void> {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[currentState.pathname]}>
          <MobileSubNav />
          <MobileBottomNav />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
}

test("普通成员仅显示广场与工坊两个底部 Tab", async (): Promise<void> => {
  currentState.role = "ORG_USER";
  await mount();
  const bottomNav = container.querySelector("nav[aria-label='底部主导航']");
  const labels = Array.from(bottomNav?.querySelectorAll("a") ?? []).map((link) =>
    link.textContent?.trim(),
  );
  expect(labels).toEqual(["广场", "工坊"]);
});

test.each(["ORG_ADMIN", "ORG_OWNER"])(
  "角色 %s 显示广场、工坊、管理三个底部 Tab",
  async (role): Promise<void> => {
    currentState.role = role;
    await mount();
    const bottomNav = container.querySelector("nav[aria-label='底部主导航']");
    const labels = Array.from(bottomNav?.querySelectorAll("a") ?? []).map((link) =>
      link.textContent?.trim(),
    );
    expect(labels).toEqual(["广场", "工坊", "管理"]);
  },
);

test("任务大厅路由下高亮广场底部 Tab 与任务大厅子导航，工坊下隐藏子导航", async (): Promise<void> => {
  currentState.pathname = "/dashboard/task-plaza";
  await mount();
  const bottomNav = container.querySelector("nav[aria-label='底部主导航']");
  expect(bottomNav?.querySelector("a[aria-current='page']")?.textContent?.trim()).toBe("广场");

  const subNav = container.querySelector("nav[aria-label='子导航']");
  expect(subNav).not.toBeNull();
  expect(subNav?.querySelector("a[aria-current='page']")?.textContent?.trim()).toBe("任务大厅");

  currentState.pathname = "/dashboard/sites";
  await mount();
  expect(
    container
      .querySelector("nav[aria-label='底部主导航'] a[aria-current='page']")
      ?.textContent?.trim(),
  ).toBe("广场");
  expect(
    container.querySelector("nav[aria-label='子导航'] a[aria-current='page']")?.textContent?.trim(),
  ).toBe("站点导航");

  currentState.pathname = "/dashboard/workshop";
  await mount();
  expect(container.querySelector("nav[aria-label='子导航']")).toBeNull();
  expect(
    container
      .querySelector("nav[aria-label='底部主导航'] a[aria-current='page']")
      ?.textContent?.trim(),
  ).toBe("工坊");
});
