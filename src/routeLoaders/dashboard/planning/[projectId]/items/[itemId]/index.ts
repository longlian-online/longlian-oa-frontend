import { fetchApiQuery } from "@/lib/routeQuery";
import { itemFlowQuery, itemInstancesQuery, projectDetailQuery } from "@/queries/planning";
import type { LoaderFunctionArgs } from "react-router";

export async function loader({ params }: LoaderFunctionArgs): Promise<null> {
  if (!params.projectId || !params.itemId) return null;
  await Promise.all([
    fetchApiQuery(projectDetailQuery(params.projectId)),
    fetchApiQuery(itemFlowQuery(params.itemId)),
    fetchApiQuery(itemInstancesQuery(params.itemId)),
  ]);
  return null;
}
