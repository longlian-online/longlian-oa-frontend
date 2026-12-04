import { expect, test } from "vite-plus/test";

import {
  getOrgMutedSummary,
  hasOrgNotificationConfig,
  isGlobalEmailEnabled,
  isGlobalKindEnabled,
  isOrgEmailEnabled,
  isOrgKindEnabled,
  mergeUserConfig,
} from "@/lib/notificationPreferences";

test("默认缺省和非布尔值均视为开启", (): void => {
  expect(isGlobalEmailEnabled({})).toBe(true);
  expect(isGlobalEmailEnabled({ emailNotificationsEnabled: "false" })).toBe(true);
  expect(isGlobalEmailEnabled({ emailNotificationsEnabled: false })).toBe(false);

  expect(isGlobalKindEnabled({}, "TASK_READY")).toBe(true);
  expect(isGlobalKindEnabled({ notificationKinds: [] }, "TASK_READY")).toBe(true);
  expect(isGlobalKindEnabled({ notificationKinds: { TASK_READY: false } }, "TASK_READY")).toBe(
    false,
  );

  expect(isOrgEmailEnabled({}, "10")).toBe(true);
  expect(
    isOrgEmailEnabled(
      { organizationNotifications: { "10": { emailNotificationsEnabled: false } } },
      "10",
    ),
  ).toBe(false);

  expect(isOrgKindEnabled({}, "10", "TASK_READY")).toBe(true);
  expect(
    isOrgKindEnabled(
      { organizationNotifications: { "10": { notificationKinds: { TASK_READY: false } } } },
      "10",
      "TASK_READY",
    ),
  ).toBe(false);
});

test("组织静音摘要与配置存在性判定", (): void => {
  expect(hasOrgNotificationConfig({}, "10")).toBe(false);
  expect(getOrgMutedSummary({}, "10")).toBeNull();

  const orgMuted = {
    organizationNotifications: {
      "10": { emailNotificationsEnabled: false },
      "20": {
        notificationKinds: { TASK_READY: false, ITEM_COMPLETED: false, TASK_ASSIGNED: true },
      },
      "30": { emailNotificationsEnabled: true },
    },
  };
  expect(hasOrgNotificationConfig(orgMuted, "10")).toBe(true);
  expect(getOrgMutedSummary(orgMuted, "10")).toBe("已关闭全部邮件");
  expect(getOrgMutedSummary(orgMuted, "20")).toBe("已关闭 2 项");
  expect(getOrgMutedSummary(orgMuted, "30")).toBeNull();
});

test("mergeUserConfig 按 RFC 7396 递归合并嵌套对象并按 null 删键", (): void => {
  const initial = {
    emailNotificationsEnabled: true,
    notificationKinds: { TASK_READY: false },
    organizationNotifications: {
      "10": { emailNotificationsEnabled: false },
      "20": { notificationKinds: { TASK_READY: false } },
    },
  };

  const patched = mergeUserConfig(initial, {
    organizationNotifications: {
      "20": { notificationKinds: { ITEM_COMPLETED: false } },
    },
  });
  expect(patched).toEqual({
    emailNotificationsEnabled: true,
    notificationKinds: { TASK_READY: false },
    organizationNotifications: {
      "10": { emailNotificationsEnabled: false },
      "20": { notificationKinds: { TASK_READY: false, ITEM_COMPLETED: false } },
    },
  });

  const reset = mergeUserConfig(patched, {
    organizationNotifications: {
      "10": null,
    },
  });
  expect(reset).toEqual({
    emailNotificationsEnabled: true,
    notificationKinds: { TASK_READY: false },
    organizationNotifications: {
      "20": { notificationKinds: { TASK_READY: false, ITEM_COMPLETED: false } },
    },
  });
});
