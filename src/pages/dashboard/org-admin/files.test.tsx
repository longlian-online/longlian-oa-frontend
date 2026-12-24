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
    total: 60,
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
    lookupKeepPreviousData: [] as boolean[],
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
  useApiQuery: (options: { key: unknown; enabled?: boolean; keepPreviousData?: boolean }) => {
    if (Array.isArray(options.key) && options.key[0] === "orgFileProjects") {
      const state = useSyncExternalStore(
        (listener) => {
          seen.lookupListeners.add(listener);
          return () => seen.lookupListeners.delete(listener);
        },
        () => seen.lookupState,
      );
      if (options.enabled !== false) {
        seen.lookup(options.key[1]);
        seen.lookupKeepPreviousData.push(Boolean(options.keepPreviousData));
      }
      return {
        ...state,
        refetch: seen.lookupRefetch,
      };
    }
    if (options.enabled !== false) {
      seen.key = options.key;
    }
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
      isFetching: false,
      isPlaceholderData: false,
      refetch: vi.fn(),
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
  seen.lookupKeepPreviousData = [];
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

function searchInput(): HTMLInputElement {
  const input = container.querySelector<HTMLInputElement>('input[aria-label="搜索企划名称"]');
  if (!input) throw new Error("找不到企划搜索框");
  return input;
}

async function searchKeyword(text: string): Promise<HTMLInputElement> {
  const input = searchInput();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
  });
  return input;
}

async function chooseSort(label: string): Promise<string[]> {
  const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="排序"]');
  if (!trigger) throw new Error("找不到排序按钮");
  await act(async () => trigger.click());
  const options = [
    ...document.querySelectorAll<HTMLElement>('[data-slot="select-content"] [role="option"]'),
  ];
  const labels = options.map((option) => option.textContent ?? "");
  const option = options.find((item) => item.textContent === label);
  if (!option) throw new Error(`找不到排序项：${label}`);
  await act(async () => {
    option.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
    option.click();
  });
  return labels;
}

test("无浮层主区搜索按需加载，取消保留目录页码，双击跨类型同名企划后后退可恢复搜索", async (): Promise<void> => {
  const original = "?typeId=4&projectId=2&view=task&page=2";
  await mount(original);
  expect(seen.lookup).not.toHaveBeenCalled();
  expect(document.querySelector('[data-slot="org-file-project-panel"]')).toBeNull();
  const input = await searchKeyword("魔女");
  expect(router.state.location.search).toBe(`${original}&q=%E9%AD%94%E5%A5%B3`);
  expect(seen.lookup).toHaveBeenLastCalledWith({
    keyword: "魔女",
    sortBy: "NAME",
    orderDir: "ASC",
    pageNum: 1,
    pageSize: 50,
  });
  expect(container.textContent).toContain("找到 60 个企划");
  expect(container.textContent).toContain("漫画");
  expect(container.textContent).toContain("动画");

  await act(async () => {
    input.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Escape" }));
  });
  expect(input.value).toBe("");
  expect(router.state.location.search).toBe(original);
  expect(container.textContent).toContain("共 120 项");

  await searchKeyword("魔女");
  const cards = [...container.querySelectorAll<HTMLElement>('[role="option"]')];
  expect(cards).toHaveLength(2);
  await act(async () => {
    cards[1]!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  });
  expect(input.value).toBe("");
  expect(router.state.location.search).toBe("?typeId=8&projectId=12");
  expect(seen.expand).not.toHaveBeenCalled();
  await act(async () => router.navigate(-1));
  expect(router.state.location.search).toBe(`${original}&q=%E9%AD%94%E5%A5%B3`);
  expect(input.value).toBe("魔女");
});

test("搜索中防抖多次修改关键词复用当前历史记录，后退一步回到搜索、再后退一步回到目录", async (): Promise<void> => {
  vi.useFakeTimers();
  await mount("?typeId=4");
  const input = searchInput();
  const typeAndDebounce = async (text: string): Promise<void> => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      vi.advanceTimersByTime(300);
    });
  };
  await typeAndDebounce("魔");
  expect(router.state.location.search).toBe("?typeId=4&q=%E9%AD%94");
  await typeAndDebounce("魔女");
  expect(router.state.location.search).toBe("?typeId=4&q=%E9%AD%94%E5%A5%B3");
  await searchKeyword("魔女之");
  expect(router.state.location.search).toBe("?typeId=4&q=%E9%AD%94%E5%A5%B3%E4%B9%8B");

  const cards = [...container.querySelectorAll<HTMLElement>('[role="option"]')];
  await act(async () => {
    cards[1]!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  });
  expect(router.state.location.search).toBe("?typeId=8&projectId=12");

  await act(async () => router.navigate(-1));
  expect(router.state.location.search).toBe("?typeId=4&q=%E9%AD%94%E5%A5%B3%E4%B9%8B");
  expect(input.value).toBe("魔女之");

  await act(async () => router.navigate(-1));
  expect(router.state.location.search).toBe("?typeId=4");
  expect(input.value).toBe("");
});

