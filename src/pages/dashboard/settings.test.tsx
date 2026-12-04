// @vitest-environment happy-dom
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import PersonalSettingsPage from "@/pages/dashboard/settings";
import { createQueryClient } from "@/lib/queryClient";
import { clearSession, saveSession } from "@/lib/session";
import type { UserInfoVO } from "@/types/user";

const {
  bindEmail,
  changePassword,
  getCurrentUser,
  getUserConfig,
  getUserOrganizations,
  patchUserConfig,
  updateMyInfo,
  getMyMemberProfile,
  updateMyMemberProfile,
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
  getUserConfig: vi.fn(async () => ({ config: {} })),
  getUserOrganizations: vi.fn(
    async (): Promise<{ id: string; name: string; role?: string }[]> => [],
  ),
  patchUserConfig: vi.fn(async () => undefined),
  updateMyInfo: vi.fn(async () => undefined),
  getMyMemberProfile: vi.fn(
    async (): Promise<{
      memberId: string;
      orgId: string;
      orgRole: string;
      staffName: string | null;
      joinedAt?: string | null;
    }> => ({
      memberId: "m-1",
      orgId: "1",
      orgRole: "ORG_USER",
      staffName: null,
    }),
  ),
  updateMyMemberProfile: vi.fn(
    async (_dto: { staffName: string | null }): Promise<void> => undefined,
  ),
  currentUser: {
    user: null as UserInfoVO | null,
    isLoading: false,
  },
}));

