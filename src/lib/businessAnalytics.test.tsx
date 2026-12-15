// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import ProductReleaseNotice from "@/components/ProductReleaseNotice";
import { useTheme } from "@/hooks/useTheme";
import { CaptchaClientError } from "@/lib/captchaClient";
import { clearSession, saveSession } from "@/lib/session";
import { applyTheme } from "@/lib/theme";
import LoginPage from "@/pages/login";
import RegisterPage from "@/pages/register";

const {
  loginByPassword,
  loginByCode,
  sendVerificationCode,
  registerCreateOrganization,
  registerJoinOrganization,
  getCurrentProductRelease,
  markProductReleaseSeen,
} = vi.hoisted(() => ({
  loginByPassword: vi.fn(),
  loginByCode: vi.fn(),
  sendVerificationCode: vi.fn(),
  registerCreateOrganization: vi.fn(),
  registerJoinOrganization: vi.fn(),
  getCurrentProductRelease: vi.fn(),
  markProductReleaseSeen: vi.fn(),
}));

vi.mock("@/api/auth", () => ({
  loginByPassword,
  loginByCode,
  sendVerificationCode,
  registerCreateOrganization,
  registerJoinOrganization,
}));

vi.mock("@/api/user", () => ({
  getInviteInfo: vi.fn(),
}));

vi.mock("@/api/productRelease", () => ({
  getCurrentProductRelease,
  markProductReleaseSeen,
}));

vi.mock("@/components/tip", () => ({
  $tip: vi.fn(),
}));

describe("business Umami event tracking", () => {
  let container: HTMLDivElement;
  let root: Root;
  let client: QueryClient;
  let track: ReturnType<
    typeof vi.fn<(event: string, data?: Record<string, string | number | boolean>) => void>
  >;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string): string | null => store.get(key) ?? null,
      setItem: (key: string, value: string): void => {
        store.set(key, String(value));
      },
      removeItem: (key: string): void => {
        store.delete(key);
      },
      clear: (): void => {
        store.clear();
      },
    });
    clearSession();
    applyTheme("light");
    track = vi.fn<(event: string, data?: Record<string, string | number | boolean>) => void>();
    window.umami = { track };

    loginByPassword.mockReset();
    loginByCode.mockReset();
    registerCreateOrganization.mockReset();
    registerJoinOrganization.mockReset();
    getCurrentProductRelease.mockReset();
    markProductReleaseSeen.mockReset();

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
    delete window.umami;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function fillInput(selector: string, value: string): Promise<void> {
    const input = container.querySelector<HTMLInputElement>(selector)!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  test("tracks auth_login across captcha_fail, auth_fail, and success", async () => {
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <MemoryRouter initialEntries={["/login"]}>
            <LoginPage />
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });

    await fillInput("#username", "alice");
    await fillInput("#password", "Pass1234");
    const form = container.querySelector("form")!;

    loginByPassword.mockRejectedValueOnce(new CaptchaClientError("人机验证未通过，请重试"));
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await vi.waitFor(() => {
      expect(track).toHaveBeenCalledWith("auth_login", {
        org_id: "none",
        role: "unknown",
        method: "password",
        result: "captcha_fail",
      });
    });

    loginByPassword.mockRejectedValueOnce(new Error("账号或密码错误"));
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await vi.waitFor(() => {
      expect(track).toHaveBeenCalledWith("auth_login", {
        org_id: "none",
        role: "unknown",
        method: "password",
        result: "auth_fail",
      });
    });

    loginByPassword.mockResolvedValueOnce({
      token: "tok-1",
      refreshToken: "ref-1",
      userId: "9",
      defaultOrgId: "55",
      role: "ORG_USER",
    });
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await vi.waitFor(() => {
      expect(track).toHaveBeenCalledWith("auth_login", {
        org_id: "55",
        role: "ORG_USER",
        method: "password",
        result: "success",
      });
    });
  });

  test("tracks auth_register fail and success without leaking form fields", async () => {
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <MemoryRouter initialEntries={["/register"]}>
            <RegisterPage />
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });

    await fillInput("#inviteCode", "SECRET99");
    await fillInput("#nickname", "白箱成员");
    await fillInput("#username", "shiro_user");
    await fillInput("#email", "shiro@example.com");
    await fillInput("#code", "AB12CD");
    await fillInput("#password", "Pass1234");
    await fillInput("#confirmPassword", "Pass1234");
    const form = container.querySelector("form")!;

    registerJoinOrganization.mockRejectedValueOnce(new Error("邀请码无效"));
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await vi.waitFor(() => {
      expect(track).toHaveBeenCalledWith("auth_register", {
        org_id: "none",
        role: "unknown",
        mode: "join_org",
        result: "fail",
      });
    });

    registerJoinOrganization.mockResolvedValueOnce(undefined);
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await vi.waitFor(() => {
      expect(track).toHaveBeenCalledWith("auth_register", {
        org_id: "none",
        role: "unknown",
        mode: "join_org",
        result: "success",
      });
    });
  });

  test("tracks theme_change only on actual theme transitions and product_release_action on dismiss", async () => {
    saveSession({ token: "tok", userId: "1", defaultOrgId: "10", role: "ORG_ADMIN" });
    getCurrentProductRelease.mockResolvedValue({
      release: {
        id: "rel-1",
        version: "0.3.1",
        summary: "更新说明",
        content: "- 修复问题",
      },
      olderCount: 2,
    });
    markProductReleaseSeen.mockResolvedValue(undefined);

    let setThemeFn: ((t: "light" | "dark" | "pink") => void) | null = null;
    function ThemeProbe(): null {
      const { setTheme } = useTheme();
      setThemeFn = setTheme;
      return null;
    }

    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <MemoryRouter initialEntries={["/dashboard/workshop"]}>
            <ThemeProbe />
            <ProductReleaseNotice />
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });

    await act(async () => {
      setThemeFn?.("light");
    });
    expect(track).not.toHaveBeenCalledWith("theme_change", expect.anything());

    await act(async () => {
      setThemeFn?.("pink");
    });
    expect(track).toHaveBeenCalledWith("theme_change", {
      org_id: "10",
      role: "ORG_ADMIN",
      theme: "pink",
    });

    await vi.waitFor(() => {
      expect(document.body.textContent).toContain("知道了");
    });
    const historyBtn = Array.from(document.body.querySelectorAll<HTMLButtonElement>("button")).find(
      (btn) => btn.textContent?.trim() === "以往更新",
    )!;
    await act(async () => {
      historyBtn.click();
    });
    expect(track).toHaveBeenCalledWith("product_release_action", {
      org_id: "10",
      role: "ORG_ADMIN",
      action: "view_history",
    });
  });
});
