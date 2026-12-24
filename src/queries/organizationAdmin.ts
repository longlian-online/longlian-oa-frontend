import * as orgAdminApi from "@/api/organizationAdmin";
import {
  getDeletionRequests,
  getJoinApplications,
  getMemberClaimedTasks,
  listJoinInviteCodes,
  getOrganizationBaseTaskList,
  getOrganizationInfo,
  getOrganizationMembers,
  getOrganizationFiles,
  getOrganizationProjects,
  getOrganizationProjectTypes,
  getOrganizationPresetFields,
  getOrganizationPresetTags,
  getOrganizationTaskTemplate,
  getOrganizationTaskTemplateList,
} from "@/api/organizationAdmin";
import type { ApiQueryOptions } from "@/lib/apiQuery";
import {
  MEMBER_LIST_DEFAULTS,
  type MemberListFilters,
} from "@/pages/dashboard/org-admin/memberListFilters";
import type {
  DeletionRequestVO,
  JoinApplicationVO,
  JoinInviteCodeStatus,
  JoinInviteCodeVO,
  MemberClaimedTaskVO,
  OrganizationBaseTaskVO,
  OrganizationInfoVO,
  OrganizationMemberVO,
  OrganizationPageResult,
  OrganizationProjectVO,
  OrgFileEntriesVO,
  OrgFileProjectOption,
  OrgFileProjectQuery,
  OrgFileSortParams,
  OrganizationTaskTemplateDetailVO,
  OrganizationTaskTemplateVO,
  OrganizationPresetFieldVO,
  OrganizationPresetTagVO,
  OrganizationSiteAdminVO,
  OrganizationSiteGroupVO,
  OrganizationSiteSettingsVO,
  OrgOverviewBaseTaskVO,
  OrgOverviewMemberListDTO,
  OrgOverviewMemberPageVO,
  OrgOverviewRangeQuery,
  OrgOverviewSummaryVO,
  ProjectTypeVO,
} from "@/types/organizationAdmin";

export const ORGANIZATION_ADMIN_PAGE_SIZE = 20;
export const ORGANIZATION_ADMIN_CARD_PAGE_SIZE = 12;

export function organizationMembersQuery(
  appliedFilters: MemberListFilters = MEMBER_LIST_DEFAULTS,
  page = 1,
): ApiQueryOptions<OrganizationPageResult<OrganizationMemberVO>> {
  return {
    key: ["members", "management", appliedFilters, page],
    queryFn: () =>
      getOrganizationMembers({
        pageNum: page,
        pageSize: ORGANIZATION_ADMIN_PAGE_SIZE,
        keyword: appliedFilters.keyword || undefined,
        startJoinedTime: appliedFilters.startJoinedTime || undefined,
        endJoinedTime: appliedFilters.endJoinedTime || undefined,
        orderDir: appliedFilters.orderDir,
      }),
    keepPreviousData: true,
  };
}

export function memberClaimedTasksQuery(
  memberId: string | null,
): ApiQueryOptions<MemberClaimedTaskVO> {
  return {
    key: ["memberClaimedTasks", memberId],
    queryFn: () => getMemberClaimedTasks(memberId!),
    enabled: Boolean(memberId),
  };
}

export function organizationInviteCodesQuery(
  status: JoinInviteCodeStatus | "",
  page = 1,
): ApiQueryOptions<OrganizationPageResult<JoinInviteCodeVO>> {
  return {
    key: ["joinInviteCodes", "management", status, page],
    queryFn: () =>
      listJoinInviteCodes({
        pageNum: page,
        pageSize: ORGANIZATION_ADMIN_PAGE_SIZE,
        status: status || undefined,
      }),
    keepPreviousData: true,
  };
}

export function organizationApplicationsQuery(
  keyword = "",
  page = 1,
): ApiQueryOptions<OrganizationPageResult<JoinApplicationVO>> {
  return {
    key: ["applications", "management", keyword, page],
    queryFn: () =>
      getJoinApplications({
        pageNum: page,
        pageSize: ORGANIZATION_ADMIN_PAGE_SIZE,
        keyword: keyword || undefined,
        orderDir: "DESC",
      }),
    keepPreviousData: true,
  };
}

