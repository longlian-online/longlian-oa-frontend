// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { ConfirmDialogProvider } from "@/components/ConfirmDialog";
import { clearSession, saveSession } from "@/lib/session";
import ProjectDetail from "@/pages/dashboard/planning/[projectId]";

const DESCRIPTION = "第一行  保留空格\n第二行";

let root: Root;
let container: HTMLDivElement;
let client: QueryClient;
let isCreator: boolean;
let isLeader: boolean | undefined;
let isMaintainer: boolean | undefined;
let canManage: boolean | undefined;
let canAdminister: boolean | undefined;
let attachments: unknown[];
const calls: string[] = [];

beforeEach((): void => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  saveSession({ token: "test-token", userId: "1", defaultOrgId: "11" });
  isCreator = false;
  isLeader = undefined;
  isMaintainer = undefined;
  canManage = undefined;
  canAdminister = undefined;
  attachments = [];
  calls.length = 0;
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit): Promise<Response> => {
    const url = new URL(input, "http://localhost");
    calls.push(`${init?.method ?? "GET"} ${url.pathname}`);
    if (init?.method === "DELETE" && url.pathname === "/app/projects/21") return json(null);
    if (init?.method === "PUT" && url.pathname === "/app/projects/21/leader") return json(null);
    if (url.pathname === "/app/members") {
      return json([
        { userId: "1", nickname: "林间" },
        { userId: "2", nickname: "新负责人" },
      ]);
    }
    if (url.pathname === "/app/projects/21") {
      return json({
        id: 21,
        title: "春季企划",
        alias: "春日",
        typeName: "漫画",
        description: DESCRIPTION,
        metadata: JSON.stringify({ tags: [{ key: "作者", value: "smile" }] }),
        status: "进行中",
        progressPercent: 40,
        claimedTaskCount: 2,
        pendingTaskCount: 3,
        inWorkshop: true,
        leaderId: "1",
        isCreator,
        isLeader: isLeader ?? isCreator,
        isMaintainer: isMaintainer ?? false,
        canManage: canManage ?? isLeader ?? isCreator,
        canAdminister,
        hasItems: false,
        createdAt: "2026-10-01 10:00:00",
      });
    }
    if (url.pathname === "/app/projects/21/items") {
      return json({ list: [], total: 0, pageNum: 1, pageSize: 4, hasNext: false });
    }
    if (url.pathname === "/app/projects/21/members") {
      return json({ list: [{ userId: "1", nickname: "林间", isCreator: true }], total: 1 });
    }
    if (url.pathname === "/app/projects/21/attachments") {
      return json(attachments);
    }
    if (url.pathname === "/app/projects/21/maintainers") {
      if (init?.method === "POST") return json(null);
      return json({
        list: [
          { userId: "2", nickname: "新负责人", avatarUrl: null, createdAt: "2026-10-02 10:00:00" },
        ],
        maxCount: 10,
      });
    }
    if (init?.method === "DELETE" && url.pathname.startsWith("/app/projects/21/maintainers/")) {
      return json(null);
    }
    if (url.pathname === "/app/projects/21/workflow-preset") {
      return json({
        defaultTaskTemplateId: null,
        defaultTaskTemplateName: null,
        templateUsable: false,
        assignees: [],
      });
    }
    throw new Error(`未预期请求：${url.pathname}`);
  });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach((): void => {
  act(() => root.unmount());
  container.remove();
  client.clear();
  clearSession();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function json(data: unknown): Response {
  return new Response(JSON.stringify({ code: 0, data }));
}

function Address(): ReactElement {
  const location = useLocation();
  return <output>{location.pathname + location.search}</output>;
}

async function mount(entry: string, state?: unknown): Promise<void> {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={state ? [{ pathname: entry, state }] : [entry]}>
          <Address />
          <ConfirmDialogProvider>
            <Routes>
              <Route path="/dashboard/planning/:projectId" element={<ProjectDetail />} />
              <Route path="/dashboard/planning" element={<h1>企划列表</h1>} />
              <Route path="/dashboard/workshop" element={<h1>工坊</h1>} />
            </Routes>
          </ConfirmDialogProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
}

async function waitFor(assertion: () => void): Promise<void> {
  await vi.waitFor(async (): Promise<void> => {
    await act(async (): Promise<void> => {
      await new Promise<void>((resolve) => setTimeout(resolve, 20));
    });
    assertion();
  });
}

function descriptionParagraphs(): HTMLParagraphElement[] {
  const section = container.querySelector("section[aria-labelledby='project-info-title']");
  if (!section) throw new Error("缺少关于作品");
  return Array.from(section.querySelectorAll("p")).filter(
    (paragraph): paragraph is HTMLParagraphElement => paragraph.textContent === DESCRIPTION,
  );
}

test.each([undefined, "/dashboard/workshop?keyword=百合&page=4&submitPage=2"])(
  "删除企划后返回列表来源 %s，不再请求该企划详情和项目列表",
  async (returnTo): Promise<void> => {
    isCreator = true;
    await mount("/dashboard/planning/21", returnTo ? { workshopReturnTo: returnTo } : undefined);
    await waitFor(() => expect(container.querySelector("h1")?.textContent).toBe("春季企划"));
    await act(async () =>
      [...document.querySelectorAll("button")]
        .find((button) => button.textContent?.includes("更多"))
        ?.click(),
    );
    await act(async () =>
      [...document.querySelectorAll<HTMLElement>("[role=menuitem]")]
        .find((item) => item.textContent?.trim() === "删除企划")
        ?.click(),
    );
    await waitFor(() =>
      expect(
        [...document.querySelectorAll("[role='dialog'] button")].find(
          (button) => button.textContent?.trim() === "删除",
        ),
      ).toBeDefined(),
    );
    await act(async () =>
      [...document.querySelectorAll<HTMLButtonElement>("[role='dialog'] button")]
        .find((button) => button.textContent?.trim() === "删除")
        ?.click(),
    );
    await waitFor(() =>
      expect(container.querySelector("h1")?.textContent).toBe(returnTo ? "工坊" : "企划列表"),
    );
    expect(container.querySelector("output")?.textContent).toBe(returnTo ?? "/dashboard/planning");
    expect(calls).toEqual([
      "GET /app/projects/21",
      "GET /app/projects/21/items",
      "GET /app/projects/21/attachments",
      "GET /app/projects/21/workflow-preset",
      "GET /app/projects/21/members",
      "DELETE /app/projects/21",
    ]);
  },
);

test.each(["/dashboard/planning/21", "/dashboard/planning/21?view=about"])(
  "detail page %s keeps typed line breaks only in the about section",
  async (entry): Promise<void> => {
    await mount(entry);
    await waitFor(() => expect(container.querySelector("h1")?.textContent).toBe("春季企划"));

    expect(container.querySelector("#project-overview")?.textContent ?? "").not.toContain("第一行");
    expect(container.querySelector("details")?.hasAttribute("open")).toBe(
      entry.includes("view=about"),
    );
    const paragraphs = descriptionParagraphs();
    expect(paragraphs).toHaveLength(2);
    for (const paragraph of paragraphs) {
      expect(paragraph.className).toContain("whitespace-pre-wrap");
      expect(paragraph.textContent).toBe(DESCRIPTION);
    }
    expect(container.textContent).toContain("漫画");
    expect(container.textContent).toContain("春日");
    expect(container.textContent).toContain("进行中");
    expect(container.textContent).toContain("40%");
    expect(container.textContent).toContain("作者");
    await waitFor(() =>
      expect(container.querySelector("#project-members")?.textContent).toContain("林间"),
    );
    const sections = [
      ...container.querySelectorAll(
        "#project-workspace, #project-attachments, section[aria-labelledby='project-info-title'], #project-members",
      ),
    ];
    expect(sections.map((section) => section.id || "project-info-section")).toEqual([
      "project-workspace",
      "project-attachments",
      "project-info-section",
      "project-members",
    ]);
  },
);

const ATTACHMENT = {
  id: "900",
  fileId: "800",
  fileName: "设定集.pdf",
  fileSize: 2048,
  fileMime: "application/pdf",
  uploaderId: "1",
  uploaderName: "阿澄",
  createdAt: "2026-10-02 09:30:00",
};

function attachmentSection(): HTMLElement {
  const section = container.querySelector<HTMLElement>("#project-attachments");
  if (!section) throw new Error("缺少附件区域");
  return section;
}

test("附件区域展示文件名、大小、上传人与上传时间", async (): Promise<void> => {
  attachments = [ATTACHMENT];
  await mount("/dashboard/planning/21");
  await waitFor(() => expect(attachmentSection().textContent).toContain("设定集.pdf"));

  const text = attachmentSection().textContent ?? "";
  expect(text).toContain("2 KB");
  expect(text).toContain("阿澄");
  expect(text).toContain("2026");
  expect(attachmentSection().querySelector("h2")?.textContent).toBe("附件");
});

test("附件缺少上传人时不出现连续双中点", async (): Promise<void> => {
  attachments = [{ ...ATTACHMENT, uploaderName: "" }];
  await mount("/dashboard/planning/21");
  await waitFor(() => expect(attachmentSection().textContent).toContain("设定集.pdf"));
  expect(attachmentSection().textContent).not.toContain("· ·");
});

test("非负责人只看到下载", async (): Promise<void> => {
  attachments = [ATTACHMENT];
  await mount("/dashboard/planning/21");
  await waitFor(() => expect(attachmentSection().textContent).toContain("设定集.pdf"));
  expect(container.textContent).not.toContain("添加附件");
  expect(container.querySelector("[aria-label='删除 设定集.pdf']")).toBeNull();
  expect(container.querySelector("[aria-label='预览 设定集.pdf']")).not.toBeNull();
  expect(container.querySelector("[aria-label='下载 设定集.pdf']")).not.toBeNull();
});

test("负责人可以添加和删除附件", async (): Promise<void> => {
  isCreator = true;
  attachments = [ATTACHMENT];
  await mount("/dashboard/planning/21");
  await waitFor(() => expect(attachmentSection().textContent).toContain("设定集.pdf"));
  expect(container.textContent).toContain("添加附件");
  expect(container.querySelector("[aria-label='删除 设定集.pdf']")).not.toBeNull();
});

test("组织管理者可以操作企划，但不会被标成负责人", async (): Promise<void> => {
  isCreator = false;
  canManage = true;
  attachments = [ATTACHMENT];
  await mount("/dashboard/planning/21");
  await waitFor(() => expect(container.querySelector("h1")?.textContent).toBe("春季企划"));
  expect(container.textContent).toContain("创建项目");
  expect(container.textContent).toContain("编辑资料");
  expect(container.textContent).toContain("已加入");
  const subtitle = container.querySelector("h1")?.parentElement?.nextElementSibling;
  expect(subtitle?.textContent).not.toContain("负责人");
  await waitFor(() => expect(attachmentSection().textContent).toContain("设定集.pdf"));
  expect(container.textContent).toContain("添加附件");
  expect(container.querySelector("[aria-label='删除 设定集.pdf']")).not.toBeNull();
  await act(async () =>
    [...document.querySelectorAll("button")]
      .find((button) => button.textContent?.includes("更多"))
      ?.click(),
  );
  const items = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")];
  expect(items.some((item) => item.textContent?.trim() === "退出企划")).toBe(true);
  expect(items.some((item) => item.textContent?.trim() === "删除企划")).toBe(true);
});

test("明确拒绝管理权限时，不把创建者身份当作授权", async (): Promise<void> => {
  isCreator = true;
  canManage = false;
  await mount("/dashboard/planning/21");
  await waitFor(() => expect(container.querySelector("h1")?.textContent).toBe("春季企划"));
  expect(container.textContent).toContain("负责人");
  expect(container.textContent).not.toContain("编辑资料");
  expect(
    [...container.querySelectorAll("button")].some(
      (button) => button.textContent?.trim() === "创建项目",
    ),
  ).toBe(false);
});

test("双栏工作台左侧展示项目与附件，右侧栏展示关于作品与企划成员", async (): Promise<void> => {
  await mount("/dashboard/planning/21");
  await waitFor(() => expect(container.querySelector("h1")?.textContent).toBe("春季企划"));
  const workspace = container.querySelector("#project-workspace");
  const attachmentsSection = container.querySelector("#project-attachments");
  const aside = container.querySelector("aside");
  const about = aside?.querySelector("#project-info");
  const members = aside?.querySelector("#project-members");
  if (!workspace || !attachmentsSection || !about || !members) throw new Error("缺少页面区块");
  expect(workspace.parentElement).toBe(attachmentsSection.parentElement);
  expect(
    workspace.compareDocumentPosition(attachmentsSection) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(about.compareDocumentPosition(members) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
});

test("负责人可通过转移弹窗将企划负责人转给其他成员", async (): Promise<void> => {
  isCreator = true;
  isLeader = true;
  await mount("/dashboard/planning/21");
  await waitFor(() => expect(container.querySelector("h1")?.textContent).toBe("春季企划"));

  await act(async () =>
    [...document.querySelectorAll("button")]
      .find((button) => button.textContent?.includes("更多"))
      ?.click(),
  );
  const transferItem = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")].find(
    (item) => item.textContent?.trim() === "转移负责人",
  );
  expect(transferItem).toBeDefined();
  await act(async () => transferItem?.click());

  await waitFor(() =>
    expect(document.body.textContent).toContain("选择本组织启用中的成员作为新的企划负责人"),
  );
  const combobox = document.querySelector<HTMLInputElement>("#transfer-leader-member");
  expect(combobox).not.toBeNull();
  await act(async () => combobox?.click());

  await waitFor(() =>
    expect([...document.querySelectorAll("[role=option]")].map((o) => o.textContent)).toEqual([
      "新负责人",
    ]),
  );
  await act(async () => {
    document.querySelector<HTMLElement>("[role=option]")?.click();
  });

  const submitBtn = [...document.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "确认转移",
  );
  expect(submitBtn?.disabled).toBe(false);
  await act(async () => submitBtn?.click());

  await waitFor(() => expect(calls).toContain("PUT /app/projects/21/leader"));
});

test("已转移的原创建者不再显示负责人标记，且可以退出企划", async (): Promise<void> => {
  isCreator = true;
  isLeader = false;
  canManage = false;
  await mount("/dashboard/planning/21");
  await waitFor(() => expect(container.querySelector("h1")?.textContent).toBe("春季企划"));
  const subtitle = container.querySelector("h1")?.parentElement?.nextElementSibling;
  expect(subtitle?.textContent).not.toContain("负责人");
  expect(subtitle?.textContent).toContain("已加入");

  await act(async () =>
    [...document.querySelectorAll("button")]
      .find((button) => button.textContent?.includes("更多"))
      ?.click(),
  );
  const items = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")];
  expect(items.some((item) => item.textContent?.trim() === "退出企划")).toBe(true);
  expect(items.some((item) => item.textContent?.trim() === "转移负责人")).toBe(false);
});

test("非企划负责人且无代管权限时不展示默认分工卡片，也不请求预设接口", async (): Promise<void> => {
  isCreator = false;
  canManage = false;
  await mount("/dashboard/planning/21");
  await waitFor(() => expect(container.querySelector("h1")?.textContent).toBe("春季企划"));
  expect(container.querySelector("#project-workflow-preset")).toBeNull();
  expect(calls.some((call) => call.includes("/workflow-preset"))).toBe(false);
});

test("企划负责人或代管用户在右侧栏关于作品与企划成员之间展示默认分工卡片", async (): Promise<void> => {
  isCreator = false;
  canManage = true;
  await mount("/dashboard/planning/21");
  await waitFor(() =>
    expect(container.querySelector("#project-workflow-preset")?.textContent).toContain("默认分工"),
  );
  const aside = container.querySelector("aside");
  const about = aside?.querySelector("#project-info");
  const preset = aside?.querySelector("#project-workflow-preset");
  const members = aside?.querySelector("#project-members");
  if (!about || !preset || !members) throw new Error("缺少右侧栏卡片");
  expect(about.compareDocumentPosition(preset) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
  expect(preset.compareDocumentPosition(members) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING,
  );
});

test("企划维护者可日常维护但不可管理维护者、转移负责人或删除企划，退出企划时提示撤销权限", async (): Promise<void> => {
  isCreator = false;
  isLeader = false;
  isMaintainer = true;
  canManage = true;
  canAdminister = false;
  await mount("/dashboard/planning/21");
  await waitFor(() => expect(container.querySelector("h1")?.textContent).toBe("春季企划"));

  const subtitle = container.querySelector("h1")?.parentElement?.nextElementSibling;
  expect(subtitle?.textContent).toContain("维护者");
  expect(container.querySelector("#project-workflow-preset")).not.toBeNull();
  expect(
    [...container.querySelectorAll("button")].some((btn) => btn.textContent?.includes("编辑资料")),
  ).toBe(true);
  expect(
    [...container.querySelectorAll("button")].some((btn) =>
      btn.textContent?.includes("管理维护者"),
    ),
  ).toBe(false);

  await act(async () =>
    [...document.querySelectorAll("button")]
      .find((button) => button.textContent?.includes("更多"))
      ?.click(),
  );
  const items = [...document.querySelectorAll<HTMLElement>("[role=menuitem]")];
  expect(items.some((item) => item.textContent?.trim() === "退出企划")).toBe(true);
  expect(items.some((item) => item.textContent?.trim() === "管理维护者")).toBe(false);
  expect(items.some((item) => item.textContent?.trim() === "转移负责人")).toBe(false);
  expect(items.some((item) => item.textContent?.trim() === "删除企划")).toBe(false);

  await act(async () => {
    items.find((item) => item.textContent?.trim() === "退出企划")?.click();
  });
  await waitFor(() =>
    expect(document.body.textContent).toContain("退出企划将同步撤销你的维护者权限"),
  );
});
