import { expect, test } from "vite-plus/test";
import {
  formatSubmissionCompactTime,
  formatSubmissionMonthGroup,
  formatSubmissionNodeTitle,
  readMySubmissionsView,
} from "./workshopSubmissions";

test("reads status, keyword, sort and page from URL params", () => {
  const params = new URLSearchParams({
    status: "REJECTED",
    keyword: "  星尘旅社  ",
    sort: "ASC",
    page: "3",
  });
  expect(readMySubmissionsView(params)).toEqual({
    status: "REJECTED",
    keyword: "星尘旅社",
    sortDirection: "ASC",
    page: 3,
  });
});

test("falls back to defaults for invalid status, sort and page", () => {
  const params = new URLSearchParams({
    status: "UNKNOWN",
    sort: "INVALID",
    page: "0",
  });
  expect(readMySubmissionsView(params)).toEqual({
    status: "ALL",
    keyword: "",
    sortDirection: "DESC",
    page: 1,
  });
});

test("formats node title without middle-dot separators", () => {
  expect(formatSubmissionNodeTitle({ nodeName: "翻译", serialStep: null })).toBe("翻译");
  expect(formatSubmissionNodeTitle({ nodeName: "校对", serialStep: 2 })).toBe("校对（第 2 步）");
});

test("formats month group and compact timestamp", () => {
  expect(formatSubmissionMonthGroup("2026-12-05 19:42:00")).toBe("2026 年 12 月");
  expect(formatSubmissionMonthGroup("2026-01-09 08:15:00")).toBe("2026 年 1 月");
  expect(formatSubmissionMonthGroup("")).toBe("更早");
  expect(formatSubmissionCompactTime("2026-12-05 19:42:10")).toBe("12-05 19:42");
});
