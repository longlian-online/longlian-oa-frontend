import { request } from "@/api/request";
import type { MySubmissionListDTO, MySubmissionPage } from "@/types/mySubmission";

export async function getMySubmissions(dto: MySubmissionListDTO = {}): Promise<MySubmissionPage> {
  const searchParams = new URLSearchParams();
  if (dto.status) searchParams.set("status", dto.status);
  if (dto.keyword) searchParams.set("keyword", dto.keyword);
  if (dto.pageNum !== undefined) searchParams.set("pageNum", String(dto.pageNum));
  if (dto.pageSize !== undefined) searchParams.set("pageSize", String(dto.pageSize));
  if (dto.sortDirection) searchParams.set("sortDirection", dto.sortDirection);
  const query = searchParams.toString();
  return request<MySubmissionPage>(
    query ? `/task/instance/submissions/mine?${query}` : "/task/instance/submissions/mine",
  );
}
