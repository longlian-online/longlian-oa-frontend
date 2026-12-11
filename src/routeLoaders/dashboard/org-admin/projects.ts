import { ORG_PERMISSIONS } from "@/lib/permissions";
import { organizationProjectsQuery } from "@/queries/organizationAdmin";

import { organizationKeywordListLoader } from "./keywordListLoader";

export const loader = organizationKeywordListLoader(organizationProjectsQuery, {
  permission: ORG_PERMISSIONS.PROJECTS,
});
