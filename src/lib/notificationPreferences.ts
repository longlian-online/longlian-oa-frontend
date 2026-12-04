import type { UserConfig } from "@/types/user";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isGlobalEmailEnabled(config: UserConfig): boolean {
  return config.emailNotificationsEnabled !== false;
}

export function isGlobalKindEnabled(config: UserConfig, kind: string): boolean {
  const kinds = config.notificationKinds;
  if (!isRecord(kinds)) return true;
  return kinds[kind] !== false;
}

function getOrgEntry(config: UserConfig, orgId: string): Record<string, unknown> | null {
  const orgs = config.organizationNotifications;
  if (!isRecord(orgs)) return null;
  const entry = orgs[orgId];
  return isRecord(entry) ? entry : null;
}

export function isOrgEmailEnabled(config: UserConfig, orgId: string): boolean {
  const entry = getOrgEntry(config, orgId);
  if (!entry) return true;
  return entry.emailNotificationsEnabled !== false;
}

export function isOrgKindEnabled(config: UserConfig, orgId: string, kind: string): boolean {
  const entry = getOrgEntry(config, orgId);
  if (!entry) return true;
  const kinds = entry.notificationKinds;
  if (!isRecord(kinds)) return true;
  return kinds[kind] !== false;
}

export function hasOrgNotificationConfig(config: UserConfig, orgId: string): boolean {
  return getOrgEntry(config, orgId) !== null;
}

export function getOrgMutedSummary(config: UserConfig, orgId: string): string | null {
  const entry = getOrgEntry(config, orgId);
  if (!entry) return null;
  if (entry.emailNotificationsEnabled === false) return "已关闭全部邮件";
  const kinds = entry.notificationKinds;
  if (!isRecord(kinds)) return null;
  const disabledCount = Object.values(kinds).filter((value) => value === false).length;
  return disabledCount > 0 ? `已关闭 ${disabledCount} 项` : null;
}

/**
 * 与后端 MariaDB JSON_MERGE_PATCH（RFC 7396）语义对齐：
 * 嵌套纯对象递归合并；补丁值为 null 时删除对应键。
 */
export function mergeUserConfig(current: UserConfig | undefined, patch: UserConfig): UserConfig {
  const next: UserConfig = isRecord(current) ? { ...current } : {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) {
      delete next[key];
    } else if (isRecord(value)) {
      const existing = next[key];
      next[key] = mergeUserConfig(isRecord(existing) ? existing : undefined, value);
    } else {
      next[key] = value;
    }
  }
  return next;
}
