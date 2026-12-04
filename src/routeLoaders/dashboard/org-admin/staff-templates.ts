import type { LoaderFunctionArgs } from "react-router";

import { readPage } from "@/lib/pageQuery";
import { fetchApiQuery } from "@/lib/routeQuery";
import { isOrganizationAdmin } from "@/lib/session";
import { readStaffTemplateListFilters } from "@/pages/dashboard/org-admin/staffTemplateListView";
import { organizationStaffTemplatesQuery } from "@/queries/organizationAdmin";

export async function loader({ request }: LoaderFunctionArgs): Promise<null> {
  if (!isOrganizationAdmin()) return null;
  const params = new URL(request.url).searchParams;
  const { keyword, orderDir } = readStaffTemplateListFilters(params);
  await fetchApiQuery(organizationStaffTemplatesQuery(keyword, readPage(params), orderDir));
  return null;
}
