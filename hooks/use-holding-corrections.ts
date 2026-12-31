import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  confirmHoldingCorrection,
  getHoldingCorrectionItems,
  listHoldingCorrections,
  startHoldingCorrection,
} from "@/lib/api";
import { isCorrectionWorking } from "@/lib/holding-points";
import type {
  HoldingCorrectionItemPage,
  HoldingCorrectionRun,
  HoldingCorrectionRunStatus,
  StartHoldingCorrection,
} from "@/types";

export const HOLDING_CORRECTIONS_QUERY_KEY = ["holding-corrections"] as const;
const ITEMS_QUERY_KEY = ["holding-correction-items"] as const;

/** How often a run that is previewing or crediting is re-read. */
const WORKING_POLL_MS = 3_000;

/**
 * Recent holding points corrections, newest first. Polls while any of them is
 * previewing or crediting, so progress moves on its own; idle otherwise. An
 * older ready run can be confirmed after a newer preview started, so the
 * newest run alone does not say whether one is working.
 */
export function useHoldingCorrections() {
  return useQuery<HoldingCorrectionRun[]>({
    queryKey: HOLDING_CORRECTIONS_QUERY_KEY,
    queryFn: async () => (await listHoldingCorrections()).data.data,
    refetchInterval: (query) =>
      query.state.data?.some((run) => isCorrectionWorking(run.status))
        ? WORKING_POLL_MS
        : false,
  });
}

/**
 * One page of the awards a run found short. The run's status is part of the
 * key, so the page is read again once the run stops working.
 */
export function useHoldingCorrectionItems(
  runId: string | undefined,
  status: HoldingCorrectionRunStatus | undefined,
  page: number,
  pageSize: number,
) {
  return useQuery<HoldingCorrectionItemPage>({
    queryKey: [...ITEMS_QUERY_KEY, runId, status, page, pageSize],
    enabled: !!runId,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await getHoldingCorrectionItems(runId!, { page, pageSize })).data.data,
    refetchInterval:
      status && isCorrectionWorking(status) ? WORKING_POLL_MS * 2 : false,
  });
}

function useRefreshAfter() {
  const queryClient = useQueryClient();
  return (run: HoldingCorrectionRun) => {
    queryClient.setQueryData<HoldingCorrectionRun[]>(
      HOLDING_CORRECTIONS_QUERY_KEY,
      (previous) => [run, ...(previous ?? []).filter((r) => r.id !== run.id)],
    );
    void queryClient.invalidateQueries({
      queryKey: HOLDING_CORRECTIONS_QUERY_KEY,
    });
    void queryClient.invalidateQueries({ queryKey: ITEMS_QUERY_KEY });
  };
}

/** Preview what past holding awards paid short. Credits nothing. */
export function useStartHoldingCorrection() {
  const refresh = useRefreshAfter();
  return useMutation<HoldingCorrectionRun, Error, StartHoldingCorrection>({
    mutationFn: async (body) => (await startHoldingCorrection(body)).data.data,
    onSuccess: refresh,
  });
}

/** Credit a ready preview's points, each award at most once. */
export function useConfirmHoldingCorrection() {
  const refresh = useRefreshAfter();
  return useMutation<HoldingCorrectionRun, Error, string>({
    mutationFn: async (runId) =>
      (await confirmHoldingCorrection(runId)).data.data,
    onSuccess: refresh,
  });
}
