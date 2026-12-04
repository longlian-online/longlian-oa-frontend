import { request } from "@/api/request";
import type { StaffTemplateVO } from "@/types/staffTemplate";

export async function listStaffTemplates(): Promise<StaffTemplateVO[]> {
  return request("/staff-templates");
}
