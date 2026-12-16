// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { ConfirmDialogProvider } from "@/components/ConfirmDialog";
import ProjectItemSection from "@/components/ProjectItem";
import { clearSession, saveSession } from "@/lib/session";

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

function deferred<T>(): Deferred<T> {
  // 项目的 ES2023 类型目标尚不提供 Promise.withResolvers。
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((complete) => {
    resolve = complete;
  });
  return { promise, resolve };
}

interface ListedItem {
  id: string;
  title: string;
  hasSubmissionRecord: boolean;
  status?: "IN_PROGRESS" | "COMPLETED";
}

let root: Root;
let container: HTMLDivElement;
let client: QueryClient;
let response: Deferred<Response>;
let exitAnimation: Deferred<void>;
let creates: number;
let listed: ListedItem[];
const calls: { method: string; path: string; body: string }[] = [];
const getAnimations = Object.getOwnPropertyDescriptor(Element.prototype, "getAnimations");

beforeEach((): void => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  saveSession({ token: "test-token", userId: "1", defaultOrgId: "11" });
  response = deferred<Response>();
  exitAnimation = deferred<void>();
  creates = 0;
  listed = [];
  calls.length = 0;
  // happy-dom 不执行 CSS 动画；在浏览器动画边界保留真正的弹窗 DOM。
  Object.defineProperty(Element.prototype, "getAnimations", {
    configurable: true,
    value: function (this: Element): { finished: Promise<void> }[] {
      return this.matches('[role="dialog"][data-closed]')
        ? [{ finished: exitAnimation.promise }]
        : [];
    },
  });
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit): Promise<Response> => {
    const path = new URL(input, "http://localhost").pathname;
    calls.push({
      method: init?.method ?? "GET",
      path,
      body: typeof init?.body === "string" ? init.body : "",
    });
    if (path === "/app/projects/21/items") {
      if (init?.method === "POST") {
        creates += 1;
        return response.promise;
      }
      const statusParam = new URL(input, "http://localhost").searchParams.get("status") ?? "";
      const filtered = listed.filter((item) => {
        const itemStatus = item.status ?? "IN_PROGRESS";
        return !statusParam || itemStatus === statusParam;
      });
      return new Response(
        JSON.stringify({
          code: 0,
          data: {
            list: filtered.map((item) => ({
              id: item.id,
              title: item.title,
              createdAt: "2026-10-01 00:00:00",
              updatedAt: "2026-10-01 00:00:00",
              progressPercent: item.status === "COMPLETED" ? 100 : 0,
              hasSubmissionRecord: item.hasSubmissionRecord,
              nodes: [],
            })),
            total: filtered.length,
          },
        }),
      );
    }
    if (path === "/app/projects/21/items/31" && init?.method === "PUT") {
      const payload = JSON.parse(typeof init.body === "string" ? init.body : "{}") as {
        title?: string;
      };
      listed = listed.map((item) =>
        item.id === "31" ? { ...item, title: payload.title ?? item.title } : item,
      );
      return new Response(JSON.stringify({ code: 0, data: null }));
    }
    if (path === "/app/projects/21/items/31" && init?.method === "DELETE") {
      listed = listed.filter((item) => item.id !== "31");
      return new Response(JSON.stringify({ code: 0, data: null }));
    }
    if (path === "/app/projects/21/items/31/deletion-requests" && init?.method === "POST") {
      return new Response(JSON.stringify({ code: 0, data: null }));
    }
    if (path === "/app/task-template/options") {
      return new Response(JSON.stringify({ code: 0, data: [{ id: "31", name: "长工作流" }] }));
    }
    throw new Error(`未预期请求：${init?.method ?? "GET"} ${path}`);
  });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach((): void => {
  act(() => root.unmount());
  container.remove();
  client.clear();
  clearSession();
  if (getAnimations) Object.defineProperty(Element.prototype, "getAnimations", getAnimations);
  else Reflect.deleteProperty(Element.prototype, "getAnimations");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function waitFor(assertion: () => void): Promise<void> {
  await vi.waitFor(async (): Promise<void> => {
    await act(async () => {
      const tick = deferred<void>();
      setTimeout(tick.resolve, 20);
      await tick.promise;
    });
    assertion();
  });
}

function button(name: string, scope: ParentNode = document): HTMLButtonElement {
  const found = Array.from(scope.querySelectorAll("button")).find(
    (candidate) => candidate.textContent?.trim() === name,
  );
  if (!found) throw new Error(`缺少按钮：${name}`);
  return found;
}

function dialog(): HTMLElement {
  const found = document.querySelector<HTMLElement>('[role="dialog"]');
  if (!found) throw new Error("缺少弹窗");
  return found;
}

function LocationProbe() {
  const location = useLocation();
  return <div>{location.pathname}</div>;
}

function labeled(name: string): HTMLButtonElement | undefined {
  return [...document.querySelectorAll("button")].find(
    (entry) => entry.getAttribute("aria-label") === name,
  );
}

async function mount(isCreator = true): Promise<void> {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ConfirmDialogProvider>
            <ProjectItemSection projectId="21" isCreator={isCreator} />
            <LocationProbe />
          </ConfirmDialogProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
  await waitFor(() =>
    expect(container.textContent).toContain(listed[0]?.title ?? "进行中没有项目"),
  );
}

test("创建项目进入创建页，而不是在列表里弹窗", async (): Promise<void> => {
  await mount();
  await act(async () => button("创建项目").click());
  expect(container.textContent).toContain("/dashboard/planning/21/items/new");
  expect(document.querySelector('[role="dialog"]')).toBeNull();
});

test("没有提交记录时负责人确认后直接删除", async (): Promise<void> => {
  listed = [{ id: "31", title: "第一话", hasSubmissionRecord: false }];
  await mount();
  await act(async () => labeled("删除项目：第一话")?.click());
  await waitFor(() =>
    expect(document.body.textContent).toContain("删除后「第一话」的流程与任务记录将不可恢复。"),
  );
  await act(async () => button("删除").click());
  await waitFor(() => {
    expect(calls).toContainEqual({ method: "DELETE", path: "/app/projects/21/items/31", body: "" });
    expect(container.textContent).toContain("进行中没有项目");
  });
});

test("已有提交记录时填写原因后提交删除申请", async (): Promise<void> => {
  listed = [{ id: "31", title: "第一话", hasSubmissionRecord: true }];
  await mount();
  await act(async () => labeled("删除项目：第一话")?.click());
  expect(document.body.textContent).toContain("由于项目存在提交记录，删除需要管理员审核");
  expect(button("提交申请", dialog()).disabled).toBe(true);
  const reason = dialog().querySelector("textarea");
  if (!reason) throw new Error("缺少删除原因");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
      reason,
      "  重复创建  ",
    );
    reason.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => button("提交申请", dialog()).click());
  await waitFor(() =>
    expect(calls).toContainEqual({
      method: "POST",
      path: "/app/projects/21/items/31/deletion-requests",
      body: JSON.stringify({ reason: "重复创建" }),
    }),
  );
  expect(calls.some((call) => call.method === "DELETE")).toBe(false);
});

