// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { loader } from "@/routeLoaders/dashboard/workshop/blockers";
import type { WorkshopBlockerListDTO, WorkshopBlockerPageVO } from "@/types/workshopBlocker";

import WorkshopBlockersPage from "./blockers";

const getWorkshopBlockersMock =
  vi.fn<(dto: WorkshopBlockerListDTO) => Promise<WorkshopBlockerPageVO>>();
const fetchApiQueryMock = vi.fn();
const useApiQueryMock = vi.fn();
const useCurrentUserMock = vi.fn();
const useProjectTypesMock = vi.fn();

vi.mock("@/api/workshop", () => ({
  getWorkshopBlockers: (dto: WorkshopBlockerListDTO) => getWorkshopBlockersMock(dto),
}));

vi.mock("@/lib/routeQuery", () => ({
  fetchApiQuery: (options: unknown) => fetchApiQueryMock(options),
}));

vi.mock("@/hooks/queries/useApiQuery", () => ({
  useApiQuery: (options: unknown) => useApiQueryMock(options),
}));

vi.mock("@/hooks/useCurrentUser", () => ({
  useCurrentUser: () => useCurrentUserMock(),
}));

vi.mock("@/hooks/useProjectTypes", () => ({
  useProjectTypes: () => useProjectTypesMock(),
}));