test("非默认 URL 直达时准确恢复搜索词、搜索分页与搜索排序状态，面包屑明确显示全局搜索且不退化为占位文案", async (): Promise<void> => {
  await mount(
    "?typeId=4&projectId=2&itemId=10&page=2&q=%E9%AD%94%E5%A5%B3&qPage=2&qSort=NAME%3ADESC",
  );
  const input = searchInput();
  expect(input.value).toBe("魔女");
  expect(seen.lookup).toHaveBeenLastCalledWith({
    keyword: "魔女",
    sortBy: "NAME",
    orderDir: "DESC",
    pageNum: 2,
    pageSize: 50,
  });
  const navText = container.querySelector("nav")?.textContent ?? "";
  expect(navText).toContain("搜索「魔女」");
  expect(navText).not.toContain("本组织");
  expect(navText).not.toContain("返回原目录");
  expect(navText).not.toContain("类型");
  expect(navText).not.toContain("企划");
  expect(navText).not.toContain("项目");
  expect(container.querySelector('button[aria-label="排序"]')?.textContent).toContain("名称 Z-A");

  const upButton = container.querySelector<HTMLButtonElement>('button[aria-label="向上"]');
  if (!upButton) throw new Error("找不到向上按钮");
  await act(async () => upButton.click());
  expect(router.state.location.search).toBe("?typeId=4&projectId=2&itemId=10&page=2");
  expect(seen.key).toEqual(["orgFiles", "item", "4", "2", "10", "", 2]);
});

test("退出搜索后再次发起全新搜索时关闭跨次占位数据，当前搜索就绪后再启用", async (): Promise<void> => {
  await mount("?typeId=4");
  const input = await searchKeyword("魔女");
  expect(seen.lookupKeepPreviousData[0]).toBe(false);
  expect(seen.lookupKeepPreviousData[seen.lookupKeepPreviousData.length - 1]).toBe(true);

  await act(async () => {
    input.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Escape" }));
  });
  seen.lookupKeepPreviousData = [];
  await act(async () => {
    seen.setLookupState({ data: undefined, isLoading: true, isPlaceholderData: false });
  });

  await searchKeyword("动画");
  expect(seen.lookupKeepPreviousData.length).toBeGreaterThan(0);
  expect(seen.lookupKeepPreviousData.every((flag) => flag === false)).toBe(true);

  await act(async () => {
    seen.setLookupState({
      data: seen.defaultLookupData,
      isLoading: false,
      isPlaceholderData: false,
    });
  });
  expect(seen.lookupKeepPreviousData[seen.lookupKeepPreviousData.length - 1]).toBe(true);
});

test("非默认目录排序 URL 直达时准确恢复排序参数与界面展示", async (): Promise<void> => {
  await mount("?typeId=4&sort=NAME%3ADESC");
  expect(seen.key).toEqual(["orgFiles", "item", "4", "", "", "", 1, "NAME", "DESC"]);
  expect(container.querySelector('button[aria-label="排序"]')?.textContent).toContain("名称 Z-A");
});

test("防抖尚未触发时切换目录或后退，会清空草稿且不在新目录误触发搜索", async (): Promise<void> => {
  vi.useFakeTimers();
  await mount("?typeId=4");
  const input = searchInput();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "魔");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(input.value).toBe("魔");

  await act(async () => {
    vi.advanceTimersByTime(150);
    container
      .querySelector('[role="option"]')
      ?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  });
  expect(router.state.location.search).toBe("?typeId=4&projectId=9");
  expect(input.value).toBe("");

  await act(async () => {
    vi.advanceTimersByTime(300);
  });
  expect(router.state.location.search).toBe("?typeId=4&projectId=9");
  expect(seen.lookup).not.toHaveBeenCalled();

  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "魔");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    vi.advanceTimersByTime(150);
    await router.navigate(-1);
  });
  expect(router.state.location.search).toBe("?typeId=4");
  expect(input.value).toBe("");
  await act(async () => {
    vi.advanceTimersByTime(300);
  });
  expect(router.state.location.search).toBe("?typeId=4");
  expect(seen.lookup).not.toHaveBeenCalled();
});

