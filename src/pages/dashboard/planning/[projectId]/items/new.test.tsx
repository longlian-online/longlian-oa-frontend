// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ComponentProps, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { ConfirmDialogProvider } from "@/components/ConfirmDialog";
import CreateProjectItemPage from "@/pages/dashboard/planning/[projectId]/items/new";
import { clearSession, saveSession } from "@/lib/session";

import type WorkflowCanvas from "@/components/WorkflowEditor/WorkflowCanvas";
import type { ProjectWorkflowPresetVO } from "@/types/planning";

vi.mock("@/components/WorkflowEditor/WorkflowCanvas", () => ({
  default: (props: ComponentProps<typeof WorkflowCanvas>): ReactElement => (
    <ul aria-label="流程节点">
      {props.nodes.map((node) => (
        <li key={node.localId}>
          <button type="button" onClick={() => props.onSelectNode(node.localId)}>
            {node.customName}
          </button>
          <span>{props.assigneeNames?.[node.localId] || "待接取"}</span>
        </li>
      ))}
    </ul>
  ),
}));

let root: Root;
let container: HTMLDivElement;
const calls: { method: string; path: string; body: string }[] = [];
let templateOptionsOverride: unknown[] | null = null;
let workflowPresetOverride: ProjectWorkflowPresetVO | null = null;

beforeEach((): void => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  saveSession({ token: "token", userId: "1", defaultOrgId: "11" });
  calls.length = 0;
  templateOptionsOverride = null;
  workflowPresetOverride = null;
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit): Promise<Response> => {
    const path = new URL(input, "http://localhost").pathname;
    const body = typeof init?.body === "string" ? init.body : "";
    calls.push({ method: init?.method ?? "GET", path, body });
    if (path === "/app/projects/21") {
      return json({ id: "21", title: "示例企划", isCreator: true, canManage: true });
    }
    if (path === "/app/projects/21/workflow-preset") {
      return json(
        workflowPresetOverride ?? {
          defaultTaskTemplateId: null,
          defaultTaskTemplateName: null,
          templateUsable: false,
          assignees: [],
        },
      );
    }
    if (path === "/app/task-template/options") {
      return json(
        templateOptionsOverride ?? [
          {
            id: "7",
            name: "漫画汉化",
            nodes: [
              {
                baseTaskId: "1",
                baseTaskName: "翻译",
                baseTaskStatus: "ENABLED",
                sort: 1,
                parallelSort: 1,
              },
              {
                baseTaskId: "2",
                baseTaskName: "校对",
                baseTaskStatus: "ENABLED",
                sort: 2,
                parallelSort: 1,
              },
            ],
          },
        ],
      );
    }
    if (path === "/app/task/base/options") {
      return json([
        { id: "1", name: "翻译", status: "ENABLED" },
        { id: "2", name: "校对", status: "ENABLED" },
      ]);
    }
    if (path === "/app/members") {
      return json([{ userId: "8", nickname: "林夏" }]);
    }
    if (path === "/app/projects/21/items" && init?.method === "POST") return json(null);
    return json(null);
  });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach((): void => {
  act(() => root.unmount());
  container.remove();
  clearSession();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function json(data: unknown): Response {
  return new Response(JSON.stringify({ code: 0, data }), {
    headers: { "Content-Type": "application/json" },
  });
}

async function waitFor(assertion: () => void): Promise<void> {
  await vi.waitFor(async (): Promise<void> => {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    assertion();
  });
}

function button(name: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find(
    (entry) => entry.textContent?.trim() === name,
  );
  if (!found) throw new Error(`缺少按钮：${name}`);
  return found;
}

async function mount(returnTo?: string): Promise<ReturnType<typeof createMemoryRouter>> {
  const router = createMemoryRouter(
    [
      { path: "/dashboard/planning/:projectId/items/new", element: <CreateProjectItemPage /> },
      { path: "/dashboard/planning/:projectId", element: <p>企划详情</p> },
    ],
    {
      initialEntries: [
        {
          pathname: "/dashboard/planning/21/items/new",
          state: returnTo
            ? { projectItemsReturnTo: returnTo, workshopReturnTo: "/dashboard/workshop?page=4" }
            : undefined,
        },
      ],
    },
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <ConfirmDialogProvider>
          <RouterProvider router={router} />
        </ConfirmDialogProvider>
      </QueryClientProvider>,
    );
  });
  await waitFor(() => expect(button("创建").disabled).toBe(true));
  return router;
}

test("取消创建回到原企划详情并保留上层来源", async (): Promise<void> => {
  const returnTo = "/dashboard/planning/21?status=COMPLETED&page=2";
  const router = await mount(returnTo);
  await act(async () => button("取消").click());
  await waitFor(() =>
    expect(router.state.location.pathname + router.state.location.search).toBe(returnTo),
  );
  expect(router.state.location.state).toMatchObject({
    workshopReturnTo: "/dashboard/workshop?page=4",
  });
});

