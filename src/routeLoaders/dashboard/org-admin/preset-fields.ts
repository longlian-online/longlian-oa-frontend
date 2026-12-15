import { ORG_PERMISSIONS } from "@/lib/permissions";
import { organizationPresetFieldsQuery } from "@/queries/organizationAdmin";

import { organizationKeywordListLoader } from "./keywordListLoader";

export const loader = organizationKeywordListLoader(organizationPresetFieldsQuery, {
  permission: ORG_PERMISSIONS.PRESET_FIELDS,
});
