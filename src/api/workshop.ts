import { request } from "@/api/request";
import type { PageResult } from "@/types/planning";
import type { WorkshopListDTO, WorkshopProjectInfoVO } from "@/types/workshop";
import type { WorkshopBlockerListDTO, WorkshopBlockerPageVO } from "@/types/workshopBlocker";

export async function getWorkshopList(
  dto: WorkshopListDTO,
): Promise<PageResult<WorkshopProjectInfoVO>> {
  return request("/workshop/list", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export async function getWorkshopBlockers(
  dto: WorkshopBlockerListDTO,
): Promise<WorkshopBlockerPageVO> {
  return request("/workshop/blockers", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}
