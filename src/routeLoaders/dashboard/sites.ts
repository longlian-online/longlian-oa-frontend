import { fetchApiQuery } from "@/lib/routeQuery";
import { organizationSitesQuery } from "@/queries/site";

export async function loader(): Promise<null> {
  await fetchApiQuery(organizationSitesQuery());
  return null;
}
