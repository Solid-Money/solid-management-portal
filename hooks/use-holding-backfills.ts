import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  confirmHoldingBackfill,
  getHoldingBackfillItems,
  listHoldingBackfills,
  startHoldingBackfill,
} from "@/lib/api";
import {
  isCorrectionWorking,
  msUntilBackfillExpiry,
} from "@/lib/holding-points";
import type {
  HoldingBackfillItemPage,
  HoldingBackfillRun,
  HoldingBackfillRunStatus,
  StartHoldingBackfill,
} from "@/types";

export const HOLDING_BACKFILLS_QUERY_KEY = ["holding-backfills"] as const;
const ITEMS_QUERY_KEY = ["holding-backfill-items"] as const;

/** How often a run that is previewing or crediting is re-read. */
const WORKING_POLL_MS = 3_000;

/**
 * Recent missed holding points backfills, newest first. Polls while any of
 * them is previewing or crediting, so progress moves on its own. An older
 * ready run can be confirmed after a newer preview started, so the newest run
 * alone does not say whether one is working. Otherwise reads them again just
 * after a confirmable preview expires, so a page left open stops offering a
 * confirm the server would refuse. A preview still read as confirmable after
 * its expiry here (read just before it, or re-rendered inside the margin) is
 * re-read every few seconds for a short while, then left to the next read.
 */
export function useHoldingBackfills() {
  return useQuery<HoldingBackfillRun[]>({
    queryKey: HOLDING_BACKFILLS_QUERY_KEY,
    queryFn: async () => (await listHoldingBackfills()).data.data,
    refetchInterval: (query) => {
      const runs = query.state.data ?? [];
      if (runs.some((run) => isCorrectionWorking(run.status))) {
        return WORKING_POLL_MS;
      }
      return msUntilBackfillExpiry(runs) ?? false;
    },
  });
}

/**
 * One page of the unpaid gaps a run found. The run's status is part of the
 * key, so the page is read again once the run stops working.
 */
export function useHoldingBackfillItems(
  runId: string | undefined,
  status: HoldingBackfillRunStatus | undefined,
  page: number,
  pageSize: number,
) {
  return useQuery<HoldingBackfillItemPage>({
    queryKey: [...ITEMS_QUERY_KEY, runId, status, page, pageSize],
    enabled: !!runId,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (await getHoldingBackfillItems(runId!, { page, pageSize })).data.data,
    refetchInterval:
      status && isCorrectionWorking(status) ? WORKING_POLL_MS * 2 : false,
  });
}

function useRefreshAfter() {
  const queryClient = useQueryClient();
  return (run: HoldingBackfillRun) => {
    queryClient.setQueryData<HoldingBackfillRun[]>(
      HOLDING_BACKFILLS_QUERY_KEY,
      (previous) => [run, ...(previous ?? []).filter((r) => r.id !== run.id)],
    );
    void queryClient.invalidateQueries({
      queryKey: HOLDING_BACKFILLS_QUERY_KEY,
    });
    void queryClient.invalidateQueries({ queryKey: ITEMS_QUERY_KEY });
  };
}

/** Preview the hours no holding award paid. Credits nothing. */
export function useStartHoldingBackfill() {
  const refresh = useRefreshAfter();
  return useMutation<HoldingBackfillRun, Error, StartHoldingBackfill>({
    mutationFn: async (body) => (await startHoldingBackfill(body)).data.data,
    onSuccess: refresh,
  });
}

/** Credit a ready preview's points, each gap at most once. */
export function useConfirmHoldingBackfill() {
  const refresh = useRefreshAfter();
  return useMutation<HoldingBackfillRun, Error, string>({
    mutationFn: async (runId) =>
      (await confirmHoldingBackfill(runId)).data.data,
    onSuccess: refresh,
  });
}
