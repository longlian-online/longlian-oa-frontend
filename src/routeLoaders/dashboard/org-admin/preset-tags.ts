import { ORG_PERMISSIONS } from "@/lib/permissions";
import { organizationPresetTagsQuery } from "@/queries/organizationAdmin";

import { organizationKeywordListLoader } from "./keywordListLoader";

export const loader = organizationKeywordListLoader(organizationPresetTagsQuery, {
  permission: ORG_PERMISSIONS.PRESET_TAGS,
});
