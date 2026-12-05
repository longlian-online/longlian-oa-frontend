// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider, useMutation } from "@tanstack/react-query";
import { act, useState, type ComponentProps, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider, useNavigate } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { ConfirmDialogProvider } from "@/components/ConfirmDialog";
import WorkflowEditor, { type WorkflowEditorNode } from "./index";
import type WorkflowCanvas from "./WorkflowCanvas";

vi.mock("./WorkflowCanvas", () => ({
  default: (props: ComponentProps<typeof WorkflowCanvas>): ReactElement => (
    <div>
      {props.nodes.map((node) => (
        <button key={node.localId} onClick={() => props.onSelectNode(node.localId)}>
          {node.localId}
        </button>
      ))}
      <button onClick={() => props.onSelectNode(null)}>取消选择</button>
    </div>
  ),
}));
vi.mock("./NodePanel", () => ({ default: () => null }));

let root: Root;
let container: HTMLDivElement;
let nodes: WorkflowEditorNode[];

beforeEach((): void => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach((): void => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function Harness(): ReactElement {
  const [value, setValue] = useState<WorkflowEditorNode[]>([
    { localId: "one", baseTaskId: "1", customName: "", sort: 1, parallelSort: 1 },
    { localId: "two", baseTaskId: "2", customName: "校对", sort: 2, parallelSort: 1 },
  ]);
  nodes = value;
  return (
    <ConfirmDialogProvider>
      <WorkflowEditor value={value} onChange={setValue} baseTasks={[]} loadingBaseTasks={false} />
    </ConfirmDialogProvider>
  );
}

async function click(name: string): Promise<void> {
  const button = [...container.querySelectorAll("button")].find(
    (item) => item.textContent === name,
  );
  if (!button) throw new Error(`缺少按钮：${name}`);
  await act(async () => button.click());
}

async function mount(): Promise<HTMLInputElement> {
  await act(async () => root.render(<Harness />));
  await click("one");
  return container.querySelector("input")!;
}

async function inputValue(
  input: HTMLInputElement,
  value: string,
  composing = false,
): Promise<void> {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
  await act(async () => {
    descriptor.set!.call(input, value);
    input.dispatchEvent(
      new InputEvent("input", {
        bubbles: true,
        data: value,
        inputType: composing ? "insertCompositionText" : "insertText",
        isComposing: composing,
      }),
    );
  });
}

test("中文组词及选字期间不会回写旧值，连续输入后只保留确认的汉字", async (): Promise<void> => {
  const input = await mount();
  const descriptor = Object.getOwnPropertyDescriptor(input, "value")!;
  const writes: string[] = [];
  Object.defineProperty(input, "value", {
    configurable: true,
    get(): string {
      return descriptor.get!.call(this) as string;
    },
    set(value: string): void {
      writes.push(value);
      descriptor.set!.call(this, value);
    },
  });

  for (const [prefix, pinyin, confirmed] of [
    ["", "fan", "翻"],
    ["翻", "yi", "翻译"],
  ]) {
    await act(async () => {
      input.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    });
    for (let length = 1; length <= pinyin.length; length++) {
      const value = prefix + pinyin.slice(0, length);
      await inputValue(input, value, true);
      expect(input.value).toBe(value);
      expect(nodes[0].customName).toBe(value);
    }
    await inputValue(input, confirmed, true);
    await act(async () => {
      input.dispatchEvent(
        new CompositionEvent("compositionend", { bubbles: true, data: confirmed }),
      );
    });
    await inputValue(input, confirmed);
  }

  expect(input.value).toBe("翻译");
  expect(nodes[0].customName).toBe("翻译");
  expect(writes).toEqual([]);
});

test("英文编辑、切换节点和退场后的重新选择保留各自名称", async (): Promise<void> => {
  const input = await mount();
  await inputValue(input, "Translate");
  await click("two");
  expect(container.querySelector("input")?.value).toBe("校对");
  await inputValue(container.querySelector("input")!, "复核");
  await click("one");
  expect(container.querySelector("input")?.value).toBe("Translate");
  await inputValue(container.querySelector("input")!, "");

  vi.useFakeTimers();
  await click("取消选择");
  expect(container.querySelector("input")).not.toBeNull();
  await act(async () => vi.advanceTimersByTime(200));
  expect(container.querySelector("input")).toBeNull();
  await click("two");
  expect(container.querySelector("input")?.value).toBe("复核");
  expect(nodes.map((node) => node.customName)).toEqual(["", "复核"]);
});

function dialogButton(label: string): HTMLButtonElement {
  const found = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
    (entry) => entry.textContent?.trim() === label,
  );
  if (!found) throw new Error(`缺少弹窗按钮：${label}`);
  return found;
}

function RoutedWorkflowHarness({
  initialNodes = [],
  useExplicitDirty = false,
}: {
  initialNodes?: WorkflowEditorNode[];
  useExplicitDirty?: boolean;
}): ReactElement {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [value, setValue] = useState<WorkflowEditorNode[]>(initialNodes);
  const [saved, setSaved] = useState(false);
  const saveMutation = useMutation({
    mutationFn: async (_payload: {
      name: string;
      nodes: WorkflowEditorNode[];
    }): Promise<void> => {},
  });
  const unrelatedMutation = useMutation({
    mutationFn: async (_notificationId: string): Promise<void> => {},
  });

  const explicitDirty = useExplicitDirty ? Boolean(name.trim() || value.length > 0) : undefined;

  return (
    <main>
      <input aria-label="流程名" value={name} onChange={(event) => setName(event.target.value)} />
      <button type="button" onClick={() => void unrelatedMutation.mutateAsync("notif-1")}>
        标记通知已读
      </button>
      <button type="button" onClick={() => void navigate("/dashboard/org-admin/workflows")}>
        离开到列表
      </button>
      <button
        type="button"
        onClick={() => {
          void saveMutation.mutateAsync({ name, nodes: value }).then(() => {
            setSaved(true);
            void navigate("/dashboard/org-admin/workflows");
          });
        }}
      >
        保存并离开
      </button>
      <WorkflowEditor
        value={value}
        onChange={setValue}
        baseTasks={[]}
        loadingBaseTasks={false}
        dirty={explicitDirty}
        bypassLeaveGuard={useExplicitDirty ? saved : undefined}
      />
    </main>
  );
}

async function mountRoutedEditor(
  props: { initialNodes?: WorkflowEditorNode[]; useExplicitDirty?: boolean } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      {
        path: "/dashboard/org-admin/create",
        element: (
          <ConfirmDialogProvider>
            <RoutedWorkflowHarness {...props} />
          </ConfirmDialogProvider>
        ),
      },
      { path: "/dashboard/org-admin/workflows", element: <p>模板列表页</p> },
    ],
    { initialEntries: ["/dashboard/org-admin/create"] },
  );
  await act(async () => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
  });
  return { router, queryClient };
}

