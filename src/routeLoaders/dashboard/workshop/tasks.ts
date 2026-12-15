import type { LoaderFunctionArgs } from "react-router";

import { readListQuery } from "@/lib/listQueryState";
import { readPage } from "@/lib/pageQuery";
import { ORG_PERMISSIONS } from "@/lib/permissions";
import { canAccessInRouteLoader } from "@/lib/routeAccess";
import { fetchApiQuery } from "@/lib/routeQuery";
import { organizationBaseTasksQuery } from "@/queries/workshop";

export async function loader({ request }: LoaderFunctionArgs): Promise<null> {
  if (!canAccessInRouteLoader({ permission: ORG_PERMISSIONS.TASKS })) return null;
  const params = new URL(request.url).searchParams;
  const { keyword } = readListQuery(params, { keyword: "" });
  await fetchApiQuery(organizationBaseTasksQuery(readPage(params), keyword));
  return null;
}