test("非负责人不显示项目删除与修改标题", async (): Promise<void> => {
  listed = [
    { id: "31", title: "第一话", hasSubmissionRecord: false },
    { id: "32", title: "第二话", hasSubmissionRecord: true },
  ];
  await mount(false);
  expect(labeled("删除项目：第一话")).toBeUndefined();
  expect(labeled("删除项目：第二话")).toBeUndefined();
  expect(labeled("修改项目标题：第一话")).toBeUndefined();
  expect(labeled("修改项目标题：第二话")).toBeUndefined();
});

test("负责人可内联修改项目标题，而不是弹窗，并拦截空白输入与输入法候选回车", async (): Promise<void> => {
  listed = [{ id: "31", title: "第一话", hasSubmissionRecord: false }];
  await mount();

  await act(async () => labeled("修改项目标题：第一话")?.click());
  expect(document.querySelector('[role="dialog"]')).toBeNull();

  const input = container.querySelector<HTMLInputElement>('input[name="title"]');
  if (!input) throw new Error("缺少项目标题输入框");
  expect(input.value).toBe("第一话");

  // 空白提交给出内联校验提示，不发 PUT 请求
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "   ");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => button("保存", container).click());
  expect(container.textContent).toContain("请输入项目标题");
  expect(calls.some((call) => call.method === "PUT")).toBe(false);

  // 输入后清除错误；输入法合成中的 Enter 不应误触发提交
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
      input,
      "  第一话（精修版）  ",
    );
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(container.textContent).not.toContain("请输入项目标题");

  await act(async () => {
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true }),
    );
  });
  expect(calls.some((call) => call.method === "PUT")).toBe(false);

  // 正常确认保存，裁剪首尾空白并刷新项目列表
  await act(async () => button("保存", container).click());
  await waitFor(() => {
    expect(calls).toContainEqual({
      method: "PUT",
      path: "/app/projects/21/items/31",
      body: JSON.stringify({ title: "第一话（精修版）" }),
    });
    expect(container.textContent).toContain("第一话（精修版）");
  });
});

test("已有项目且进度 100% 时，进行中空态明确提示并可一键切换查看已完成或全部", async (): Promise<void> => {
  listed = [{ id: "41", title: "最终话", hasSubmissionRecord: true, status: "COMPLETED" }];
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ConfirmDialogProvider>
            <ProjectItemSection projectId="21" isCreator hasItems progressPercent={100} />
            <LocationProbe />
          </ConfirmDialogProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
  await waitFor(() => expect(container.textContent).toContain("进行中暂无项目"));
  expect(container.textContent).toContain("当前企划的项目已全部推进完成");
  expect(container.textContent).not.toContain("当前企划还没有创建项目");
  expect(button("查看已完成", container)).toBeDefined();
  expect(button("查看全部", container)).toBeDefined();

  await act(async () => button("查看已完成", container).click());
  await waitFor(() => expect(container.textContent).toContain("最终话"));
});

test("企划确实还没有项目时，进行中空态区分无项目并引导创建", async (): Promise<void> => {
  listed = [];
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ConfirmDialogProvider>
            <ProjectItemSection projectId="21" isCreator hasItems={false} progressPercent={0} />
            <LocationProbe />
          </ConfirmDialogProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
  await waitFor(() => expect(container.textContent).toContain("当前企划还没有创建项目"));
  expect(
    Array.from(container.querySelectorAll("button")).some(
      (candidate) => candidate.textContent?.trim() === "查看已完成",
    ),
  ).toBe(false);
});
