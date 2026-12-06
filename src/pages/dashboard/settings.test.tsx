// @vitest-environment happy-dom
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import SettingsSidebar from "@/components/layout/SettingsSidebar";
import SettingsLayout from "@/pages/dashboard/settings";
import AccountSettingsPage from "@/pages/dashboard/settings/account";
import SettingsIndexRedirect from "@/pages/dashboard/settings/index";
import GlobalNotificationSettingsPage from "@/pages/dashboard/settings/notifications";
import OrganizationSettingsPage from "@/pages/dashboard/settings/organizations/[orgId]";
import { createQueryClient } from "@/lib/queryClient";
import { clearSession, saveSession } from "@/lib/session";
import type { UserConfig, UserInfoVO } from "@/types/user";

const {
  bindEmail,
  changePassword,
  getCurrentUser,
  getUserConfig,
  getUserOrganizations,
  patchUserConfig,
  updateMyInfo,
  currentUser,
} = vi.hoisted(() => ({
  bindEmail: vi.fn(async () => undefined),
  changePassword: vi.fn(async () => undefined),
  getCurrentUser: vi.fn(async () => ({
    id: "1",
    username: "legacy",
    nickname: "遗留用户",
    email: null,
  })),
  getUserConfig: vi.fn(async (): Promise<{ config: UserConfig }> => ({ config: {} })),
  getUserOrganizations: vi.fn(
    async (): Promise<{ id: string; name: string; role?: string }[]> => [],
  ),
  patchUserConfig: vi.fn(async () => undefined),
  updateMyInfo: vi.fn(async () => undefined),
  currentUser: {
    user: null as UserInfoVO | null,
    isLoading: false,
  },
}));

vi.mock("@/api/user", () => ({
  bindEmail,
  changePassword,
  getCurrentUser,
  getUserConfig,
  getUserOrganizations,
  patchUserConfig,
  updateMyInfo,
}));

vi.mock("@/api/auth", () => ({
  sendVerificationCode: vi.fn(async () => undefined),
}));

vi.mock("@/api/openApiKey", () => ({
  listOpenApiKeys: vi.fn(async () => []),
  createOpenApiKey: vi.fn(async () => ({ id: "1", key: "oa_new" })),
  revokeOpenApiKey: vi.fn(async () => undefined),
}));

vi.mock("@/api/notifications", () => ({
  getCollaborationNotificationKinds: vi.fn(async () => [
    { kind: "TASK_READY", label: "可以开始", hint: "你接取的任务可以提交时发送邮件。" },
    { kind: "TASK_ASSIGNED", label: "任务分配", hint: "有任务分配给你时发送邮件。" },
    { kind: "TASK_REJECTED", label: "任务打回", hint: "你提交的任务被打回时发送邮件。" },
    { kind: "ITEM_COMPLETED", label: "项目完成", hint: "你创建的项目全部完成时发送邮件。" },
    { kind: "JOIN_APPLICATION", label: "入组申请", hint: "仅组织管理员会收到。" },
    { kind: "DELETION_REQUEST", label: "删除申请", hint: "仅组织管理员会收到。" },
    {
      kind: "PROJECT_LEADER_TRANSFERRED",
      label: "负责人转移",
      hint: "有人将企划负责人转移给你时发送邮件。",
    },
  ]),
}));

vi.mock("@/hooks/useConfirm", () => ({
  useConfirm: () => vi.fn(async () => true),
}));

vi.mock("@/pages/dashboard/org-admin/downloadDirectory", () => ({
  loadOrgDirectory: async () => ({ handle: null, name: null }),
  DirectoryAccessError: class DirectoryAccessError extends Error {},
}));

vi.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: () => ({
    user: currentUser.user,
    role: null,
    isLoading: currentUser.isLoading,
    isAuthenticated: currentUser.user !== null,
    error: null,
    refresh: async () => undefined,
  }),
}));

vi.mock("@/hooks/useUploadFile", () => ({
  useUploadFile: () => ({ uploading: false, uploadFile: async () => ({ fileId: "9" }) }),
}));

const TOKEN = "session-token";
let root: Root;
let container: HTMLDivElement;
let client: QueryClient;

function user(email: string | null): UserInfoVO {
  return { id: "1", username: "legacy", nickname: "遗留用户", email };
}

