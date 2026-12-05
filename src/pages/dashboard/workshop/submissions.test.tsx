// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { loader } from "@/routeLoaders/dashboard/workshop/submissions";
import type { MySubmissionListDTO, MySubmissionPage, MySubmissionVO } from "@/types/mySubmission";

import WorkshopSubmissionsPage from "./submissions";

const getMySubmissionsMock = vi.fn<(dto?: MySubmissionListDTO) => Promise<MySubmissionPage>>();
const fetchApiQueryMock = vi.fn();
const useApiQueryMock = vi.fn();

vi.mock("@/api/mySubmission", () => ({
  getMySubmissions: (dto?: MySubmissionListDTO) => getMySubmissionsMock(dto),
}));

vi.mock("@/lib/routeQuery", () => ({
  fetchApiQuery: (options: unknown) => fetchApiQueryMock(options),
}));

vi.mock("@/hooks/queries/useApiQuery", () => ({
  useApiQuery: (options: unknown) => useApiQueryMock(options),
}));

function sampleSubmission(overrides: Partial<MySubmissionVO> = {}): MySubmissionVO {
  return {
    submissionId: "101",
    instanceId: "201",
    itemId: "301",
    projectId: "401",
    projectName: "星尘旅社",
    itemTitle: "第 42 话",
    nodeName: "翻译",
    stageSort: 1,
    slotIndex: 1,
    slotTotal: 2,
    serialStep: null,
    versionNo: 2,
    status: "SUBMITTED",
    submittedAt: "2026-12-05 19:42:00",
    reviewedAt: null,
    reviewer: null,
    reviewComment: null,
    fields: [
      { key: "note", label: "翻译备注", type: "text", text: "已完成全部校润" },
      {
        key: "doc",
        label: "译文文档",
        type: "file",
        file: {
          id: "901",
          name: "ch42.txt",
          sizeText: "24.0 KB",
          mediaType: "document",
          availability: "available",
        },
      },
    ],
    unreadable: false,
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
  getMySubmissionsMock.mockReset();
  fetchApiQueryMock.mockReset();
  useApiQueryMock.mockReset();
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
      {JSON.stringify(location.state ?? null)}
    </div>
  );
}

function renderSubmissions(
  initialEntry: string | { pathname: string; search?: string; state?: unknown },
) {
  act(() => {
    root.render(
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/dashboard/workshop/submissions" element={<WorkshopSubmissionsPage />} />
          <Route path="/dashboard/workshop" element={<LocationProbe />} />
          <Route path="/dashboard/planning/:projectId/items/:itemId" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>,
    );
  });
}

test("loader fetches with parsed non-default URL conditions without extra default request", async () => {
  fetchApiQueryMock.mockResolvedValue(undefined);
  const url =
    "http://localhost/dashboard/workshop/submissions?status=REJECTED&keyword=%E6%98%9F%E5%B0%98&sort=ASC&page=2";
  await loader({
    request: new Request(url),
    params: {},
    context: undefined,
    unstable_url: new URL(url),
    unstable_pattern: "/dashboard/workshop/submissions",
  });

  expect(fetchApiQueryMock).toHaveBeenCalledTimes(1);
  const queryArg = fetchApiQueryMock.mock.calls[0][0] as {
    key: [string, Record<string, unknown>];
  };
  expect(queryArg.key).toEqual([
    "mySubmissions",
    {
      pageNum: 2,
      pageSize: 10,
      status: "REJECTED",
      keyword: "星尘",
      sortDirection: "ASC",
    },
  ]);
});

