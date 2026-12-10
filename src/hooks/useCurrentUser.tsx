import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from "react";

import { readCachedOrgMeta, writeCachedOrgMeta } from "@/lib/orgMetaCache";
import { currentUserQuery, organizationsQuery } from "@/queries/session";
import { useApiQuery, useSessionSnapshot } from "@/hooks/queries/useApiQuery";

import type { UserInfoVO } from "@/types/user";

interface UseCurrentUserResult {
  user: UserInfoVO | null;
  role: string | null;
  permissions: string[] | undefined;
  siteNavigationEnabled: boolean;
  isLoading: boolean;
  isAuthenticated: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}
const CurrentUserContext = createContext<UseCurrentUserResult | null>(null);

export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const session = useSessionSnapshot();
  const query = useApiQuery(currentUserQuery);
  const orgsQuery = useApiQuery(organizationsQuery);
  const { data, isLoading, error, refetch } = query;
  const refresh = useCallback(async (): Promise<void> => {
    await Promise.all([refetch(), orgsQuery.refetch()]);
  }, [refetch, orgsQuery]);
  const currentOrg = useMemo(() => {
    const list = orgsQuery.data;
    if (!list || !session.orgId) return undefined;
    return list.find((item) => item.id === session.orgId);
  }, [orgsQuery.data, session.orgId]);
  const cachedOrg = useMemo(
    () => (currentOrg ? null : readCachedOrgMeta(session.userId, session.orgId)),
    [currentOrg, session.orgId, session.userId],
  );
  useEffect(() => {
    if (!session.userId || !currentOrg) return;
    writeCachedOrgMeta(session.userId, {
      orgId: currentOrg.id,
      name: currentOrg.name,
      avatarUrl: currentOrg.avatarUrl,
      siteNavigationEnabled: Boolean(currentOrg.siteNavigationEnabled),
      permissions: currentOrg.permissions,
    });
  }, [currentOrg, session.userId]);
  const value = useMemo<UseCurrentUserResult>(
    () => ({
      user: data ?? null,
      role: currentOrg?.role ?? session.role,
      permissions: currentOrg?.permissions ?? cachedOrg?.permissions,
      siteNavigationEnabled:
        currentOrg != null
          ? Boolean(currentOrg.siteNavigationEnabled)
          : Boolean(cachedOrg?.siteNavigationEnabled),
      isLoading: isLoading || (Boolean(session.token) && orgsQuery.isLoading && !orgsQuery.data),
      isAuthenticated: Boolean(session.token),
      error: error?.message ?? null,
      refresh,
    }),
    [
      cachedOrg?.permissions,
      cachedOrg?.siteNavigationEnabled,
      currentOrg,
      data,
      error?.message,
      isLoading,
      orgsQuery.data,
      orgsQuery.isLoading,
      refresh,
      session.role,
      session.token,
    ],
  );
  return <CurrentUserContext.Provider value={value}>{children}</CurrentUserContext.Provider>;
}
export function useCurrentUser(): UseCurrentUserResult {
  const context = useContext(CurrentUserContext);
  if (!context) throw new Error("useCurrentUser must be used within CurrentUserProvider");
  return context;
}
