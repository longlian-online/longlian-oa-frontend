import { ORG_PERMISSIONS } from "@/lib/permissions";
import { organizationAdminSitesQuery } from "@/queries/organizationAdmin";

import { organizationKeywordListLoader } from "./keywordListLoader";

export const loader = organizationKeywordListLoader(organizationAdminSitesQuery, {
  permission: ORG_PERMISSIONS.SITES,
});
