import { withQuery } from "@/api/queryString";
import { orgAdminRequest } from "@/api/request";

import type {
  GenerateJoinInviteCodeDTO,
  InviteCodeVO,
  JoinInviteCodeListDTO,
  JoinInviteCodeVO,
  JoinApplicationListDTO,
  JoinApplicationReviewDTO,
  JoinApplicationVO,
  DeletionRequestReviewDTO,
  DeletionRequestVO,
  MemberSubmitCountsVO,
  MemberClaimedTaskVO,
  OrganizationBaseTaskCreateDTO,
  OrganizationBaseTaskListDTO,
  OrganizationBaseTaskVO,
  OrganizationInfoVO,
  OrganizationMemberListDTO,
  OrganizationMemberVO,
  OrganizationPageResult,
  OrganizationProjectListDTO,
  OrganizationProjectVO,
  OrganizationResourceStatus,
  OrganizationTaskTemplateCreateDTO,
  OrganizationTaskTemplateDetailVO,
  OrganizationTaskTemplateListDTO,
  OrganizationTaskTemplateVO,
  OrganizationUpdateDTO,
  OrgFileEntriesVO,
  OrgFileProjectOption,
  OrgFileProjectQuery,
  OrgFileSortParams,
  OrgFileExpansionVO,
  OrgFileExpansionTarget,
  ProjectTypeCreateDTO,
  ProjectTypeListDTO,
  ProjectTypeUpdateDTO,
  ProjectTypeVO,
  OrganizationPresetFieldListDTO,
  OrganizationPresetFieldVO,
  OrganizationPresetFieldWriteDTO,
  OrganizationPresetTagListDTO,
  OrganizationPresetTagVO,
  OrganizationPresetTagWriteDTO,
  OrganizationSiteAdminVO,
  OrganizationSiteGroupSaveDTO,
  OrganizationSiteGroupVO,
  OrganizationSiteListDTO,
  OrganizationSiteSaveDTO,
  OrganizationSiteSettingsDTO,
  OrganizationSiteSettingsVO,
  OrgMemberAssignRolesDTO,
  OrgOverviewBaseTaskVO,
  OrgOverviewMemberListDTO,
  OrgOverviewMemberPageVO,
  OrgOverviewRangeQuery,
  OrgOverviewSummaryVO,
  OrgPermissionVO,
  OrgRoleBriefVO,
  OrgRoleSaveDTO,
  OrgRoleVO,
} from "@/types/organizationAdmin";

export type { OrganizationResourceStatus } from "@/types/organizationAdmin";

export async function getOrganizationInfo(): Promise<OrganizationInfoVO> {
  return orgAdminRequest("/orgadmin/organizations");
}

export async function updateOrganizationInfo(dto: OrganizationUpdateDTO): Promise<void> {
  await orgAdminRequest("/orgadmin/organizations", {
    method: "PUT",
    body: JSON.stringify(dto),
  });
}

