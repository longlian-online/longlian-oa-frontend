// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import {
  ANALYTICS_EVENT_LABELS,
  ANALYTICS_PROPERTY_LABELS,
  formatAnalyticsEventData,
  formatAnalyticsEventName,
  formatBatchCountBucket,
  formatFileSizeBucket,
  formatStageCountBucket,
  hasSubmittedFileValue,
  identifyAnalyticsSession,
  normalizeFileExtension,
  resetAnalyticsSessionState,
  startAnalyticsSessionSync,
  summarizeWorkflowStages,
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

  test("buckets workflow stage counts, batch counts, and submission file presence", () => {
    expect(formatStageCountBucket(0)).toBe("1-2");
    expect(formatStageCountBucket(2)).toBe("1-2");
    expect(formatStageCountBucket(3)).toBe("3-5");
    expect(formatStageCountBucket(5)).toBe("3-5");
    expect(formatStageCountBucket(6)).toBe("6+");

    expect(formatBatchCountBucket(1)).toBe("1-10");
    expect(formatBatchCountBucket(10)).toBe("1-10");
    expect(formatBatchCountBucket(11)).toBe("11-50");
    expect(formatBatchCountBucket(50)).toBe("11-50");
    expect(formatBatchCountBucket(51)).toBe("50+");

    expect(summarizeWorkflowStages([{ sort: 1 }, { sort: 2 }, { sort: 3 }])).toEqual({
      stage_count_bucket: "3-5",
      has_parallel: false,
    });
    expect(summarizeWorkflowStages([{ sort: 1 }, { sort: 1 }, { sort: 2 }])).toEqual({
      stage_count_bucket: "1-2",
      has_parallel: true,
    });

    expect(hasSubmittedFileValue({ note: "ok", emptyFile: { fileId: "  " } })).toBe(false);
    expect(hasSubmittedFileValue({ note: "ok", archive: { fileId: "file-1" } })).toBe(true);
  });

  test("maps all event and property labels to unique concise Chinese names", () => {
    const eventLabels = Object.values(ANALYTICS_EVENT_LABELS);
    expect(eventLabels).toHaveLength(38);
    expect(new Set(eventLabels).size).toBe(eventLabels.length);
    for (const label of eventLabels) {
      expect(label.trim()).not.toBe("");
      expect(label.length).toBeLessThanOrEqual(50);
      expect(/[\u4e00-\u9fff]/.test(label)).toBe(true);
    }

    const propertyLabels = Object.values(ANALYTICS_PROPERTY_LABELS);
    expect(new Set(propertyLabels).size).toBe(propertyLabels.length);
    for (const label of propertyLabels) {
      expect(label.trim()).not.toBe("");
      expect(/[\u4e00-\u9fff]/.test(label)).toBe(true);
    }

    expect(formatAnalyticsEventName("task_claim")).toBe("接取任务");
    expect(
      formatAnalyticsEventData({
        org_id: "none",
        role: "CUSTOM_ROLE",
        file_ext: "none",
        size_bucket: "unknown",
        count_bucket: "unknown",
        stage_unlocked: true,
        has_file: false,
        source: "task_plaza",
        fail_reason: undefined,
      }),
    ).toEqual({
      组织ID: "无组织",
      角色: "CUSTOM_ROLE",
      文件格式: "无扩展名",
      文件大小: "未知",
      数量区间: "未知",
      阶段已解锁: "是",
      包含附件: "否",
      来源: "任务大厅",
    });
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

    expect(track).toHaveBeenLastCalledWith("在线预览附件", {
      组织ID: "12",
      角色: "组织成员",
      来源: "项目任务",
      文件格式: "docx",
      文件大小: "1-10MB",
      文件来源: "远程文件",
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

    expect(track).toHaveBeenLastCalledWith("附件预览失败", {
      组织ID: "34",
      角色: "组织所有者",
      来源: "组织文件库",
      文件格式: "zip",
      文件大小: ">50MB",
      文件来源: "远程文件",
      阶段: "预检",
      原因: "压缩包过大",
    });

    trackEvent("org_files_batch_download", {
      status: "start",
      view_mode: "item",
      count_bucket: "1-10",
    });

    expect(track).toHaveBeenLastCalledWith("批量下载组织文件", {
      组织ID: "34",
      角色: "组织所有者",
      状态: "开始",
      视图模式: "按项目",
      数量区间: "1-10",
    });
  });

  test("emits unauthenticated auth events with none/unknown tenant context", () => {
    const track = vi.fn();
    window.umami = { track };

    trackEvent("auth_login", {
      method: "password",
      result: "captcha_fail",
    });

    expect(track).toHaveBeenCalledWith("登录", {
      组织ID: "无组织",
      角色: "未知",
      方式: "密码登录",
      结果: "验证码失败",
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
    expect(identify).toHaveBeenLastCalledWith({ 组织ID: "12", 角色: "组织成员" });

    // Same org and role should not re-identify.
    expect(identifyAnalyticsSession()).toBe(false);
    expect(identify).toHaveBeenCalledTimes(1);

    // Switching organization should re-identify.
    saveCurrentOrganization("99", "admin");
    expect(identify).toHaveBeenCalledTimes(2);
    expect(identify).toHaveBeenLastCalledWith({ 组织ID: "99", 角色: "组织管理员" });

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
