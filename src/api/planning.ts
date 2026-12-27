import { request } from "@/api/request";

import type {
  PageResult,
  ProjectCreateDTO,
  ProjectDetailInfoVO,
  ProjectInfoVO,
  ProjectListDTO,
  ProjectMaintainerListVO,
  ProjectMemberVO,
  ProjectTypeInfoVO,
  PresetFieldVO,
  PresetTagVO,
  ProjectUpdateDTO,
  ProjectWorkflowPresetUpdateDTO,
  ProjectWorkflowPresetVO,
} from "@/types/planning";
import type { ProjectAttachmentDownloadVO, ProjectAttachmentVO } from "@/types/projectAttachment";

function toQueryString(params: Record<string, string | number | undefined>): string {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") {
      searchParams.set(key, String(value));
    }
  });
  const queryString = searchParams.toString();
  return queryString ? `?${queryString}` : "";
}

export async function getProjectTypes(): Promise<ProjectTypeInfoVO[]> {
  const result = await request<PageResult<ProjectTypeInfoVO> | ProjectTypeInfoVO[]>(
    "/projects/types",
  );
  return Array.isArray(result) ? result : result.list;
}

export async function getPresetTags(): Promise<PresetTagVO[]> {
  return request("/preset-tags");
}

export async function getPresetFields(): Promise<PresetFieldVO[]> {
  return request("/preset-fields");
}

export async function getProjectList(dto: ProjectListDTO): Promise<PageResult<ProjectInfoVO>> {
  return request(
    `/projects${toQueryString({ keyword: dto.keyword, projectType: dto.projectType, pageNum: dto.pageNum, pageSize: dto.pageSize, offset: dto.offset, sortByTime: dto.sortByTime, orderDir: dto.orderDir })}`,
  );
}

export async function getProjectDetail(projectId: number | string): Promise<ProjectDetailInfoVO> {
  return request(`/projects/${projectId}`);
}

export async function getProjectMembers(
  projectId: string,
  pageNum: number,
  pageSize: number,
): Promise<PageResult<ProjectMemberVO>> {
  return request(`/projects/${projectId}/members${toQueryString({ pageNum, pageSize })}`);
}

export async function createProject(dto: ProjectCreateDTO): Promise<void> {
  return request("/projects", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function updateProject(
  projectId: number | string,
  dto: ProjectUpdateDTO,
): Promise<void> {
  return request(`/projects/${projectId}`, {
    method: "PUT",
    body: JSON.stringify(dto),
  });
}

export async function addProjectToWorkshop(projectId: number | string): Promise<void> {
  return request(`/projects/${projectId}/workshop`, {
    method: "POST",
  });
}

export async function removeProjectFromWorkshop(projectId: number | string): Promise<void> {
  return request(`/projects/${projectId}/workshop`, {
    method: "DELETE",
  });
}

export async function deleteProject(projectId: number | string): Promise<void> {
  return request(`/projects/${projectId}`, {
    method: "DELETE",
  });
}

export async function transferProjectLeader(
  projectId: number | string,
  leaderId: string,
): Promise<void> {
  return request(`/projects/${projectId}/leader`, {
    method: "PUT",
    body: JSON.stringify({ leaderId }),
  });
}

export async function getProjectMaintainers(
  projectId: number | string,
): Promise<ProjectMaintainerListVO> {
  return request(`/projects/${projectId}/maintainers`);
}

export async function addProjectMaintainer(
  projectId: number | string,
  userId: string,
): Promise<void> {
  return request(`/projects/${projectId}/maintainers`, {
    method: "POST",
    body: JSON.stringify({ userId }),
  });
}

export async function removeProjectMaintainer(
  projectId: number | string,
  userId: string,
): Promise<void> {
  return request(`/projects/${projectId}/maintainers/${userId}`, {
    method: "DELETE",
  });
}

export async function createProjectDeletionRequest(
  projectId: number | string,
  reason: string,
): Promise<void> {
  return request(`/projects/${projectId}/deletion-requests`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });
}

export async function getProjectAttachments(
  projectId: number | string,
): Promise<ProjectAttachmentVO[]> {
  return request(`/projects/${projectId}/attachments`);
}

export async function createProjectAttachment(
  projectId: number | string,
  fileId: string,
): Promise<void> {
  return request(`/projects/${projectId}/attachments`, {
    method: "POST",
    body: JSON.stringify({ fileId }),
  });
}

export async function deleteProjectAttachment(
  projectId: number | string,
  attachmentId: string,
): Promise<void> {
  return request(`/projects/${projectId}/attachments/${attachmentId}`, {
    method: "DELETE",
  });
}

export async function getProjectAttachmentDownload(
  projectId: number | string,
  attachmentId: string,
  signal?: AbortSignal,
): Promise<ProjectAttachmentDownloadVO> {
  return request(`/projects/${projectId}/attachments/${attachmentId}/download`, { signal });
}

export async function getProjectWorkflowPreset(
  projectId: number | string,
): Promise<ProjectWorkflowPresetVO> {
  return request(`/projects/${projectId}/workflow-preset`);
}

export async function updateProjectWorkflowPreset(
  projectId: number | string,
  dto: ProjectWorkflowPresetUpdateDTO,
): Promise<void> {
  return request(`/projects/${projectId}/workflow-preset`, {
    method: "PUT",
    body: JSON.stringify(dto),
  });
}
