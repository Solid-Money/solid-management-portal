"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import api from "@/lib/api";
import type {
  CardFxPricingHistoryRow,
  CardFxPricingPreview,
  CardFxPricingSettings,
  CardFxPricingView,
} from "@/types/card-fx-pricing";

export const CARD_FX_PRICING_KEYS = {
  view: ["card-fx-pricing", "view"] as const,
  history: (limit: number) => ["card-fx-pricing", "history", limit] as const,
};

export function useCardFxPricing() {
  return useQuery<CardFxPricingView>({
    queryKey: CARD_FX_PRICING_KEYS.view,
    queryFn: async () => (await api.get("/admin/v1/card-fx-pricing")).data,
  });
}

/** What saving these settings would change and charge. Saves nothing. */
export function usePreviewCardFxPricing() {
  return useMutation({
    mutationFn: async (input: {
      settings: CardFxPricingSettings;
    }): Promise<CardFxPricingPreview> =>
      (await api.post("/admin/v1/card-fx-pricing/preview", input)).data,
  });
}

/** Save exactly the settings previewed under `previewHash`. */
export function useConfirmCardFxPricing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      settings: CardFxPricingSettings;
      previewHash: string;
      note?: string;
    }): Promise<CardFxPricingView> =>
      (await api.post("/admin/v1/card-fx-pricing/confirm", input)).data,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ["card-fx-pricing"] }),
  });
}

export function useCardFxPricingHistory(limit: number) {
  return useQuery<CardFxPricingHistoryRow[]>({
    queryKey: CARD_FX_PRICING_KEYS.history(limit),
    queryFn: async () =>
      (await api.get("/admin/v1/card-fx-pricing/history", { params: { limit } }))
        .data,
  });
}
