import type { LoaderFunctionArgs } from "react-router";

import { readMemberListFilters } from "@/pages/dashboard/org-admin/orgAdminListView";
import { readPage } from "@/lib/pageQuery";
import { ORG_PERMISSIONS } from "@/lib/permissions";
import { canAccessInRouteLoader } from "@/lib/routeAccess";
import { fetchApiQuery } from "@/lib/routeQuery";
import { organizationMembersQuery } from "@/queries/organizationAdmin";

export async function loader({ request }: LoaderFunctionArgs): Promise<null> {
  if (!canAccessInRouteLoader({ permission: ORG_PERMISSIONS.MEMBERS })) return null;
  const params = new URL(request.url).searchParams;
  await fetchApiQuery(organizationMembersQuery(readMemberListFilters(params), readPage(params)));
  return null;
}
