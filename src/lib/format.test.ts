import { describe, expect, test } from "vite-plus/test";

import {
  clampPercent,
  firstGraphemes,
  formatBuildTime,
  formatBytes,
  formatDate,
  formatDurationMs,
  formatNumber,
  formatPercent,
  formatStorageUsage,
  middleTruncate,
  middleTruncateFileName,
} from "./format";

describe("formatDate", () => {
  test("formats empty and invalid values consistently", () => {
    expect(formatDate()).toBe("—");
    expect(formatDate("invalid")).toBe("invalid");
  });
});

describe("formatBuildTime", () => {
  test("formats local time to minute precision", () => {
    const time = new Date(2026, 9, 19, 10, 30, 59).toISOString();
    expect(formatBuildTime(time)).toBe("2026-10-19 10:30");
  });

  test("formats local midnight as 00:00", () => {
    const midnight = new Date(2026, 9, 19, 0, 0).toISOString();
    expect(formatBuildTime(midnight)).toBe("2026-10-19 00:00");
  });

  test.each([undefined, null, "", "   ", "invalid"])("shows unknown for %s", (value) => {
    expect(formatBuildTime(value)).toBe("未知");
  });
});

describe("formatBytes", () => {
  test("keeps byte counts exact and steps units at 1024", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(-1)).toBe("0 B");
    expect(formatBytes(Number.NaN)).toBe("0 B");
    expect(formatBytes(1023)).toBe("1023 B");
    expect(formatBytes(1024)).toBe("1 KB");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(1024 ** 2)).toBe("1 MB");
    expect(formatBytes(1_048_560)).toBe("1 MB");
    expect(formatBytes(1024 ** 5)).toBe("1 PB");
  });
});

describe("formatStorageUsage", () => {
  test("collapses an empty state and keeps a file with no measured size", () => {
    expect(formatStorageUsage(0, 0)).toBe("0");
    expect(formatStorageUsage(0, Number.NaN)).toBe("0");
    expect(formatStorageUsage(2, 0)).toBe("2 · 0 B");
    expect(formatStorageUsage(1, 1536)).toBe("1 · 1.5 KB");
    expect(formatStorageUsage(1284, 1536)).toBe("1,284 · 1.5 KB");
  });
});

describe("break-ui formatting helpers", () => {
  test("firstGraphemes preserves emoji and trims whitespace", () => {
    expect(firstGraphemes("🦊 Fox")).toBe("🦊");
    expect(firstGraphemes("👩🏽‍💻 Priya")).toBe("👩🏽‍💻");
    expect(firstGraphemes("  Sam   Lee ")).toBe("S");
    expect(firstGraphemes("   ", 1, "?")).toBe("?");
    expect(firstGraphemes("A🎬企划", 2)).toBe("A🎬");
  });

  test("middleTruncateFileName preserves extension and tail", () => {
    const out = middleTruncateFileName(
      "Q3 Board Deck — FINAL (revised) v12 [approved by legal].pdf",
      32,
    );
    expect(out.endsWith(".pdf")).toBe(true);
    expect(out).toContain("…");
    expect(out.length).toBeLessThanOrEqual(34);
  });

  test("middleTruncate, formatNumber, formatPercent, clampPercent, formatDurationMs", () => {
    expect(middleTruncate("SHORT1", 20)).toBe("SHORT1");
    expect(middleTruncate("INVITE2026NORTHWINDHOLDINGS9F8E7D6C5B4A", 18, 6)).toBe(
      "INVITE2026N…6C5B4A",
    );
    expect(formatNumber(1284)).toBe("1,284");
    expect(clampPercent(142)).toBe(100);
    expect(clampPercent(-5)).toBe(0);
    expect(formatPercent(66.666667)).toBe("66.7%");
    expect(formatDurationMs(142)).toBe("142 ms");
    expect(formatDurationMs(12840)).toBe("12.8 s");
    expect(formatDurationMs(1_284_000)).toBe("21m 24s");
  });
});
