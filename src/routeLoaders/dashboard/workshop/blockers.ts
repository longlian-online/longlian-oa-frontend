import type { LoaderFunctionArgs } from "react-router";

import { fetchApiQuery } from "@/lib/routeQuery";
import { readWorkshopBlockersView } from "@/lib/workshopBlockers";
import { projectTypesQuery } from "@/queries/planning";
import { workshopBlockersQuery } from "@/queries/workshop";

export async function loader({ request }: LoaderFunctionArgs): Promise<null> {
  const view = readWorkshopBlockersView(new URL(request.url).searchParams);
  await Promise.all([
    fetchApiQuery(projectTypesQuery()),
    fetchApiQuery(
      workshopBlockersQuery(
        view.page,
        view.scope,
        view.blockerType,
        view.minDays,
        view.onlyRejected,
        view.selectedType,
        view.keyword,
        view.sortBy,
        view.assigneeId,
      ),
    ),
  ]);
  return null;
}