// 回归：页面高度和编辑区不能把内容裁掉，否则无法向下滚动（LON-12）。
test("创建页允许整页滚动，编辑区不裁切内容", async (): Promise<void> => {
  await mount();
  await act(async () => document.querySelector<HTMLElement>('[role="combobox"]')?.click());
  await waitFor(() => expect(document.body.textContent).toContain("漫画汉化"));
  await act(async () => {
    [...document.querySelectorAll<HTMLElement>('[role="option"]')]
      .find((option) => option.textContent?.includes("漫画汉化"))
      ?.click();
  });
  await waitFor(() => expect(container.textContent).toContain("翻译"));

  const pageRoot = container.querySelector("div.-mx-4");
  if (!pageRoot) throw new Error("缺少创建页根容器");
  // 根容器用最小高度随内容增长，而不是锁死视口高度。
  expect(pageRoot.className).toContain("min-h-[calc(100svh-6.25rem)]");
  expect(pageRoot.className.split(" ")).not.toContain("h-[calc(100svh-6.25rem)]");

  // 编辑区不能纵向裁切，否则画布和属性面板会被切掉。
  const editorRegion = [...pageRoot.querySelectorAll("div")].find((node) =>
    node.className.toString().includes("overflow-x-clip"),
  );
  if (!editorRegion) throw new Error("缺少编辑区容器");
  expect(editorRegion.className).not.toContain("overflow-hidden");
});

test.each([undefined, "/dashboard/planning/21?status=ALL&page=3"])(
  "选择模板后指定执行人并一次创建，返回来源 %s",
  async (returnTo): Promise<void> => {
    const router = await mount(returnTo);
    expect(container.textContent).toContain("先选择流程模板");
    await act(async () => document.querySelector<HTMLElement>('[role="combobox"]')?.click());
    await waitFor(() => expect(document.body.textContent).toContain("漫画汉化"));
    await act(async () => {
      [...document.querySelectorAll<HTMLElement>('[role="option"]')]
        .find((option) => option.textContent?.includes("漫画汉化"))
        ?.click();
    });
    await waitFor(() => expect(container.textContent).toContain("翻译"));
    const title = document.querySelector("input");
    if (!title) throw new Error("缺少项目名");
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
        title,
        "第一话",
      );
      title.dispatchEvent(new Event("input", { bubbles: true }));
      document.querySelector<HTMLButtonElement>('[aria-label="流程节点"] button')?.click();
    });
    await waitFor(() => expect(document.body.textContent).toContain("执行人"));
    const assignee = document.querySelector<HTMLInputElement>("#assignee-tpl-1-1-1-0");
    if (!assignee) throw new Error("缺少执行人");
    await act(async () => assignee.click());
    await waitFor(() => expect(document.body.textContent).toContain("林夏"));
    await act(async () => {
      [...document.querySelectorAll<HTMLElement>('[role="option"]')]
        .find((option) => option.textContent?.includes("林夏"))
        ?.click();
    });
    await waitFor(() => expect(container.textContent).toContain("林夏"));
    expect(button("创建").disabled).toBe(false);
    await act(async () => button("创建").click());
    await waitFor(() => expect(container.textContent).toContain("企划详情"));
    expect(router.state.location.pathname + router.state.location.search).toBe(
      returnTo ?? "/dashboard/planning/21",
    );
    const created = calls.find((call) => call.method === "POST");
    expect(JSON.parse(created?.body ?? "{}")).toEqual({
      title: "第一话",
      taskTemplateId: "7",
      nodes: [
        { baseTaskId: "1", sort: 1, parallelSort: 1, name: "翻译", assigneeId: "8" },
        { baseTaskId: "2", sort: 2, parallelSort: 1, name: "校对" },
      ],
    });
  },
);

