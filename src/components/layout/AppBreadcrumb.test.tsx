// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import AppBreadcrumb from "./AppBreadcrumb";

vi.mock("@/hooks/queries/useApiQuery", () => ({ useApiQuery: () => ({ data: undefined }) }));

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
});

function render(pathname: string, state: unknown): void {
  act(() => {
    root.render(
      <MemoryRouter initialEntries={[{ pathname, state }]}>
        <AppBreadcrumb />
      </MemoryRouter>,
    );
  });
}

test("offers a generic workflow list return entry", () => {
  render("/dashboard/org-admin/create", {
    listReturnTo: "/dashboard/org-admin/workflows?keyword=test&page=3",
  });
  expect(container.querySelector("a")?.getAttribute("href")).toBe(
    "/dashboard/org-admin/workflows?keyword=test&page=3",
  );
});

test("planning list return keeps its legacy priority", () => {
  render("/dashboard/planning/create", {
    listReturnTo: "/dashboard/planning?page=2",
    planningListReturnTo: "/dashboard/planning?page=4",
  });
  expect(container.querySelector("a")?.getAttribute("href")).toBe("/dashboard/planning?page=4");
});

test("项目详情面包屑不再包含项目列表层级", () => {
  render("/dashboard/planning/21/items/42", {});
  const links = [...container.querySelectorAll("a")].map((link) => link.getAttribute("href"));
  expect(container.textContent).not.toContain("项目列表");
  expect(links).toEqual(["/dashboard/planning", "/dashboard/planning/21"]);
});

test("创建项目面包屑不再包含项目列表层级", () => {
  render("/dashboard/planning/21/items/new", {});
  const links = [...container.querySelectorAll("a")].map((link) => link.getAttribute("href"));
  expect(container.textContent).not.toContain("项目列表");
  expect(container.textContent).toContain("创建项目");
  expect(links).toEqual(["/dashboard/planning", "/dashboard/planning/21"]);
});

test("内嵌项目列表来源与更上层工坊同时保留", () => {
  render("/dashboard/planning/21/items/42", {
    workshopReturnTo: "/dashboard/workshop?page=4",
    projectItemsReturnTo: "/dashboard/planning/21?status=COMPLETED&page=2",
  });
  const links = [...container.querySelectorAll("a")].map((link) => link.getAttribute("href"));
  expect(links).toContain("/dashboard/workshop?page=4");
  expect(links).toContain("/dashboard/planning/21?status=COMPLETED&page=2");
});

test("任务广场上层来源不被近层项目列表覆盖", () => {
  render("/dashboard/planning/21/items/42", {
    listReturnTo: "/dashboard/task-plaza?taskType=101&page=3",
    projectItemsReturnTo: "/dashboard/planning/21?status=ALL&page=2",
  });
  const links = [...container.querySelectorAll("a")].map((link) => link.getAttribute("href"));
  expect(links).toContain("/dashboard/task-plaza?taskType=101&page=3");
  expect(links).toContain("/dashboard/planning/21?status=ALL&page=2");
});

test("invalid generic destinations are not rendered", () => {
  render("/dashboard/planning/create", { listReturnTo: "https://evil.example" });
  expect(container.querySelector("a")?.getAttribute("href")).toBe("/dashboard/planning");
});

test("工坊历史任务子页面包屑保留工坊来源参数", () => {
  render("/dashboard/workshop/submissions", {
    workshopReturnTo: "/dashboard/workshop?page=2&type=%E6%BC%AB%E7%94%BB",
  });
  expect(container.textContent).toContain("历史任务");
  expect(container.querySelector("a")?.getAttribute("href")).toBe(
    "/dashboard/workshop?page=2&type=%E6%BC%AB%E7%94%BB",
  );
});

test("从历史任务进入任务详情时面包屑保留历史任务返回路径", () => {
  render("/dashboard/planning/21/items/42", {
    listReturnTo: "/dashboard/workshop/submissions?keyword=test&page=2",
    workshopReturnTo: "/dashboard/workshop?submitPage=2",
  });
  const links = [...container.querySelectorAll("a")].map((link) => link.getAttribute("href"));
  expect(links).toContain("/dashboard/workshop/submissions?keyword=test&page=2");
  expect(links).toContain("/dashboard/workshop?submitPage=2");
});

test.each([
  ["/dashboard/org-admin/invites", "邀请码"],
  ["/dashboard/org-admin/webhooks", "Webhook"],
])("组织管理页 %s 面包屑展示 %s", (pathname, expectedLabel) => {
  render(pathname, {});
  expect(container.textContent).toContain("组织管理");
  expect(container.textContent).toContain(expectedLabel);
});
