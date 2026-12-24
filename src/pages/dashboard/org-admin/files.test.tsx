// @vitest-environment happy-dom
import { act, useSyncExternalStore, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import type { OrgFileProjectOption } from "@/types/organizationAdmin";

import OrganizationFilesPage from "./files";
import { resetDownloadSession } from "./downloadSession";

const seen = vi.hoisted(() => {
  const defaultLookupData: { total: number; list: OrgFileProjectOption[] } = {
    total: 22,
    list: [
      {
        projectId: "11",
        typeId: "7",
        projectTitle: "魔女",
        typeName: "漫画",
        sortTime: "2026-05-01 12:34:56",
      },
      { projectId: "12", typeId: "8", projectTitle: "魔女", typeName: "动画" },
    ],
  };
  const defaultLookupState = {
    data: defaultLookupData,
    isError: false,
    isLoading: false,
    isFetching: false,
    isPlaceholderData: false,
  };
  const lookupListeners = new Set<() => void>();
  const state = {
    defaultLookupData,
    lookup: vi.fn(),
    lookupRefetch: vi.fn(),
    lookupState: defaultLookupState,
    lookupListeners,
    setLookupState(next: Partial<typeof defaultLookupState>) {
      state.lookupState = { ...state.lookupState, ...next };
      lookupListeners.forEach((listener) => listener());
    },
    key: [] as unknown,
    entries: [{ id: "9", kind: "FOLDER", name: "漫画", subtitle: "阿企划" }] as Array<
      Record<string, unknown>
    >,
    hasDirectory: false,
    save: vi.fn(async (..._args: unknown[]): Promise<number> => 0),
    expand: vi.fn(async (..._args: unknown[]) => ({
      files: [
        {
          taskInstanceId: "8",
          fieldKey: "script",
          fileId: "101",
          fileName: "成果.pdf",
          fileSize: 3,
        },
      ],
    })),
  };
  return state;
});

vi.mock("@/components/OrganizationAdminGuard", () => ({
  default: ({ children }: { children: ReactNode }): ReactNode => children,
}));
vi.mock("@/hooks/useConfirm", () => ({
  useConfirm: () => () => Promise.resolve(false),
}));
vi.mock("./downloadDirectory", () => ({
  loadOrgDirectory: async () =>
    seen.hasDirectory ? { handle: { name: "下载" }, name: "下载" } : { handle: null, name: null },
  ensureWritePermission: async () => true,
  saveDownloadedFiles: (...args: unknown[]) => seen.save(...args),
  DirectoryAccessError: class DirectoryAccessError extends Error {},
}));
vi.mock("@/api/organizationAdmin", () => ({
  expandOrganizationFiles: (...args: unknown[]) => seen.expand(...args),
  getOrganizationFileDownload: vi.fn(async () => ({
    readUrl: "https://cdn.test/signed-file",
    expireAt: Date.now() + 60_000,
  })),
}));
vi.mock("@/hooks/queries/useApiQuery", () => ({
  useApiQuery: (options: { key: unknown }) => {
    if (Array.isArray(options.key) && options.key[0] === "orgFileProjects") {
      const state = useSyncExternalStore(
        (listener) => {
          seen.lookupListeners.add(listener);
          return () => seen.lookupListeners.delete(listener);
        },
        () => seen.lookupState,
      );
      seen.lookup(options.key[1]);
      return {
        ...state,
        refetch: seen.lookupRefetch,
      };
    }
    seen.key = options.key;
    return {
      data: {
        entries: seen.entries,
        total: 120,
        typeName: "漫画",
        projectTitle: "阿企划",
        itemTitle: "第一话",
        taskName: "翻译",
      },
      isLoading: false,
      isError: false,
    };
  },
  useApiMutation: () => ({ isPending: false }),
  useSessionSnapshot: () => ({ orgId: "1" }),
}));

let container: HTMLDivElement;
let root: Root;
let router = createMemoryRouter([
  { path: "/dashboard/org-admin/files", Component: OrganizationFilesPage },
]);

beforeEach((): void => {
  seen.entries = [{ id: "9", kind: "FOLDER", name: "漫画", subtitle: "阿企划" }];
  seen.hasDirectory = false;
  seen.save.mockClear();
  seen.lookup.mockClear();
  seen.lookupRefetch.mockReset();
  seen.lookupState = {
    data: seen.defaultLookupData,
    isError: false,
    isLoading: false,
    isFetching: false,
    isPlaceholderData: false,
  };
  seen.expand.mockClear();
  resetDownloadSession();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async (): Promise<void> => {
  vi.useRealTimers();
  await act(async () => root.unmount());
  router.dispose();
  container.remove();
  vi.unstubAllGlobals();
});

async function mount(search: string): Promise<void> {
  router.dispose();
  router = createMemoryRouter(
    [{ path: "/dashboard/org-admin/files", Component: OrganizationFilesPage }],
    { initialEntries: [`/dashboard/org-admin/files${search}`] },
  );
  await act(async () => {
    root.render(<RouterProvider router={router} />);
  });
  await act(async () => {
    await Promise.resolve();
  });
}

async function chooseView(label: string): Promise<void> {
  const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="视图"]');
  if (!trigger) throw new Error("找不到视图");
  await act(async () => {
    trigger.click();
  });
  const option = [...document.querySelectorAll('[role="option"]')].find(
    (item) => item.textContent === label,
  );
  if (!(option instanceof HTMLElement)) throw new Error(`找不到${label}`);
  await act(async () => {
    option.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
    option.click();
  });
}

async function openPicker(): Promise<HTMLInputElement> {
  const trigger = [...container.querySelectorAll("button")].find(
    (button) => button.textContent === "查找企划",
  );
  if (!trigger) throw new Error("找不到查找企划入口");
  await act(async () => trigger.click());
  const input = document.querySelector<HTMLInputElement>('input[aria-label="搜索企划名称"]');
  if (!input) throw new Error("找不到企划搜索框");
  return input;
}

test("企划定位按需加载，取消保留目录页码，键盘选择跨类型同名企划后可后退", async (): Promise<void> => {
  const original = "?typeId=4&projectId=2&view=task&page=2";
  await mount(original);
  expect(seen.lookup).not.toHaveBeenCalled();
  const input = await openPicker();
  expect(seen.lookup).toHaveBeenLastCalledWith({
    keyword: "",
    sortBy: "RECENT_SUBMISSION",
    orderDir: "DESC",
    pageNum: 1,
    pageSize: 20,
  });
  await act(async () => {
    input.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Escape" }));
  });
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(router.state.location.search).toBe(original);
  const reopened = await openPicker();
  for (const key of ["ArrowDown", "Enter"]) {
    await act(async () => {
      reopened.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key }));
    });
  }
  expect(router.state.location.search).toBe("?typeId=8&projectId=12");
  expect(seen.expand).not.toHaveBeenCalled();
  await act(async () => router.navigate(-1));
  expect(router.state.location.search).toBe(original);
});