test("选择模板前可预览并行阶段与停用节点，选中后展示内联流程结构预览且不调用管理端接口", async (): Promise<void> => {
  templateOptionsOverride = [
    {
      id: "8",
      name: "双人翻译流",
      nodes: [
        {
          baseTaskId: "1",
          baseTaskName: "翻译",
          baseTaskStatus: "ENABLED",
          sort: 1,
          parallelSort: 1,
        },
        {
          baseTaskId: "1",
          baseTaskName: "翻译",
          baseTaskStatus: "ENABLED",
          sort: 1,
          parallelSort: 2,
        },
        {
          baseTaskId: "9",
          baseTaskName: "旧校对",
          baseTaskStatus: "DISABLED",
          sort: 2,
          parallelSort: 1,
        },
      ],
    },
    {
      id: "9",
      name: "空模板",
      nodes: [],
    },
  ];
  await mount();

  expect(container.textContent).toContain("双人翻译流");
  expect(container.textContent).toContain("2 阶段 · 3 节点");
  expect(container.textContent).toContain("并行 2");
  expect(container.textContent).toContain("翻译 · 1/2");
  expect(container.textContent).toContain("翻译 · 2/2");
  expect(container.textContent).toContain("含停用任务");
  expect(container.textContent).toContain("该模板暂未配置流程节点");

  const card = [...container.querySelectorAll("button")].find((entry) =>
    entry.textContent?.includes("双人翻译流"),
  );
  if (!card) throw new Error("缺少模板预览卡片");
  await act(async () => card.click());

  await waitFor(() => {
    const preview = container.querySelector('[aria-label="流程结构预览"]');
    expect(preview).not.toBeNull();
    expect(preview?.textContent).toContain("2 阶段 · 3 个任务节点");
    expect(preview?.textContent).toContain("翻译 · 1/2");
    expect(preview?.textContent).toContain("翻译 · 2/2");
    expect(preview?.textContent).toContain("旧校对");
    expect(preview?.textContent).toContain("已停用");
    expect(preview?.textContent).toContain("包含已停用原子任务，仍可正常创建");
  });

  const collapseBtn = button("收起预览");
  expect(collapseBtn.getAttribute("aria-expanded")).toBe("true");
  await act(async () => collapseBtn.click());
  expect(button("展开预览").getAttribute("aria-expanded")).toBe("false");
  expect(container.querySelector('[aria-label="流程结构预览"]')?.textContent).not.toContain(
    "翻译 · 1/2",
  );
  await act(async () => button("展开预览").click());
  expect(container.querySelector('[aria-label="流程结构预览"]')?.textContent).toContain(
    "翻译 · 1/2",
  );

  expect(calls.some((call) => call.path.includes("/orgadmin"))).toBe(false);
});

test("配置默认流程与固定分工后进入创建页自动选中并仅预填第 1 槽，未改动时取消不误弹确认框", async (): Promise<void> => {
  templateOptionsOverride = [
    {
      id: "8",
      name: "双人翻译流",
      nodes: [
        {
          baseTaskId: "1",
          baseTaskName: "翻译",
          baseTaskStatus: "ENABLED",
          sort: 1,
          parallelSort: 1,
        },
        {
          baseTaskId: "1",
          baseTaskName: "翻译",
          baseTaskStatus: "ENABLED",
          sort: 1,
          parallelSort: 2,
        },
      ],
    },
  ];
  workflowPresetOverride = {
    defaultTaskTemplateId: "8",
    defaultTaskTemplateName: "双人翻译流",
    templateUsable: true,
    assignees: [
      {
        baseTaskId: "1",
        baseTaskName: "翻译",
        userId: "8",
        nickname: "林夏",
      },
    ],
  };

  const router = await mount();
  const nodeItems = [...container.querySelectorAll('[aria-label="流程节点"] li')];
  expect(nodeItems).toHaveLength(2);
  expect(nodeItems[0]?.textContent).toContain("林夏");
  expect(nodeItems[1]?.textContent).toContain("待接取");

  // 未做任何改动时点击取消，直接返回企划详情，不弹「离开创建？」确认框
  await act(async () => button("取消").click());
  await waitFor(() => expect(router.state.location.pathname).toBe("/dashboard/planning/21"));
  expect(document.body.textContent).not.toContain("离开创建？");
});

test("自动预填固定分工后支持取消指定并按清空后的节点提交", async (): Promise<void> => {
  workflowPresetOverride = {
    defaultTaskTemplateId: "7",
    defaultTaskTemplateName: "漫画汉化",
    templateUsable: true,
    assignees: [
      {
        baseTaskId: "1",
        baseTaskName: "翻译",
        userId: "8",
        nickname: "林夏",
      },
    ],
  };

  await mount();
  expect(container.querySelector('[aria-label="流程节点"]')?.textContent).toContain("林夏");

  await act(async () => {
    document.querySelector<HTMLButtonElement>('[aria-label="流程节点"] button')?.click();
  });
  await waitFor(() => expect(document.body.textContent).toContain("取消指定"));
  await act(async () => button("取消指定").click());

  const title = document.querySelector("input");
  if (!title) throw new Error("缺少项目名");
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
      title,
      "第二话",
    );
    title.dispatchEvent(new Event("input", { bubbles: true }));
  });

  await act(async () => button("创建").click());
  await waitFor(() => expect(container.textContent).toContain("企划详情"));

  const created = calls.find((call) => call.method === "POST");
  expect(JSON.parse(created?.body ?? "{}")).toEqual({
    title: "第二话",
    taskTemplateId: "7",
    nodes: [
      { baseTaskId: "1", sort: 1, parallelSort: 1, name: "翻译" },
      { baseTaskId: "2", sort: 2, parallelSort: 1, name: "校对" },
    ],
  });
});
