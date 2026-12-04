export type StaffTemplateGroupMode = "BY_TASK_NAME" | "BY_STAGE" | "BY_MEMBER";

export type StaffTemplateNameSource = "STAFF_NAME_FALLBACK_NICKNAME" | "NICKNAME_ONLY";

export type StaffTemplateIncludeScope = "ALL_CLAIMED" | "COMPLETED_ONLY";

export interface StaffTemplateFormatFields {
  groupMode: StaffTemplateGroupMode;
  nameSource: StaffTemplateNameSource;
  includeScope: StaffTemplateIncludeScope;
  headerTemplate?: string | null;
  itemTemplate: string;
  footerTemplate?: string | null;
  memberSeparator?: string | null;
  itemSeparator?: string | null;
}

export interface StaffTemplateVO extends StaffTemplateFormatFields {
  id: string;
  name: string;
  description?: string | null;
  isDefault: boolean;
  priority: number;
}

export interface OrganizationStaffTemplateVO extends StaffTemplateVO {
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface OrganizationStaffTemplateListDTO {
  pageNum?: number;
  pageSize?: number;
  keyword?: string;
  orderDir?: "DESC" | "ASC";
}

export interface OrganizationStaffTemplateWriteDTO {
  name: string;
  description?: string | null;
  groupMode: StaffTemplateGroupMode;
  nameSource: StaffTemplateNameSource;
  includeScope: StaffTemplateIncludeScope;
  headerTemplate?: string | null;
  itemTemplate: string;
  footerTemplate?: string | null;
  memberSeparator?: string | null;
  itemSeparator?: string | null;
  isDefault?: boolean;
  priority?: number;
}