function samplePage(overrides: Partial<WorkshopBlockerPageVO> = {}): WorkshopBlockerPageVO {
  return {
    canViewOrg: true,
    summary: {
      allItemCount: 2,
      unclaimedItemCount: 1,
      claimedStaleItemCount: 1,
      readyToCompleteItemCount: 1,
    },
    total: 1,
    list: [
      {
        projectId: "101",
        title: "星尘旅社",
        typeName: "漫画",
        thumbnailUrl: null,
        leaderId: "1",
        leaderNickname: "星野",
        leaderAvatarUrl: null,
        mine: true,
        maxStaleHours: 192,
        maxStaleDays: 8,
        items: [
          {
            itemId: "501",
            itemTitle: "第 14 话",
            stageIndex: 2,
            stageTotal: 3,
            stageCompletedCount: 1,
            stageNodeCount: 3,
            allCompleted: false,
            maxStaleHours: 192,
            maxStaleDays: 8,
            slots: [
              {
                instanceId: "3001",
                kind: "CLAIMED_STALE",
                nodeName: "嵌字",
                slotIndex: 2,
                slotTotal: 3,
                serialStep: null,
                assigneeId: "3",
                assigneeNickname: "阿橘",
                assigneeAvatarUrl: null,
                blockedSince: "2026-11-28 10:00:00",
                staleHours: 192,
                staleDays: 8,
                wasRejected: true,
                draftUpdatedAt: "2026-12-04 12:00:00",
              },
              {
                instanceId: "3002",
                kind: "UNCLAIMED",
                nodeName: "校对",
                slotIndex: 3,
                slotTotal: 3,
                serialStep: 2,
                assigneeId: null,
                assigneeNickname: null,
                assigneeAvatarUrl: null,
                blockedSince: "2026-12-02 10:00:00",
                staleHours: 96,
                staleDays: 4,
                wasRejected: false,
                draftUpdatedAt: null,
              },
            ],
          },
          {
            itemId: "502",
            itemTitle: "第 13 话",
            stageIndex: 3,
            stageTotal: 3,
            stageCompletedCount: 4,
            stageNodeCount: 4,
            allCompleted: true,
            maxStaleHours: 72,
            maxStaleDays: 3,
            slots: [
              {
                instanceId: null,
                kind: "READY_TO_COMPLETE",
                nodeName: null,
                slotIndex: null,
                slotTotal: null,
                serialStep: null,
                assigneeId: null,
                assigneeNickname: null,
                assigneeAvatarUrl: null,
                blockedSince: "2026-12-03 10:00:00",
                staleHours: 72,
                staleDays: 3,
                wasRejected: false,
                draftUpdatedAt: null,
              },
            ],
          },
        ],
      },
    ],
    ...overrides,
  };
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  getWorkshopBlockersMock.mockReset();
  fetchApiQueryMock.mockReset();
  useApiQueryMock.mockReset();
  useCurrentUserMock.mockReturnValue({
    role: "ORG_ADMIN",
    permissions: ["org:planning-override"],
  });
  useProjectTypesMock.mockReturnValue({ projectTypes: [{ id: "1", name: "漫画" }] });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function LocationProbe() {
  const location = useLocation();
  return (
    <div data-testid="location-probe">
      {location.pathname}
      {location.search}
      {"|"}
      {JSON.stringify(location.state ?? null)}
    </div>
  );
}

function renderBlockers(entry: string | { pathname: string; search?: string; state?: unknown }) {
  act(() => {
    root.render(
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route
            path="/dashboard/workshop/blockers"
            element={
              <>
                <WorkshopBlockersPage />
                <LocationProbe />
              </>
            }
          />
          <Route path="/dashboard/planning/:projectId" element={<LocationProbe />} />
          <Route path="/dashboard/planning/:projectId/items/:itemId" element={<LocationProbe />} />
          <Route path="/dashboard/workshop" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>,
    );
  });
}

test("loader prefetches exact query params parsed from URL", async () => {
  fetchApiQueryMock.mockResolvedValue(null);

  const url =
    "http://localhost/dashboard/workshop/blockers?scope=ORG&blockerType=CLAIMED_STALE&days=7&rejected=1&type=%E6%BC%AB%E7%94%BB&assigneeId=3&keyword=%E6%98%9F%E5%B0%98&sort=STALE_ASC&page=2";
  await loader({
    request: new Request(url),
    params: {},
    context: undefined,
    unstable_pattern: "/dashboard/workshop/blockers",
    unstable_url: new URL(url),
  });

  expect(fetchApiQueryMock).toHaveBeenCalledTimes(2);
  const blockersOptions = fetchApiQueryMock.mock.calls[1][0] as {
    key: [string, string, WorkshopBlockerListDTO];
  };
  expect(blockersOptions.key[2]).toEqual({
    pageNum: 2,
    pageSize: 8,
    scope: "ORG",
    blockerType: "CLAIMED_STALE",
    minStaleDays: 7,
    onlyRejected: true,
    projectType: "漫画",
    assigneeId: "3",
    keyword: "星尘",
    sortBy: "STALE_ASC",
  });
});

test("renders formatted slot labels, draft hover hint, and navigates with return state", () => {
  useApiQueryMock.mockReturnValue({
    data: samplePage(),
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  });

  renderBlockers({
    pathname: "/dashboard/workshop/blockers",
    search: "?scope=ORG&days=3&page=2",
    state: { workshopReturnTo: "/dashboard/workshop?mine=1" },
  });

  expect(container.textContent).toContain("星尘旅社");
  expect(container.textContent).toContain("嵌字 · 2/3");
  expect(container.textContent).toContain("@阿橘");
  expect(container.textContent).toContain("已接 8 天");
  expect(container.textContent).toContain("曾打回");
  expect(container.textContent).toContain("校对（第 2 步） · 3/3");

  const claimedBtn = Array.from(container.querySelectorAll("button")).find((btn) =>
    btn.textContent?.includes("嵌字 · 2/3"),
  );
  expect(claimedBtn?.getAttribute("title")).toContain("最近保存草稿：2026-12-04 12:00:00");

  act(() => {
    claimedBtn?.click();
  });

  const probe = container.querySelector('[data-testid="location-probe"]')?.textContent ?? "";
  expect(probe).toContain("/dashboard/planning/101/items/501?taskInstanceId=3001");
  expect(probe).toContain("/dashboard/workshop/blockers?scope=ORG&days=3&page=2");
  expect(probe).toContain("/dashboard/workshop?mine=1");
});

test("filter change resets page to 1 atomically and hides org scope without planning override permission", () => {
  useCurrentUserMock.mockReturnValue({ role: "ORG_ADMIN", permissions: ["org:files"] });
  useApiQueryMock.mockReturnValue({
    data: samplePage({ canViewOrg: false }),
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  });

  renderBlockers("/dashboard/workshop/blockers?scope=ORG&page=3");

  expect(container.querySelector('[aria-label="查看范围"]')).toBeNull();
  const lastOptions = useApiQueryMock.mock.calls.at(-1)?.[0] as {
    key: [string, string, WorkshopBlockerListDTO];
  };
  expect(lastOptions.key[2].scope).toBe("MINE");

  const sevenDaysBtn = Array.from(container.querySelectorAll("button")).find(
    (btn) => btn.textContent === "超 7 天",
  );
  act(() => {
    sevenDaysBtn?.click();
  });

  const probe = container.querySelector('[data-testid="location-probe"]')?.textContent ?? "";
  expect(probe).toContain("days=7");
  expect(probe).not.toContain("page=3");
});

test("allows org scope for normal member with org:planning-override permission and does not clip card rings", () => {
  useCurrentUserMock.mockReturnValue({
    role: "ORG_USER",
    permissions: ["org:planning-override"],
  });
  useApiQueryMock.mockReturnValue({
    data: samplePage({ canViewOrg: true }),
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  });

  renderBlockers("/dashboard/workshop/blockers?scope=ORG");

  expect(container.querySelector('[aria-label="查看范围"]')).not.toBeNull();
  const lastOptions = useApiQueryMock.mock.calls.at(-1)?.[0] as {
    key: [string, string, WorkshopBlockerListDTO];
  };
  expect(lastOptions.key[2].scope).toBe("ORG");
  expect(container.firstElementChild?.className).not.toContain("overflow-x-hidden");
});

test("renders error state with retry button when request fails", () => {
  const refetch = vi.fn();
  useApiQueryMock.mockReturnValue({
    data: undefined,
    isLoading: false,
    isError: true,
    refetch,
  });

  renderBlockers("/dashboard/workshop/blockers");

  expect(container.textContent).toContain("阻塞追踪加载失败，请重试。");
  const retryBtn = Array.from(container.querySelectorAll("button")).find(
    (btn) => btn.textContent === "重试",
  );
  act(() => {
    retryBtn?.click();
  });
  expect(refetch).toHaveBeenCalledTimes(1);
});

test("shows member filter only under CLAIMED_STALE, selects first match on Enter, and clears when switching type", () => {
  useApiQueryMock.mockImplementation((options: { key: unknown[] }) => {
    if (options.key[0] === "memberOptions") {
      return {
        data: [
          { userId: "3", nickname: "阿橘" },
          { userId: "4", nickname: "白茶" },
        ],
        isLoading: false,
        isError: false,
      };
    }
    return {
      data: samplePage(),
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    };
  });

  renderBlockers("/dashboard/workshop/blockers?scope=ORG&page=2");
  expect(container.querySelector("#blocker-assignee-filter")).toBeNull();

  const claimedCard = Array.from(container.querySelectorAll("button")).find((btn) =>
    btn.textContent?.includes("已接取未提交"),
  );
  act(() => {
    claimedCard?.click();
  });

  const memberInput = container.querySelector<HTMLInputElement>("#blocker-assignee-filter");
  expect(memberInput).not.toBeNull();

  act(() => {
    memberInput?.click();
  });
  act(() => {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
    if (descriptor?.set) {
      Reflect.apply(descriptor.set, memberInput!, ["白"]);
    }
    memberInput!.dispatchEvent(new Event("input", { bubbles: true }));
  });
  act(() => {
    memberInput!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
    );
  });

  let probe = container.querySelector('[data-testid="location-probe"]')?.textContent ?? "";
  expect(probe).toContain("blockerType=CLAIMED_STALE");
  expect(probe).toContain("assigneeId=4");
  expect(probe).not.toContain("page=2");

  const blockersCall = useApiQueryMock.mock.calls
    .map((call) => call[0] as { key: [string, string, WorkshopBlockerListDTO] })
    .filter((opt) => opt.key[0] === "workshop")
    .at(-1);
  expect(blockersCall?.key[2].assigneeId).toBe("4");

  // 切换到其他阻塞类型时原子清除 assigneeId
  const unclaimedCard = Array.from(container.querySelectorAll("button")).find((btn) =>
    btn.textContent?.includes("无人接取"),
  );
  act(() => {
    unclaimedCard?.click();
  });

  probe = container.querySelector('[data-testid="location-probe"]')?.textContent ?? "";
  expect(probe).toContain("blockerType=UNCLAIMED");
  expect(probe).not.toContain("assigneeId=");
  expect(container.querySelector("#blocker-assignee-filter")).toBeNull();
});
