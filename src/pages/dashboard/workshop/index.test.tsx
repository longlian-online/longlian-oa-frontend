// @vitest-environment happy-dom
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { createQueryClient } from "@/lib/queryClient";
import { clearSession, saveSession } from "@/lib/session";
import WorkshopPage from "./index";

let root: Root;
let container: HTMLDivElement;
let client: QueryClient;
let seenRequests: { path: string; search: string }[];

function json(data: unknown): Response {
  return new Response(JSON.stringify({ code: 0, data }), {
    headers: { "Content-Type": "application/json" },
  });
}

let failMyTasks = false;
let omitProjectName = false;
let markSubmittableRejected = false;
let emptySubmittable = false;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  localStorage.clear();
  saveSession({ token: "token", userId: "1", defaultOrgId: "11" });
  client = createQueryClient();
  seenRequests = [];
  failMyTasks = false;
  omitProjectName = false;
  markSubmittableRejected = false;
  emptySubmittable = false;
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit): Promise<Response> => {
    const url = new URL(input, "http://localhost");
    seenRequests.push({ path: url.pathname, search: url.search });
    if (url.pathname === "/app/projects/types") {
      return json([{ id: "1", name: "漫画" }]);
    }
    if (url.pathname === "/app/task/instance/mine") {
      if (failMyTasks) {
        return new Response(JSON.stringify({ code: 2, msg: "待办获取失败" }), {
          headers: { "Content-Type": "application/json" },
        });
      }
      const bucket = url.searchParams.get("bucket");
      if (bucket === "SUBMITTABLE") {
        if (emptySubmittable) {
          return json({ list: [], total: 0, pageNum: 1, pageSize: 6, hasNext: false });
        }
        return json({
          list: [
            {
              instanceId: "inst-1",
              projectId: "proj-1",
              projectName: omitProjectName ? "" : "星海漫游",
              itemId: "item-1",
              itemTitle: "第一话",
              nodeName: "翻译",
              slotIndex: 2,
              slotTotal: 3,
              serialStep: null,
              claimedAt: "2026-11-05 12:00:00",
              rejected: markSubmittableRejected,
            },
          ],
          total: 1,
          pageNum: 1,
          pageSize: 6,
          hasNext: false,
        });
      }
      return json({
        list: [
          {
            instanceId: "inst-2",
            projectId: "proj-1",
            projectName: "星海漫游",
            itemId: "item-2",
            itemTitle: "第二话",
            nodeName: "嵌字",
            slotIndex: 1,
            slotTotal: 1,
            serialStep: null,
            waitingStageName: "校对",
            waitingSlotIndex: 1,
            waitingSlotTotal: 1,
            waitingSerialStep: 2,
            claimedAt: "2026-11-06 09:00:00",
            rejected: true,
          },
        ],
        total: 1,
        pageNum: 1,
        pageSize: 6,
        hasNext: false,
      });
    }
    if (url.pathname === "/app/workshop/list") {
      const body =
        typeof init?.body === "string" ? (JSON.parse(init.body) as { keyword?: string }) : {};
      const keyword = body.keyword ?? "";
      if (keyword === "无结果") {
        return json({ list: [], total: 0, pageNum: 1, pageSize: 12, hasNext: false });
      }
      return json({
        list: [
          {
            id: "proj-1",
            title: keyword ? `命中：${keyword}` : "星海漫游",
            lastSubmitterAt: "2026-11-05T10:00:00Z",
          },
        ],
        total: 1,
        pageNum: 1,
        pageSize: 12,
        hasNext: false,
      });
    }
    return json(null);
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  client.clear();
  clearSession();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function mount(initialUrl = "/dashboard/workshop") {
  const router = createMemoryRouter(
    [
      { path: "/dashboard/workshop", element: <WorkshopPage /> },
      { path: "/dashboard/planning", element: <div>企划列表</div> },
    ],
    { initialEntries: [initialUrl] },
  );
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
  });
  await vi.waitFor(() => {
    if (initialUrl.includes("taskBucket=WAITING")) {
      expect(container.textContent).toContain("第二话");
      expect(container.textContent).toContain("嵌字");
    } else if (!emptySubmittable) {
      expect(container.textContent).toContain("第一话");
      expect(container.textContent).toContain("翻译 · 2/3");
    }
  });
  return router;
}

