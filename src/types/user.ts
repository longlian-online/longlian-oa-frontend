export interface UserInfoVO {
  id: string;
  username: string;
  email: string | null;
  nickname: string;
  avatarUrl?: string;
  defaultOrgId?: string;
}

export interface OrganizationSimpleInfoVO {
  id: string;
  name: string;
  avatarUrl?: string;
  role?: string;
  permissions?: string[];
  siteNavigationEnabled?: boolean;
}

export interface OrgIdDTO {
  orgId: string;
}

export interface UserOrgSwitchVO extends OrganizationSimpleInfoVO {
  role?: string;
}

export interface UpdateMyInfoDTO {
  nickname: string;
  avatarFileId?: string;
}

export interface ChangePasswordDTO {
  oldPassword: string;
  newPassword: string;
}

export interface BindEmailDTO {
  email: string;
  code: string;
}

export type UserConfig = Record<string, unknown>;

export interface UserConfigVO {
  config: UserConfig;
}

export interface UpdateUserConfigDTO {
  config: UserConfig;
}
