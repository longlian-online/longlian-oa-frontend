import { getMyMemberProfile } from "@/api/member";
import { listStaffTemplates } from "@/api/staffTemplate";
import type { ApiQueryOptions } from "@/lib/apiQuery";
import type { CurrentMemberProfileVO } from "@/types/member";
import type { StaffTemplateVO } from "@/types/staffTemplate";

export function myMemberProfileQuery(
  orgId: string | null | undefined,
): ApiQueryOptions<CurrentMemberProfileVO> {
  return {
    key: ["myMemberProfile", orgId ?? ""],
    queryFn: getMyMemberProfile,
    enabled: Boolean(orgId),
    staleTime: 60_000,
  };
}

export function staffTemplatesQuery(
  orgId: string | null | undefined,
): ApiQueryOptions<StaffTemplateVO[]> {
  return {
    key: ["staffTemplates", "list", orgId ?? ""],
    queryFn: listStaffTemplates,
    enabled: Boolean(orgId),
    staleTime: 60_000,
  };
}