test("UX-007：未修改工作流时允许直接离开，且不拦截 beforeunload", async (): Promise<void> => {
  const { router } = await mountRoutedEditor();
  const unloadEvent = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(unloadEvent);
  expect(unloadEvent.defaultPrevented).toBe(false);

  await click("离开到列表");
  await vi.waitFor(() => {
    expect(router.state.location.pathname).toBe("/dashboard/org-admin/workflows");
    expect(container.textContent).toContain("模板列表页");
  });
  expect(document.querySelector('[role="dialog"]')).toBeNull();
});

test("UX-007：编辑节点后离开会弹出未保存确认，继续编辑保留内容，放弃并离开可跳转", async (): Promise<void> => {
  const { router } = await mountRoutedEditor({
    initialNodes: [
      { localId: "one", baseTaskId: "1", customName: "翻译", sort: 1, parallelSort: 1 },
    ],
  });
  await click("one");
  const nodeNameInput = container.querySelectorAll("input")[1]!;
  await inputValue(nodeNameInput, "精翻");

  const unloadEvent = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(unloadEvent);
  expect(unloadEvent.defaultPrevented).toBe(true);

  await click("离开到列表");
  await vi.waitFor(() => {
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("离开当前页面？");
  });
  expect(router.state.location.pathname).toBe("/dashboard/org-admin/create");

  await act(async () => dialogButton("继续编辑").click());
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
  expect(router.state.location.pathname).toBe("/dashboard/org-admin/create");
  expect(container.querySelectorAll("input")[1]?.value).toBe("精翻");

  await click("离开到列表");
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).not.toBeNull());
  await act(async () => dialogButton("放弃并离开").click());
  await vi.waitFor(() => {
    expect(router.state.location.pathname).toBe("/dashboard/org-admin/workflows");
    expect(container.textContent).toContain("模板列表页");
  });
});

test("UX-007：仅填写同页流程名时自动拦截离开，保存成功后直接放行", async (): Promise<void> => {
  const { router } = await mountRoutedEditor();
  const titleInput = container.querySelector<HTMLInputElement>('input[aria-label="流程名"]')!;
  await inputValue(titleInput, "漫画标准流程");

  await click("离开到列表");
  await vi.waitFor(() => {
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("离开当前页面？");
  });
  await act(async () => dialogButton("继续编辑").click());
  await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());

  await click("保存并离开");
  await vi.waitFor(() => {
    expect(router.state.location.pathname).toBe("/dashboard/org-admin/workflows");
    expect(container.textContent).toContain("模板列表页");
  });
  expect(document.querySelector('[role="dialog"]')).toBeNull();
});

test.each([false, true])(
  "UX-007：编辑期间触发无关 mutation 不得绕过未保存离开拦截（useExplicitDirty=%s）",
  async (useExplicitDirty): Promise<void> => {
    const { router } = await mountRoutedEditor({ useExplicitDirty });
    const titleInput = container.querySelector<HTMLInputElement>('input[aria-label="流程名"]')!;
    await inputValue(titleInput, "未保存草稿");

    await click("标记通知已读");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    await click("离开到列表");
    await vi.waitFor(() => {
      expect(document.querySelector('[role="dialog"]')?.textContent).toContain("离开当前页面？");
    });
    expect(router.state.location.pathname).toBe("/dashboard/org-admin/create");
  },
);
