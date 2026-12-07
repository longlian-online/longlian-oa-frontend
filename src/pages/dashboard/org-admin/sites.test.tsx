// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import * as orgAdminApi from "@/api/organizationAdmin";
import { ConfirmDialogProvider } from "@/components/ConfirmDialog";
import { clearSession, saveSession } from "@/lib/session";
import OrganizationSitesAdminPage from "./sites";

import type { OrganizationSiteAdminVO } from "@/types/organizationAdmin";

const { tip, mockUser, mockUploadFile } = vi.hoisted(() => ({
  tip: vi.fn(),
  mockUser: {
    role: "ORG_OWNER" as string | null,
    permissions: ["org:sites", "org:projects"] as string[],
  },
  mockUploadFile: vi.fn(),
}));

vi.mock("@/components/tip", () => ({ $tip: tip }));
vi.mock("@/hooks/useUploadFile", () => ({
  useUploadFile: () => ({
    uploading: false,
    uploadFile: mockUploadFile,
  }),
}));
vi.mock("@/components/OrganizationAdminGuard", () => ({
  default: ({ children }: { children: ReactNode }): ReactNode => children,
}));
vi.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: () => ({
    user: { id: "1", username: "owner", nickname: "所有者", email: null },
    role: mockUser.role,
    permissions: mockUser.permissions,
    isLoading: false,
    isAuthenticated: true,
    error: null,
    refresh: async () => undefined,
  }),
}));

const ADMIN_SITES: OrganizationSiteAdminVO[] = [
  {
    id: "10",
    name: "ParaTranz 词条台",
    url: "https://paratranz.cn/projects/1",
    groupName: "协作工具",
    icon: "Languages",
    description: "词条工作台",
    resident: true,
    priority: 80,
    status: "ENABLED",
  },
];

let root: Root;
let container: HTMLDivElement;
let client: QueryClient;

beforeEach((): void => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  saveSession({ token: "session-token", userId: "1", defaultOrgId: "1" });
  tip.mockReset();
  mockUploadFile.mockReset();
  mockUser.role = "ORG_OWNER";
  mockUser.permissions = ["org:sites", "org:projects"];
  vi.spyOn(orgAdminApi, "getOrganizationAdminSites").mockResolvedValue({
    list: ADMIN_SITES,
    total: 1,
  });
  vi.spyOn(orgAdminApi, "getOrganizationSiteGroups").mockResolvedValue(["协作工具", "发布阵地"]);
  vi.spyOn(orgAdminApi, "getOrganizationSiteSettings").mockResolvedValue({ enabled: true });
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

async function mountAt(entry = "/dashboard/org-admin/sites"): Promise<void> {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <ConfirmDialogProvider>
          <MemoryRouter initialEntries={[entry]}>
            <Routes>
              <Route path="/dashboard/org-admin/sites" element={<OrganizationSitesAdminPage />} />
              <Route
                path="/dashboard/org-admin/projects"
                element={<div data-testid="redirected-projects">企划管理页</div>}
              />
            </Routes>
          </MemoryRouter>
        </ConfirmDialogProvider>
      </QueryClientProvider>,
    );
  });
}

