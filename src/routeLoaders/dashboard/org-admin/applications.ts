import { ORG_PERMISSIONS } from "@/lib/permissions";
import { organizationApplicationsQuery } from "@/queries/organizationAdmin";

import { organizationKeywordListLoader } from "./keywordListLoader";

export const loader = organizationKeywordListLoader(organizationApplicationsQuery, {
  permission: ORG_PERMISSIONS.APPLICATIONS,
});
