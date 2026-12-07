// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import * as siteApi from "@/api/site";
import { clearSession, saveSession } from "@/lib/session";
import OrganizationSitesPage from "./sites";

import type { OrganizationSiteVO } from "@/types/site";

const { tip, mockUser } = vi.hoisted(() => ({
  tip: vi.fn(),
  mockUser: {
    role: "ORG_USER" as string | null,
    permissions: [] as string[],
    siteNavigationEnabled: true,
  },
}));

vi.mock("@/components/tip", () => ({ $tip: tip }));
vi.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: () => ({
    user: { id: "1", username: "member", nickname: "成员", email: null },
    role: mockUser.role,
    permissions: mockUser.permissions,
    siteNavigationEnabled: mockUser.siteNavigationEnabled,
    isLoading: false,
    isAuthenticated: true,
    error: null,
    refresh: async () => undefined,
  }),
}));

const SITES_FIXTURE: OrganizationSiteVO[] = [
  {
    id: "2",
    groupId: "101",
    groupName: "协作工具",
    groupPriority: 80,
    name: "连载译名速查表",
    url: "https://docs.qq.com/sheet/glossary",
    icon: "FileSpreadsheet",
    description: "",
    priority: 60,
  },
  {
    id: "3",
    groupId: "102",
    groupName: "发布阵地",
    groupPriority: 100,
    name: "MangaDex 主页",
    url: "https://mangadex.org/group/baibako",
    icon: null,
    iconFileId: "8801",
    iconUrl: "https://cdn.example.org/site_icon/8801.webp?eo-img.resize=w/128/h/128",
    description: "海外漫画发布主页",
    priority: 50,
  },
  {
    id: "1",
    groupId: "101",
    groupName: "协作工具",
    groupPriority: 80,
    name: "ParaTranz 词条台",
    url: "https://paratranz.cn/projects/baibako",
    icon: "Languages",
    description: "术语与词条协同工作台",
    priority: 95,
  },
  {
    id: "5",
    groupId: null,
    groupName: null,
    groupPriority: null,
    name: "临时网盘",
    url: "https://pan.example.org",
    icon: "HardDrive",
    description: "未分组外部站点",
    priority: 999,
  },
  {
    id: "4",
    groupId: "101",
    groupName: "协作工具",
    groupPriority: 80,
    name: "危险脚本链接",
    url: "javascript:alert(1)",
    icon: "Globe",
    description: "不应被渲染",
    priority: 999,
  },
];

function LocationProbe(): ReactElement {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output aria-label="地址">{location.search}</output>
      <output aria-label="来源">{JSON.stringify(location.state ?? null)}</output>
      <button type="button" onClick={() => navigate(-1)}>
        后退
      </button>
    </>
  );
}

let root: Root;
let container: HTMLDivElement;
let client: QueryClient;

