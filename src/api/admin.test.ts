import { beforeEach, describe, expect, test, vi } from "vite-plus/test";

import {
  changeAdminOrganizationStatus,
  confirmAdminTotpSetup,
  createAdmin,
  createOrganizationInviteCode,
  disableAdminMfa,
  getAdminList,
  getAdminMfaStatus,
  getAdminOrganizations,
  getAdminUsers,
  getScheduledTasks,
  getStorageStats,
  initAdminTotpSetup,
  regenerateAdminRecoveryCodes,
  resetAdminAccountMfa,
  resetAdminUserMfa,
  triggerScheduledTask,
} from "@/api/admin";

const { adminRequest } = vi.hoisted(() => ({ adminRequest: vi.fn() }));

vi.mock("@/api/request", () => ({
  adminRequest,
}));

describe("admin api", () => {
  beforeEach(() => {
    adminRequest.mockReset();
    adminRequest.mockResolvedValue(undefined);
  });

  test("queries administrators with pagination", async () => {
    await getAdminList({ pageNum: 2, pageSize: 20 });

    expect(adminRequest).toHaveBeenCalledWith("/admin/admins/?pageNum=2&pageSize=20");
  });

  test("creates an administrator with the request body", async () => {
    await createAdmin({ username: "ops", password: "secret123" });

    expect(adminRequest).toHaveBeenCalledWith("/admin/admins/", {
      method: "POST",
      body: JSON.stringify({ username: "ops", password: "secret123" }),
    });
  });

  test("changes organization status and triggers a scheduled task", async () => {
    await changeAdminOrganizationStatus("org-1", "DISABLED");
    await triggerScheduledTask("cleanup", { executeTime: "2026-09-19T00:00:00Z" });

    expect(adminRequest).toHaveBeenNthCalledWith(1, "/admin/organizations/org-1/status", {
      method: "PATCH",
      body: JSON.stringify({ status: "DISABLED" }),
    });
    expect(adminRequest).toHaveBeenNthCalledWith(2, "/admin/scheduled-tasks/cleanup/trigger", {
      method: "POST",
      body: JSON.stringify({ executeTime: "2026-09-19T00:00:00Z" }),
    });
  });

  test("uses the correct endpoints for list and invite operations", async () => {
    await getAdminOrganizations({ orgName: "测试", pageNum: 1, pageSize: 10 });
    await createOrganizationInviteCode({ expiredAt: "2099-01-01 00:00:00" });
    await getScheduledTasks();

    expect(adminRequest).toHaveBeenNthCalledWith(
      1,
      "/admin/organizations/?orgName=%E6%B5%8B%E8%AF%95&pageNum=1&pageSize=10",
    );
    expect(adminRequest).toHaveBeenNthCalledWith(
      2,
      "/admin/organizations/invite-codes/create-org",
      {
        method: "POST",
        body: JSON.stringify({ expiredAt: "2099-01-01 00:00:00" }),
      },
    );
    expect(adminRequest).toHaveBeenNthCalledWith(3, "/admin/scheduled-tasks/");
  });

  test("queries storage stats by organization name and page", async () => {
    await getStorageStats({ orgName: "甲组", pageNum: 2, pageSize: 10 });
    await getStorageStats({ pageNum: 1, pageSize: 10 });

    expect(adminRequest).toHaveBeenNthCalledWith(
      1,
      "/admin/storage-stats/?orgName=%E7%94%B2%E7%BB%84&pageNum=2&pageSize=10",
    );
    expect(adminRequest).toHaveBeenNthCalledWith(2, "/admin/storage-stats/?pageNum=1&pageSize=10");
  });

  test("handles admin 2FA profile and reset endpoints", async () => {
    await getAdminMfaStatus();
    await initAdminTotpSetup("Admin123");
    await confirmAdminTotpSetup("setup-1", "123456");
    await regenerateAdminRecoveryCodes("654321");
    await disableAdminMfa({ password: "Admin123", method: "TOTP", code: "123456" });
    await getAdminUsers({ keyword: "alice", pageNum: 1, pageSize: 20 });
    await resetAdminUserMfa("100", "手机丢失");
    await resetAdminAccountMfa("2", "更换设备");

    expect(adminRequest).toHaveBeenNthCalledWith(1, "/admin/profile/mfa/status");
    expect(adminRequest).toHaveBeenNthCalledWith(2, "/admin/profile/mfa/totp/init", {
      method: "POST",
      body: JSON.stringify({ password: "Admin123" }),
    });
    expect(adminRequest).toHaveBeenNthCalledWith(3, "/admin/profile/mfa/totp/confirm", {
      method: "POST",
      body: JSON.stringify({ setupToken: "setup-1", code: "123456" }),
    });
    expect(adminRequest).toHaveBeenNthCalledWith(
      4,
      "/admin/profile/mfa/recovery-codes/regenerate",
      {
        method: "POST",
        body: JSON.stringify({ code: "654321" }),
      },
    );
    expect(adminRequest).toHaveBeenNthCalledWith(5, "/admin/profile/mfa/disable", {
      method: "POST",
      body: JSON.stringify({ password: "Admin123", method: "TOTP", code: "123456" }),
    });
    expect(adminRequest).toHaveBeenNthCalledWith(
      6,
      "/admin/users/?keyword=alice&pageNum=1&pageSize=20",
    );
    expect(adminRequest).toHaveBeenNthCalledWith(7, "/admin/users/100/mfa/reset", {
      method: "POST",
      body: JSON.stringify({ reason: "手机丢失" }),
    });
    expect(adminRequest).toHaveBeenNthCalledWith(8, "/admin/admins/2/mfa/reset", {
      method: "POST",
      body: JSON.stringify({ reason: "更换设备" }),
    });
  });
});
