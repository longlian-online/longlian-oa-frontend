export interface OpenApiKeyVO {
  id: string;
  name: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface OpenApiKeyGroupVO {
  orgId: string;
  orgName: string;
  maxKeys: number;
  keys: OpenApiKeyVO[];
}

export interface OpenApiKeyCreatedVO {
  id: string;
  key: string;
}

export interface OpenApiKeyNameDTO {
  name: string;
}
