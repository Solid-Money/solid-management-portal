import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import api from "@/lib/api";
import type { AppVersionConfig, UpdateAppVersion } from "@/lib/app-version";

export const APP_VERSION_QUERY_KEY = ["general-config", "app-version"] as const;

/** The minimum app versions, read fresh. Its own request, like the other General blocks. */
export function useAppVersionConfig() {
  return useQuery<AppVersionConfig>({
    queryKey: APP_VERSION_QUERY_KEY,
    queryFn: async () => {
      const response = await api.get<AppVersionConfig>("/admin/v1/app-version");
      return response.data;
    },
  });
}

/** Save a change; the response is the minimums as they now stand. */
export function useUpdateAppVersionConfig() {
  const queryClient = useQueryClient();

  return useMutation<AppVersionConfig, Error, UpdateAppVersion>({
    mutationFn: async (changes) => {
      const response = await api.patch<AppVersionConfig>(
        "/admin/v1/app-version",
        changes,
      );
      return response.data;
    },
    onSuccess: async (data) => {
      // A read that started before the save would land after it and put the
      // old minimums back on screen.
      await queryClient.cancelQueries({ queryKey: APP_VERSION_QUERY_KEY });
      queryClient.setQueryData(APP_VERSION_QUERY_KEY, data);
    },
  });
}
