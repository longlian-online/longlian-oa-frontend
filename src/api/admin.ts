import { withQuery } from "@/api/queryString";
import { adminRequest } from "@/api/request";
import type {
  AdminCreateDTO,
  AdminInviteCodeVO,
  AdminListDTO,
  AdminMfaDisableVO,
  AdminOrganizationListDTO,
  AdminOrganizationVO,
  AdminPageResult,
  AdminUserListDTO,
  AdminUserSecurityVO,
  AdminVO,
  MfaRecoveryCodesVO,
  MfaStatusVO,
  MfaTotpInitVO,
  ScheduleTriggerDTO,
  ScheduledTaskVO,
  StorageStatsQueryDTO,
  StorageStatsVO,
} from "@/types/admin";
import type { MfaVerifyMethod } from "@/types/auth";
import type { GenerateInviteCodeDTO, OrganizationResourceStatus } from "@/types/organizationAdmin";

export async function getAdminList(dto: AdminListDTO): Promise<AdminPageResult<AdminVO>> {
  return adminRequest(
    withQuery("/admin/admins/", {
      pageNum: dto.pageNum,
      pageSize: dto.pageSize,
    }),
  );
}

export async function createAdmin(dto: AdminCreateDTO): Promise<string> {
  return adminRequest("/admin/admins/", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function deleteAdmin(adminId: string): Promise<void> {
  return adminRequest(`/admin/admins/${adminId}`, {
    method: "DELETE",
  });
}

export async function getAdminOrganizations(
  dto: AdminOrganizationListDTO,
): Promise<AdminPageResult<AdminOrganizationVO>> {
  return adminRequest(
    withQuery("/admin/organizations/", {
      orgName: dto.orgName,
      startCreateTime: dto.startCreateTime,
      endCreateTime: dto.endCreateTime,
      pageNum: dto.pageNum,
      pageSize: dto.pageSize,
      orderDir: dto.orderDir,
    }),
  );
}

export async function changeAdminOrganizationStatus(
  orgId: string,
  status: OrganizationResourceStatus,
): Promise<void> {
  return adminRequest(`/admin/organizations/${orgId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function createOrganizationInviteCode(
  dto: GenerateInviteCodeDTO,
): Promise<AdminInviteCodeVO> {
  return adminRequest("/admin/organizations/invite-codes/create-org", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function getScheduledTasks(): Promise<ScheduledTaskVO[]> {
  return adminRequest("/admin/scheduled-tasks/");
}

export async function triggerScheduledTask(
  taskName: string,
  dto: ScheduleTriggerDTO = {},
): Promise<void> {
  return adminRequest(`/admin/scheduled-tasks/${encodeURIComponent(taskName)}/trigger`, {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function getStorageStats(
  dto: StorageStatsQueryDTO,
): Promise<AdminPageResult<StorageStatsVO>> {
  return adminRequest(
    withQuery("/admin/storage-stats/", {
      orgName: dto.orgName,
      pageNum: dto.pageNum,
      pageSize: dto.pageSize,
    }),
  );
}

export async function getAdminMfaStatus(): Promise<MfaStatusVO> {
  return adminRequest("/admin/profile/mfa/status");
}

export async function initAdminTotpSetup(password: string): Promise<MfaTotpInitVO> {
  return adminRequest("/admin/profile/mfa/totp/init", {
    method: "POST",
    body: JSON.stringify({ password }),
  });
}

export async function confirmAdminTotpSetup(
  setupToken: string,
  code: string,
): Promise<MfaRecoveryCodesVO> {
  return adminRequest("/admin/profile/mfa/totp/confirm", {
    method: "POST",
    body: JSON.stringify({ setupToken, code }),
  });
}

export async function regenerateAdminRecoveryCodes(code: string): Promise<MfaRecoveryCodesVO> {
  return adminRequest("/admin/profile/mfa/recovery-codes/regenerate", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

export async function disableAdminMfa(dto: {
  password: string;
  method: MfaVerifyMethod;
  code: string;
}): Promise<AdminMfaDisableVO> {
  return adminRequest("/admin/profile/mfa/disable", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function getAdminUsers(
  dto: AdminUserListDTO,
): Promise<AdminPageResult<AdminUserSecurityVO>> {
  return adminRequest(
    withQuery("/admin/users/", {
      keyword: dto.keyword,
      pageNum: dto.pageNum,
      pageSize: dto.pageSize,
    }),
  );
}

export async function resetAdminUserMfa(userId: string, reason: string): Promise<void> {
  return adminRequest(`/admin/users/${userId}/mfa/reset`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export async function resetAdminAccountMfa(adminId: string, reason: string): Promise<void> {
  return adminRequest(`/admin/admins/${adminId}/mfa/reset`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}
