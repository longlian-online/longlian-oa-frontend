import {
  getPresetFields,
  getPresetTags,
  getProjectAttachments,
  getProjectDetail,
  getProjectList,
  getProjectMaintainers,
  getProjectMembers,
  getProjectTypes,
  getProjectWorkflowPreset,
} from "@/api/planning";
import { getPlazaTaskTypes, getTaskPlaza } from "@/api/plaza";
import { getProjectItemList, getTaskTemplateOptions } from "@/api/projectItem";
import { getItemTaskFlow, getItemTaskInstances } from "@/api/workflowInstance";

import { isPlanningResourceNotFound, readPlanningResource } from "@/lib/planningResourceError";
import type { ApiQueryOptions } from "@/lib/apiQuery";
import type { TaskTemplateOptionVO } from "@/types/projectItem";
import type {
  PageResult,
  ProjectDetailInfoVO,
  ProjectInfoVO,
  ProjectListDTO,
  ProjectMaintainerListVO,
  ProjectMemberVO,
  PresetFieldVO,
  ProjectTypeInfoVO,
  PresetTagVO,
  ProjectWorkflowPresetVO,
} from "@/types/planning";
import type { ProjectAttachmentVO } from "@/types/projectAttachment";
import type { PlazaProjectGroup, PlazaSortBy, PlazaTaskTypeOption } from "@/types/plaza";
import type { ProjectItemListFilter, ProjectItemListVO } from "@/types/projectItem";
import type { ItemTaskFlowVO, ItemTaskInstanceVO } from "@/types/workflowInstance";

export const PLANNING_PAGE_SIZE = 12;
export const PROJECT_ITEMS_PAGE_SIZE = 20;
export const PROJECT_MEMBERS_PAGE_SIZE = 12;
export const PLAZA_PAGE_SIZE = 15;
export const DEFAULT_PROJECT_TIME_SORT: Required<Pick<ProjectListDTO, "sortByTime" | "orderDir">> =
  {
    sortByTime: "CREATE",
    orderDir: "DESC",
  };
export const DEFAULT_PLAZA_SORT: PlazaSortBy = "WAIT";

export function projectTypesQuery(): ApiQueryOptions<ProjectTypeInfoVO[]> {
  return {
    key: ["projectTypes"],
    queryFn: getProjectTypes,
    staleTime: 300_000,
    refetchOnWindowFocus: false,
  };
}

export function presetTagsQuery(): ApiQueryOptions<PresetTagVO[]> {
  return {
    key: ["presetTags"],
    queryFn: getPresetTags,
    staleTime: 300_000,
    refetchOnWindowFocus: false,
  };
}

export function presetFieldsQuery(): ApiQueryOptions<PresetFieldVO[]> {
  return {
    key: ["presetFields"],
    queryFn: getPresetFields,
    staleTime: 300_000,
    refetchOnWindowFocus: false,
  };
}

export function projectListQuery(
  pageNum = 1,
  keyword = "",
  selectedType = "all",
  timeSort = DEFAULT_PROJECT_TIME_SORT,
): ApiQueryOptions<PageResult<ProjectInfoVO>> {
  const params = {
    pageNum,
    pageSize: pageNum === 1 ? PLANNING_PAGE_SIZE - 1 : PLANNING_PAGE_SIZE,
    offset: pageNum === 1 ? undefined : PLANNING_PAGE_SIZE - 1 + (pageNum - 2) * PLANNING_PAGE_SIZE,
    keyword: keyword || undefined,
    projectType: selectedType === "all" ? undefined : selectedType,
    ...timeSort,
  };
  return {
    key: ["projects", "list", params],
    queryFn: () => getProjectList(params),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    keepPreviousData: true,
  };
}

export function taskTemplateOptionsQuery(): ApiQueryOptions<TaskTemplateOptionVO[]> {
  return {
    key: ["templateOptions"],
    queryFn: getTaskTemplateOptions,
    staleTime: 300_000,
    refetchOnWindowFocus: false,
  };
}

export function projectDetailQuery(
  projectId: string | undefined,
): ApiQueryOptions<ProjectDetailInfoVO> {
  return {
    key: ["projects", "detail", projectId],
    queryFn: () => readPlanningResource("project", () => getProjectDetail(projectId!)),
    throwOnError: isPlanningResourceNotFound,
    enabled: Boolean(projectId),
  };
}

