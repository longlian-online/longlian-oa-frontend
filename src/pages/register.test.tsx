// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import RegisterPage from "./register";

const {
  registerCreateOrganization,
  registerJoinOrganization,
  sendVerificationCode,
  getInviteInfo,
} = vi.hoisted(() => ({
  registerCreateOrganization: vi.fn(),
  registerJoinOrganization: vi.fn(),
  sendVerificationCode: vi.fn(),
  getInviteInfo: vi.fn(),
}));

vi.mock("@/api/auth", () => ({
  registerCreateOrganization,
  registerJoinOrganization,
  sendVerificationCode,
}));

vi.mock("@/api/user", () => ({
  getInviteInfo,
}));

vi.mock("@/components/tip", () => ({
  $tip: vi.fn(),
}));

let container: HTMLDivElement;
let root: Root;
let client: QueryClient;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  registerCreateOrganization.mockReset();
  registerJoinOrganization.mockReset();
  sendVerificationCode.mockReset();
  getInviteInfo.mockReset();
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  client.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function mount(): Promise<void> {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={["/register"]}>
          <RegisterPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
}

async function fill(selector: string, value: string): Promise<void> {
  const input = container.querySelector<HTMLInputElement>(selector)!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("RegisterPage", () => {
  test("converts email code input to uppercase and shows join pending state on submit", async () => {
    registerJoinOrganization.mockResolvedValueOnce(undefined);
    await mount();

    await fill("#inviteCode", "INV123");
    await fill("#nickname", "测试组员");
    await fill("#username", "member_01");
    await fill("#email", "member@example.com");
    await fill("#code", "ab12cd");
    await fill("#password", "Pass1234");
    await fill("#confirmPassword", "Pass1234");

    expect(container.querySelector<HTMLInputElement>("#code")?.value).toBe("AB12CD");

    const form = container.querySelector("form")!;
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    await vi.waitFor(() => {
      expect(registerJoinOrganization).toHaveBeenCalledTimes(1);
    });

    await vi.waitFor(() => {
      expect(container.textContent).toContain("申请已提交，等待审核");
    });
    expect(container.textContent).toContain("请等待组织管理员审核，通过后再登录");
    expect(container.querySelector("form")).toBeNull();
    expect(container.querySelector("[role=tablist]")).toBeNull();
    expect(container.textContent).not.toContain("去登录");
  });

  test("switches invite code label between join and create organization modes", async () => {
    await mount();
    expect(container.querySelector("label[for='inviteCode']")?.textContent).toBe("邀请码");

    const createTab = Array.from(container.querySelectorAll<HTMLButtonElement>("[role=tab]")).find(
      (button) => button.textContent === "创建组织",
    )!;
    await act(async () => {
      createTab.click();
    });

    expect(container.querySelector("label[for='inviteCode']")?.textContent).toBe("组织邀请码");
    expect(container.querySelector("#orgName")).not.toBeNull();
  });
});
