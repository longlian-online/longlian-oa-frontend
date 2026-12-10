import { withQuery } from "@/api/queryString";
import { request } from "@/api/request";
import type { MemberOption } from "@/types/member";

export async function listMemberOptions(projectId?: string): Promise<MemberOption[]> {
  return request(withQuery("/members", { projectId }));
}
