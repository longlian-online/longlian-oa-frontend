import * as siteApi from "@/api/site";

import type { ApiQueryOptions } from "@/lib/apiQuery";
import type { OrganizationSiteVO } from "@/types/site";

export function organizationSitesQuery(): ApiQueryOptions<OrganizationSiteVO[]> {
  return {
    key: ["sites"],
    queryFn: () => siteApi.getOrganizationSites(),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  };
}
