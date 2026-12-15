import type { LoaderFunctionArgs } from "react-router";

import type { ApiQueryOptions } from "@/lib/apiQuery";
import { readListQuery } from "@/lib/listQueryState";
import { readPage } from "@/lib/pageQuery";
import type { PermissionRequirement } from "@/lib/permissions";
import { canAccessInRouteLoader } from "@/lib/routeAccess";
import { fetchApiQuery } from "@/lib/routeQuery";

export function organizationKeywordListLoader<T>(
  query: (keyword: string, page: number) => ApiQueryOptions<T>,
  requirement: PermissionRequirement,
): (args: LoaderFunctionArgs) => Promise<null> {
  return async ({ request }) => {
    if (!canAccessInRouteLoader(requirement)) return null;
    const params = new URL(request.url).searchParams;
    const { keyword } = readListQuery(params, { keyword: "" });
    await fetchApiQuery(query(keyword, readPage(params)));
    return null;
  };
}
