import type { LoaderFunctionArgs } from "react-router";

import { ORG_PERMISSIONS } from "@/lib/permissions";
import { canAccessInRouteLoader } from "@/lib/routeAccess";
import { fetchApiQuery } from "@/lib/routeQuery";
import { organizationInfoQuery } from "@/queries/organizationAdmin";

export async function loader(_args: LoaderFunctionArgs): Promise<null> {
  if (!canAccessInRouteLoader({ permission: ORG_PERMISSIONS.SETTINGS })) return null;
  await fetchApiQuery(organizationInfoQuery());
  return null;
}
