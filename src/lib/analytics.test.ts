// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import {
  formatFileSizeBucket,
  identifyAnalyticsSession,
  normalizeFileExtension,
  resetAnalyticsSessionState,
  startAnalyticsSessionSync,
  trackEvent,
} from "./analytics";
import {
  clearAdminSession,
  clearSession,
  saveAdminSession,
  saveCurrentOrganization,
  saveSession,
} from "./session";

describe("analytics helpers", () => {
  test("normalizes file extensions safely without exposing file names", () => {
    expect(normalizeFileExtension("合同终版.PDF")).toBe("pdf");
    expect(normalizeFileExtension("dir/sub/draft.docx?token=secret#page=2")).toBe("docx");
    expect(normalizeFileExtension("无扩展名文件")).toBe("none");
    expect(normalizeFileExtension(".gitignore")).toBe("none");
    expect(normalizeFileExtension("archive.abcdefghijklmnopqrst")).toBe("abcdefghijklmnop");
  });

  test("buckets file sizes into low-cardinality ranges", () => {
    expect(formatFileSizeBucket(undefined)).toBe("unknown");
    expect(formatFileSizeBucket(-1)).toBe("unknown");
    expect(formatFileSizeBucket(Number.NaN)).toBe("unknown");
    expect(formatFileSizeBucket(0)).toBe("<1MB");
    expect(formatFileSizeBucket(1024 * 1024 - 1)).toBe("<1MB");
    expect(formatFileSizeBucket(1024 * 1024)).toBe("1-10MB");
    expect(formatFileSizeBucket(10 * 1024 * 1024)).toBe("10-50MB");
    expect(formatFileSizeBucket(50 * 1024 * 1024)).toBe("10-50MB");
    expect(formatFileSizeBucket(50 * 1024 * 1024 + 1)).toBe(">50MB");
  });
});

describe("analytics tracking & multi-tenant context", () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal("localStorage", {
      getItem: (key: string): string | null => storage.get(key) ?? null,
      setItem: (key: string, value: string): void => {
        storage.set(key, value);
      },
      removeItem: (key: string): boolean => storage.delete(key),
    });
    clearSession();
    clearAdminSession();
    resetAnalyticsSessionState();
    delete window.umami;
  });

  afterEach(() => {
    delete window.umami;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  test("fails silently when umami is missing or throws", () => {
    expect(() =>
      trackEvent("attachment_preview_click", {
        source: "project_attachment",
        file_ext: "pdf",
        size_bucket: "<1MB",
        origin: "remote",
      }),
    ).not.toThrow();

    window.umami = {
      track: vi.fn(() => {
        throw new Error("blocked");
      }),
      identify: vi.fn(() => {
        throw new Error("blocked");
      }),
    };

    saveSession({
      token: "tok-1",
      userId: "100",
      defaultOrgId: "12",
      role: "admin",
    });

    expect(() =>
      trackEvent("attachment_preview_click", {
        source: "project_attachment",
        file_ext: "pdf",
        size_bucket: "<1MB",
        origin: "remote",
      }),
    ).not.toThrow();
    expect(identifyAnalyticsSession()).toBe(false);
  });

  test("attaches current org_id and role automatically and updates on org switch", () => {
    const track = vi.fn();
    window.umami = { track };

    saveSession({
      token: "tok-1",
      userId: "100",
      defaultOrgId: "12",
      role: "member",
    });

    trackEvent("attachment_preview_click", {
      source: "workflow_task",
      file_ext: "docx",
      size_bucket: "1-10MB",
      origin: "remote",
    });

    expect(track).toHaveBeenLastCalledWith("attachment_preview_click", {
      org_id: "12",
      role: "member",
      source: "workflow_task",
      file_ext: "docx",
      size_bucket: "1-10MB",
      origin: "remote",
    });

    saveCurrentOrganization("34", "owner");

    trackEvent("attachment_preview_fail", {
      source: "org_files",
      file_ext: "zip",
      size_bucket: ">50MB",
      origin: "remote",
      stage: "precheck",
      reason: "archive_too_large",
    });

    expect(track).toHaveBeenLastCalledWith("attachment_preview_fail", {
      org_id: "34",
      role: "owner",
      source: "org_files",
      file_ext: "zip",
      size_bucket: ">50MB",
      origin: "remote",
      stage: "precheck",
      reason: "archive_too_large",
    });
  });

  test("does not emit user analytics events for platform-admin-only sessions", () => {
    const track = vi.fn();
    window.umami = { track };

    saveAdminSession({
      token: "admin-tok",
      adminId: "1",
      username: "root",
      role: "SUPER_ADMIN",
    });

    trackEvent("attachment_preview_click", {
      source: "project_attachment",
      file_ext: "pdf",
      size_bucket: "<1MB",
      origin: "remote",
    });

    expect(track).not.toHaveBeenCalled();
  });

  test("syncs umami.identify on login, org switch, and avoids duplicate calls", () => {
    const identify = vi.fn();
    window.umami = { identify };

    const stop = startAnalyticsSessionSync();
    expect(identify).not.toHaveBeenCalled();

    saveSession({
      token: "tok-1",
      userId: "100",
      defaultOrgId: "12",
      role: "member",
    });
    expect(identify).toHaveBeenCalledTimes(1);
    expect(identify).toHaveBeenLastCalledWith({ org_id: "12", role: "member" });

    // Same org and role should not re-identify.
    expect(identifyAnalyticsSession()).toBe(false);
    expect(identify).toHaveBeenCalledTimes(1);

    // Switching organization should re-identify.
    saveCurrentOrganization("99", "admin");
    expect(identify).toHaveBeenCalledTimes(2);
    expect(identify).toHaveBeenLastCalledWith({ org_id: "99", role: "admin" });

    // Clearing session resets state so re-login identifies again.
    clearSession();
    saveSession({
      token: "tok-2",
      userId: "100",
      defaultOrgId: "99",
      role: "admin",
    });
    expect(identify).toHaveBeenCalledTimes(3);

    stop();
  });
});
