import { withQuery } from "@/api/queryString";
import { adminRequest } from "@/api/request";
import type {
  AdminCreateDTO,
  AdminInviteCodeVO,
  AdminListDTO,
  AdminOrganizationListDTO,
  AdminOrganizationVO,
  AdminOrgPermissionCreateDTO,
  AdminOrgPermissionQueryDTO,
  AdminOrgPermissionUpdateDTO,
  AdminPageResult,
  AdminVO,
  ScheduleTriggerDTO,
  ScheduledTaskVO,
  StorageStatsQueryDTO,
  StorageStatsVO,
} from "@/types/admin";
import type {
  GenerateInviteCodeDTO,
  OrganizationResourceStatus,
  OrgPermissionVO,
} from "@/types/organizationAdmin";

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

export async function listAdminOrgPermissions(
  dto: AdminOrgPermissionQueryDTO = {},
): Promise<OrgPermissionVO[]> {
  return adminRequest(
    withQuery("/admin/org-permissions/", {
      keyword: dto.keyword,
      groupName: dto.groupName,
      status: dto.status,
    }),
  );
}

export async function createAdminOrgPermission(
  dto: AdminOrgPermissionCreateDTO,
): Promise<OrgPermissionVO> {
  return adminRequest("/admin/org-permissions/", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function updateAdminOrgPermission(
  id: string,
  dto: AdminOrgPermissionUpdateDTO,
): Promise<OrgPermissionVO> {
  return adminRequest(`/admin/org-permissions/${id}`, {
    method: "PUT",
    body: JSON.stringify(dto),
  });
}

export async function updateAdminOrgPermissionStatus(
  id: string,
  status: OrganizationResourceStatus,
): Promise<void> {
  return adminRequest(`/admin/org-permissions/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function deleteAdminOrgPermission(id: string): Promise<void> {
  return adminRequest(`/admin/org-permissions/${id}`, {
    method: "DELETE",
  });
}
