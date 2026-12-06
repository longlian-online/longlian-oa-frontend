export interface OrganizationSiteVO {
  id: string;
  name: string;
  url: string;
  groupName?: string | null;
  icon?: string | null;
  description?: string | null;
  resident?: boolean;
  priority?: number;
}
