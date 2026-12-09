import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import api from "@/lib/api";
import { isAddressPoisoningConfig } from "@/lib/address-poisoning";
import type {
  AddressPoisoningConfig,
  UpdateAddressPoisoningConfig,
} from "@/types/address-poisoning";

export const ADDRESS_POISONING_QUERY_KEY = ["address-poisoning"] as const;

/**
 * Config → Address poisoning. No polling, for the reason the Anti-abuse page
 * gives: a background refetch mid-edit would swap the values out from under
 * the operator.
 */
export function useAddressPoisoningConfig() {
  return useQuery<AddressPoisoningConfig>({
    queryKey: ADDRESS_POISONING_QUERY_KEY,
    queryFn: async () => {
      const { data } = await api.get<AddressPoisoningConfig>(
        "/admin/v1/address-poisoning",
      );
      if (!isAddressPoisoningConfig(data)) {
        throw new Error("Invalid address-poisoning settings response");
      }
      return data;
    },
  });
}

/** Save an edit; the response — the settings as they now resolve — replaces the cache. */
export function useUpdateAddressPoisoningConfig() {
  const queryClient = useQueryClient();

  return useMutation<AddressPoisoningConfig, Error, UpdateAddressPoisoningConfig>({
    mutationFn: async (changes) =>
      (
        await api.patch<AddressPoisoningConfig>(
          "/admin/v1/address-poisoning",
          changes,
        )
      ).data,
    onSuccess: (data) => {
      queryClient.setQueryData(ADDRESS_POISONING_QUERY_KEY, data);
    },
  });
}
