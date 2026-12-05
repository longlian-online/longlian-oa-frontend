import type { LoaderFunctionArgs } from "react-router";

import { fetchApiQuery } from "@/lib/routeQuery";
import { readMySubmissionsView } from "@/lib/workshopSubmissions";
import { mySubmissionsQuery } from "@/queries/workshop";

export async function loader({ request }: LoaderFunctionArgs): Promise<null> {
  const view = readMySubmissionsView(new URL(request.url).searchParams);
  await fetchApiQuery(mySubmissionsQuery(view.page, view.status, view.keyword, view.sortDirection));
  return null;
}
