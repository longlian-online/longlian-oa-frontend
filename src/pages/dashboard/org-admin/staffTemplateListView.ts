import { readListQuery } from "@/lib/listQueryState";

export type StaffTemplateListFilters = {
  keyword: string;
  orderDir: "DESC" | "ASC";
};

export const STAFF_TEMPLATE_LIST_DEFAULTS: StaffTemplateListFilters = {
  keyword: "",
  orderDir: "DESC",
};

export const STAFF_TEMPLATE_LIST_CHOICES = {
  orderDir: ["ASC", "DESC"],
} as const;

export function readStaffTemplateListFilters(params: URLSearchParams): StaffTemplateListFilters {
  return readListQuery(params, STAFF_TEMPLATE_LIST_DEFAULTS, STAFF_TEMPLATE_LIST_CHOICES);
}
