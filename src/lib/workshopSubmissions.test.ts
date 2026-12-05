import { expect, test } from "vite-plus/test";
import {
  formatSubmissionCompactTime,
  formatSubmissionMonthGroup,
  readMySubmissionsView,
} from "./workshopSubmissions";

test("reads keyword, sort and page from URL params", () => {
  const params = new URLSearchParams({
    keyword: "  星尘旅社  ",
    sort: "ASC",
    page: "3",
  });
  expect(readMySubmissionsView(params)).toEqual({
    keyword: "星尘旅社",
    sortDirection: "ASC",
    page: 3,
  });
});

test("falls back to defaults for invalid sort and page", () => {
  const params = new URLSearchParams({
    sort: "INVALID",
    page: "0",
  });
  expect(readMySubmissionsView(params)).toEqual({
    keyword: "",
    sortDirection: "DESC",
    page: 1,
  });
});

test("formats month group and compact timestamp", () => {
  expect(formatSubmissionMonthGroup("2026-12-05 19:42:00")).toBe("2026 年 12 月");
  expect(formatSubmissionMonthGroup("2026-01-09 08:15:00")).toBe("2026 年 1 月");
  expect(formatSubmissionMonthGroup("")).toBe("更早");
  expect(formatSubmissionCompactTime("2026-12-05 19:42:10")).toBe("12-05 19:42");
});