test("所有文件夹层级与搜索均提供默认、名称与创建时间排序，文件提供默认与提交时间排序且互不串扰", async (): Promise<void> => {
  const folderLabels = ["默认顺序", "名称 A-Z", "名称 Z-A", "最新创建", "最早创建"];
  await mount("?page=2");
  expect(seen.key).toEqual(["orgFiles", "item", "", "", "", "", 2]);
  const rootLabels = await chooseSort("最新创建");
  expect(rootLabels).toEqual(folderLabels);
  expect(seen.key).toEqual(["orgFiles", "item", "", "", "", "", 1, "CREATED_AT", "DESC"]);
  expect(router.state.location.search).toBe("?sort=CREATED_AT%3ADESC");

  await act(async () => router.navigate("/dashboard/org-admin/files?typeId=4&page=2"));
  const input = await searchKeyword("魔女");
  const searchLabels = await chooseSort("最早创建");
  expect(searchLabels).toEqual(folderLabels);
  expect(seen.lookup).toHaveBeenLastCalledWith(
    expect.objectContaining({
      keyword: "魔女",
      sortBy: "CREATED_AT",
      orderDir: "ASC",
      pageNum: 1,
    }),
  );
  await act(async () => {
    input.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Escape" }));
  });
  expect(router.state.location.search).toBe("?typeId=4&page=2");
  expect(seen.key).toEqual(["orgFiles", "item", "4", "", "", "", 2]);

  const projectLabels = await chooseSort("名称 Z-A");
  expect(projectLabels).toEqual(folderLabels);
  expect(seen.key).toEqual(["orgFiles", "item", "4", "", "", "", 1, "NAME", "DESC"]);
  expect(router.state.location.search).toBe("?typeId=4&sort=NAME%3ADESC");

  await act(async () => router.navigate("/dashboard/org-admin/files?typeId=4&projectId=2&page=2"));
  const itemLabels = await chooseSort("最新创建");
  expect(itemLabels).toEqual(folderLabels);
  expect(seen.key).toEqual(["orgFiles", "item", "4", "2", "", "", 1, "CREATED_AT", "DESC"]);
  await chooseSort("默认顺序");
  expect(seen.key).toEqual(["orgFiles", "item", "4", "2", "", "", 1]);

  await act(async () =>
    router.navigate("/dashboard/org-admin/files?typeId=4&projectId=2&itemId=10"),
  );
  expect(seen.key).toEqual(["orgFiles", "item", "4", "2", "10", "", 1]);
  const fileLabels = await chooseSort("最近提交");
  expect(fileLabels).toEqual(["默认顺序", "最近提交", "最早提交"]);
  expect(seen.key).toEqual([
    "orgFiles",
    "item",
    "4",
    "2",
    "10",
    "",
    1,
    "RECENT_SUBMISSION",
    "DESC",
  ]);
  await chooseSort("最早提交");
  expect(seen.key).toEqual(["orgFiles", "item", "4", "2", "10", "", 1, "RECENT_SUBMISSION", "ASC"]);
  await chooseSort("默认顺序");
  expect(seen.key).toEqual(["orgFiles", "item", "4", "2", "10", "", 1]);
  expect(router.state.location.search).toBe("?typeId=4&projectId=2&itemId=10");
});

test("搜索结果支持多选与右键批量下载企划，保留完整类型层级并切换详情视图展示所属类型", async (): Promise<void> => {
  seen.hasDirectory = true;
  await mount("?typeId=4&page=1");
  await searchKeyword("魔女");
  const detailsButton = container.querySelector<HTMLButtonElement>(
    'button[aria-label="详细信息"]',
  )!;
  await act(async () => detailsButton.click());
  expect(container.textContent).toContain("所属类型");
  expect(container.textContent).toContain("漫画");
  expect(container.textContent).toContain("动画");

  const firstRow = container.querySelector<HTMLElement>('tbody tr[role="option"]')!;
  await act(async () => {
    firstRow.dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }),
    );
  });
  const downloadMenuItem = [
    ...document.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
  ].find((item) => item.textContent === "下载");
  if (!downloadMenuItem) throw new Error("找不到下载菜单项");
  await act(async () => downloadMenuItem.click());
  const startButton = [
    ...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button'),
  ].find((item) => item.textContent === "开始下载");
  if (!startButton) throw new Error("找不到开始下载按钮");
  await act(async () => startButton.click());
  expect(seen.expand).toHaveBeenCalledWith([{ kind: "PROJECT", projectId: "11" }]);
  expect(seen.save).toHaveBeenCalledWith(
    expect.anything(),
    expect.anything(),
    { view: "item" },
    "item",
    expect.any(Function),
    expect.any(Function),
  );
});