function setInput(input: HTMLInputElement, value: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

test("单焦点待办支持在可提交与等待中之间切换并同步 URL，等待前置文案使用浅暖色圆角色块并同步可访问名称", async () => {
  const router = await mount();
  const submitItem = container.querySelector<HTMLButtonElement>(
    'button[aria-label*="第一话 · 翻译 · 2/3"]',
  );
  expect(submitItem).not.toBeNull();
  expect(submitItem?.querySelector(".bg-status-warning-soft")).toBeNull();

  const waitingTab = [...container.querySelectorAll<HTMLButtonElement>('button[role="tab"]')].find(
    (btn) => btn.textContent?.includes("等待中"),
  );
  if (!waitingTab) throw new Error("缺少等待中标签");
  await act(async () => waitingTab.click());

  await vi.waitFor(() => {
    expect(router.state.location.search).toBe("?taskBucket=WAITING");
    expect(container.textContent).toContain("第二话");
  });

  const waitingItem = container.querySelector<HTMLButtonElement>(
    'button[aria-label="第二话 · 嵌字，等校对（第 2 步），星海漫游，看进度"]',
  );
  expect(waitingItem).not.toBeNull();
  const pill = waitingItem?.querySelector(".bg-status-warning-soft");
  expect(pill?.textContent?.trim()).toBe("等校对（第 2 步）");
  expect(pill?.className).toContain("rounded-full");

  const submitTab = [...container.querySelectorAll<HTMLButtonElement>('button[role="tab"]')].find(
    (btn) => btn.textContent?.includes("可提交"),
  );
  if (!submitTab) throw new Error("缺少可提交标签");
  await act(async () => submitTab.click());

  await vi.waitFor(() => {
    expect(router.state.location.search).toBe("");
    expect(container.textContent).toContain("第一话");
  });
});

test("可提交为空且存在等待中任务时提供快捷切换入口", async () => {
  emptySubmittable = true;
  const router = await mount();
  await vi.waitFor(() => {
    expect(container.textContent).toContain("看等待中（1）");
  });
  const switchBtn = [...container.querySelectorAll("button")].find((btn) =>
    btn.textContent?.includes("看等待中（1）"),
  );
  if (!switchBtn) throw new Error("缺少看等待中快捷按钮");
  await act(async () => switchBtn.click());

  await vi.waitFor(() => {
    expect(router.state.location.search).toBe("?taskBucket=WAITING");
    expect(container.textContent).toContain("第二话");
  });
});

test("工坊支持点击搜索与清空搜索", async () => {
  const router = await mount("/dashboard/workshop?page=2");
  const input = container.querySelector<HTMLInputElement>('input[aria-label="搜索企划"]');
  if (!input) throw new Error("缺少搜索框");

  act(() => setInput(input, " 星海 "));
  const searchBtn = [...container.querySelectorAll("button")].find(
    (btn) => btn.textContent?.trim() === "搜索",
  );
  if (!searchBtn) throw new Error("缺少搜索按钮");
  await act(async () => searchBtn.click());

  await vi.waitFor(() => {
    expect(router.state.location.search).toBe("?keyword=%E6%98%9F%E6%B5%B7");
    expect(container.textContent).toContain("命中：星海");
  });

  const clearBtn = container.querySelector<HTMLButtonElement>('button[aria-label="清空搜索"]');
  if (!clearBtn) throw new Error("缺少清空搜索按钮");
  await act(async () => clearBtn.click());

  await vi.waitFor(() => {
    expect(router.state.location.search).toBe("");
    expect(input.value).toBe("");
    expect(container.textContent).toContain("星海漫游");
  });
});

test("筛选无结果时提供重置筛选按钮并恢复列表", async () => {
  const router = await mount("/dashboard/workshop?keyword=%E6%97%A0%E7%BB%93%E6%9E%9C");
  await vi.waitFor(() => {
    expect(container.textContent).toContain("没有符合筛选的企划");
  });
  const resetBtn = [...container.querySelectorAll("button")].find(
    (btn) => btn.textContent?.trim() === "重置筛选",
  );
  if (!resetBtn) throw new Error("缺少重置筛选按钮");
  await act(async () => resetBtn.click());

  await vi.waitFor(() => {
    expect(router.state.location.search).toBe("");
    expect(container.textContent).toContain("星海漫游");
  });
});

test("待办加载失败时显示失败提示并支持重新加载恢复", async () => {
  failMyTasks = true;
  const router = createMemoryRouter([{ path: "/dashboard/workshop", element: <WorkshopPage /> }], {
    initialEntries: ["/dashboard/workshop"],
  });
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
  });
  await vi.waitFor(() => {
    expect(container.textContent).toContain("待办加载失败");
  });

  failMyTasks = false;
  const retryBtns = [...container.querySelectorAll("button")].filter(
    (btn) => btn.textContent?.trim() === "重新加载",
  );
  expect(retryBtns.length).toBeGreaterThan(0);
  await act(async () => {
    retryBtns.forEach((btn) => btn.click());
  });
  await vi.waitFor(() => {
    expect(container.textContent).toContain("第一话");
    expect(container.textContent).toContain("翻译 · 2/3");
  });
});

test("待办缺少企划名时不渲染多余分隔符且可访问名称不含空段", async () => {
  omitProjectName = true;
  await mount();
  const submitItem = container.querySelector<HTMLButtonElement>(
    'button[aria-label="第一话 · 翻译 · 2/3，去提交"]',
  );
  expect(submitItem).not.toBeNull();
  expect(submitItem?.textContent).toContain("11-05");
  expect(submitItem?.textContent).not.toContain("· 11-05");
});