vi.mock("@/api/member", () => ({
  listMemberOptions: vi.fn(async () => []),
  getMyMemberProfile,
  updateMyMemberProfile,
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
  createOpenApiKey: vi.fn(async () => ({ id: 1, key: "oa_new" })),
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
  return <output data-testid="location">{location.pathname}</output>;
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
  getMyMemberProfile.mockReset();
  getMyMemberProfile.mockResolvedValue({
    memberId: "m-1",
    orgId: "1",
    orgRole: "ORG_USER",
    staffName: null,
  });
  updateMyMemberProfile.mockReset();
  updateMyMemberProfile.mockResolvedValue(undefined);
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

async function mount(): Promise<void> {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/dashboard/settings"]}>
          <PersonalSettingsPage />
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

async function click(button: HTMLButtonElement): Promise<void> {
  await act(async () => {
    button.click();
  });
}

async function typeInto(input: HTMLInputElement, value: string): Promise<void> {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

test("修改昵称时空白和超长停在字段旁", async (): Promise<void> => {
  currentUser.user = user("a@example.com");
  await mount();
  expect(document.querySelector("#nickname")).toBeNull();
  expect(document.querySelector("#old-password")).toBeNull();
  expect(Array.from(document.querySelectorAll("h1"), (heading) => heading.textContent)).toEqual([
    "个人设置",
  ]);
  // 组织配置块（存储设置 + OpenAPI 密钥）仅在用户有管理员组织时渲染；本测试组织列表为空
  expect(Array.from(document.querySelectorAll("h2"), (heading) => heading.textContent)).toEqual([
    "修改密码",
    "通知",
  ]);
  expect(document.body.textContent).not.toContain("昵称 遗留用户");
  expect(document.body.textContent).toContain("遗留用户");
  expect(document.body.textContent).toContain("用户名 legacy");
  expect(document.body.textContent).toContain("邮箱 a@example.com");
  expect(document.body.textContent).not.toContain("登录名");
  expect(document.querySelector("#bind-email")).toBeNull();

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
  expect(document.body.textContent).toContain("遗留用户");
  expect(updateMyInfo).not.toHaveBeenCalled();

  await click(buttonNamed("修改昵称"));
  const reopened = document.querySelector("#nickname");
  if (!(reopened instanceof HTMLInputElement)) throw new Error("缺少昵称输入框");
  expect(reopened.value).toBe("遗留用户");
  await typeInto(reopened, "  新昵称  ");
  await click(buttonNamed("保存"));
  await vi.waitFor(() => {
    expect(updateMyInfo).toHaveBeenCalledWith({ nickname: "新昵称" });
  });
  expect(document.querySelector("#nickname")).toBeNull();
});

test("未绑定邮箱时提交验证码会转成大写且不清除登录凭证", async (): Promise<void> => {
  currentUser.user = user(null);
  await mount();
  expect(document.body.textContent).toContain("邮箱 未绑定");
  expect(document.querySelector("#bind-email")).toBeNull();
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
  await mount();
  expect(document.querySelector("#old-password")).toBeNull();
  await click(buttonNamed("修改"));
  const oldPassword = document.querySelector("#old-password");
  const newPassword = document.querySelector("#new-password");
  if (!(oldPassword instanceof HTMLInputElement) || !(newPassword instanceof HTMLInputElement)) {
    throw new Error("缺少密码输入框");
  }
  await typeInto(oldPassword, "Oldpass1");
  await typeInto(newPassword, "Newpass1");
  await click(buttonNamed("取消"));
  expect(document.querySelector("#old-password")).toBeNull();
  expect(changePassword).not.toHaveBeenCalled();

  await click(buttonNamed("修改"));
  const oldPasswordAgain = document.querySelector("#old-password");
  const newPasswordAgain = document.querySelector("#new-password");
  if (
    !(oldPasswordAgain instanceof HTMLInputElement) ||
    !(newPasswordAgain instanceof HTMLInputElement)
  ) {
    throw new Error("缺少密码输入框");
  }
  expect(oldPasswordAgain.value).toBe("");
  expect(newPasswordAgain.value).toBe("");
  await typeInto(oldPasswordAgain, "Oldpass1");
  await typeInto(newPasswordAgain, "Newpass1");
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

test("关闭某一类型通知时只提交该类型", async (): Promise<void> => {
  currentUser.user = user("a@example.com");
  await mount();
  await vi.waitFor(() => {
    expect(document.querySelectorAll("[role='switch']").length).toBe(8);
  });
  expect(document.body.textContent).not.toContain("仅组织管理员会收到");
  expect(document.querySelector("button[aria-label='入组申请说明']")).not.toBeNull();
  expect(document.querySelector("button[aria-label='删除申请说明']")).not.toBeNull();
  const kind = document.querySelector("[aria-labelledby='TASK_READY-label']");
  if (!(kind instanceof HTMLElement)) throw new Error("缺少可以开始开关");
  await act(async () => {
    kind.click();
  });
  await vi.waitFor(() => {
    expect(patchUserConfig).toHaveBeenCalledWith({
      config: { notificationKinds: { TASK_READY: false } },
    });
  });
});

test("组织配置卡对所有所属组织渲染，存储设置节仅管理员组织显示", async (): Promise<void> => {
  getUserOrganizations.mockResolvedValue([
    { id: "1", name: "甲组", role: "ORG_ADMIN" },
    { id: "2", name: "乙组", role: "ORG_OWNER" },
    { id: "3", name: "丙组", role: "ORG_USER" },
  ]);
  await mount();
  await vi.waitFor(() => {
    expect(document.body.textContent).toContain("甲组");
  });
  // 页签列出全部所属组织
  const tabs = Array.from(document.querySelectorAll("[role='tab']"), (item) => item.textContent);
  expect(tabs).toEqual(["甲组", "乙组", "丙组"]);
  // 默认页签是管理员组织：存储设置与密钥两节都在
  expect(document.body.textContent).toContain("存放位置");
  expect(document.body.textContent).toContain("OpenAPI 密钥");
  const notice = Array.from(document.querySelectorAll("h2")).find(
    (item) => item.textContent === "通知",
  );
  const storageHeading = Array.from(document.querySelectorAll("h2")).find(
    (item) => item.textContent === "存储设置",
  );
  const tab = document.querySelector("[role='tab']");
  expect(
    notice !== undefined &&
      tab !== null &&
      storageHeading !== undefined &&
      (notice.compareDocumentPosition(tab) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 &&
      (tab.compareDocumentPosition(storageHeading) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
  ).toBe(true);

  // 切到普通成员组织：存储设置节消失，密钥节保留（mock 无丙组分组，按空态展示）
  const memberTab = document.querySelectorAll("[role='tab']")[2];
  if (!(memberTab instanceof HTMLElement)) throw new Error("缺少成员组织页签");
  await act(async () => {
    memberTab.click();
  });
  await vi.waitFor(() => {
    expect(document.body.textContent).not.toContain("存放位置");
  });
  expect(document.body.textContent).toContain("OpenAPI 密钥");
  expect(document.body.textContent).toContain("还没有密钥，点击上方按钮新建");
});

test("全是普通成员组织时仅显示 OpenAPI 密钥节", async (): Promise<void> => {
  getUserOrganizations.mockResolvedValue([
    { id: "1", name: "甲组", role: "ORG_USER" },
    { id: "2", name: "乙组", role: "ORG_USER" },
  ]);
  await mount();
  await vi.waitFor(() => {
    expect(document.body.textContent).toContain("OpenAPI 密钥");
  });
  await vi.waitFor(() => {
    expect(document.body.textContent).toContain("还没有密钥，点击上方按钮新建");
  });
  expect(document.body.textContent).not.toContain("存储设置");
  expect(document.body.textContent).not.toContain("存放位置");
  expect(document.body.textContent).toContain("甲组");
});

test("有当前组织时展示组织档案并支持编辑与清空 Staff 署名", async (): Promise<void> => {
  saveSession({ token: TOKEN, userId: "1", defaultOrgId: "1", role: "ORG_USER" });
  getUserOrganizations.mockResolvedValue([{ id: "1", name: "白箱字幕组", role: "ORG_USER" }]);
  let savedStaffName: string | null = null;
  getMyMemberProfile.mockImplementation(async () => ({
    memberId: "m-1",
    orgId: "1",
    orgRole: "ORG_USER",
    staffName: savedStaffName,
  }));
  updateMyMemberProfile.mockImplementation(async (dto: { staffName: string | null }) => {
    savedStaffName = dto.staffName;
  });

  await mount();
  await vi.waitFor(() => {
    expect(document.body.textContent).toContain("白箱字幕组");
    expect(document.body.textContent).toContain("跟随系统昵称（遗留用户）");
  });

  await click(buttonNamed("修改署名"));
  const input = document.querySelector("#staff-name");
  if (!(input instanceof HTMLInputElement)) throw new Error("缺少 Staff 署名输入框");

  await typeInto(input, "名".repeat(51));
  await click(buttonNamed("保存署名"));
  expect(document.querySelector("#staff-name-error")?.textContent).toBe("Staff 署名最多 50 个字符");
  expect(updateMyMemberProfile).not.toHaveBeenCalled();

  await typeInto(input, "  K君  ");
  await click(buttonNamed("保存署名"));
  await vi.waitFor(() => {
    expect(updateMyMemberProfile).toHaveBeenCalledWith({ staffName: "K君" });
  });
  await vi.waitFor(() => {
    expect(document.body.textContent).toContain("K君");
  });

  await click(buttonNamed("清空署名"));
  await vi.waitFor(() => {
    expect(updateMyMemberProfile).toHaveBeenLastCalledWith({ staffName: null });
  });
  await vi.waitFor(() => {
    expect(document.body.textContent).toContain("跟随系统昵称（遗留用户）");
  });
});
