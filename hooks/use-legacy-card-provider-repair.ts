import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import api from "@/lib/api";
import type {
  LegacyCardProviderRepairOptions,
  LegacyCardProviderRepairOverview,
  LegacyCardProviderRepairPreview,
  LegacyCardProviderRepairPreviewRequest,
  LegacyCardProviderRepairResult,
} from "@/types";

const BASE = "/admin/v1/general-config/legacy-card-provider-repair";
export const LEGACY_CARD_PROVIDER_REPAIR_QUERY_KEY = [
  "legacy-card-provider-repair",
] as const;

/**
 * Config → General → Legacy card provider repair: rows by kind and status, the
 * form's defaults and bounds, and recent runs. Loaded only once the section is
 * opened, since the counts are aggregations over every card row.
 */
export function useLegacyCardProviderRepair() {
  return useQuery<LegacyCardProviderRepairOverview>({
    queryKey: LEGACY_CARD_PROVIDER_REPAIR_QUERY_KEY,
    queryFn: async () => {
      const response = await api.get<LegacyCardProviderRepairOverview>(BASE);
      return response.data;
    },
  });
}

/** Count and list what a run would write. Writes nothing. */
export function usePreviewLegacyCardProviderRepair() {
  return useMutation<
    LegacyCardProviderRepairPreview,
    Error,
    LegacyCardProviderRepairPreviewRequest
  >({
    mutationFn: async (body) => {
      const response = await api.post<LegacyCardProviderRepairPreview>(
        `${BASE}/preview`,
        body,
      );
      return response.data;
    },
  });
}

/** Run what was previewed; refused (409) unless it writes `expectedCount` rows. */
export function useConfirmLegacyCardProviderRepair() {
  const queryClient = useQueryClient();
  return useMutation<
    LegacyCardProviderRepairResult,
    Error,
    LegacyCardProviderRepairOptions & { expectedCount: number }
  >({
    mutationFn: async (body) => {
      const response = await api.post<LegacyCardProviderRepairResult>(
        `${BASE}/confirm`,
        body,
      );
      return response.data;
    },
    // A refusal changes nothing, but the counts behind it moved: either way
    // the overview is out of date.
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: LEGACY_CARD_PROVIDER_REPAIR_QUERY_KEY,
      }),
  });
}
