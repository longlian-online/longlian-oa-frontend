import { describe, expect, test } from "vite-plus/test";

import {
  formatSlotHoverTitle,
  formatSlotStaleLabel,
  formatStaleDuration,
  readWorkshopBlockersView,
} from "./workshopBlockers";

describe("readWorkshopBlockersView", () => {
  test("parses valid query params", () => {
    const params = new URLSearchParams(
      "scope=ORG&blockerType=CLAIMED_STALE&days=7&rejected=1&type=漫画&assigneeId=42&keyword=%20星尘%20&sort=STALE_ASC&page=3",
    );
    expect(readWorkshopBlockersView(params)).toEqual({
      scope: "ORG",
      blockerType: "CLAIMED_STALE",
      minDays: 7,
      onlyRejected: true,
      selectedType: "漫画",
      assigneeId: "42",
      keyword: "星尘",
      sortBy: "STALE_ASC",
      page: 3,
    });
  });

  test("ignores assigneeId when blockerType is not CLAIMED_STALE or id is invalid", () => {
    expect(
      readWorkshopBlockersView(new URLSearchParams("blockerType=UNCLAIMED&assigneeId=42"))
        .assigneeId,
    ).toBe("");
    expect(
      readWorkshopBlockersView(new URLSearchParams("blockerType=CLAIMED_STALE&assigneeId=0"))
        .assigneeId,
    ).toBe("");
    expect(
      readWorkshopBlockersView(new URLSearchParams("blockerType=CLAIMED_STALE&assigneeId=abc"))
        .assigneeId,
    ).toBe("");
  });

  test("falls back safely on invalid values", () => {
    const params = new URLSearchParams(
      "scope=INVALID&blockerType=NOPE&days=5&rejected=yes&assigneeId=-3&sort=UNKNOWN&page=-2",
    );
    expect(readWorkshopBlockersView(params)).toEqual({
      scope: "MINE",
      blockerType: "ALL",
      minDays: 0,
      onlyRejected: false,
      selectedType: "all",
      assigneeId: "",
      keyword: "",
      sortBy: "STALE_DESC",
      page: 1,
    });
  });
});

describe("stale duration formatting", () => {
  test("formats days, hours, and sub-hour durations", () => {
    expect(formatStaleDuration(0, 0)).toBe("不足 1 小时");
    expect(formatStaleDuration(5, 0)).toBe("5 小时");
    expect(formatStaleDuration(78, 3)).toBe("3 天");
  });

  test("formats slot stale label and hover title with draft and rejection hints", () => {
    const slot = {
      instanceId: "201",
      kind: "CLAIMED_STALE" as const,
      nodeName: "嵌字",
      slotIndex: 2,
      slotTotal: 3,
      serialStep: null,
      assigneeId: "9",
      assigneeNickname: "阿橘",
      assigneeAvatarUrl: null,
      blockedSince: "2026-12-01 10:00:00",
      staleHours: 120,
      staleDays: 5,
      wasRejected: true,
      draftUpdatedAt: "2026-12-05 18:00:00",
    };
    expect(formatSlotStaleLabel(slot)).toBe("已接 5 天");
    expect(formatSlotHoverTitle(slot)).toBe(
      "起算时间：2026-12-01 10:00:00 · 最近保存草稿：2026-12-05 18:00:00 · 该任务曾被打回",
    );
  });
});
