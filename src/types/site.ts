export interface OrganizationSiteVO {
  id: string;
  groupId?: string | null;
  groupName?: string | null;
  groupPriority?: number | null;
  name: string;
  url: string;
  icon?: string | null;
  iconFileId?: string | null;
  iconUrl?: string | null;
  description?: string | null;
  priority?: number;
}
