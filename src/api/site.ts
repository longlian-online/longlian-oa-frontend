import { request } from "@/api/request";

import type { OrganizationSiteVO } from "@/types/site";

export async function getOrganizationSites(): Promise<OrganizationSiteVO[]> {
  return request("/app/sites");
}
