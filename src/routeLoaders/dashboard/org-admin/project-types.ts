import { ORG_PERMISSIONS } from "@/lib/permissions";
import { organizationProjectTypesQuery } from "@/queries/organizationAdmin";

import { organizationKeywordListLoader } from "./keywordListLoader";

export const loader = organizationKeywordListLoader(organizationProjectTypesQuery, {
  permission: ORG_PERMISSIONS.PROJECT_TYPES,
});
