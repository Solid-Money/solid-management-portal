"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import api from "@/lib/api";
import { isRevenueTabResponse, RevenueResponseError } from "@/lib/revenue-tab";
import {
  OVERVIEW_QUERY_KEYS,
  OVERVIEW_REFRESH_MS,
  type RevenueTabResponse,
} from "@/types/overview";

/**
 * The Revenue tab for the picked range. Only runs while the tab is open
 * (`enabled`): it reads the range and the twelve periods before it.
 */
export function useRevenueTab(from: string, to: string, enabled: boolean) {
  return useQuery<RevenueTabResponse>({
    queryKey: OVERVIEW_QUERY_KEYS.revenue(from, to),
    queryFn: async () => {
      const response = await api.get<unknown>("/admin/v1/overview/revenue", {
        params: { from, to },
      });
      // A payload missing what the tab reads goes to the error and retry
      // path instead of breaking the page, as its own kind of error: the
      // server did answer, so the page must not blame the connection.
      if (!isRevenueTabResponse(response.data)) {
        throw new RevenueResponseError();
      }
      return response.data;
    },
    enabled,
    refetchInterval: OVERVIEW_REFRESH_MS,
    staleTime: OVERVIEW_REFRESH_MS / 2,
    placeholderData: keepPreviousData,
  });
}
