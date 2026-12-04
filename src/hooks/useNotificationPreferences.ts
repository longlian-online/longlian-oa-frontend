import { useQueryClient } from "@tanstack/react-query";

import { getCollaborationNotificationKinds } from "@/api/notifications";
import { getUserConfig, patchUserConfig } from "@/api/user";
import { useApiMutation, useApiQuery, useSessionSnapshot } from "@/hooks/queries/useApiQuery";
import { mergeUserConfig } from "@/lib/notificationPreferences";
import { isScopeCurrent, scopedKey } from "@/lib/queryKeys";
import type { UpdateUserConfigDTO, UserConfigVO } from "@/types/user";

export const USER_CONFIG_KEY = ["userConfig"] as const;
export const COLLABORATION_KINDS_KEY = ["collaborationNotificationKinds"] as const;

export function useNotificationPreferences() {
  const session = useSessionSnapshot();
  const client = useQueryClient();

  const preference = useApiQuery({
    key: USER_CONFIG_KEY,
    queryFn: getUserConfig,
    scope: "account",
    staleTime: 0,
    refetchOnMount: true,
  });

  const kindsQuery = useApiQuery({
    key: COLLABORATION_KINDS_KEY,
    queryFn: getCollaborationNotificationKinds,
    scope: "account",
  });

  const save = useApiMutation({
    key: USER_CONFIG_KEY,
    scope: "account",
    mutationFn: async (dto: UpdateUserConfigDTO): Promise<void> => {
      await patchUserConfig(dto);
      if (isScopeCurrent("account", session)) {
        client.setQueryData<UserConfigVO>(
          scopedKey(USER_CONFIG_KEY, "account", session),
          (current) => ({ config: mergeUserConfig(current?.config, dto.config) }),
        );
      }
    },
  });

  return {
    preference,
    kindsQuery,
    save,
    config: preference.data?.config,
    kinds: kindsQuery.data,
    busy: preference.isFetching || kindsQuery.isFetching || save.isPending,
  };
}