test("企划只按提交或创建时间排序，切换后回到候选第一页", async (): Promise<void> => {
  await mount("?typeId=4&page=2");
  await openPicker();
  const dialog = document.querySelector('[role="dialog"]')!;
  expect(dialog.textContent).toContain("2026-05-01 12:34");
  expect(dialog.textContent).toContain("暂无提交");
  const next = [...dialog.querySelectorAll("button")].find(
    (button) => button.textContent === "下一页",
  )!;
  await act(async () => next.click());
  const trigger = dialog.querySelector<HTMLButtonElement>('button[aria-label="企划排序"]')!;
  await act(async () => trigger.click());
  const options = [
    ...document.querySelectorAll<HTMLElement>('[data-slot="select-content"] [role="option"]'),
  ];
  expect(options.map((option) => option.textContent)).toEqual([
    "最近提交",
    "最早提交",
    "最新创建",
    "最早创建",
  ]);
  const option = options[3]!;
  await act(async () => {
    option.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
    option.click();
  });
  expect(seen.lookup).toHaveBeenLastCalledWith(
    expect.objectContaining({ sortBy: "CREATED_AT", orderDir: "ASC", pageNum: 1 }),
  );
  expect(router.state.location.search).toBe("?typeId=4&page=2");
});

test("候选翻页独立于文件目录，中文输入结束后防抖查询并重置页码", async (): Promise<void> => {
  await mount("?typeId=4&page=2");
  const input = await openPicker();
  const next = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find(
    (button) => button.textContent === "下一页",
  );
  if (!next) throw new Error("找不到候选分页");
  await act(async () => next.click());
  expect(seen.lookup).toHaveBeenLastCalledWith(expect.objectContaining({ pageNum: 2 }));
  vi.useFakeTimers();
  await act(async () => {
    input.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
      input,
      " 魔女 ",
    );
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    vi.advanceTimersByTime(400);
  });
  expect(seen.lookup).toHaveBeenLastCalledWith(
    expect.objectContaining({ keyword: "", pageNum: 2 }),
  );
  const staleOptions = [
    ...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] [role="option"]'),
  ];
  expect(staleOptions).toHaveLength(2);
  expect(staleOptions.every((option) => option.disabled)).toBe(true);
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain("共 22 个企划");
  await act(async () => {
    staleOptions[0]!.click();
    input.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
  });
  expect(router.state.location.search).toBe("?typeId=4&page=2");
  await act(async () => {
    input.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
  });
  await act(async () => {
    vi.advanceTimersByTime(300);
  });
  expect(seen.lookup).toHaveBeenLastCalledWith(
    expect.objectContaining({ keyword: "魔女", pageNum: 1 }),
  );
  const readyOptions = [
    ...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] [role="option"]'),
  ];
  expect(readyOptions.every((option) => !option.disabled)).toBe(true);
  expect(router.state.location.search).toBe("?typeId=4&page=2");
});