test("搜索翻页独立于文件目录，中文输入结束后防抖查询并重置页码", async (): Promise<void> => {
  await mount("?typeId=4&page=2");
  const input = await searchKeyword("白");
  const next = [...container.querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.textContent === "下一页",
  );
  if (!next) throw new Error("找不到搜索结果分页");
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
    expect.objectContaining({ keyword: "白", pageNum: 2 }),
  );
  expect(container.querySelectorAll('[role="option"]')).toHaveLength(2);
  expect(container.textContent).toContain("找到 60 个企划");
  await act(async () => {
    container
      .querySelector('[role="option"]')
      ?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  });
  expect(router.state.location.search).toBe("?typeId=4&page=2&q=%E7%99%BD&qPage=2");
  await act(async () => {
    input.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
  });
  await act(async () => {
    vi.advanceTimersByTime(300);
  });
  expect(seen.lookup).toHaveBeenLastCalledWith(
    expect.objectContaining({ keyword: "魔女", pageNum: 1 }),
  );
  expect(router.state.location.search).toBe("?typeId=4&page=2&q=%E9%AD%94%E5%A5%B3");
});

test("存在缓存数据但搜索失败时，底栏不显示过期计数，点击重试期间展示加载态且不可重复点击", async (): Promise<void> => {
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
  await searchKeyword("魔女");
  expect(container.textContent).not.toContain("找到 60 个企划");
  expect(container.textContent).not.toContain("找到 0 个企划");
  const retry = [...container.querySelectorAll<HTMLButtonElement>("button")].find(
    (button) => button.textContent === "重试",
  );
  if (!retry) throw new Error("找不到重试按钮");
  await act(async () => retry.click());
  expect(seen.lookupRefetch).toHaveBeenCalledTimes(1);
  expect(container.textContent).toContain("正在搜索企划");
  expect(
    [...container.querySelectorAll("button")].find((button) => button.textContent === "重试"),
  ).toBeUndefined();
});

test("占位数据加载期间分页按钮禁用且阻止右键菜单、双击进入与方向键选中", async (): Promise<void> => {
  await mount("?typeId=4&page=2");
  await searchKeyword("魔女");
  await act(async () => {
    seen.setLookupState({ isPlaceholderData: true });
  });
  const list = container.querySelector<HTMLElement>('[role="listbox"]')!;
  const firstCard = container.querySelector<HTMLElement>('[role="option"]')!;
  await act(async () => {
    list.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "ArrowDown" }));
    firstCard.dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }),
    );
    firstCard.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  });
  expect(firstCard.getAttribute("aria-selected")).toBe("false");
  expect(document.body.querySelector('[role="menu"]')).toBeNull();
  expect(router.state.location.search).toBe("?typeId=4&page=2&q=%E9%AD%94%E5%A5%B3");

  const next = [...container.querySelectorAll<HTMLButtonElement>("button")].find(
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

test("搜索位于第二页且结果总数降至单页时，自动校正回到第一页", async (): Promise<void> => {
  await mount("?typeId=4&page=2");
  await searchKeyword("魔女");
  const next = [...container.querySelectorAll<HTMLButtonElement>("button")].find(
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

test("上次搜索为空时，新请求占位期间展示加载中且不提前显示无结果与总数", async (): Promise<void> => {
  await mount("?typeId=4&page=2");
  const input = await searchKeyword("ABC");
  await act(async () => {
    seen.setLookupState({
      data: { total: 0, list: [] },
      isPlaceholderData: false,
    });
  });
  expect(container.textContent).toContain("未找到相关企划");

  vi.useFakeTimers();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "AB");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    seen.lookupState = { ...seen.lookupState, isPlaceholderData: true };
    vi.advanceTimersByTime(300);
  });
  expect(container.textContent).toContain("正在搜索企划");
  expect(container.textContent).not.toContain("未找到相关企划");
  expect(container.textContent).not.toContain("找到 0 个企划");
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