export function organizationDeletionRequestsQuery(
  page = 1,
): ApiQueryOptions<OrganizationPageResult<DeletionRequestVO>> {
  return {
    key: ["deletionRequests", "management", page],
    queryFn: () => getDeletionRequests(page, ORGANIZATION_ADMIN_PAGE_SIZE),
    keepPreviousData: true,
  };
}

export function organizationProjectTypesQuery(
  keyword = "",
  page = 1,
): ApiQueryOptions<OrganizationPageResult<ProjectTypeVO>> {
  return {
    key: ["projectTypes", "management", keyword, page],
    queryFn: () =>
      getOrganizationProjectTypes({
        keyword: keyword || undefined,
        pageNum: page,
        pageSize: ORGANIZATION_ADMIN_PAGE_SIZE,
        orderDir: "DESC",
      }),
    keepPreviousData: true,
  };
}

export function organizationPresetTagsQuery(
  keyword = "",
  page = 1,
): ApiQueryOptions<OrganizationPageResult<OrganizationPresetTagVO>> {
  return {
    key: ["presetTags", "management", keyword, page],
    queryFn: () =>
      getOrganizationPresetTags({
        keyword: keyword || undefined,
        pageNum: page,
        pageSize: ORGANIZATION_ADMIN_PAGE_SIZE,
        orderDir: "DESC",
      }),
    keepPreviousData: true,
  };
}

export function organizationPresetFieldsQuery(
  keyword = "",
  page = 1,
): ApiQueryOptions<OrganizationPageResult<OrganizationPresetFieldVO>> {
  return {
    key: ["presetFields", "management", keyword, page],
    queryFn: () =>
      getOrganizationPresetFields({
        keyword: keyword || undefined,
        pageNum: page,
        pageSize: ORGANIZATION_ADMIN_PAGE_SIZE,
        orderDir: "DESC",
      }),
    keepPreviousData: true,
  };
}

export function organizationProjectsQuery(
  keyword = "",
  page = 1,
): ApiQueryOptions<OrganizationPageResult<OrganizationProjectVO>> {
  return {
    key: ["projects", "management", keyword, page],
    queryFn: () =>
      getOrganizationProjects({
        keyword: keyword || undefined,
        pageNum: page,
        pageSize: ORGANIZATION_ADMIN_PAGE_SIZE,
      }),
    keepPreviousData: true,
  };
}

export function organizationTemplatesQuery(
  keyword = "",
  page = 1,
): ApiQueryOptions<OrganizationPageResult<OrganizationTaskTemplateVO>> {
  const params = { keyword, pageNum: page, pageSize: ORGANIZATION_ADMIN_CARD_PAGE_SIZE };
  return {
    key: ["templates", "management", params],
    queryFn: () => getOrganizationTaskTemplateList(params),
    keepPreviousData: true,
  };
}

export function organizationTemplateBaseTasksQuery(): ApiQueryOptions<
  OrganizationPageResult<OrganizationBaseTaskVO>
> {
  const params = {
    pageNum: 1,
    pageSize: 100,
    status: "ENABLED" as const,
    sortBy: "REF_COUNT" as const,
    orderDir: "DESC" as const,
  };
  return {
    key: ["baseTasks", "options", params],
    queryFn: () => getOrganizationBaseTaskList(params),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  };
}

export function organizationTemplateQuery(
  templateId: string | null,
): ApiQueryOptions<OrganizationTaskTemplateDetailVO> {
  return {
    key: ["templates", "detail", templateId],
    queryFn: () => getOrganizationTaskTemplate(templateId!),
    enabled: Boolean(templateId),
  };
}

export const ORGANIZATION_FILE_PAGE_SIZE = 50;