test("renders grouped submissions without middle-dot or pipe separators and expands details", () => {
  const rejected = sampleSubmission({
    submissionId: "102",
    instanceId: "202",
    versionNo: 1,
    status: "REJECTED",
    submittedAt: "2026-12-04 21:10:00",
    reviewer: { id: "8", nickname: "清茶", avatarUrl: null },
    reviewedAt: "2026-12-05 09:00:00",
    reviewComment: "第 5 页漏译一行",
    fields: [{ key: "note", label: "翻译备注", type: "text", text: "初稿" }],
  });
  useApiQueryMock.mockReturnValue({
    data: { list: [sampleSubmission(), rejected], total: 2 },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  });

  renderSubmissions("/dashboard/workshop/submissions");

  expect(container.textContent).toContain("2026 年 12 月");
  expect(container.textContent).toContain("星尘旅社");
  expect(container.textContent).toContain("第 42 话");
  expect(container.textContent).toContain("槽位 1/2");
  expect(container.textContent).toContain("1 个附件");
  expect(container.textContent).not.toContain("·");
  expect(container.textContent).not.toContain("|");

  const rowButtons = [...container.querySelectorAll("article button[aria-expanded]")];
  expect(rowButtons).toHaveLength(2);

  act(() => {
    (rowButtons[1] as HTMLButtonElement).click();
  });

  expect(container.textContent).toContain("打回意见");
  expect(container.textContent).toContain("打回人 清茶");
  expect(container.textContent).toContain("第 5 页漏译一行");
  expect(container.textContent).not.toContain("·");
  expect(container.textContent).not.toContain("|");
});

test("switching status filter resets page atomically and preserves workshop return state", () => {
  const seenKeys: unknown[] = [];
  useApiQueryMock.mockImplementation((options: { key: unknown }) => {
    seenKeys.push(options.key);
    return {
      data: { list: [sampleSubmission()], total: 25 },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    };
  });

  renderSubmissions({
    pathname: "/dashboard/workshop/submissions",
    search: "?page=3",
    state: { workshopReturnTo: "/dashboard/workshop?page=2&type=%E6%BC%AB%E7%94%BB" },
  });

  const rejectedButton = [...container.querySelectorAll("button")].find(
    (btn) => btn.textContent?.trim() === "已打回",
  );
  expect(rejectedButton).toBeTruthy();

  act(() => {
    rejectedButton?.click();
  });

  const lastKey = seenKeys.at(-1) as [string, Record<string, unknown>];
  expect(lastKey[1]).toMatchObject({ pageNum: 1, status: "REJECTED" });

  // 返回工坊仍然带回原工坊筛选地址
  const backButton = container.querySelector('button[aria-label="返回工坊"]') as HTMLButtonElement;
  act(() => {
    backButton.click();
  });
  expect(container.querySelector('[data-testid="location-probe"]')?.textContent).toContain(
    "/dashboard/workshop?page=2&type=%E6%BC%AB%E7%94%BB",
  );
});

test("opening task detail carries listReturnTo and workshopReturnTo state", () => {
  useApiQueryMock.mockReturnValue({
    data: { list: [sampleSubmission()], total: 1 },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  });

  renderSubmissions({
    pathname: "/dashboard/workshop/submissions",
    search: "?status=SUBMITTED&page=2",
    state: { workshopReturnTo: "/dashboard/workshop?submitPage=2" },
  });

  const expandBtn = container.querySelector("article button[aria-expanded]") as HTMLButtonElement;
  act(() => {
    expandBtn.click();
  });

  const openTaskBtn = [...container.querySelectorAll("button")].find((btn) =>
    btn.textContent?.includes("打开所在任务"),
  );
  act(() => {
    openTaskBtn?.click();
  });

  const probeText = container.querySelector('[data-testid="location-probe"]')?.textContent ?? "";
  expect(probeText).toContain("/dashboard/planning/401/items/301?taskInstanceId=201");
  expect(probeText).toContain("/dashboard/workshop/submissions?status=SUBMITTED&page=2");
  expect(probeText).toContain("/dashboard/workshop?submitPage=2");
});

test("displays error message and retries when query fails", () => {
  const refetch = vi.fn();
  useApiQueryMock.mockReturnValue({
    data: undefined,
    isLoading: false,
    isError: true,
    refetch,
  });

  renderSubmissions("/dashboard/workshop/submissions");

  expect(container.querySelector('[role="alert"]')?.textContent).toContain("历史提交加载失败");
  const retryBtn = [...container.querySelectorAll("button")].find(
    (btn) => btn.textContent?.trim() === "重试",
  );
  act(() => {
    retryBtn?.click();
  });
  expect(refetch).toHaveBeenCalledTimes(1);
});