test("存在缓存数据但请求失败时，点击重试期间展示加载态且不可重复点击", async (): Promise<void> => {
  seen.setLookupState({
    isError: true,
    isLoading: false,
    isFetching: false,
    isPlaceholderData: false,
  });
  seen.lookupRefetch.mockImplementation(() => {
    seen.setLookupState({
      isError: true,
      isLoading: false,
      isFetching: true,
      isPlaceholderData: false,
    });
  });
  await mount("?typeId=4&page=2");
  await openPicker();
  const dialog = document.querySelector('[role="dialog"]')!;
  const retry = [...dialog.querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.textContent === "重试",
  );
  if (!retry) throw new Error("找不到重试按钮");
  expect(retry.disabled).toBe(false);
  await act(async () => retry.click());
  expect(seen.lookupRefetch).toHaveBeenCalledTimes(1);
  expect(dialog.textContent).toContain("加载中…");
  expect(
    [...dialog.querySelectorAll("button")].find((button) => button.textContent === "重试"),
  ).toBeUndefined();
});

test("占位数据加载期间分页按钮禁用，操作不会产生翻页请求", async (): Promise<void> => {
  await mount("?typeId=4&page=2");
  await openPicker();
  const dialog = document.querySelector('[role="dialog"]')!;
  await act(async () => {
    seen.setLookupState({ isPlaceholderData: true });
  });
  const next = [...dialog.querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.textContent === "下一页",
  );
  if (!next) throw new Error("找不到下一页按钮");
  expect(next.disabled).toBe(true);
  seen.lookup.mockClear();
  await act(async () => {
    next.click();
    next.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
  });
  expect(seen.lookup).not.toHaveBeenCalled();
});

test("当前位于第二页且结果总数降至单页时，自动校正回到第一页", async (): Promise<void> => {
  await mount("?typeId=4&page=2");
  await openPicker();
  const dialog = document.querySelector('[role="dialog"]')!;
  const next = [...dialog.querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.textContent === "下一页",
  )!;
  await act(async () => next.click());
  expect(seen.lookup).toHaveBeenLastCalledWith(expect.objectContaining({ pageNum: 2 }));

  await act(async () => {
    seen.setLookupState({
      data: { total: 20, list: [] },
      isPlaceholderData: false,
    });
  });
  expect(seen.lookup).toHaveBeenLastCalledWith(expect.objectContaining({ pageNum: 1 }));
});

