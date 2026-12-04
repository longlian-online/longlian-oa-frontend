import { request } from "@/api/request";
import type {
  CurrentMemberProfileVO,
  MemberOption,
  UpdateMyMemberProfileDTO,
} from "@/types/member";

export async function listMemberOptions(): Promise<MemberOption[]> {
  return request("/members");
}

export async function getMyMemberProfile(): Promise<CurrentMemberProfileVO> {
  return request("/members/me");
}

export async function updateMyMemberProfile(dto: UpdateMyMemberProfileDTO): Promise<void> {
  return request("/members/me/profile", {
    method: "PATCH",
    body: JSON.stringify(dto),
  });
}
