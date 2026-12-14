// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { isPrimaryNavActive } from "@/components/layout/navigation";
import DashboardIndex from "./index";

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

test("访问 /dashboard 时默认跳转到工坊页", async () => {
  const router = createMemoryRouter(
    [
      { path: "/dashboard", element: <DashboardIndex /> },
      { path: "/dashboard/workshop", element: <div>工坊页面</div> },
    ],
    { initialEntries: ["/dashboard"] },
  );

  await act(async () => {
    root.render(<RouterProvider router={router} />);
  });

  expect(router.state.location.pathname).toBe("/dashboard/workshop");
  expect(container.textContent).toContain("工坊页面");
});

test("/dashboard 路由在主导航中高亮工坊而非广场", () => {
  expect(isPrimaryNavActive("/dashboard", "/dashboard/workshop")).toBe(true);
  expect(isPrimaryNavActive("/dashboard", "/dashboard/planning")).toBe(false);
  expect(isPrimaryNavActive("/dashboard", "/dashboard/sites")).toBe(false);
});