export async function getOrganizationMembers(
  dto: OrganizationMemberListDTO,
): Promise<OrganizationPageResult<OrganizationMemberVO>> {
  return orgAdminRequest("/orgadmin/members", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function changeMemberStatus(
  memberId: string,
  status: OrganizationResourceStatus,
): Promise<void> {
  return orgAdminRequest(`/orgadmin/members/${memberId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function getMemberSubmitCounts(memberId: string): Promise<MemberSubmitCountsVO> {
  return orgAdminRequest(`/orgadmin/members/${memberId}/base-tasks/submit-counts`);
}

export async function getMemberClaimedTasks(memberId: string): Promise<MemberClaimedTaskVO> {
  return orgAdminRequest(`/orgadmin/members/${memberId}/claimed-tasks`);
}

export async function assignOrganizationMemberRoles(
  memberId: string,
  dto: OrgMemberAssignRolesDTO,
): Promise<OrgRoleBriefVO[]> {
  return orgAdminRequest(`/orgadmin/members/${memberId}/roles`, {
    method: "PUT",
    body: JSON.stringify(dto),
  });
}

export async function listOrgAssignablePermissions(): Promise<OrgPermissionVO[]> {
  return orgAdminRequest("/orgadmin/roles/permissions");
}

export async function listOrgRoles(): Promise<OrgRoleVO[]> {
  return orgAdminRequest("/orgadmin/roles");
}

export async function createOrgRole(dto: OrgRoleSaveDTO): Promise<OrgRoleVO> {
  return orgAdminRequest("/orgadmin/roles", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function updateOrgRole(roleId: string, dto: OrgRoleSaveDTO): Promise<OrgRoleVO> {
  return orgAdminRequest(`/orgadmin/roles/${roleId}`, {
    method: "PUT",
    body: JSON.stringify(dto),
  });
}

export async function deleteOrgRole(roleId: string): Promise<void> {
  return orgAdminRequest(`/orgadmin/roles/${roleId}`, {
    method: "DELETE",
  });
}

export async function getJoinApplications(
  dto: JoinApplicationListDTO,
): Promise<OrganizationPageResult<JoinApplicationVO>> {
  return orgAdminRequest("/orgadmin/members/applications", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function reviewJoinApplication(
  applicationId: string,
  dto: JoinApplicationReviewDTO,
): Promise<void> {
  return orgAdminRequest(`/orgadmin/members/applications/${applicationId}/review`, {
    method: "PUT",
    body: JSON.stringify(dto),
  });
}

export async function getDeletionRequests(
  pageNum: number,
  pageSize: number,
): Promise<OrganizationPageResult<DeletionRequestVO>> {
  return orgAdminRequest(
    withQuery("/orgadmin/deletion-requests", {
      pageNum,
      pageSize,
    }),
  );
}

export async function reviewDeletionRequest(
  requestId: string,
  dto: DeletionRequestReviewDTO,
): Promise<void> {
  return orgAdminRequest(`/orgadmin/deletion-requests/${requestId}`, {
    method: "PATCH",
    body: JSON.stringify(dto),
  });
}

export async function listJoinInviteCodes(
  dto: JoinInviteCodeListDTO,
): Promise<OrganizationPageResult<JoinInviteCodeVO>> {
  return orgAdminRequest("/orgadmin/members/invite-codes", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function createJoinInviteCode(dto: GenerateJoinInviteCodeDTO): Promise<InviteCodeVO> {
  return orgAdminRequest("/orgadmin/members/invite-codes/join-org", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function revokeJoinInviteCode(inviteId: string): Promise<void> {
  return orgAdminRequest(`/orgadmin/members/invite-codes/${inviteId}/revoke`, {
    method: "POST",
  });
}

export async function getOrganizationProjectTypes(
  dto: ProjectTypeListDTO,
): Promise<OrganizationPageResult<ProjectTypeVO>> {
  return orgAdminRequest(
    withQuery("/orgadmin/project-types", {
      keyword: dto.keyword,
      pageNum: dto.pageNum,
      pageSize: dto.pageSize,
      orderDir: dto.orderDir,
    }),
  );
}

export async function createOrganizationProjectType(dto: ProjectTypeCreateDTO): Promise<void> {
  return orgAdminRequest("/orgadmin/project-types", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function updateOrganizationProjectType(
  typeId: string,
  dto: ProjectTypeUpdateDTO,
): Promise<void> {
  return orgAdminRequest(`/orgadmin/project-types/${typeId}`, {
    method: "PUT",
    body: JSON.stringify(dto),
  });
}

export async function deleteOrganizationProjectType(typeId: string): Promise<void> {
  return orgAdminRequest(`/orgadmin/project-types/${typeId}`, {
    method: "DELETE",
  });
}

export async function changeProjectTypeStatus(
  typeId: string,
  status: OrganizationResourceStatus,
): Promise<void> {
  return orgAdminRequest(`/orgadmin/project-types/${typeId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function getOrganizationPresetTags(
  dto: OrganizationPresetTagListDTO,
): Promise<OrganizationPageResult<OrganizationPresetTagVO>> {
  return orgAdminRequest(
    withQuery("/orgadmin/preset-tags", {
      keyword: dto.keyword,
      pageNum: dto.pageNum,
      pageSize: dto.pageSize,
      orderDir: dto.orderDir,
    }),
  );
}

export async function createOrganizationPresetTag(
  dto: OrganizationPresetTagWriteDTO,
): Promise<void> {
  return orgAdminRequest("/orgadmin/preset-tags", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function updateOrganizationPresetTag(
  tagId: string,
  dto: OrganizationPresetTagWriteDTO,
): Promise<void> {
  return orgAdminRequest(`/orgadmin/preset-tags/${tagId}`, {
    method: "PUT",
    body: JSON.stringify(dto),
  });
}

export async function deleteOrganizationPresetTag(tagId: string): Promise<void> {
  return orgAdminRequest(`/orgadmin/preset-tags/${tagId}`, {
    method: "DELETE",
  });
}

export async function getOrganizationPresetFields(
  dto: OrganizationPresetFieldListDTO,
): Promise<OrganizationPageResult<OrganizationPresetFieldVO>> {
  return orgAdminRequest(
    withQuery("/orgadmin/preset-fields", {
      keyword: dto.keyword,
      pageNum: dto.pageNum,
      pageSize: dto.pageSize,
      orderDir: dto.orderDir,
    }),
  );
}

export async function createOrganizationPresetField(
  dto: OrganizationPresetFieldWriteDTO,
): Promise<void> {
  return orgAdminRequest("/orgadmin/preset-fields", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function updateOrganizationPresetField(
  fieldId: string,
  dto: OrganizationPresetFieldWriteDTO,
): Promise<void> {
  return orgAdminRequest(`/orgadmin/preset-fields/${fieldId}`, {
    method: "PUT",
    body: JSON.stringify(dto),
  });
}

export async function deleteOrganizationPresetField(fieldId: string): Promise<void> {
  return orgAdminRequest(`/orgadmin/preset-fields/${fieldId}`, {
    method: "DELETE",
  });
}

export function getOrganizationFileProjects(
  query: OrgFileProjectQuery,
): Promise<OrganizationPageResult<OrgFileProjectOption>> {
  return orgAdminRequest(withQuery("/orgadmin/files/projects", { ...query }));
}

export async function getOrganizationFiles(
  location: {
    view: "item" | "task";
    typeId?: string;
    projectId?: string;
    itemId?: string;
    taskId?: string;
  },
  page = 1,
  sort?: OrgFileSortParams,
): Promise<OrgFileEntriesVO> {
  const params = new URLSearchParams();
  if (location.view === "task") params.set("view", "task");
  if (location.typeId) params.set("typeId", location.typeId);
  if (location.projectId) params.set("projectId", location.projectId);
  if (location.itemId) params.set("itemId", location.itemId);
  if (location.taskId) params.set("taskId", location.taskId);
  if (sort && sort.sortBy !== "DEFAULT") {
    params.set("sortBy", sort.sortBy);
    params.set("orderDir", sort.orderDir);
  }
  if (page > 1) params.set("pageNum", String(page));
  const search = params.toString();
  return orgAdminRequest(`/orgadmin/files${search ? `?${search}` : ""}`);
}

export async function getOrganizationFileDownload(
  taskInstanceId: string,
  fileId: string,
  signal?: AbortSignal,
): Promise<{ readUrl: string; expireAt: number }> {
  return orgAdminRequest(`/orgadmin/files/tasks/${taskInstanceId}/attachments/${fileId}/download`, {
    signal,
  });
}

export async function expandOrganizationFiles(
  targets: OrgFileExpansionTarget[],
): Promise<OrgFileExpansionVO> {
  return orgAdminRequest("/orgadmin/files/expansions", {
    method: "POST",
    body: JSON.stringify({ targets }),
  });
}

export async function discardOrganizationFile(
  taskInstanceId: string,
  fileId: string,
  fieldKey: string,
): Promise<void> {
  const params = new URLSearchParams({ fieldKey });
  return orgAdminRequest(
    `/orgadmin/files/tasks/${taskInstanceId}/attachments/${fileId}?${params.toString()}`,
    { method: "DELETE" },
  );
}

export async function getOrganizationProjects(
  dto: OrganizationProjectListDTO,
): Promise<OrganizationPageResult<OrganizationProjectVO>> {
  return orgAdminRequest("/orgadmin/projects", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export type OrgMemberRole = "ORG_ADMIN" | "ORG_USER";

export async function changeMemberRole(memberId: string, orgRole: OrgMemberRole): Promise<void> {
  return orgAdminRequest(`/orgadmin/members/${memberId}/role`, {
    method: "PATCH",
    body: JSON.stringify({ orgRole }),
  });
}

export async function changeProjectStatus(
  projectId: string,
  status: OrganizationResourceStatus,
): Promise<void> {
  return orgAdminRequest(`/orgadmin/projects/${projectId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function changeTaskTemplateStatus(
  templateId: string,
  status: OrganizationResourceStatus,
): Promise<void> {
  return orgAdminRequest(`/orgadmin/task/template/${templateId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function createOrganizationBaseTask(
  dto: OrganizationBaseTaskCreateDTO,
): Promise<void> {
  return orgAdminRequest("/orgadmin/task/base", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function updateOrganizationBaseTask(
  taskId: string,
  dto: OrganizationBaseTaskCreateDTO,
): Promise<void> {
  return orgAdminRequest(`/orgadmin/task/base/${taskId}`, {
    method: "PUT",
    body: JSON.stringify(dto),
  });
}

export async function getOrganizationBaseTaskList(
  dto: OrganizationBaseTaskListDTO,
): Promise<OrganizationPageResult<OrganizationBaseTaskVO>> {
  return orgAdminRequest("/orgadmin/task/base/list", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function deleteOrganizationBaseTask(taskId: string): Promise<void> {
  return orgAdminRequest(`/orgadmin/task/base/${taskId}`, {
    method: "DELETE",
  });
}

export async function changeBaseTaskStatus(
  taskId: string,
  status: OrganizationResourceStatus,
): Promise<void> {
  return orgAdminRequest(`/orgadmin/task/base/${taskId}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export async function createOrganizationTaskTemplate(
  dto: OrganizationTaskTemplateCreateDTO,
): Promise<void> {
  return orgAdminRequest("/orgadmin/task/template", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function getOrganizationTaskTemplateList(
  dto: OrganizationTaskTemplateListDTO,
): Promise<OrganizationPageResult<OrganizationTaskTemplateVO>> {
  return orgAdminRequest("/orgadmin/task/template/list", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function getOrganizationTaskTemplate(
  templateId: string,
): Promise<OrganizationTaskTemplateDetailVO> {
  return orgAdminRequest(`/orgadmin/task/template/${templateId}`);
}

export async function updateOrganizationTaskTemplate(
  templateId: string,
  dto: OrganizationTaskTemplateCreateDTO,
): Promise<void> {
  return orgAdminRequest(`/orgadmin/task/template/${templateId}`, {
    method: "PUT",
    body: JSON.stringify(dto),
  });
}

export async function getOrganizationAdminSites(
  dto: OrganizationSiteListDTO,
): Promise<OrganizationPageResult<OrganizationSiteAdminVO>> {
  return orgAdminRequest(
    withQuery("/orgadmin/sites", {
      keyword: dto.keyword,
      pageNum: dto.pageNum,
      pageSize: dto.pageSize,
    }),
  );
}

export async function getOrganizationSiteGroups(): Promise<OrganizationSiteGroupVO[]> {
  return orgAdminRequest("/orgadmin/sites/groups");
}

export async function createOrganizationSiteGroup(
  dto: OrganizationSiteGroupSaveDTO,
): Promise<void> {
  return orgAdminRequest("/orgadmin/sites/groups", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function updateOrganizationSiteGroup(
  groupId: string,
  dto: OrganizationSiteGroupSaveDTO,
): Promise<void> {
  return orgAdminRequest(`/orgadmin/sites/groups/${groupId}`, {
    method: "PUT",
    body: JSON.stringify(dto),
  });
}

export async function deleteOrganizationSiteGroup(groupId: string): Promise<void> {
  return orgAdminRequest(`/orgadmin/sites/groups/${groupId}`, {
    method: "DELETE",
  });
}

export async function getOrganizationSiteSettings(): Promise<OrganizationSiteSettingsVO> {
  return orgAdminRequest("/orgadmin/sites/settings");
}

export async function updateOrganizationSiteSettings(
  dto: OrganizationSiteSettingsDTO,
): Promise<void> {
  return orgAdminRequest("/orgadmin/sites/settings", {
    method: "PUT",
    body: JSON.stringify(dto),
  });
}

export async function createOrganizationSite(dto: OrganizationSiteSaveDTO): Promise<void> {
  return orgAdminRequest("/orgadmin/sites", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function updateOrganizationSite(
  siteId: string,
  dto: OrganizationSiteSaveDTO,
): Promise<void> {
  return orgAdminRequest(`/orgadmin/sites/${siteId}`, {
    method: "PUT",
    body: JSON.stringify(dto),
  });
}

export async function changeOrganizationSiteStatus(
  siteId: string,
  status: OrganizationResourceStatus,
): Promise<void> {
  return orgAdminRequest(`/orgadmin/sites/${siteId}/status`, {
    method: "PUT",
    body: JSON.stringify({ status }),
  });
}

export async function deleteOrganizationSite(siteId: string): Promise<void> {
  return orgAdminRequest(`/orgadmin/sites/${siteId}`, {
    method: "DELETE",
  });
}

export async function getOrgOverviewSummary(
  params: OrgOverviewRangeQuery = {},
): Promise<OrgOverviewSummaryVO> {
  return orgAdminRequest(
    withQuery("/orgadmin/overview/summary", {
      startDate: params.startDate,
      endDate: params.endDate,
      typeId: params.typeId,
    }),
  );
}

export async function listOrgOverviewBaseTasks(
  params: OrgOverviewRangeQuery = {},
): Promise<OrgOverviewBaseTaskVO[]> {
  return orgAdminRequest(
    withQuery("/orgadmin/overview/base-tasks", {
      startDate: params.startDate,
      endDate: params.endDate,
      typeId: params.typeId,
    }),
  );
}

export async function listOrgOverviewMembers(
  dto: OrgOverviewMemberListDTO,
): Promise<OrgOverviewMemberPageVO> {
  return orgAdminRequest("/orgadmin/overview/members", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}
