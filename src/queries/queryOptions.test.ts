import { expect, test } from "vite-plus/test";

import {
  adminListQuery,
  adminOrganizationsQuery,
  scheduledTasksQuery,
  storageStatsQuery,
  systemInfoQuery,
} from "@/queries/admin";
import {
  memberClaimedTasksQuery,
  organizationApplicationsQuery,
  organizationDeletionRequestsQuery,
  organizationFileProjectsQuery,
  organizationFilesQuery,
  organizationInviteCodesQuery,
  organizationMembersQuery,
  organizationPresetFieldsQuery,
  organizationPresetTagsQuery,
  organizationProjectsQuery,
  organizationProjectTypesQuery,
  organizationTemplateBaseTasksQuery,
  organizationTemplateQuery,
  organizationTemplatesQuery,
} from "@/queries/organizationAdmin";
import {
  plazaListQuery,
  projectDetailQuery,
  projectItemsQuery,
  projectListQuery,
  projectMembersQuery,
  taskTemplateOptionsQuery,
} from "@/queries/planning";
import {
  baseTaskOptionsQuery,
  mySubmissionsQuery,
  myTasksQuery,
  organizationBaseTasksQuery,
  workshopListQuery,
} from "@/queries/workshop";

test("分页列表查询统一启用 keepPreviousData，避免翻页与筛选时列表闪白", (): void => {
  const paginatedQueries = [
    projectListQuery(2),
    projectMembersQuery("1", 2),
    projectItemsQuery("1", 2, "IN_PROGRESS"),
    plazaListQuery("ALL", 2),
    workshopListQuery(2),
    myTasksQuery("SUBMITTABLE", 2),
    mySubmissionsQuery(2),
    organizationBaseTasksQuery(2),
    organizationMembersQuery(undefined, 2),
    organizationInviteCodesQuery("", 2),
    organizationApplicationsQuery("", 2),
    organizationDeletionRequestsQuery(2),
    organizationProjectTypesQuery("", 2),
    organizationPresetTagsQuery("", 2),
    organizationPresetFieldsQuery("", 2),
    organizationProjectsQuery("", 2),
    organizationFileProjectsQuery({
      keyword: "",
      sortBy: "RECENT_SUBMISSION",
      orderDir: "DESC",
      pageNum: 2,
      pageSize: 50,
    }),
    organizationTemplatesQuery("", 2),
    adminListQuery(2),
    adminOrganizationsQuery(2),
    storageStatsQuery(2),
  ];

  for (const query of paginatedQueries) {
    expect(query.keepPreviousData).toBe(true);
  }
});

test("详情与目录切换类查询不启用 keepPreviousData，避免跨对象或跨目录残影", (): void => {
  expect(projectDetailQuery("1").keepPreviousData).toBeUndefined();
  expect(memberClaimedTasksQuery("1").keepPreviousData).toBeUndefined();
  expect(organizationTemplateQuery("1").keepPreviousData).toBeUndefined();
  expect(organizationFilesQuery({ view: "item" }, 1).keepPreviousData).toBeUndefined();
  expect(scheduledTasksQuery().keepPreviousData).toBeUndefined();
});

test("低频选项与系统信息查询关闭窗口聚焦自动重拉并保留合理 staleTime", (): void => {
  expect(taskTemplateOptionsQuery()).toMatchObject({
    staleTime: 300_000,
    refetchOnWindowFocus: false,
  });
  expect(baseTaskOptionsQuery()).toMatchObject({
    staleTime: 300_000,
    refetchOnWindowFocus: false,
  });
  expect(organizationTemplateBaseTasksQuery()).toMatchObject({
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  expect(systemInfoQuery()).toMatchObject({
    scope: "public",
    staleTime: 300_000,
    refetchOnWindowFocus: false,
  });
});

test("平台管理端分页查询保持 admin 作用域隔离", (): void => {
  expect(adminListQuery(1).scope).toBe("admin");
  expect(adminOrganizationsQuery(1).scope).toBe("admin");
  expect(storageStatsQuery(1).scope).toBe("admin");
});