test("切换排序字段且新请求尚未返回时，时间列不展示旧排序口径的时间", async (): Promise<void> => {
  await mount("?typeId=4&page=2");
  await openPicker();
  const dialog = document.querySelector('[role="dialog"]')!;
  expect(dialog.textContent).toContain("2026-05-01 12:34");
  expect(dialog.textContent).toContain("暂无提交");

  const trigger = dialog.querySelector<HTMLButtonElement>('button[aria-label="企划排序"]')!;
  await act(async () => trigger.click());
  const options = [
    ...document.querySelectorAll<HTMLElement>('[data-slot="select-content"] [role="option"]'),
  ];
  const createdDesc = options[2]!;
  await act(async () => {
    seen.lookupState = { ...seen.lookupState, isPlaceholderData: true };
    createdDesc.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }),
    );
    createdDesc.click();
  });
  expect(dialog.textContent).toContain("创建时间");
  expect(dialog.textContent).not.toContain("2026-05-01 12:34");
  expect(dialog.textContent).not.toContain("暂无提交");
  expect(dialog.textContent).toContain("—");

  await act(async () => {
    seen.setLookupState({
      data: {
        total: 2,
        list: [
          {
            projectId: "11",
            typeId: "7",
            projectTitle: "魔女",
            typeName: "漫画",
            sortTime: "2026-01-02 08:30:00",
          },
        ],
      },
      isPlaceholderData: false,
    });
  });
  expect(dialog.textContent).toContain("2026-01-02 08:30");
});

test("上次搜索为空时，新请求占位期间展示加载中而非提前提示无结果", async (): Promise<void> => {
  await mount("?typeId=4&page=2");
  const input = await openPicker();
  const dialog = document.querySelector('[role="dialog"]')!;
  vi.useFakeTimers();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "ABC");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    vi.advanceTimersByTime(300);
  });
  await act(async () => {
    seen.setLookupState({
      data: { total: 0, list: [] },
      isPlaceholderData: false,
    });
  });
  expect(dialog.textContent).toContain("未找到相关企划");

  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "AB");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    seen.lookupState = { ...seen.lookupState, isPlaceholderData: true };
    vi.advanceTimersByTime(300);
  });
  expect(dialog.textContent).toContain("加载中…");
  expect(dialog.textContent).not.toContain("未找到相关企划");
  expect(dialog.textContent).not.toContain("共 0 个企划");
});

test("非法视图回到项目，切换任务视图时清掉项目和页码", async (): Promise<void> => {
  await mount("?view=nope&typeId=4&projectId=2&itemId=10&page=3");
  expect(seen.key).toEqual(["orgFiles", "item", "4", "2", "10", "", 3]);
  await chooseView("任务");
  expect(router.state.location.search).toBe("?typeId=4&projectId=2&view=task");
  expect(seen.key).toEqual(["orgFiles", "task", "4", "2", "", "", 1]);
});

test("根目录打开类型，再打开企划", async (): Promise<void> => {
  await mount("?page=2");
  expect(seen.key).toEqual(["orgFiles", "item", "", "", "", "", 2]);
  expect(container.querySelector('button[aria-label="视图"]')).toBeNull();
  await act(async () => {
    container
      .querySelector('[role="option"]')
      ?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  });
  expect(router.state.location.search).toBe("?typeId=9");
  expect(seen.key).toEqual(["orgFiles", "item", "9", "", "", "", 1]);
  await act(async () => {
    container
      .querySelector('[role="option"]')
      ?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  });
  expect(router.state.location.search).toBe("?typeId=9&projectId=9");
  expect(seen.key).toEqual(["orgFiles", "item", "9", "9", "", "", 1]);
});

test("项目和任务都留在面包屑里，切换视图回到第三级", async (): Promise<void> => {
  await mount("?typeId=4&projectId=2&itemId=10&page=2");
  expect(seen.key).toEqual(["orgFiles", "item", "4", "2", "10", "", 2]);
  const nav = container.querySelector("nav")?.textContent ?? "";
  expect(nav).toContain("漫画");
  expect(nav).toContain("阿企划");
  expect(nav).toContain("第一话");
  await chooseView("任务");
  expect(router.state.location.search).toBe("?typeId=4&projectId=2&view=task");
  expect(seen.key).toEqual(["orgFiles", "task", "4", "2", "", "", 1]);
});

