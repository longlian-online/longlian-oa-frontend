import { describe, expect, test } from "vite-plus/test";

import {
  buildOverviewSearchParams,
  formatCustomTriggerLabel,
  formatShortRangePill,
  listNaturalWeeksOfYear,
  readOverviewUrlState,
} from "./overviewView";

const TODAY = new Date(2026, 5, 15); // 2026-06-15

describe("overviewView URL parsing and date helpers", () => {
  test("defaults to current year and omits default params when serializing", () => {
    const state = readOverviewUrlState(new URLSearchParams(), TODAY);
    expect(state.mode).toBe("this_year");
    expect(state.startDate).toBe("2026-01-01");
    expect(state.endDate).toBe("2026-06-15");
    expect(state.chartMode).toBe("tasks");
    expect(state.loadState).toBe("ALL");
    expect(state.sortBy).toBe("SUBMITTABLE_DESC");
    expect(state.page).toBe(1);

    expect(buildOverviewSearchParams(state).toString()).toBe("");
    expect(formatCustomTriggerLabel(state)).toBe("指定区间");
    expect(formatShortRangePill(state.startDate, state.endDate)).toBe("2026 · 01/01–06/15");
  });

  test("resolves sliding quick presets including 180d", () => {
    const s7 = readOverviewUrlState(new URLSearchParams("mode=7d"), TODAY);
    expect(s7.startDate).toBe("2026-06-09");
    expect(s7.endDate).toBe("2026-06-15");

    const s180 = readOverviewUrlState(new URLSearchParams("mode=180d"), TODAY);
    expect(s180.startDate).toBe("2025-12-18");
    expect(s180.endDate).toBe("2026-06-15");
    expect(buildOverviewSearchParams(s180).toString()).toBe("mode=180d");
  });

  test("parses custom day/week/month/year/custom modes and rejects invalid future ranges", () => {
    const day = readOverviewUrlState(
      new URLSearchParams("mode=day&startDate=2026-06-10&endDate=2026-06-10"),
      TODAY,
    );
    expect(day.mode).toBe("day");
    expect(formatCustomTriggerLabel(day)).toBe("2026/06/10");
    expect(formatShortRangePill(day.startDate, day.endDate)).toBe("2026 · 06/10");

    const month = readOverviewUrlState(
      new URLSearchParams("mode=month&startDate=2026-05-01&endDate=2026-05-31"),
      TODAY,
    );
    expect(formatCustomTriggerLabel(month)).toBe("2026年5月");

    const invalidFuture = readOverviewUrlState(
      new URLSearchParams("mode=custom&startDate=2026-06-01&endDate=2026-06-20"),
      TODAY,
    );
    expect(invalidFuture.startDate).toBe("2026-01-01");
    expect(invalidFuture.endDate).toBe("2026-06-15");
  });

  test("lists natural weeks of a year and disables future weeks", () => {
    const weeks = listNaturalWeeksOfYear(2026, TODAY);
    expect(weeks.length).toBeGreaterThanOrEqual(52);
    expect(weeks[0]?.startDate).toBe("2026-01-01");
    expect(weeks[0]?.disabled).toBe(false);
    expect(weeks.at(-1)?.disabled).toBe(true);
  });
});
