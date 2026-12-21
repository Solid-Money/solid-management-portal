"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/components/auth-provider";
import { getPointsSeasonStatus, runPointsSeasonJob } from "@/lib/api";
import { referralV4Retry } from "@/lib/referral-v4";
import type {
  PointsSeasonRunRequest,
  PointsSeasonRunResult,
} from "@/types/points-program";

export const POINTS_SEASON_KEYS = {
  status: ["points-season", "status"] as const,
};

/**
 * Where Points Season 2 stands (live or scheduled, first balance day, points
 * so far, open items). Never retried on an answer or a "not deployed yet" —
 * the panel shows those states itself.
 */
export function usePointsSeasonStatus(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: POINTS_SEASON_KEYS.status,
    queryFn: getPointsSeasonStatus,
    enabled: !!user && enabled,
    staleTime: 60 * 1000,
    retry: referralV4Retry,
  });
}

/**
 * Preview or run one Season 2 job. A run that wrote something moves the
 * totals, so the status is read again after it; a preview changes nothing.
 */
export function useRunPointsSeasonJob() {
  const queryClient = useQueryClient();
  return useMutation<PointsSeasonRunResult, Error, PointsSeasonRunRequest>({
    mutationFn: runPointsSeasonJob,
    onSuccess: (result, request) => {
      if (!request.dryRun || !result.dryRun) {
        void queryClient.invalidateQueries({
          queryKey: POINTS_SEASON_KEYS.status,
        });
      }
    },
  });
}
