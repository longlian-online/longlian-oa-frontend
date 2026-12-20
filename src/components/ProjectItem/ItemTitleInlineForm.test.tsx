// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import ItemTitleInlineForm from "@/components/ProjectItem/ItemTitleInlineForm";
import { scopedKey } from "@/lib/queryKeys";
import { clearSession, saveSession } from "@/lib/session";

let root: Root;
let container: HTMLDivElement;
let client: QueryClient;
const calls: { method: string; path: string; body: string }[] = [];

beforeEach((): void => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  saveSession({ token: "test-token", userId: "1", defaultOrgId: "11" });
  calls.length = 0;
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit): Promise<Response> => {
    const path = new URL(input, "http://localhost").pathname;
    calls.push({
      method: init?.method ?? "GET",
      path,
      body: typeof init?.body === "string" ? init.body : "",
    });
    if (path === "/app/projects/21/items/31" && init?.method === "PUT") {
      return new Response(JSON.stringify({ code: 0, data: null }));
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
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("标题未发生实质改变时直接收起且不发送网络请求，Esc 触发取消", async (): Promise<void> => {
  const onCancel = vi.fn();
  const onSaved = vi.fn();
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <ItemTitleInlineForm
          projectId="21"
          itemId="31"
          initialTitle="第12话"
          size="heading"
          onCancel={onCancel}
          onSaved={onSaved}
        />
      </QueryClientProvider>,
    );
  });

  const input = container.querySelector<HTMLInputElement>('input[name="title"]');
  if (!input) throw new Error("缺少输入框");

  await act(async () => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  expect(onCancel).toHaveBeenCalledTimes(1);

  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
      input,
      "  第12话  ",
    );
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const submitBtn = Array.from(container.querySelectorAll("button")).find(
    (btn) => btn.textContent?.trim() === "保存",
  );
  await act(async () => submitBtn?.click());
  expect(onSaved).toHaveBeenCalledWith("第12话");
  expect(calls).toHaveLength(0);
});

test("保存新标题后主动失效任务流、项目列表与删除申请缓存", async (): Promise<void> => {
  client.setQueryData(scopedKey(["flow", "31"], "org"), { itemTitle: "第12话" });
  client.setQueryData(scopedKey(["deletionRequests", "pending"], "org"), { list: [] });

  const onSaved = vi.fn();
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <ItemTitleInlineForm
          projectId="21"
          itemId="31"
          initialTitle="第12话"
          size="heading"
          onCancel={() => undefined}
          onSaved={onSaved}
        />
      </QueryClientProvider>,
    );
  });

  const input = container.querySelector<HTMLInputElement>('input[name="title"]');
  if (!input) throw new Error("缺少输入框");

  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
      input,
      "第12话（终校）",
    );
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

  // Safari keyCode 229 输入法确认回车保护
  await act(async () => {
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", keyCode: 229, bubbles: true }),
    );
  });
  expect(calls).toHaveLength(0);

  // 非输入法回车正常提交
  await act(async () => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });

  await vi.waitFor(() => {
    expect(calls).toContainEqual({
      method: "PUT",
      path: "/app/projects/21/items/31",
      body: JSON.stringify({ title: "第12话（终校）" }),
    });
    expect(onSaved).toHaveBeenCalledWith("第12话（终校）");
  });

  expect(client.getQueryState(scopedKey(["flow", "31"], "org"))?.isInvalidated).toBe(true);
  expect(
    client.getQueryState(scopedKey(["deletionRequests", "pending"], "org"))?.isInvalidated,
  ).toBe(true);
});