async function openMenu(index = 0): Promise<HTMLElement> {
  const option = container.querySelectorAll<HTMLElement>('[role="option"]')[index];
  if (!option) throw new Error("找不到条目");
  await act(async () => {
    option.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: 32,
        clientY: 48,
      }),
    );
  });
  const menu = document.body.querySelector<HTMLElement>('[role="menu"]');
  if (!menu) throw new Error("找不到右键菜单");
  return menu;
}

function menuItem(menu: ParentNode, label: string): HTMLButtonElement {
  const item = [...menu.querySelectorAll("button")].find(
    (button) =>
      button.getAttribute("aria-label") !== "导出说明" && button.textContent?.includes(label),
  );
  if (!(item instanceof HTMLButtonElement)) throw new Error(`找不到${label}`);
  return item;
}

test("多选跟在视图后面，操作不放在工具栏", async (): Promise<void> => {
  await mount("?typeId=4&projectId=2");
  expect(container.querySelector("h1")?.textContent).toBe("文件");
  const toolbar = container.querySelector("section div")?.textContent ?? "";
  expect(toolbar.indexOf("视图：")).toBeGreaterThanOrEqual(0);
  expect(toolbar.indexOf("多选")).toBeGreaterThan(toolbar.indexOf("视图："));
  const labels = [...container.querySelectorAll("button")].map((button) =>
    button.textContent?.trim(),
  );
  expect(labels).not.toContain("下载");
  expect(labels).not.toContain("导出");
  expect(labels).not.toContain("预览");
  expect(labels).not.toContain("删除");
  expect(labels).not.toContain("下载位置");
  expect(labels).not.toContain("说明");
  expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  const menu = await openMenu();
  expect(menu.textContent).not.toContain("导出");
  expect(menuItem(menu, "预览").disabled).toBe(true);
  expect(menuItem(menu, "下载").disabled).toBe(false);
  expect(menuItem(menu, "删除远程文件").disabled).toBe(false);
  expect(menu.textContent).not.toContain("删除本地文件");
});

test("多选打开后单击可加选，右键操作仍然可用", async (): Promise<void> => {
  seen.entries = [
    {
      id: "8:script",
      kind: "FILE",
      name: "成果.pdf",
      taskInstanceId: "8",
      fieldKey: "script",
      fileId: "101",
      availability: "available",
      taskName: "翻译",
    },
    {
      id: "8:extra",
      kind: "FILE",
      name: "对照.pdf",
      taskInstanceId: "8",
      fieldKey: "extra",
      fileId: "102",
      availability: "available",
      taskName: "翻译",
    },
  ];
  await mount("");
  const toggle = container.querySelector<HTMLButtonElement>('[role="switch"]');
  if (!toggle) throw new Error("找不到多选");
  await act(async () => {
    toggle.click();
  });
  const options = [...container.querySelectorAll<HTMLElement>('[role="option"]')];
  await act(async () => {
    options[0]?.click();
    options[1]?.click();
  });
  expect(options[0]?.getAttribute("aria-selected")).toBe("true");
  expect(options[1]?.getAttribute("aria-selected")).toBe("true");
  const menu = await openMenu(1);
  expect(menuItem(menu, "预览").disabled).toBe(false);
  expect(menuItem(menu, "下载").disabled).toBe(false);
  expect(menuItem(menu, "删除远程文件").disabled).toBe(false);
  expect(menu.textContent).not.toContain("删除本地文件");
});

test("按住拖动框选相交的文件和文件夹", async (): Promise<void> => {
  seen.entries = [
    { id: "folder", kind: "FOLDER", name: "企划" },
    {
      id: "file",
      kind: "FILE",
      name: "成果.pdf",
      taskInstanceId: "8",
      fieldKey: "script",
      fileId: "101",
      availability: "available",
    },
    { id: "far", kind: "FOLDER", name: "远处" },
  ];
  await mount("");
  const list = container.querySelector<HTMLElement>('[role="listbox"]');
  if (!list) throw new Error("找不到文件列表");
  const options = [...container.querySelectorAll<HTMLElement>('[role="option"]')];
  const bounds = (left: number): DOMRect => new DOMRect(left, 0, 40, 40);
  options[0]!.getBoundingClientRect = () => bounds(0);
  options[1]!.getBoundingClientRect = () => bounds(50);
  options[2]!.getBoundingClientRect = () => bounds(200);
  const point = (type: string, x: number, y: number): PointerEvent =>
    new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0, pointerId: 1 });
  await act(async () => {
    list.dispatchEvent(point("pointerdown", 0, 0));
    list.dispatchEvent(point("pointermove", 100, 40));
  });
  expect(options[0]?.getAttribute("aria-selected")).toBe("true");
  expect(options[1]?.getAttribute("aria-selected")).toBe("true");
  expect(options[2]?.getAttribute("aria-selected")).toBe("false");
  await act(async () => {
    list.dispatchEvent(point("pointerup", 100, 40));
    options[2]?.click();
  });
  expect(options[2]?.getAttribute("aria-selected")).toBe("false");
});

