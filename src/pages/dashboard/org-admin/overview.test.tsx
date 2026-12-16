// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { clearSession, saveSession } from "@/lib/session";
import type {
  MemberClaimedTaskVO,
  OrgOverviewBaseTaskVO,
  OrgOverviewMemberPageVO,
  OrgOverviewSummaryVO,
} from "@/types/organizationAdmin";

import OrganizationOverviewPage from "./overview";

const mockState = vi.hoisted(() => ({
  role: "ORG_OWNER" as string | null,
  permissions: ["org:overview", "org:planning-override"] as string[],
}));

const apiMocks = vi.hoisted(() => ({
  getOrgOverviewSummary: vi.fn<() => Promise<OrgOverviewSummaryVO>>(),
  listOrgOverviewBaseTasks: vi.fn<() => Promise<OrgOverviewBaseTaskVO[]>>(),
  listOrgOverviewMembers: vi.fn<() => Promise<OrgOverviewMemberPageVO>>(),
  getMemberClaimedTasks: vi.fn<() => Promise<MemberClaimedTaskVO>>(),
}));

vi.mock("@/components/OrganizationAdminGuard", () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: () => ({
    user: { id: "1", username: "owner", nickname: "组长", email: null },
    role: mockState.role,
    permissions: mockState.permissions,
    isLoading: false,
    isAuthenticated: true,
    error: null,
    refresh: async () => undefined,
  }),
}));

vi.mock("@/api/organizationAdmin", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/organizationAdmin")>();
  return {
    ...actual,
    getOrgOverviewSummary: (...args: unknown[]) => apiMocks.getOrgOverviewSummary(...(args as [])),
    listOrgOverviewBaseTasks: (...args: unknown[]) =>
      apiMocks.listOrgOverviewBaseTasks(...(args as [])),
    listOrgOverviewMembers: (...args: unknown[]) =>
      apiMocks.listOrgOverviewMembers(...(args as [])),
    getMemberClaimedTasks: (...args: unknown[]) => apiMocks.getMemberClaimedTasks(...(args as [])),
  };
});

const SAMPLE_SUMMARY: OrgOverviewSummaryVO = {
  startDate: "2026-01-01",
  endDate: "2026-06-15",
  days: 166,
  completedItemCount: 18,
  createdItemCount: 15,
  completedTaskCount: 92,
  touchedProjectCount: 7,
  firstPassRate: 91,
  unclaimedSlotCount: 4,
  staleOver7DaysCount: 2,
  activeMemberCount: 11,
  enabledMemberCount: 14,
  trend: [
    {
      label: "1 月",
      startDate: "2026-01-01",
      endDate: "2026-01-31",
      completedTaskCount: 16,
      createdItemCount: 3,
      completedItemCount: 2,
    },
    {
      label: "2 月",
      startDate: "2026-02-01",
      endDate: "2026-02-28",
      completedTaskCount: 24,
      createdItemCount: 4,
      completedItemCount: 5,
    },
  ],
  projectTypes: [
    { id: "1", name: "漫画" },
    { id: "2", name: "广播剧" },
  ],
};

const SAMPLE_BASE_TASKS: OrgOverviewBaseTaskVO[] = [
  {
    baseTaskId: "101",
    name: "翻译",
    icon: "Languages",
    unclaimedCount: 3,
    inProgressCount: 5,
    activeMemberCount: 4,
    holdingMemberCount: 3,
    completedCount: 38,
    firstPassRate: 95,
    singleContributor: false,
  },
  {
    baseTaskId: "102",
    name: "修图",
    icon: "Paintbrush",
    unclaimedCount: 0,
    inProgressCount: 2,
    activeMemberCount: 1,
    holdingMemberCount: 1,
    completedCount: 14,
    firstPassRate: 86,
    singleContributor: true,
  },
];

const SAMPLE_MEMBERS: OrgOverviewMemberPageVO = {
  counts: { allCount: 2, submittableCount: 1, waitingOnlyCount: 0, idleCount: 1 },
  total: 2,
  list: [
    {
      memberId: "11",
      userId: "2",
      nickname: "小爱",
      username: "alice",
      avatarUrl: null,
      submittableCount: 2,
      waitingCount: 1,
      totalClaimedCount: 3,
      maxStaleDays: 8,
      fixedAssignmentCount: 2,
      periodCompletedCount: 19,
      taskBreakdown: [{ baseTaskId: "101", baseTaskName: "翻译", count: 15 }],
      lastSubmittedAt: "2026-06-14 18:00:00",
    },
    {
      memberId: "12",
      userId: "3",
      nickname: "阿波",
      username: "bob",
      avatarUrl: null,
      submittableCount: 0,
      waitingCount: 0,
      totalClaimedCount: 0,
      maxStaleDays: null,
      fixedAssignmentCount: 0,
      periodCompletedCount: 0,
      taskBreakdown: [],
      lastSubmittedAt: null,
    },
  ],
};

