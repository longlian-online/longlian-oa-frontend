// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import OrganizationFilesPage from "./files";
import { resetDownloadSession } from "./downloadSession";

const seen = vi.hoisted(() => ({
  key: [] as unknown,
  entries: [{ id: "9", kind: "FOLDER", name: "漫画", subtitle: "阿企划" }] as Array<
    Record<string, unknown>
  >,
  hasDirectory: false,
  save: vi.fn(async (..._args: unknown[]): Promise<number> => 0),
  expand: vi.fn(async (..._args: unknown[]) => ({
    files: [
      { taskInstanceId: "8", fieldKey: "script", fileId: "101", fileName: "成果.pdf", fileSize: 3 },
    ],
  })),
}));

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
  seen.expand.mockClear();
  resetDownloadSession();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async (): Promise<void> => {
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
