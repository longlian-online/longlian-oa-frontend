import type { LoaderFunctionArgs } from "react-router";

import { readListQuery } from "@/lib/listQueryState";
import { readPage } from "@/lib/pageQuery";
import { ORG_PERMISSIONS } from "@/lib/permissions";
import { canAccessInRouteLoader } from "@/lib/routeAccess";
import { fetchApiQuery } from "@/lib/routeQuery";
import { organizationInviteCodesQuery } from "@/queries/organizationAdmin";
import type { JoinInviteCodeStatus } from "@/types/organizationAdmin";

export async function loader({ request }: LoaderFunctionArgs): Promise<null> {
  if (!canAccessInRouteLoader({ permission: ORG_PERMISSIONS.INVITES })) return null;
  const params = new URL(request.url).searchParams;
  const { status } = readListQuery<{ status: JoinInviteCodeStatus | "" }>(
    params,
    { status: "" },
    { status: ["", "PENDING", "USED"] },
  );
  await fetchApiQuery(organizationInviteCodesQuery(status, readPage(params)));
  return null;
}
