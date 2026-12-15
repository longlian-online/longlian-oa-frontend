import type { LoaderFunctionArgs } from "react-router";

import { ORG_PERMISSIONS } from "@/lib/permissions";
import { canAccessInRouteLoader } from "@/lib/routeAccess";
import { fetchApiQuery } from "@/lib/routeQuery";
import {
  organizationTemplateBaseTasksQuery,
  organizationTemplateQuery,
} from "@/queries/organizationAdmin";

export async function loader({ request }: LoaderFunctionArgs): Promise<null> {
  if (!canAccessInRouteLoader({ permission: ORG_PERMISSIONS.WORKFLOWS })) return null;
  const templateId = new URL(request.url).searchParams.get("templateId");
  await Promise.all([
    fetchApiQuery(organizationTemplateBaseTasksQuery()),
    fetchApiQuery(organizationTemplateQuery(templateId)),
  ]);
  return null;
}
