import { ORG_PERMISSIONS } from "@/lib/permissions";
import { organizationTemplatesQuery } from "@/queries/organizationAdmin";

import { organizationKeywordListLoader } from "../keywordListLoader";

export const loader = organizationKeywordListLoader(organizationTemplatesQuery, {
  permission: ORG_PERMISSIONS.WORKFLOWS,
});
