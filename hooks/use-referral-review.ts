import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import api from "@/lib/api";
import type {
  DebtRefundPreview,
  DebtRefundResult,
  ReferralBlockedReferrerRow,
  ReferralBlockMode,
  ReferralBlockResult,
  ReferralDecisionAction,
  ReferralDecisionResult,
  ReferralGoodwillTerms,
  ReferralRecheckRun,
  ReferralReviewPage,
  ReferralReviewQuery,
  ReferralUnblockResult,
} from "@/types/referral-review";

const BASE = "/admin/v1/referral-review";

/** Everything a decision can change, refetched after one. */
const REVIEW_KEY = ["referral-review"] as const;

/**
 * After a decision or a block: the review page, and any user page that shows
 * the rewards or the audit trail it touched (`user-referral-card`,
 * `user-audit-log-card`, keyed `[prefix, userId]`).
 */
function invalidateAfterDecision(
  queryClient: ReturnType<typeof useQueryClient>,
) {
  void queryClient.invalidateQueries({ queryKey: REVIEW_KEY });
  void queryClient.invalidateQueries({ queryKey: ["user-referrals"] });
  void queryClient.invalidateQueries({ queryKey: ["user-audit-log"] });
}

const DECISION_PATH: Record<ReferralDecisionAction, string> = {
  hold: "hold",
  approve: "approve",
  approve_friend_only: "approve-friend-only",
  approve_goodwill: "approve-goodwill",
  reject: "reject",
  clawback: "clawback",
  keep_paid: "keep-paid",
};

export function useReferralReviewPage(query: ReferralReviewQuery) {
  return useQuery<ReferralReviewPage>({
    queryKey: [...REVIEW_KEY, "rows", query],
    queryFn: async () =>
      (
        await api.get<ReferralReviewPage>(BASE, {
          params: {
            status: query.status,
            page: query.page,
            limit: query.limit,
            ...(query.reason && { reason: query.reason }),
            ...(query.referrer && { referrer: query.referrer }),
            ...(query.users && { users: query.users }),
          },
        })
      ).data,
    placeholderData: keepPreviousData,
  });
}

/**
 * Hold, approve, approve for the friend only, approve as goodwill, or reject —
 * one user or many. `terms` is read only by a goodwill approval.
 */
export function useReferralDecision() {
  const queryClient = useQueryClient();
  return useMutation<
    ReferralDecisionResult,
    Error,
    {
      action: ReferralDecisionAction;
      users: string[];
      reason: string;
      terms?: ReferralGoodwillTerms;
    }
  >({
    mutationFn: async ({ action, users, reason, terms }) =>
      (
        await api.post<ReferralDecisionResult>(
          `${BASE}/${DECISION_PATH[action]}`,
          {
            users,
            reason,
            ...(action === "approve_goodwill" && terms && { terms }),
          },
        )
      ).data,
    onSettled: () => invalidateAfterDecision(queryClient),
  });
}

export function useBlockedReferrers() {
  return useQuery<ReferralBlockedReferrerRow[]>({
    queryKey: [...REVIEW_KEY, "blocked"],
    queryFn: async () =>
      (await api.get<ReferralBlockedReferrerRow[]>(`${BASE}/blocked-referrers`))
        .data,
  });
}

export function useBlockReferrer() {
  const queryClient = useQueryClient();
  return useMutation<
    ReferralBlockResult,
    Error,
    { referrer: string; mode: ReferralBlockMode; reason: string }
  >({
    mutationFn: async (body) =>
      (await api.post<ReferralBlockResult>(`${BASE}/blocked-referrers`, body))
        .data,
    onSettled: () => invalidateAfterDecision(queryClient),
  });
}

export function useUnblockReferrer() {
  const queryClient = useQueryClient();
  return useMutation<
    ReferralUnblockResult,
    Error,
    { referrer: string; reason: string }
  >({
    mutationFn: async (body) =>
      (
        await api.post<ReferralUnblockResult>(
          `${BASE}/blocked-referrers/unblock`,
          body,
        )
      ).data,
    onSettled: () => invalidateAfterDecision(queryClient),
  });
}

/** Recent runs; polled while one of them is still going, so it reads done. */
export function useRecheckRuns() {
  return useQuery<ReferralRecheckRun[]>({
    queryKey: [...REVIEW_KEY, "rechecks"],
    queryFn: async () =>
      (await api.get<ReferralRecheckRun[]>(`${BASE}/recheck`)).data,
    refetchInterval: (query) =>
      query.state.data?.some((run) => run.status === "running") ? 3000 : false,
  });
}

/** One run, polled every 2s while it is still going. */
export function useRecheckRun(id: string | null) {
  return useQuery<ReferralRecheckRun>({
    queryKey: [...REVIEW_KEY, "recheck", id],
    queryFn: async () =>
      (await api.get<ReferralRecheckRun>(`${BASE}/recheck/${id}`)).data,
    enabled: !!id,
    refetchInterval: (query) =>
      query.state.data?.status === "running" ? 2000 : false,
  });
}

export function useStartRecheck() {
  const queryClient = useQueryClient();
  return useMutation<
    ReferralRecheckRun,
    Error,
    { dryRun: boolean; reason?: string }
  >({
    mutationFn: async (body) =>
      (await api.post<ReferralRecheckRun>(`${BASE}/recheck`, body)).data,
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: [...REVIEW_KEY, "rechecks"],
      });
    },
  });
}

/**
 * What paying back these debts would send — read fresh each time it is
 * shown, never from cache, since it is what the admin confirms against.
 */
export function useDebtRefundPreview(debtIds: string[], enabled: boolean) {
  return useQuery<DebtRefundPreview>({
    queryKey: [...REVIEW_KEY, "debt-refund-preview", [...debtIds].sort()],
    queryFn: async () =>
      (
        await api.post<DebtRefundPreview>(`${BASE}/debt-refunds/preview`, {
          debtIds,
        })
      ).data,
    enabled: enabled && debtIds.length > 0,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}

/** Pay back what was netted under debts that were never owed. Sends money. */
export function useRefundDebts() {
  const queryClient = useQueryClient();
  return useMutation<
    DebtRefundResult,
    Error,
    { debtIds: string[]; reason: string }
  >({
    mutationFn: async (body) =>
      (await api.post<DebtRefundResult>(`${BASE}/debt-refunds`, body)).data,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["user-referrals-v4"] });
      void queryClient.invalidateQueries({ queryKey: ["user-audit-log"] });
      void queryClient.invalidateQueries({
        queryKey: [...REVIEW_KEY, "debt-refund-preview"],
      });
    },
  });
}