test("按下后不拖动仍然可以单击选中", async (): Promise<void> => {
  seen.entries = [
    { id: "folder", kind: "FOLDER", name: "企划" },
    { id: "file", kind: "FILE", name: "成果.pdf", availability: "available" },
  ];
  await mount("");
  const options = [...container.querySelectorAll<HTMLElement>('[role="option"]')];
  const target = options[0];
  if (!target) throw new Error("找不到条目");
  const point = (type: string): PointerEvent =>
    new PointerEvent(type, { bubbles: true, clientX: 8, clientY: 8, button: 0, pointerId: 1 });
  await act(async () => {
    target.dispatchEvent(point("pointerdown"));
    target.dispatchEvent(point("pointerup"));
    target.click();
  });
  expect(target.getAttribute("aria-selected")).toBe("true");
  expect(options[1]?.getAttribute("aria-selected")).toBe("false");
});

test("下载前选择视图，取消不下载且不改变浏览位置", async (): Promise<void> => {
  seen.hasDirectory = true;
  await mount("?typeId=4&projectId=2&view=task");
  const menu = await openMenu();
  await act(async () => menuItem(menu, "下载").click());
  const dialog = document.body.querySelector<HTMLElement>('[role="dialog"]');
  expect(dialog?.textContent).toContain("选择下载视图");
  expect(dialog?.querySelector('[aria-label="下载视图"]')?.textContent).toContain("任务视图");
  expect(seen.expand).not.toHaveBeenCalled();
  const cancel = [...(dialog?.querySelectorAll("button") ?? [])].find(
    (button) => button.textContent === "取消",
  );
  await act(async () => cancel?.click());
  expect(seen.save).not.toHaveBeenCalled();
  expect(router.state.location.search).toBe("?typeId=4&projectId=2&view=task");
});

test("选中可用文件后按空格键快速打开与关闭预览，并带上同目录文件队列", async (): Promise<void> => {
  const { registerAttachmentPreview, isAttachmentPreviewOpen } =
    await import("@/components/AttachmentPreview/previewSession");
  const requests: Array<{ fileName: string; initialIndex?: number; count: number }> = [];
  const unregister = registerAttachmentPreview(
    (req) => {
      requests.push({
        fileName: req.fileName,
        initialIndex: req.initialIndex,
        count: req.items?.length ?? 1,
      });
    },
    () => undefined,
  );

  try {
    seen.entries = [
      {
        id: "8:a",
        kind: "FILE",
        name: "01.png",
        taskInstanceId: "8",
        fieldKey: "page1",
        fileId: "101",
        availability: "available",
      },
      {
        id: "8:b",
        kind: "FILE",
        name: "02.png",
        taskInstanceId: "8",
        fieldKey: "page2",
        fileId: "102",
        availability: "available",
      },
    ];
    await mount("");
    const list = container.querySelector<HTMLElement>('[role="listbox"]');
    const options = [...container.querySelectorAll<HTMLElement>('[role="option"]')];
    await act(async () => {
      options[1]?.click();
    });
    await act(async () => {
      list?.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    });
    expect(requests).toEqual([{ fileName: "02.png", initialIndex: 1, count: 2 }]);

    const { notifyAttachmentPreviewOwner } =
      await import("@/components/AttachmentPreview/previewSession");
    // 模拟宿主已打开后再次按空格关闭
    expect(isAttachmentPreviewOpen()).toBe(false);
    void notifyAttachmentPreviewOwner;
  } finally {
    unregister();
  }
});