function LocationProbe(): React.ReactElement {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.hash}`}</output>;
}

beforeEach((): void => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  currentUser.user = user(null);
  currentUser.isLoading = false;
  bindEmail.mockReset();
  bindEmail.mockResolvedValue(undefined);
  changePassword.mockReset();
  changePassword.mockResolvedValue(undefined);
  getUserConfig.mockReset();
  getUserConfig.mockResolvedValue({ config: {} });
  patchUserConfig.mockReset();
  patchUserConfig.mockResolvedValue(undefined);
  getUserOrganizations.mockReset();
  getUserOrganizations.mockResolvedValue([]);
  updateMyInfo.mockReset();
  updateMyInfo.mockResolvedValue(undefined);
  saveSession({ token: TOKEN, userId: "1" });
  client = createQueryClient();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach((): void => {
  act(() => root.unmount());
  container.remove();
  client.clear();
  clearSession();
  vi.unstubAllGlobals();
});

async function mount(initialPath = "/dashboard/settings"): Promise<void> {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[initialPath]}>
          <SettingsSidebar />
          <Routes>
            <Route path="/dashboard/settings" element={<SettingsLayout />}>
              <Route index element={<SettingsIndexRedirect />} />
              <Route path="account" element={<AccountSettingsPage />} />
              <Route path="notifications" element={<GlobalNotificationSettingsPage />} />
              <Route path="organizations/:orgId" element={<OrganizationSettingsPage />} />
            </Route>
            <Route path="/login" element={<div>登录</div>} />
          </Routes>
          <LocationProbe />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
}

function buttonsNamed(name: string, scope: ParentNode = document): HTMLButtonElement[] {
  return Array.from(scope.querySelectorAll("button")).filter(
    (button): button is HTMLButtonElement => button.textContent?.replace(/\s+/g, "") === name,
  );
}

function buttonNamed(name: string): HTMLButtonElement {
  const button = buttonsNamed(name)[0];
  if (!button) throw new Error(`缺少${name}按钮`);
  return button;
}

async function click(element: HTMLElement): Promise<void> {
  await act(async () => {
    element.click();
  });
}

async function typeInto(input: HTMLInputElement, value: string): Promise<void> {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

test("默认入口重定向至账号与安全，修改昵称时空白和超长停在字段旁", async (): Promise<void> => {
  currentUser.user = user("a@example.com");
  await mount("/dashboard/settings");
  expect(document.querySelector("[data-testid='location']")?.textContent).toBe(
    "/dashboard/settings/account",
  );
  const layout = document.querySelector("h1")?.closest("div.max-w-2xl");
  expect(layout?.classList.contains("mx-auto")).toBe(true);
  expect(document.querySelector("#nickname")).toBeNull();
  expect(document.querySelector("#old-password")).toBeNull();
  expect(Array.from(document.querySelectorAll("h1"), (heading) => heading.textContent)).toEqual([
    "账号与安全",
  ]);
  expect(Array.from(document.querySelectorAll("h2"), (heading) => heading.textContent)).toEqual([
    "修改密码",
  ]);
  expect(document.body.textContent).toContain("遗留用户");
  expect(document.body.textContent).toContain("用户名 legacy");
  expect(document.body.textContent).toContain("邮箱 a@example.com");

  await click(buttonNamed("修改昵称"));
  const nickname = document.querySelector("#nickname");
  if (!(nickname instanceof HTMLInputElement)) throw new Error("缺少昵称输入框");
  expect(nickname.value).toBe("遗留用户");

  const submit = buttonNamed("保存");
  await typeInto(nickname, "   ");
  await click(submit);
  expect(document.querySelector("#nickname-error")?.textContent).toBe("昵称不能为空");
  expect(updateMyInfo).not.toHaveBeenCalled();

  await typeInto(nickname, "名".repeat(21));
  await click(submit);
  expect(document.querySelector("#nickname-error")?.textContent).toBe("昵称最多20个字符");

  await typeInto(nickname, "先改一下");
  await click(buttonNamed("取消"));
  expect(document.querySelector("#nickname")).toBeNull();
  expect(updateMyInfo).not.toHaveBeenCalled();

  await click(buttonNamed("修改昵称"));
  const reopened = document.querySelector("#nickname");
  if (!(reopened instanceof HTMLInputElement)) throw new Error("缺少昵称输入框");
  await typeInto(reopened, "  新昵称  ");
  await click(buttonNamed("保存"));
  await vi.waitFor(() => {
    expect(updateMyInfo).toHaveBeenCalledWith({ nickname: "新昵称" });
  });
  expect(document.querySelector("#nickname")).toBeNull();
});

test("未绑定邮箱时提交验证码会转成大写且不清除登录凭证", async (): Promise<void> => {
  currentUser.user = user(null);
  await mount("/dashboard/settings/account");
  expect(document.body.textContent).toContain("邮箱 未绑定");
  await click(buttonNamed("绑定"));
  const email = document.querySelector("#bind-email");
  const code = document.querySelector("#bind-code");
  if (!(email instanceof HTMLInputElement) || !(code instanceof HTMLInputElement)) {
    throw new Error("缺少邮箱或验证码输入框");
  }
  await typeInto(email, "bind@example.com");
  await typeInto(code, "a1b2c3");
  const submit = buttonsNamed("绑定邮箱")[0];
  if (!submit) throw new Error("缺少绑定提交按钮");
  await click(submit);
  await vi.waitFor(() => {
    expect(bindEmail).toHaveBeenCalledWith({ email: "bind@example.com", code: "A1B2C3" });
  });
  expect(localStorage.getItem("token")).toBe(TOKEN);
});

test("修改密码成功后清除当前登录并回到登录页", async (): Promise<void> => {
  currentUser.user = user("a@example.com");
  await mount("/dashboard/settings/account");
  await click(buttonNamed("修改"));
  const oldPassword = document.querySelector("#old-password");
  const newPassword = document.querySelector("#new-password");
  if (!(oldPassword instanceof HTMLInputElement) || !(newPassword instanceof HTMLInputElement)) {
    throw new Error("缺少密码输入框");
  }
  await typeInto(oldPassword, "Oldpass1");
  await typeInto(newPassword, "Newpass1");
  await click(buttonNamed("保存"));
  await vi.waitFor(() => {
    expect(changePassword).toHaveBeenCalledWith({
      oldPassword: "Oldpass1",
      newPassword: "Newpass1",
    });
  });
  expect(localStorage.getItem("token")).toBeNull();
  expect(document.querySelector("[data-testid='location']")?.textContent).toBe("/login");
});

test("全局通知页关闭某一类型通知时只提交该类型，并支持跳转组织通知", async (): Promise<void> => {
  getUserOrganizations.mockResolvedValue([
    { id: "1", name: "甲组", role: "ORG_ADMIN" },
    { id: "2", name: "乙组", role: "ORG_USER" },
  ]);
  await mount("/dashboard/settings/notifications");
  await vi.waitFor(() => {
    expect(document.querySelectorAll("[role='switch']").length).toBe(8);
  });
  expect(document.querySelector("button[aria-label='入组申请说明']")).not.toBeNull();
  const kind = document.querySelector("[aria-labelledby='TASK_READY-label']");
  if (!(kind instanceof HTMLElement)) throw new Error("缺少可以开始开关");
  await click(kind);
  await vi.waitFor(() => {
    expect(patchUserConfig).toHaveBeenCalledWith({
      config: { notificationKinds: { TASK_READY: false } },
    });
  });

  const orgLink = document.querySelector(
    "a[href='/dashboard/settings/organizations/2#notifications']",
  );
  if (!(orgLink instanceof HTMLElement)) throw new Error("缺少组织通知快捷入口");
  await click(orgLink);
  expect(document.querySelector("[data-testid='location']")?.textContent).toBe(
    "/dashboard/settings/organizations/2#notifications",
  );
});

test("左侧分为个人设置和组织设置两大类，组织页按角色展示存储设置并支持组织级通知开关", async (): Promise<void> => {
  getUserOrganizations.mockResolvedValue([
    { id: "1", name: "甲组", role: "ORG_ADMIN" },
    { id: "2", name: "乙组", role: "ORG_USER" },
  ]);
  getUserConfig.mockResolvedValue({
    config: {
      emailNotificationsEnabled: true,
      notificationKinds: { JOIN_APPLICATION: false },
    },
  });

  await mount("/dashboard/settings/organizations/1");
  await vi.waitFor(() => {
    expect(document.querySelector("h1")?.textContent).toBe("甲组");
  });

  // 左侧两类导航存在，页内不再出现重复组织 tab
  expect(document.querySelector("nav[aria-label='个人设置']")).not.toBeNull();
  expect(document.querySelector("nav[aria-label='组织设置']")).not.toBeNull();
  expect(document.querySelectorAll("[role='tab']").length).toBe(0);

  // 管理员组织展示邮件通知、存储设置、OpenAPI 密钥
  expect(Array.from(document.querySelectorAll("h2"), (heading) => heading.textContent)).toEqual([
    "邮件通知",
    "存储设置",
    "OpenAPI 密钥",
  ]);

  await vi.waitFor(() => {
    expect(document.querySelectorAll("[role='switch']").length).toBe(8);
  });

  // 全局已关闭的 JOIN_APPLICATION 在组织页同步禁用并提示跳转全局通知
  const joinSwitch = document.querySelector("[aria-labelledby='org-1-JOIN_APPLICATION-label']");
  expect(joinSwitch?.getAttribute("aria-disabled")).toBe("true");
  expect(document.body.textContent).toContain("全局已关");
  expect(document.querySelector("a[href='/dashboard/settings/notifications']")).not.toBeNull();

  // 关闭该组织单个类型通知
  const taskReadySwitch = document.querySelector("[aria-labelledby='org-1-TASK_READY-label']");
  if (!(taskReadySwitch instanceof HTMLElement)) throw new Error("缺少组织可以开始开关");
  await click(taskReadySwitch);
  await vi.waitFor(() => {
    expect(patchUserConfig).toHaveBeenCalledWith({
      config: {
        organizationNotifications: {
          "1": { notificationKinds: { TASK_READY: false } },
        },
      },
    });
  });

  // 一键恢复该组织全部开启
  await vi.waitFor(() => {
    expect(buttonsNamed("全部恢复开启").length).toBe(1);
  });
  await click(buttonNamed("全部恢复开启"));
  await vi.waitFor(() => {
    expect(patchUserConfig).toHaveBeenCalledWith({
      config: {
        organizationNotifications: {
          "1": null,
        },
      },
    });
  });

  // 关闭该组织总开关
  const orgMasterSwitch = document.querySelector(
    "[aria-labelledby='org-1-email-notifications-label']",
  );
  if (!(orgMasterSwitch instanceof HTMLElement)) throw new Error("缺少组织总开关");
  await click(orgMasterSwitch);
  await vi.waitFor(() => {
    expect(patchUserConfig).toHaveBeenCalledWith({
      config: {
        organizationNotifications: {
          "1": { emailNotificationsEnabled: false },
        },
      },
    });
  });

  // 切换到普通成员组织：隐藏存储设置，保留邮件通知与 OpenAPI 密钥
  const memberNav = document.querySelector("a[href='/dashboard/settings/organizations/2']");
  if (!(memberNav instanceof HTMLElement)) throw new Error("缺少乙组导航链接");
  await click(memberNav);
  await vi.waitFor(() => {
    expect(document.querySelector("h1")?.textContent).toBe("乙组");
  });
  expect(Array.from(document.querySelectorAll("h2"), (heading) => heading.textContent)).toEqual([
    "邮件通知",
    "OpenAPI 密钥",
  ]);
  expect(document.body.textContent).not.toContain("存放位置");
});

test("全局邮件总开关关闭时，组织页全部通知开关禁用", async (): Promise<void> => {
  getUserOrganizations.mockResolvedValue([{ id: "1", name: "甲组", role: "ORG_USER" }]);
  getUserConfig.mockResolvedValue({
    config: { emailNotificationsEnabled: false },
  });

  await mount("/dashboard/settings/organizations/1");
  await vi.waitFor(() => {
    expect(document.querySelectorAll("[role='switch']").length).toBe(8);
  });
  expect(document.body.textContent).toContain("全局邮件通知已关闭");
  for (const sw of Array.from(document.querySelectorAll("[role='switch']"))) {
    expect(sw.getAttribute("aria-disabled")).toBe("true");
  }
});