test("可提交处被打回的任务展示已打回标识并同步可访问名称，等待中不展示", async () => {
  markSubmittableRejected = true;
  await mount();

  const submitItem = container.querySelector<HTMLButtonElement>(
    'button[aria-label="第一话 · 翻译 · 2/3，已打回，星海漫游，去提交"]',
  );
  expect(submitItem).not.toBeNull();
  const badge = submitItem?.querySelector(".bg-status-danger-soft");
  expect(badge?.textContent?.trim()).toBe("已打回");
  expect(badge?.className).toContain("rounded-full");
  expect(badge?.className).toContain("text-status-danger");

  const waitingTab = [...container.querySelectorAll<HTMLButtonElement>('button[role="tab"]')].find(
    (btn) => btn.textContent?.includes("等待中"),
  );
  if (!waitingTab) throw new Error("缺少等待中标签");
  await act(async () => waitingTab.click());

  await vi.waitFor(() => {
    const waitingItem = container.querySelector<HTMLButtonElement>(
      'button[aria-label="第二话 · 嵌字，等校对（第 2 步），星海漫游，看进度"]',
    );
    expect(waitingItem).not.toBeNull();
    expect(waitingItem?.querySelector(".bg-status-danger-soft")).toBeNull();
  });
});

test("支持切换单栏与双栏视图并按用户持久化本地偏好，双栏同屏展示可提交与等待中", async () => {
  const router = await mount();
  expect(container.querySelector('[role="tablist"][aria-label="待办状态切换"]')).not.toBeNull();
  expect(container.textContent).not.toContain("第二话");

  const splitRadio = [
    ...container.querySelectorAll<HTMLButtonElement>('button[role="radio"]'),
  ].find((btn) => btn.textContent?.trim() === "双栏");
  if (!splitRadio) throw new Error("缺少双栏切换按钮");
  expect(splitRadio.getAttribute("aria-checked")).toBe("false");

  await act(async () => splitRadio.click());

  await vi.waitFor(() => {
    expect(splitRadio.getAttribute("aria-checked")).toBe("true");
    expect(container.querySelector('[role="tablist"][aria-label="待办状态切换"]')).toBeNull();
    expect(container.querySelector('section[aria-label="可提交"]')?.textContent).toContain(
      "第一话",
    );
    expect(container.querySelector('section[aria-label="等待中"]')?.textContent).toContain(
      "第二话",
    );
  });
  expect(router.state.location.search).toBe("");
  expect(localStorage.getItem("workshop-todo-layout:1")).toBe("split");

  // 重新挂载后自动恢复双栏偏好
  act(() => root.unmount());
  root = createRoot(container);
  await mount();
  expect(container.querySelector('section[aria-label="可提交"]')?.textContent).toContain("第一话");
  expect(container.querySelector('section[aria-label="等待中"]')?.textContent).toContain("第二话");

  // 切换到其他用户时隔离偏好，默认回到单栏
  await act(async () => {
    saveSession({ token: "token-2", userId: "2", defaultOrgId: "11" });
  });
  await vi.waitFor(() => {
    expect(container.querySelector('[role="tablist"][aria-label="待办状态切换"]')).not.toBeNull();
    expect(container.querySelector('section[aria-label="等待中"]')).toBeNull();
  });
});

test("双栏视图下保持已打回标识、缺省企划名分隔处理及等待前置文案一致", async () => {
  markSubmittableRejected = true;
  omitProjectName = true;
  localStorage.setItem("workshop-todo-layout:1", "split");

  await mount();
  await vi.waitFor(() => {
    expect(container.querySelector('section[aria-label="等待中"]')?.textContent).toContain(
      "第二话",
    );
  });

  const submitItem = container.querySelector<HTMLButtonElement>(
    'section[aria-label="可提交"] button[aria-label="第一话 · 翻译 · 2/3，已打回，去提交"]',
  );
  expect(submitItem).not.toBeNull();
  expect(submitItem?.querySelector(".bg-status-danger-soft")?.textContent?.trim()).toBe("已打回");
  expect(submitItem?.textContent).toContain("11-05");
  expect(submitItem?.textContent).not.toContain("· 11-05");

  const waitingItem = container.querySelector<HTMLButtonElement>(
    'section[aria-label="等待中"] button[aria-label="第二话 · 嵌字，等校对（第 2 步），星海漫游，看进度"]',
  );
  expect(waitingItem).not.toBeNull();
  expect(waitingItem?.querySelector(".bg-status-danger-soft")).toBeNull();
  expect(waitingItem?.querySelector(".bg-status-warning-soft")?.textContent?.trim()).toBe(
    "等校对（第 2 步）",
  );
});
