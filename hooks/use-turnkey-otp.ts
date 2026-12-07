import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import api from "@/lib/api";
import type {
  TurnkeyOtpConfig,
  TurnkeyOtpPreview,
  UpdateTurnkeyOtpSettings,
} from "@/types";

export const TURNKEY_OTP_QUERY_KEY = ["turnkey-otp"] as const;

/**
 * Config → Sign-in codes: the settings behind the email codes Turnkey sends,
 * and how codes reached Turnkey over the last week.
 *
 * No polling: a background refetch mid-edit would move the values out from
 * under the operator.
 */
export function useTurnkeyOtpConfig() {
  return useQuery<TurnkeyOtpConfig>({
    queryKey: TURNKEY_OTP_QUERY_KEY,
    queryFn: async () =>
      (await api.get<TurnkeyOtpConfig>("/admin/v1/turnkey-otp")).data,
  });
}

/** What an edit would change, with warnings. Saves nothing. */
export function usePreviewTurnkeyOtp() {
  return useMutation<TurnkeyOtpPreview, Error, UpdateTurnkeyOtpSettings>({
    mutationFn: async (edit) =>
      (
        await api.post<TurnkeyOtpPreview>(
          "/admin/v1/turnkey-otp/preview",
          edit,
        )
      ).data,
  });
}

/** Save an edit; the response — the settings as they now resolve — replaces the cache. */
export function useUpdateTurnkeyOtp() {
  const queryClient = useQueryClient();

  return useMutation<TurnkeyOtpConfig, Error, UpdateTurnkeyOtpSettings>({
    mutationFn: async (edit) =>
      (await api.patch<TurnkeyOtpConfig>("/admin/v1/turnkey-otp", edit)).data,
    onSuccess: (data) => {
      queryClient.setQueryData(TURNKEY_OTP_QUERY_KEY, data);
    },
  });
}
