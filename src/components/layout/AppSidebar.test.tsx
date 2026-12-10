// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import AppSidebar, { firstAccessibleOrgAdminPath } from "@/components/layout/AppSidebar";

const { currentState } = vi.hoisted(() => ({
  currentState: {
    role: "ORG_OWNER" as string | null,
    permissions: undefined as string[] | undefined,
    pathname: "/dashboard/org-admin/projects",
    siteNavigationEnabled: true,
  },
}));

vi.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: () => ({
    user: { id: "1", username: "owner", nickname: "所有者", email: null },
    role: currentState.role,
    permissions: currentState.permissions,
    siteNavigationEnabled: currentState.siteNavigationEnabled,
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
  currentState.role = "ORG_OWNER";
  currentState.permissions = undefined;
  currentState.pathname = "/dashboard/org-admin/projects";
  currentState.siteNavigationEnabled = true;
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
          <AppSidebar />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
}

function readSidebarSections(): Array<{ title: string | null; items: string[] }> {
  const nav = container.querySelector("nav[aria-label='侧栏']");
  if (!nav) return [];
  return Array.from(nav.children)
    .filter((child): child is HTMLDivElement => child.tagName === "DIV")
    .map((sectionEl) => {
      const titleEl = sectionEl.querySelector(":scope > div");
      const items = Array.from(sectionEl.querySelectorAll("a")).map(
        (link) => link.textContent?.trim() ?? "",
      );
      return {
        title: titleEl?.textContent?.trim() ?? null,
        items,
      };
    });
}

test("组织管理端侧栏包含「可选模块」分组，并将「站点导航」移入该分组", async (): Promise<void> => {
  currentState.pathname = "/dashboard/org-admin/sites";
  await mount();

  const sections = readSidebarSections();
  expect(sections).toEqual([
    {
      title: "内容与配置",
      items: ["企划", "文件", "企划类型", "标签", "表单字段"],
    },
    {
      title: "成员与审核",
      items: ["成员", "协作概况", "角色", "邀请码", "入组申请", "删除请求"],
    },
    {
      title: "流程与组织",
      items: ["任务", "工作流", "Webhook", "组织设置"],
    },
    {
      title: "可选模块",
      items: ["站点导航"],
    },
  ]);

  const activeLink = container.querySelector("nav[aria-label='侧栏'] a[aria-current='page']");
  expect(activeLink?.textContent?.trim()).toBe("站点导航");
  expect(activeLink?.getAttribute("href")).toBe("/dashboard/org-admin/sites");
});

test("缺少 org:sites 权限时隐藏「可选模块」分组，不展示空标题", async (): Promise<void> => {
  currentState.role = "ORG_ADMIN";
  currentState.permissions = ["org:projects", "org:members"];
  await mount();

  const sections = readSidebarSections();
  expect(sections).toEqual([
    { title: "内容与配置", items: ["企划"] },
    { title: "成员与审核", items: ["成员"] },
  ]);
  expect(firstAccessibleOrgAdminPath("ORG_ADMIN", ["org:projects", "org:members"])).toBe(
    "/dashboard/org-admin/projects",
  );
});

test("仅具备 org:sites 权限时仅展示「可选模块」分组，且默认进入站点导航", async (): Promise<void> => {
  currentState.role = "ORG_ADMIN";
  currentState.permissions = ["org:sites"];
  currentState.pathname = "/dashboard/org-admin/sites";
  await mount();

  const sections = readSidebarSections();
  expect(sections).toEqual([{ title: "可选模块", items: ["站点导航"] }]);
  expect(firstAccessibleOrgAdminPath("ORG_ADMIN", ["org:sites"])).toBe(
    "/dashboard/org-admin/sites",
  );
  expect(firstAccessibleOrgAdminPath("ORG_ADMIN", ["org:members", "org:sites"])).toBe(
    "/dashboard/org-admin/members",
  );
  expect(firstAccessibleOrgAdminPath("ORG_ADMIN", ["org:overview"])).toBe(
    "/dashboard/org-admin/overview",
  );
});