export function organizationFileProjectsQuery(
  query: OrgFileProjectQuery,
): ApiQueryOptions<OrganizationPageResult<OrgFileProjectOption>> {
  return {
    key: ["orgFileProjects", query],
    queryFn: () => orgAdminApi.getOrganizationFileProjects(query),
    keepPreviousData: true,
  };
}

export function organizationFilesQuery(
  location: {
    view: "item" | "task";
    typeId?: string;
    projectId?: string;
    itemId?: string;
    taskId?: string;
  },
  page = 1,
  sort?: OrgFileSortParams,
): ApiQueryOptions<OrgFileEntriesVO> {
  const hasCustomSort = Boolean(sort && sort.sortBy !== "DEFAULT");
  return {
    key: hasCustomSort
      ? [
          "orgFiles",
          location.view,
          location.typeId ?? "",
          location.projectId ?? "",
          location.itemId ?? "",
          location.taskId ?? "",
          page,
          sort!.sortBy,
          sort!.orderDir,
        ]
      : [
          "orgFiles",
          location.view,
          location.typeId ?? "",
          location.projectId ?? "",
          location.itemId ?? "",
          location.taskId ?? "",
          page,
        ],
    queryFn: () => getOrganizationFiles(location, page, sort),
  };
}

export function organizationInfoQuery(): ApiQueryOptions<OrganizationInfoVO> {
  return { key: ["organizationInfo"], queryFn: getOrganizationInfo };
}

export function organizationAdminSitesQuery(
  keyword = "",
  page = 1,
): ApiQueryOptions<OrganizationPageResult<OrganizationSiteAdminVO>> {
  return {
    key: ["sites", "management", keyword, page],
    queryFn: () =>
      orgAdminApi.getOrganizationAdminSites({
        keyword: keyword || undefined,
        pageNum: page,
        pageSize: ORGANIZATION_ADMIN_PAGE_SIZE,
      }),
    keepPreviousData: true,
  };
}

export function organizationSiteGroupsQuery(): ApiQueryOptions<OrganizationSiteGroupVO[]> {
  return {
    key: ["siteGroups", "management"],
    queryFn: () => orgAdminApi.getOrganizationSiteGroups(),
  };
}

export function organizationSiteSettingsQuery(): ApiQueryOptions<OrganizationSiteSettingsVO> {
  return {
    key: ["siteSettings", "management"],
    queryFn: () => orgAdminApi.getOrganizationSiteSettings(),
  };
}

export function orgOverviewSummaryQuery(
  params: OrgOverviewRangeQuery,
): ApiQueryOptions<OrgOverviewSummaryVO> {
  return {
    key: [
      "orgOverview",
      "summary",
      params.startDate ?? "",
      params.endDate ?? "",
      params.typeId ?? "",
    ],
    queryFn: () => orgAdminApi.getOrgOverviewSummary(params),
    keepPreviousData: true,
  };
}

export function orgOverviewBaseTasksQuery(
  params: OrgOverviewRangeQuery,
): ApiQueryOptions<OrgOverviewBaseTaskVO[]> {
  return {
    key: [
      "orgOverview",
      "baseTasks",
      params.startDate ?? "",
      params.endDate ?? "",
      params.typeId ?? "",
    ],
    queryFn: () => orgAdminApi.listOrgOverviewBaseTasks(params),
    keepPreviousData: true,
  };
}

export function orgOverviewMembersQuery(
  dto: OrgOverviewMemberListDTO,
): ApiQueryOptions<OrgOverviewMemberPageVO> {
  return {
    key: [
      "orgOverview",
      "members",
      dto.startDate ?? "",
      dto.endDate ?? "",
      dto.typeId ?? "",
      dto.baseTaskId ?? "",
      dto.loadState ?? "ALL",
      dto.keyword ?? "",
      dto.sortBy ?? "SUBMITTABLE_DESC",
      dto.pageNum,
      dto.pageSize,
    ],
    queryFn: () => orgAdminApi.listOrgOverviewMembers(dto),
    keepPreviousData: true,
  };
}
