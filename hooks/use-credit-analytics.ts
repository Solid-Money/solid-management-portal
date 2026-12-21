"use client";

import { useQuery } from "@tanstack/react-query";
import api from "@/lib/api";
import {
  CREDIT_QUERY_KEYS,
  CREDIT_REFRESH_INTERVALS,
  type CreditOverviewResponse,
  type CreditSeriesResponse,
  type CreditTokensResponse,
  type CreditUsersResponse,
} from "@/types/credit-analytics";

/** The credit book now: debt, collateral, lifetime flows, per core. Unscoped by date. */
export function useCreditOverview() {
  return useQuery<CreditOverviewResponse>({
    queryKey: CREDIT_QUERY_KEYS.overview(),
    queryFn: async () => {
      const response = await api.get("/admin/v1/analytics/credit/overview");
      return response.data;
    },
    refetchInterval: CREDIT_REFRESH_INTERVALS.overview,
    staleTime: CREDIT_REFRESH_INTERVALS.overview / 2,
  });
}

/** Credit and cash spend, repayments, interest and the book by UTC day. */
export function useCreditSeries(queryString: string) {
  return useQuery<CreditSeriesResponse>({
    queryKey: CREDIT_QUERY_KEYS.series(queryString),
    queryFn: async () => {
      const response = await api.get(`/admin/v1/analytics/credit/series?${queryString}`);
      return response.data;
    },
    refetchInterval: CREDIT_REFRESH_INTERVALS.series,
    staleTime: CREDIT_REFRESH_INTERVALS.series / 2,
  });
}

/** Each token's cash-path sales against what was locked as collateral. */
export function useCreditTokens(queryString: string) {
  return useQuery<CreditTokensResponse>({
    queryKey: CREDIT_QUERY_KEYS.tokens(queryString),
    queryFn: async () => {
      const response = await api.get(`/admin/v1/analytics/credit/tokens?${queryString}`);
      return response.data;
    },
    refetchInterval: CREDIT_REFRESH_INTERVALS.tokens,
    staleTime: CREDIT_REFRESH_INTERVALS.tokens / 2,
  });
}

/** Credit users' positions and window spend, and the credit vs cash cohorts. */
export function useCreditUsers(queryString: string) {
  return useQuery<CreditUsersResponse>({
    queryKey: CREDIT_QUERY_KEYS.users(queryString),
    queryFn: async () => {
      const response = await api.get(`/admin/v1/analytics/credit/users?${queryString}`);
      return response.data;
    },
    refetchInterval: CREDIT_REFRESH_INTERVALS.users,
    staleTime: CREDIT_REFRESH_INTERVALS.users / 2,
  });
}
