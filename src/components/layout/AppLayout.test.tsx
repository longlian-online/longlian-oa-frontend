// @vitest-environment happy-dom
import { act, type ReactElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import AppLayout, { centeredPageContainerClassName } from "./AppLayout";

vi.mock("./AppHeader", () => ({ default: (): ReactElement => <header /> }));
vi.mock("./AppSidebar", () => ({
  default: (): ReactElement => <aside />,
  MobileSubNav: (): null => null,
}));
vi.mock("./MobileBottomNav", () => ({ default: (): null => null }));
vi.mock("./AppBreadcrumb", () => ({
  default: (): ReactElement => <nav aria-label="页面路径" />,
}));
vi.mock("@/components/layout/OrganizationSidebar", () => ({
  default: (): ReactElement => <aside />,
}));
vi.mock("@/components/layout/SettingsSidebar", () => ({
  default: (): ReactElement => <aside />,
}));
vi.mock("@/components/AttachmentPreview", () => ({ default: (): null => null }));
vi.mock("@/components/ProductReleaseNotice", () => ({ default: (): null => null }));
vi.mock("@/hooks/useCurrentUser", () => ({
  CurrentUserProvider: ({ children }: { children: ReactNode }): ReactNode => children,
}));
vi.mock("@/hooks/usePendingPathname", () => ({
  usePageLoadingVisible: (): boolean => false,
}));
vi.mock("@/hooks/useOrganizationSwitcher", () => ({
  useOrganizationSwitcher: () => ({
    organizations: [],
    recentOrganizations: [],
    currentOrgId: null,
    isLoading: false,
    error: null,
    switchingOrgId: null,
    refreshOrganizations: async () => undefined,
    switchOrganization: async () => undefined,
  }),
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function renderLayoutAt(pathname: string): Promise<HTMLElement> {
  await act(async () => {
    root.render(
      <MemoryRouter initialEntries={[pathname]}>
        <Routes>
          <Route path="/dashboard/*" element={<AppLayout />}>
            <Route path="*" element={<div data-testid="outlet-content">内容</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
  });
  const pageContainer = container.querySelector<HTMLElement>("main > div");
  if (!pageContainer) throw new Error("缺少 PageContainer");
  return pageContainer;
}

describe("AppLayout centered page container", () => {
  test.each([
    ["/dashboard/org-admin/settings", "mx-auto", "max-w-4xl"],
    ["/dashboard/updates", "mx-auto", "max-w-2xl"],
    ["/dashboard/settings/account", "mx-auto", "max-w-2xl"],
    ["/dashboard/planning/create", "mx-auto", "max-w-5xl"],
    ["/dashboard/planning/42/edit", "mx-auto", "max-w-5xl"],
  ])("在 %s 下为 PageContainer 应用居中限宽类 %s %s", async (pathname, mxClass, maxWidthClass) => {
    const pageContainer = await renderLayoutAt(pathname);
    expect(pageContainer.className).toContain(mxClass);
    expect(pageContainer.className).toContain(maxWidthClass);
  });

  test("宽屏列表页不施加居中限宽类", async () => {
    const pageContainer = await renderLayoutAt("/dashboard/planning");
    expect(centeredPageContainerClassName("/dashboard/planning")).toBeUndefined();
    expect(pageContainer.className).not.toContain("mx-auto");
  });
});