function setInputValue(input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto =
    input instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
  descriptor?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

test("缺少 org:sites 权限时重定向至首个可访问的管理子页", async (): Promise<void> => {
  mockUser.role = "ORG_USER";
  mockUser.permissions = ["org:projects"];
  await mountAt();
  expect(container.querySelector("[data-testid='redirected-projects']")).not.toBeNull();
});

test("支持新增站点表单校验、常驻切换、启停切换与确认删除", async (): Promise<void> => {
  const createSpy = vi.spyOn(orgAdminApi, "createOrganizationSite").mockResolvedValue();
  const updateSpy = vi.spyOn(orgAdminApi, "updateOrganizationSite").mockResolvedValue();
  const statusSpy = vi.spyOn(orgAdminApi, "changeOrganizationSiteStatus").mockResolvedValue();
  const deleteSpy = vi.spyOn(orgAdminApi, "deleteOrganizationSite").mockResolvedValue();

  await mountAt();
  await vi.waitFor(() => {
    expect(container.textContent).toContain("ParaTranz 词条台");
  });

  // 切换常驻
  const residentBtn = container.querySelector<HTMLButtonElement>(
    "button[aria-label='取消常驻：ParaTranz 词条台']",
  );
  await act(async () => {
    residentBtn?.click();
  });
  expect(updateSpy).toHaveBeenCalledWith(
    "10",
    expect.objectContaining({ resident: false, priority: 80 }),
  );
  expect(tip).toHaveBeenCalledWith("已移出常驻", "success");

  // 停用站点
  const disableBtn = container.querySelector<HTMLButtonElement>(
    "button[aria-label='停用站点：ParaTranz 词条台']",
  );
  await act(async () => {
    disableBtn?.click();
  });
  expect(statusSpy).toHaveBeenCalledWith("10", "DISABLED");
  expect(tip).toHaveBeenCalledWith("站点已停用", "success");

  // 打开新增弹窗并校验非法 URL / 非法图标名 / 正常保存
  const addBtn = Array.from(container.querySelectorAll("button")).find((b) =>
    b.textContent?.includes("新增站点"),
  );
  await act(async () => {
    addBtn?.click();
  });

  const dialog = document.body.querySelector("[role='dialog']");
  expect(dialog).not.toBeNull();
  if (!dialog) throw new Error("dialog not found");
  const inputs = Array.from(dialog.querySelectorAll("input"));
  const nameInput = inputs[0]!;
  const groupInput = inputs[1]!;
  const urlInput = inputs[2]!;
  const iconInput = dialog.querySelector<HTMLInputElement>("input[aria-label='图标组件名']");
  if (!iconInput) throw new Error("iconInput not found");

  const saveBtn = Array.from(dialog?.querySelectorAll("button") ?? []).find(
    (b) => b.textContent?.trim() === "保存",
  );

  await act(async () => {
    setInputValue(nameInput, "测试网盘");
    setInputValue(urlInput, "javascript:alert(1)");
  });
  await act(async () => {
    saveBtn?.click();
  });
  expect(tip).toHaveBeenCalledWith("跳转地址必须以 http:// 或 https:// 开头", "error");
  expect(createSpy).not.toHaveBeenCalled();

  await act(async () => {
    setInputValue(urlInput, "https://pan.example.org");
    setInputValue(iconInput, "bad-icon");
  });
  await act(async () => {
    saveBtn?.click();
  });
  expect(tip).toHaveBeenCalledWith(
    "图标名称必须为合法的 Lucide 组件名（如 Languages、Globe）",
    "error",
  );

  await act(async () => {
    setInputValue(groupInput, "协作工具");
    setInputValue(iconInput, "HardDrive");
  });
  await act(async () => {
    saveBtn?.click();
  });
  expect(createSpy).toHaveBeenCalledWith({
    name: "测试网盘",
    url: "https://pan.example.org",
    groupName: "协作工具",
    icon: "HardDrive",
    iconFileId: undefined,
    description: undefined,
    resident: false,
    priority: 0,
  });
  expect(tip).toHaveBeenCalledWith("站点已新增", "success");

  // 删除站点确认
  const delBtn = container.querySelector<HTMLButtonElement>(
    "button[aria-label='删除站点：ParaTranz 词条台']",
  );
  await act(async () => {
    delBtn?.click();
  });
  await vi.waitFor(() => {
    expect(document.body.textContent).toContain("删除站点？");
  });
  const confirmDialog = Array.from(
    document.body.querySelectorAll("[role='alertdialog'], [role='dialog']"),
  ).find((el) => el.textContent?.includes("删除站点？"));
  const confirmBtn = Array.from(confirmDialog?.querySelectorAll("button") ?? []).find(
    (b) => b.textContent?.trim() === "删除",
  );
  await act(async () => {
    confirmBtn?.click();
  });
  await vi.waitFor(() => {
    expect(deleteSpy).toHaveBeenCalledWith("10");
  });
  expect(tip).toHaveBeenCalledWith("站点已删除", "success");
});

test("支持切换到上传图片模式上传自定义图标并提交 iconFileId，切换常驻时保留原图标", async (): Promise<void> => {
  const customSite: OrganizationSiteAdminVO = {
    id: "20",
    name: "哔哩哔哩",
    url: "https://www.bilibili.com",
    groupName: "发布阵地",
    icon: null,
    iconFileId: "7701",
    iconUrl: "https://cdn.example.org/site_icon/7701.webp?eo-img.resize=w/128/h/128",
    description: "视频发布阵地",
    resident: false,
    priority: 50,
    status: "ENABLED",
  };
  vi.spyOn(orgAdminApi, "getOrganizationAdminSites").mockResolvedValue({
    list: [customSite],
    total: 1,
  });
  const createSpy = vi.spyOn(orgAdminApi, "createOrganizationSite").mockResolvedValue();
  const updateSpy = vi.spyOn(orgAdminApi, "updateOrganizationSite").mockResolvedValue();
  mockUploadFile.mockResolvedValue({
    fileId: "9901",
    fileName: "bili.png",
    fileSize: 2048,
    fileMime: "image/png",
    previewUrl: "blob:https://example.org/9901",
  });

  await mountAt();
  await vi.waitFor(() => {
    expect(container.textContent).toContain("哔哩哔哩");
  });

  // 切换常驻时保留 iconFileId
  const residentBtn = container.querySelector<HTMLButtonElement>(
    "button[aria-label='设为常驻：哔哩哔哩']",
  );
  await act(async () => {
    residentBtn?.click();
  });
  expect(updateSpy).toHaveBeenCalledWith(
    "20",
    expect.objectContaining({
      resident: true,
      icon: undefined,
      iconFileId: "7701",
    }),
  );

  // 打开新增弹窗，切换至「上传图片」模式并上传图标
  const addBtn = Array.from(container.querySelectorAll("button")).find((b) =>
    b.textContent?.includes("新增站点"),
  );
  await act(async () => {
    addBtn?.click();
  });

  const dialog = document.body.querySelector("[role='dialog']");
  if (!dialog) throw new Error("dialog not found");
  const inputs = Array.from(dialog.querySelectorAll("input"));
  await act(async () => {
    setInputValue(inputs[0]!, "百度网盘");
    setInputValue(inputs[2]!, "https://pan.baidu.com");
  });

  const uploadTabBtn = Array.from(dialog.querySelectorAll("button")).find(
    (b) => b.textContent?.trim() === "上传图片",
  );
  await act(async () => {
    uploadTabBtn?.click();
  });

  const fileInput = dialog.querySelector<HTMLInputElement>(
    "input[type='file'][aria-label='选择站点图标图片']",
  );
  if (!fileInput) throw new Error("fileInput not found");
  const iconFile = new File(["fake"], "baidu.png", { type: "image/png" });
  Object.defineProperty(fileInput, "files", { value: [iconFile], configurable: true });
  await act(async () => {
    fileInput.dispatchEvent(new Event("change", { bubbles: true }));
  });

  expect(mockUploadFile).toHaveBeenCalledWith(
    iconFile,
    expect.objectContaining({ bizType: "site_icon" }),
  );

  const saveBtn = Array.from(dialog.querySelectorAll("button")).find(
    (b) => b.textContent?.trim() === "保存",
  );
  await act(async () => {
    saveBtn?.click();
  });

  expect(createSpy).toHaveBeenCalledWith({
    name: "百度网盘",
    url: "https://pan.baidu.com",
    groupName: undefined,
    icon: undefined,
    iconFileId: "9901",
    description: undefined,
    resident: false,
    priority: 0,
  });
});

test("支持切换广场站点导航展示开关", async (): Promise<void> => {
  const settingsSpy = vi.spyOn(orgAdminApi, "updateOrganizationSiteSettings").mockResolvedValue();
  await mountAt();
  await vi.waitFor(() => {
    const el = container.querySelector<HTMLButtonElement>("[aria-label='在广场显示站点导航']");
    expect(el).not.toBeNull();
    expect(el?.getAttribute("aria-disabled")).not.toBe("true");
    expect(el?.hasAttribute("data-disabled")).toBe(false);
  });

  const toggle = container.querySelector<HTMLButtonElement>("[aria-label='在广场显示站点导航']");
  await act(async () => {
    toggle?.click();
  });

  await vi.waitFor(() => {
    expect(settingsSpy).toHaveBeenCalledWith({ enabled: false });
  });
  expect(tip).toHaveBeenCalledWith("已关闭广场站点导航", "success");
});
