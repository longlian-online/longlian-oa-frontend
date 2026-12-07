export interface OrganizationSiteVO {
  id: string;
  name: string;
  url: string;
  groupName?: string | null;
  icon?: string | null;
  iconFileId?: string | null;
  iconUrl?: string | null;
  description?: string | null;
  resident?: boolean;
  priority?: number;
}
