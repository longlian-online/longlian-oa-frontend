// @vitest-environment happy-dom
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { createQueryClient } from "@/lib/queryClient";
import { clearSession, saveSession } from "@/lib/session";
import type { OrganizationStaffTemplateVO } from "@/types/staffTemplate";

import OrganizationStaffTemplatesPage from "./staff-templates";

const api = vi.hoisted(() => ({
  getOrganizationStaffTemplates: vi.fn(),
  createOrganizationStaffTemplate: vi.fn(),
  updateOrganizationStaffTemplate: vi.fn(),
  setDefaultOrganizationStaffTemplate: vi.fn(),
  deleteOrganizationStaffTemplate: vi.fn(),
}));

vi.mock("@/api/organizationAdmin", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/organizationAdmin")>()),
  getOrganizationStaffTemplates: api.getOrganizationStaffTemplates,
  createOrganizationStaffTemplate: api.createOrganizationStaffTemplate,
  updateOrganizationStaffTemplate: api.updateOrganizationStaffTemplate,
  setDefaultOrganizationStaffTemplate: api.setDefaultOrganizationStaffTemplate,
  deleteOrganizationStaffTemplate: api.deleteOrganizationStaffTemplate,
}));

vi.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: () => ({ role: "ORG_ADMIN", isLoading: false }),
}));
vi.mock("@/hooks/useConfirm", () => ({ useConfirm: () => vi.fn(async () => true) }));
vi.mock("@/components/tip", () => ({ $tip: vi.fn() }));

const sampleTemplate: OrganizationStaffTemplateVO = {
  id: "tpl-1",
  name: "标准分组",
  description: "默认使用",
  groupMode: "BY_TASK_NAME",
  nameSource: "STAFF_NAME_FALLBACK_NICKNAME",
  includeScope: "ALL_CLAIMED",
  headerTemplate: "",
  itemTemplate: "{{taskName}}：{{members}}",
  footerTemplate: "",
  memberSeparator: "、",
  itemSeparator: "\n\n",
  isDefault: true,
  priority: 10,
};

const secondaryTemplate: OrganizationStaffTemplateVO = {
  ...sampleTemplate,
  id: "tpl-2",
  name: "B站简介",
  description: null,
  isDefault: false,
  priority: 5,
};

let root: Root;
let container: HTMLDivElement;
let client: QueryClient;

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  saveSession({ token: "test-token", userId: "admin", defaultOrgId: "11", role: "ORG_ADMIN" });
  client = createQueryClient();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  api.getOrganizationStaffTemplates.mockResolvedValue({
    list: [sampleTemplate, secondaryTemplate],
    total: 2,
  });
  api.createOrganizationStaffTemplate.mockResolvedValue(undefined);
  api.updateOrganizationStaffTemplate.mockResolvedValue(undefined);
  api.setDefaultOrganizationStaffTemplate.mockResolvedValue(undefined);
  api.deleteOrganizationStaffTemplate.mockResolvedValue(undefined);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  client.clear();
  clearSession();
  vi.unstubAllGlobals();
});

async function mount(initialEntry = "/dashboard/org-admin/staff-templates"): Promise<void> {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <OrganizationStaffTemplatesPage />
          <LocationProbe />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
  await vi.waitFor(() => {
    expect(api.getOrganizationStaffTemplates).toHaveBeenCalled();
    expect(document.querySelector("table")).not.toBeNull();
  });
}

function buttonByText(text: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find(
    (entry) => entry.textContent?.trim() === text,
  );
  if (!found) throw new Error(`缺少按钮：${text}`);
  return found;
}