export function projectAttachmentsQuery(
  projectId: string | undefined,
): ApiQueryOptions<ProjectAttachmentVO[]> {
  return {
    key: ["projects", "attachments", projectId],
    queryFn: () => readPlanningResource("project", () => getProjectAttachments(projectId!)),
    throwOnError: isPlanningResourceNotFound,
    enabled: Boolean(projectId),
  };
}

export function projectWorkflowPresetQuery(
  projectId: string | undefined,
  enabled = true,
): ApiQueryOptions<ProjectWorkflowPresetVO> {
  return {
    key: ["projects", "workflowPreset", projectId],
    queryFn: () => readPlanningResource("project", () => getProjectWorkflowPreset(projectId!)),
    throwOnError: isPlanningResourceNotFound,
    enabled: Boolean(projectId) && enabled,
  };
}

export function projectMembersQuery(
  projectId: string,
  pageNum = 1,
): ApiQueryOptions<PageResult<ProjectMemberVO>> {
  return {
    key: ["projects", "members", projectId, pageNum],
    queryFn: () => getProjectMembers(projectId, pageNum, PROJECT_MEMBERS_PAGE_SIZE),
    enabled: Boolean(projectId),
    keepPreviousData: true,
  };
}

export function projectMaintainersQuery(
  projectId: string | undefined,
  enabled = true,
): ApiQueryOptions<ProjectMaintainerListVO> {
  return {
    key: ["projects", "maintainers", projectId],
    queryFn: () => getProjectMaintainers(projectId!),
    enabled: Boolean(projectId) && enabled,
  };
}

export function projectItemsQuery(
  projectId: string,
  pageNum = 1,
  status: ProjectItemListFilter | "" = "IN_PROGRESS",
): ApiQueryOptions<PageResult<ProjectItemListVO>> {
  const params = {
    pageNum,
    pageSize: PROJECT_ITEMS_PAGE_SIZE,
    status,
    sortBy: "MANUAL" as const,
  };
  return {
    key: ["items", "list", projectId, params],
    queryFn: () => readPlanningResource("project", () => getProjectItemList(projectId, params)),
    throwOnError: isPlanningResourceNotFound,
    enabled: Boolean(projectId),
    keepPreviousData: true,
  };
}

export function plazaStageScope(searchParams: URLSearchParams): "CURRENT" | "ALL" {
  return searchParams.get("stageScope") === "CURRENT" ? "CURRENT" : "ALL";
}

export function plazaListQuery(
  stageScope: "CURRENT" | "ALL",
  pageNum = 1,
  keyword = "",
  selectedType = "all",
  sortBy = DEFAULT_PLAZA_SORT,
  selectedTaskType = "all",
): ApiQueryOptions<PageResult<PlazaProjectGroup>> {
  const params = {
    pageNum,
    pageSize: PLAZA_PAGE_SIZE,
    keyword: keyword || undefined,
    projectType: selectedType === "all" ? undefined : selectedType,
    baseTaskId: selectedTaskType === "all" ? undefined : selectedTaskType,
    sortBy,
    stageScope,
  };
  return {
    key: ["plaza", "list", params],
    queryFn: () => getTaskPlaza(params),
    keepPreviousData: true,
  };
}

export function plazaTaskTypesQuery(): ApiQueryOptions<PlazaTaskTypeOption[]> {
  return {
    key: ["plaza", "taskTypes"],
    queryFn: getPlazaTaskTypes,
    staleTime: 300_000,
    refetchOnWindowFocus: false,
  };
}

export function itemFlowQuery(itemId: string): ApiQueryOptions<ItemTaskFlowVO> {
  return {
    key: ["flow", itemId],
    queryFn: () => readPlanningResource("item", () => getItemTaskFlow(itemId)),
    throwOnError: isPlanningResourceNotFound,
    enabled: Boolean(itemId),
    staleTime: 0,
    // loader 每次进入都获取最新数据，挂载时直接复用，避免再发一次请求。
    refetchOnMount: false,
  };
}

export function itemInstancesQuery(itemId: string): ApiQueryOptions<ItemTaskInstanceVO[]> {
  return {
    key: ["instances", itemId],
    queryFn: () => readPlanningResource("item", () => getItemTaskInstances(itemId)),
    throwOnError: isPlanningResourceNotFound,
    enabled: Boolean(itemId),
    staleTime: 0,
    refetchOnMount: false,
  };
}