beforeEach((): void => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  saveSession({ token: "test-token", userId: "1", defaultOrgId: "10" });
  tip.mockReset();
  mockUser.role = "ORG_USER";
  mockUser.permissions = [];
  mockUser.siteNavigationEnabled = true;
  vi.spyOn(siteApi, "getOrganizationSites").mockResolvedValue(SITES_FIXTURE);
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach((): void => {
  act(() => {
    root.unmount();
  });
  container.remove();
  client.clear();
  clearSession();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function mountAt(
  initialEntry:
    | string
    | { pathname: string; search?: string; state?: unknown } = "/dashboard/sites",
): Promise<void> {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route
              path="/dashboard/sites"
              element={
                <>
                  <OrganizationSitesPage />
                  <LocationProbe />
                </>
              }
            />
            <Route
              path="/dashboard/planning"
              element={<div data-testid="redirected-planning">企划列表</div>}
            />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
}

test("无置顶托盘，按分组权重降序与组内站点权重降序展示方案 E 卡片，未分组归入末尾其他", async (): Promise<void> => {
  await mountAt();
  await vi.waitFor(() => {
    expect(container.querySelector("section[aria-label='发布阵地']")).not.toBeNull();
  });

  expect(container.querySelector("section[aria-label='常驻']")).toBeNull();
  expect(container.textContent).not.toContain("危险脚本链接");

  const sections = Array.from(container.querySelectorAll("section[aria-label]"));
  expect(sections.map((section) => section.getAttribute("aria-label"))).toEqual([
    "发布阵地",
    "协作工具",
    "其他",
  ]);

  // 协作工具组内按站点权重 95 -> 60 排列
  const collabSection = container.querySelector("section[aria-label='协作工具']");
  const collabTitles = Array.from(collabSection?.querySelectorAll("h3") ?? []).map((el) =>
    el.textContent?.trim(),
  );
  expect(collabTitles).toEqual(["ParaTranz 词条台", "连载译名速查表"]);

  // 复制按钮不嵌套在 <a> 内部（保证 HTML 语义合法）
  expect(container.querySelector("a button")).toBeNull();

  const customIconImg = container.querySelector<HTMLImageElement>("img[alt='MangaDex 主页']");
  expect(customIconImg).not.toBeNull();
  expect(customIconImg?.src).toContain("site_icon/8801.webp");

  expect(container.querySelector("a[href='/dashboard/org-admin/sites']")).toBeNull();
});

test("非默认 URL 直达、分组切换、搜索与前进后退同步 URL 并保留来源 state", async (): Promise<void> => {
  await mountAt({
    pathname: "/dashboard/sites",
    search: "?group=%E5%8D%8F%E4%BD%9C%E5%B7%A5%E5%85%B7&keyword=%E8%AF%8D%E6%9D%A1",
    state: { from: "/dashboard/planning" },
  });
  await vi.waitFor(() => {
    expect(container.querySelector("section[aria-label='协作工具']")).not.toBeNull();
  });

  const collabSection = container.querySelector("section[aria-label='协作工具']");
  expect(collabSection?.textContent).toContain("ParaTranz 词条台");
  expect(collabSection?.textContent).not.toContain("连载译名速查表");

  const clearBtn = container.querySelector<HTMLButtonElement>("button[aria-label='清空搜索']");
  expect(clearBtn).not.toBeNull();
  await act(async () => {
    clearBtn?.click();
  });
  expect(container.querySelector("output[aria-label='地址']")?.textContent).toBe(
    "?group=%E5%8D%8F%E4%BD%9C%E5%B7%A5%E5%85%B7",
  );
  expect(container.querySelector("output[aria-label='来源']")?.textContent).toContain(
    "/dashboard/planning",
  );

  const backBtn = Array.from(container.querySelectorAll("button")).find(
    (b) => b.textContent === "后退",
  );
  await act(async () => {
    backBtn?.click();
  });
  expect(container.querySelector("output[aria-label='地址']")?.textContent).toContain("keyword=");
});

test("独立权限 org:sites 控制管理站点入口显隐，复制链接覆盖成功与失败提示", async (): Promise<void> => {
  mockUser.role = "ORG_USER";
  mockUser.permissions = ["org:projects"];
  await mountAt();
  expect(container.querySelector("a[href='/dashboard/org-admin/sites']")).toBeNull();

  act(() => {
    root.unmount();
  });
  root = createRoot(container);
  mockUser.permissions = ["org:sites"];
  await mountAt();
  await vi.waitFor(() => {
    expect(
      container.querySelector("button[aria-label='复制链接：ParaTranz 词条台']"),
    ).not.toBeNull();
  });
  expect(container.querySelector("a[href='/dashboard/org-admin/sites']")).not.toBeNull();

  const writeText = vi
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error("denied"));
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });

  const copyBtn = container.querySelector<HTMLButtonElement>(
    "button[aria-label='复制链接：ParaTranz 词条台']",
  );
  expect(copyBtn).not.toBeNull();

  await act(async () => {
    copyBtn?.click();
  });
  expect(writeText).toHaveBeenCalledWith("https://paratranz.cn/projects/baibako");
  expect(tip).toHaveBeenCalledWith("已复制站点链接", "success");

  await act(async () => {
    copyBtn?.click();
  });
  expect(tip).toHaveBeenCalledWith("复制链接失败", "error");
});

test("组织关闭站点导航开关时重定向至企划页", async (): Promise<void> => {
  mockUser.siteNavigationEnabled = false;
  await mountAt();
  expect(container.querySelector("[data-testid='redirected-planning']")).not.toBeNull();
});
