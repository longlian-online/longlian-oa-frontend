import type { LoaderFunctionArgs } from "react-router";

import { readOverviewUrlState } from "@/pages/dashboard/org-admin/overviewView";
import { fetchApiQuery } from "@/lib/routeQuery";
import { isOrganizationAdmin } from "@/lib/session";
import {
  ORGANIZATION_ADMIN_PAGE_SIZE,
  orgOverviewBaseTasksQuery,
  orgOverviewMembersQuery,
  orgOverviewSummaryQuery,
} from "@/queries/organizationAdmin";

export async function loader({ request }: LoaderFunctionArgs): Promise<null> {
  if (!isOrganizationAdmin()) return null;
  const params = new URL(request.url).searchParams;
  const view = readOverviewUrlState(params);
  const rangeQuery = {
    startDate: view.startDate,
    endDate: view.endDate,
    typeId: view.typeId || undefined,
  };
  await Promise.all([
    fetchApiQuery(orgOverviewSummaryQuery(rangeQuery)),
    fetchApiQuery(orgOverviewBaseTasksQuery(rangeQuery)),
    fetchApiQuery(
      orgOverviewMembersQuery({
        ...rangeQuery,
        baseTaskId: view.baseTaskId || undefined,
        loadState: view.loadState,
        keyword: view.keyword.trim() || undefined,
        sortBy: view.sortBy,
        pageNum: view.page,
        pageSize: ORGANIZATION_ADMIN_PAGE_SIZE,
      }),
    ),
  ]);
  return null;
}