async function typeInto(
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string,
): Promise<void> {
  const proto =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

test("非默认 URL 直达读取 keyword、orderDir 与 page，非法参数回退默认值", async () => {
  await mount("/dashboard/org-admin/staff-templates?keyword=B%E7%AB%99&orderDir=ASC&page=2");
  expect(api.getOrganizationStaffTemplates).toHaveBeenCalledWith({
    keyword: "B站",
    orderDir: "ASC",
    pageNum: 2,
    pageSize: 20,
  });

  await act(async () => root.unmount());
  client.clear();
  api.getOrganizationStaffTemplates.mockClear();
  root = createRoot(container);

  await mount("/dashboard/org-admin/staff-templates?orderDir=INVALID&page=0");
  expect(api.getOrganizationStaffTemplates).toHaveBeenCalledWith({
    keyword: undefined,
    orderDir: "DESC",
    pageNum: 1,
    pageSize: 20,
  });
});

test("搜索提交时原子重置分页并更新 URL", async () => {
  await mount("/dashboard/org-admin/staff-templates?page=3");
  const searchInput = document.querySelector<HTMLInputElement>("input[placeholder='搜索模板名']");
  if (!searchInput) throw new Error("缺少搜索框");
  await typeInto(searchInput, "  片尾  ");
  await act(async () => {
    searchInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  await vi.waitFor(() => {
    expect(document.querySelector("[data-testid='location']")?.textContent).toBe(
      "/dashboard/org-admin/staff-templates?keyword=%E7%89%87%E5%B0%BE",
    );
  });
  expect(api.getOrganizationStaffTemplates).toHaveBeenLastCalledWith({
    keyword: "片尾",
    orderDir: "DESC",
    pageNum: 1,
    pageSize: 20,
  });
});

test("新增模板支持预设填充、实时预览与提交", async () => {
  await mount();
  await act(async () => buttonByText("新增模板").click());

  const preview = document.querySelector("[data-testid='staff-template-preview']");
  expect(preview?.textContent).toContain("翻译：K君、阿岚");

  await act(async () => buttonByText("B站简介").click());
  expect(preview?.textContent).toContain("【星海奇旅】第 01 话");
  expect(preview?.textContent).toContain("制作：白箱字幕组");

  const nameInput = document.querySelector<HTMLInputElement>("#staff-template-name");
  if (!nameInput) throw new Error("缺少模板名输入");
  expect(nameInput.value).toBe("B站简介");

  await act(async () => buttonByText("保存").click());
  await vi.waitFor(() => {
    expect(api.createOrganizationStaffTemplate).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "B站简介",
        groupMode: "BY_TASK_NAME",
        nameSource: "STAFF_NAME_FALLBACK_NICKNAME",
        includeScope: "ALL_CLAIMED",
        memberSeparator: " / ",
        itemSeparator: "\\n",
      }),
    );
  });
});

test("支持编辑、设为默认与删除模板", async () => {
  await mount();

  const editButtons = [...document.querySelectorAll("button")].filter(
    (entry) => entry.getAttribute("aria-label") === "编辑模板",
  );
  expect(editButtons).toHaveLength(2);
  await act(async () => editButtons[0].click());
  const nameInput = document.querySelector<HTMLInputElement>("#staff-template-name");
  if (!nameInput) throw new Error("缺少模板名输入");
  await typeInto(nameInput, "标准分组-修改");
  await act(async () => buttonByText("保存").click());
  await vi.waitFor(() => {
    expect(api.updateOrganizationStaffTemplate).toHaveBeenCalledWith(
      "tpl-1",
      expect.objectContaining({ name: "标准分组-修改" }),
    );
  });

  await act(async () => buttonByText("设为默认").click());
  await vi.waitFor(() => {
    expect(api.setDefaultOrganizationStaffTemplate).toHaveBeenCalledWith("tpl-2");
  });

  const deleteButtons = [...document.querySelectorAll("button")].filter(
    (entry) => entry.getAttribute("aria-label") === "删除模板",
  );
  expect(deleteButtons).toHaveLength(2);
  await act(async () => deleteButtons[1].click());
  await vi.waitFor(() => {
    expect(api.deleteOrganizationStaffTemplate).toHaveBeenCalledWith("tpl-2");
  });
});
