"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import api from "@/lib/api";
import type {
  BusinessPreorderDetail,
  BusinessPreorderList,
  BusinessPreorderRefundInput,
  BusinessPreorderRefundPreview,
  BusinessPreorderSettings,
  BusinessPreorderSettingsPreview,
  BusinessPreorderSettingsView,
  BusinessPreorderStatus,
} from "@/types/business-preorders";

const BASE = "/admin/v1/business-preorders";

export interface BusinessPreorderListParams {
  status?: BusinessPreorderStatus;
  search?: string;
  page: number;
  limit: number;
}

export const BUSINESS_PREORDER_KEYS = {
  all: ["business-preorders"] as const,
  list: (params: BusinessPreorderListParams) =>
    ["business-preorders", "list", params] as const,
  detail: (id: string) => ["business-preorders", "detail", id] as const,
  settings: ["business-preorders", "settings"] as const,
};

export function useBusinessPreorders(params: BusinessPreorderListParams) {
  return useQuery<BusinessPreorderList>({
    queryKey: BUSINESS_PREORDER_KEYS.list(params),
    queryFn: async () =>
      (
        await api.get(BASE, {
          params: {
            status: params.status,
            search: params.search || undefined,
            page: params.page,
            limit: params.limit,
          },
        })
      ).data,
    placeholderData: keepPreviousData,
  });
}

export function useBusinessPreorder(id: string | null) {
  return useQuery<BusinessPreorderDetail>({
    queryKey: BUSINESS_PREORDER_KEYS.detail(id ?? ""),
    queryFn: async () =>
      (await api.get(`${BASE}/${encodeURIComponent(id ?? "")}`)).data,
    enabled: !!id,
  });
}

/** What recording this refund would do. Records nothing. */
export function usePreviewBusinessPreorderRefund(id: string) {
  return useMutation({
    mutationFn: async (
      input: BusinessPreorderRefundInput,
    ): Promise<BusinessPreorderRefundPreview> =>
      (
        await api.post(
          `${BASE}/${encodeURIComponent(id)}/refund/preview`,
          input,
        )
      ).data,
  });
}

/** Record exactly the refund previewed under `previewHash`. */
export function useConfirmBusinessPreorderRefund(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      input: BusinessPreorderRefundInput & { previewHash: string },
    ): Promise<BusinessPreorderDetail> =>
      (
        await api.post(
          `${BASE}/${encodeURIComponent(id)}/refund/confirm`,
          input,
        )
      ).data,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: BUSINESS_PREORDER_KEYS.all }),
  });
}

export function useBusinessPreorderSettings() {
  return useQuery<BusinessPreorderSettingsView>({
    queryKey: BUSINESS_PREORDER_KEYS.settings,
    queryFn: async () => (await api.get(`${BASE}/settings`)).data,
  });
}

/** What saving these settings would change. Saves nothing. */
export function usePreviewBusinessPreorderSettings() {
  return useMutation({
    mutationFn: async (input: {
      settings: BusinessPreorderSettings;
    }): Promise<BusinessPreorderSettingsPreview> =>
      (await api.post(`${BASE}/settings/preview`, input)).data,
  });
}

/** Save exactly the settings previewed under `previewHash`. */
export function useConfirmBusinessPreorderSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      settings: BusinessPreorderSettings;
      previewHash: string;
    }): Promise<BusinessPreorderSettingsView> =>
      (await api.post(`${BASE}/settings/confirm`, input)).data,
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: BUSINESS_PREORDER_KEYS.settings,
      }),
  });
}
