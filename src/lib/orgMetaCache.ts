export interface CachedOrgMeta {
  orgId: string;
  name: string;
  avatarUrl?: string;
  siteNavigationEnabled: boolean;
  permissions?: string[];
}

function orgMetaStorageKey(userId: string): string {
  return `org-meta-snapshot:${userId}`;
}

export function readCachedOrgMeta(
  userId: string | null,
  orgId: string | null,
): CachedOrgMeta | null {
  if (!userId || !orgId || typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(orgMetaStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedOrgMeta>;
    if (parsed.orgId !== orgId || typeof parsed.name !== "string") return null;
    return {
      orgId: parsed.orgId,
      name: parsed.name,
      avatarUrl: typeof parsed.avatarUrl === "string" ? parsed.avatarUrl : undefined,
      siteNavigationEnabled: Boolean(parsed.siteNavigationEnabled),
      permissions: Array.isArray(parsed.permissions)
        ? parsed.permissions.filter((item): item is string => typeof item === "string")
        : undefined,
    };
  } catch {
    return null;
  }
}

export function writeCachedOrgMeta(userId: string, meta: CachedOrgMeta): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(orgMetaStorageKey(userId), JSON.stringify(meta));
  } catch {
    /* 忽略隐私模式或配额限制。 */
  }
}
