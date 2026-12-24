"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import api from "@/lib/api";
import type {
  WalletTopupFeeHistoryRow,
  WalletTopupFeePreview,
  WalletTopupFeeSettings,
  WalletTopupFeeView,
} from "@/types/wallet-topup-fee";

export const WALLET_TOPUP_FEE_KEYS = {
  view: ["wallet-topup-fee", "view"] as const,
  history: (limit: number) => ["wallet-topup-fee", "history", limit] as const,
};

export function useWalletTopupFee() {
  return useQuery<WalletTopupFeeView>({
    queryKey: WALLET_TOPUP_FEE_KEYS.view,
    queryFn: async () => (await api.get("/admin/v1/wallet-topup-fee")).data,
  });
}

/** What saving these settings would change and charge. Saves nothing. */
export function usePreviewWalletTopupFee() {
  return useMutation({
    mutationFn: async (input: {
      settings: WalletTopupFeeSettings;
    }): Promise<WalletTopupFeePreview> =>
      (await api.post("/admin/v1/wallet-topup-fee/preview", input)).data,
  });
}

/** Save exactly the settings previewed under `previewHash`. */
export function useConfirmWalletTopupFee() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      settings: WalletTopupFeeSettings;
      previewHash: string;
      note?: string;
    }): Promise<WalletTopupFeeView> =>
      (await api.post("/admin/v1/wallet-topup-fee/confirm", input)).data,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ["wallet-topup-fee"] }),
  });
}

export function useWalletTopupFeeHistory(limit: number) {
  return useQuery<WalletTopupFeeHistoryRow[]>({
    queryKey: WALLET_TOPUP_FEE_KEYS.history(limit),
    queryFn: async () =>
      (
        await api.get("/admin/v1/wallet-topup-fee/history", {
          params: { limit },
        })
      ).data,
  });
}
