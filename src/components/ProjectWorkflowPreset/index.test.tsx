// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import ProjectWorkflowPreset from "@/components/ProjectWorkflowPreset";
import { clearSession, saveSession } from "@/lib/session";
import type { ProjectWorkflowPresetVO } from "@/types/planning";

let root: Root;
let container: HTMLDivElement;
let client: QueryClient;
let presetState: ProjectWorkflowPresetVO;
let failGet: boolean;
const calls: { method: string; path: string; body: string }[] = [];

function json(data: unknown): Response {
  return new Response(JSON.stringify({ code: 0, data }), {
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach((): void => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  saveSession({ token: "test-token", userId: "1", defaultOrgId: "11" });
  presetState = {
    defaultTaskTemplateId: null,
    defaultTaskTemplateName: null,
    templateUsable: false,
    assignees: [],
  };
  failGet = false;
  calls.length = 0;
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit): Promise<Response> => {
    const path = new URL(input, "http://localhost").pathname;
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? init.body : "";
    calls.push({ method, path, body });

    if (path === "/app/projects/21/workflow-preset" && method === "GET") {
      if (failGet) return new Response(JSON.stringify({ code: 500, msg: "预设加载失败" }));
      return json(presetState);
    }
    if (path === "/app/projects/21/workflow-preset" && method === "PUT") {
      const parsed = JSON.parse(body) as {
        defaultTaskTemplateId: string | null;
        assignees: { baseTaskId: string; userId: string }[];
      };
      presetState = {
        defaultTaskTemplateId: parsed.defaultTaskTemplateId,
        defaultTaskTemplateName:
          parsed.defaultTaskTemplateId === "7"
            ? "漫画标准五步"
            : parsed.defaultTaskTemplateId === "99"
              ? "负责人个人模板"
              : null,
        templateUsable: parsed.defaultTaskTemplateId === "7",
        assignees: parsed.assignees.map((item) => ({
          baseTaskId: item.baseTaskId,
          baseTaskName: item.baseTaskId === "1" ? "翻译" : "嵌字",
          baseTaskIcon: null,
          userId: item.userId,
          nickname: item.userId === "8" ? "小a" : "小b",
          avatarUrl: null,
        })),
      };
      return json(null);
    }
    if (path === "/app/task-template/options") {
      return json([
        {
          id: "7",
          name: "漫画标准五步",
          nodes: [
            { baseTaskId: "1", baseTaskName: "翻译", sort: 1, parallelSort: 1 },
            { baseTaskId: "2", baseTaskName: "嵌字", sort: 2, parallelSort: 1 },
          ],
        },
      ]);
    }
    if (path === "/app/task/base/options") {
      return json([
        { id: "1", name: "翻译", status: "ENABLED" },
        { id: "2", name: "嵌字", status: "ENABLED" },
        { id: "3", name: "旧润色", status: "DISABLED" },
      ]);
    }
    if (path === "/app/members") {
      return json([
        { userId: "8", nickname: "小a" },
        { userId: "9", nickname: "小b" },
      ]);
    }
    throw new Error(`未预期请求：${method} ${path}`);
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

async function mount(projectId = "21"): Promise<void> {
  await act(async (): Promise<void> => {
    root.render(
      <QueryClientProvider client={client}>
        <ProjectWorkflowPreset projectId={projectId} />
      </QueryClientProvider>,
    );
  });
}

async function waitFor(assertion: () => void): Promise<void> {
  await vi.waitFor(async (): Promise<void> => {
    await act(async (): Promise<void> => {
      await new Promise<void>((resolve) => setTimeout(resolve, 15));
    });
    assertion();
  });
}

function buttonByText(label: string, scope: ParentNode = document): HTMLButtonElement {
  const found = [...scope.querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.textContent?.trim() === label,
  );
  if (!found) throw new Error(`缺少按钮：${label}`);
  return found;
}

test("未配置时展示暂未设置，加载失败展示错误与重试", async (): Promise<void> => {
  failGet = true;
  await mount();
  await waitFor(() =>
    expect(container.querySelector("[role=alert]")?.textContent).toContain("预设加载失败"),
  );
  expect(container.textContent).not.toContain("暂未设置");

  failGet = false;
  await act(async () => buttonByText("重试", container).click());
  await waitFor(() => expect(container.textContent).toContain("暂未设置"));
});

test("设置弹窗支持选择默认流程与添加固定组员，并跳过已停用原子任务", async (): Promise<void> => {
  await mount();
  await waitFor(() => expect(container.textContent).toContain("暂未设置"));

  await act(async () => buttonByText("设置", container).click());
  await waitFor(() => expect(document.body.textContent).toContain("默认流程模板"));

  const tplTrigger = document.querySelector<HTMLElement>('[aria-label="默认流程模板"]');
  if (!tplTrigger) throw new Error("缺少默认流程模板下拉框");
  await act(async () => tplTrigger.click());
  await waitFor(() => expect(document.body.textContent).toContain("漫画标准五步"));
  await act(async () => {
    const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) =>
      item.textContent?.includes("漫画标准五步"),
    );
    option?.dispatchEvent(new MouseEvent("mousemove", { bubbles: true }));
  });
  await act(async () => {
    [...document.querySelectorAll<HTMLElement>('[role="option"]')]
      .find((item) => item.textContent?.includes("漫画标准五步"))
      ?.click();
  });

  await act(async () => buttonByText("添加分工").click());
  await waitFor(() =>
    expect(document.querySelector('[aria-label="第 1 项原子任务"]')?.textContent).toContain("翻译"),
  );

  // 打开任务下拉框，确认已停用的「旧润色」不在候选中
  await act(async () =>
    document.querySelector<HTMLElement>('[aria-label="第 1 项原子任务"]')?.click(),
  );
  await waitFor(() => expect(document.body.textContent).toContain("嵌字"));
  expect(document.body.textContent).not.toContain("旧润色");
  await act(async () => {
    [...document.querySelectorAll<HTMLElement>('[role="option"]')]
      .find((item) => item.textContent?.trim() === "翻译")
      ?.click();
  });

  const memberInput = document.querySelector<HTMLInputElement>("#preset-member-preset-row-1");
  if (!memberInput) throw new Error("缺少组员输入框");
  await act(async () => memberInput.click());
  await waitFor(() => expect(document.body.textContent).toContain("小a"));
  await act(async () => {
    [...document.querySelectorAll<HTMLElement>('[role="option"]')]
      .find((item) => item.textContent?.trim() === "小a")
      ?.click();
  });

  await act(async () => buttonByText("保存").click());
  await waitFor(() => expect(container.textContent).toContain("漫画标准五步"));
  expect(container.textContent).toContain("翻译");
  expect(container.textContent).toContain("小a");

  const putCall = calls.find((call) => call.method === "PUT");
  expect(JSON.parse(putCall?.body ?? "{}")).toEqual({
    defaultTaskTemplateId: "7",
    assignees: [{ baseTaskId: "1", userId: "8" }],
  });
});

test("代管管理员仅修改固定分工时保留负责人的个人默认模板", async (): Promise<void> => {
  presetState = {
    defaultTaskTemplateId: "99",
    defaultTaskTemplateName: "负责人个人模板",
    templateUsable: false,
    assignees: [
      {
        baseTaskId: "1",
        baseTaskName: "翻译",
        baseTaskIcon: null,
        userId: "8",
        nickname: "小a",
      },
    ],
  };

  await mount();
  await waitFor(() => expect(container.textContent).toContain("负责人个人模板"));

  await act(async () => buttonByText("设置", container).click());
  await waitFor(() =>
    expect(document.querySelector('[aria-label="默认流程模板"]')?.textContent).toContain(
      "负责人个人模板",
    ),
  );

  await act(async () => buttonByText("添加分工").click());
  const memberInput = document.querySelector<HTMLInputElement>("#preset-member-preset-row-2");
  if (!memberInput) throw new Error("缺少第二项组员输入框");
  await act(async () => memberInput.click());
  await waitFor(() => expect(document.body.textContent).toContain("小b"));
  await act(async () => {
    [...document.querySelectorAll<HTMLElement>('[role="option"]')]
      .find((item) => item.textContent?.trim() === "小b")
      ?.click();
  });

  await act(async () => buttonByText("保存").click());
  await waitFor(() => expect(container.textContent).toContain("小b"));

  const putCall = calls.find((call) => call.method === "PUT");
  expect(JSON.parse(putCall?.body ?? "{}")).toEqual({
    defaultTaskTemplateId: "99",
    assignees: [
      { baseTaskId: "1", userId: "8" },
      { baseTaskId: "2", userId: "9" },
    ],
  });
});