let container: HTMLDivElement;
let root: Root;
let client: QueryClient;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  saveSession({ token: "test-token", userId: "1", defaultOrgId: "10", role: "ORG_OWNER" });
  mockState.role = "ORG_OWNER";
  mockState.permissions = ["org:overview", "org:planning-override"];
  apiMocks.getOrgOverviewSummary.mockReset().mockResolvedValue(SAMPLE_SUMMARY);
  apiMocks.listOrgOverviewBaseTasks.mockReset().mockResolvedValue(SAMPLE_BASE_TASKS);
  apiMocks.listOrgOverviewMembers.mockReset().mockResolvedValue(SAMPLE_MEMBERS);
  apiMocks.getMemberClaimedTasks.mockReset().mockResolvedValue({
    memberId: "11",
    userId: "2",
    totalCount: 1,
    submittableCount: 1,
    waitingCount: 0,
    list: [
      {
        instanceId: "501",
        projectId: "1",
        projectName: "夏日重现",
        itemId: "10",
        itemTitle: "第12话",
        nodeName: "翻译",
        slotIndex: 1,
        slotTotal: 1,
        serialStep: null,
        bucket: "SUBMITTABLE",
        waitingStageName: null,
        waitingSlotIndex: null,
        waitingSlotTotal: null,
        waitingSerialStep: null,
        claimedAt: "2026-06-06 10:00:00",
      },
    ],
  });

  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  client.clear();
  clearSession();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function renderOverview(initialEntry = "/dashboard/org-admin/overview"): Promise<void> {
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/dashboard/org-admin/overview" element={<OrganizationOverviewPage />} />
            <Route path="/dashboard/org-admin/projects" element={<div>Projects Fallback</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
  await flush();
}

test("renders KPI strip, trend chart, base tasks and members, and supports cross-filtering", async () => {
  await renderOverview();

  expect(container.textContent).toContain("协作概况");
  expect(container.textContent).toContain("多填完 3 个");
  expect(container.textContent).toContain("涉及 7 个企划");
  expect(container.textContent).toContain("91% 一次完成");
  expect(container.textContent).toContain("11 / 14");
  expect(container.textContent).toContain("翻译");
  expect(container.textContent).toContain("仅 1 人");
  expect(container.textContent).toContain("小爱");
  expect(container.textContent).toContain("固定分工 2 项");
  expect(container.textContent).toContain("阻塞追踪");

  // Click base task row "修图" to cross-filter member list
  const rows = Array.from(container.querySelectorAll("tbody tr"));
  const plazaLinks = Array.from(container.querySelectorAll("a"))
    .map((a) => a.getAttribute("href"))
    .filter((href) => href?.startsWith("/dashboard/task-plaza?taskType="));
  expect(plazaLinks).toEqual([
    "/dashboard/task-plaza?taskType=101",
    "/dashboard/task-plaza?taskType=102",
  ]);
  const retouchRow = rows.find((tr) => tr.textContent?.includes("修图"));
  expect(retouchRow).toBeDefined();
  await act(async () => {
    retouchRow?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  expect(container.textContent).toContain("环节：修图");

  // Open claimed tasks dialog for member "小爱"
  const viewBtn = Array.from(container.querySelectorAll("button")).find((btn) =>
    btn.textContent?.includes("3 项"),
  );
  expect(viewBtn).toBeDefined();
  await act(async () => {
    viewBtn?.click();
  });
  await flush();
  expect(apiMocks.getMemberClaimedTasks).toHaveBeenCalledWith("11");
  expect(document.body.textContent).toContain("小爱的接取任务");
  expect(document.body.textContent).toContain("夏日重现");
});

test("hides org blocker link without org:planning-override permission", async () => {
  mockState.role = "ORG_ADMIN";
  mockState.permissions = ["org:overview"];
  await renderOverview();

  expect(container.textContent).toContain("小爱");
  const blockerLinks = Array.from(container.querySelectorAll("a")).filter((a) =>
    a.getAttribute("href")?.includes("/dashboard/workshop/blockers"),
  );
  expect(blockerLinks).toHaveLength(0);
});

test("handles omitted nullable fields from JSON responses without rendering undefined", async () => {
  apiMocks.listOrgOverviewBaseTasks.mockResolvedValue([
    {
      baseTaskId: "103",
      name: "润色",
      unclaimedCount: 0,
      inProgressCount: 0,
      activeMemberCount: 0,
      holdingMemberCount: 0,
      completedCount: 0,
      singleContributor: false,
    },
  ]);
  apiMocks.listOrgOverviewMembers.mockResolvedValue({
    counts: { allCount: 1, submittableCount: 0, waitingOnlyCount: 0, idleCount: 1 },
    total: 1,
    list: [
      {
        memberId: "13",
        userId: "4",
        nickname: "星河",
        username: "xinghe",
        submittableCount: 0,
        waitingCount: 0,
        totalClaimedCount: 0,
        fixedAssignmentCount: 0,
        periodCompletedCount: 0,
        taskBreakdown: [],
      },
    ],
  });
  await renderOverview();

  expect(container.textContent).toContain("润色");
  expect(container.textContent).toContain("星河");
  expect(container.textContent).not.toContain("undefined");
});

test("redirects away without firing overview queries when lacking org:overview permission", async () => {
  mockState.role = "ORG_ADMIN";
  mockState.permissions = ["org:projects"];
  await renderOverview();

  expect(container.textContent).toContain("Projects Fallback");
  expect(apiMocks.getOrgOverviewSummary).not.toHaveBeenCalled();
  expect(apiMocks.listOrgOverviewBaseTasks).not.toHaveBeenCalled();
  expect(apiMocks.listOrgOverviewMembers).not.toHaveBeenCalled();
});
