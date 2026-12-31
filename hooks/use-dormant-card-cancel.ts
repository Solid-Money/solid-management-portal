import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import api from "@/lib/api";
import { isDormantRunWorking } from "@/lib/dormant-card-cancel";
import type {
  DormantCardCancelItemFilter,
  DormantCardCancelItemPage,
  DormantCardCancelOverview,
  DormantCardCancelRun,
  DormantCardCancelRunStatus,
  DormantCardCancelSettingsPreview,
  DormantCardCancelSettingsSaved,
  UpdateDormantCardCancelConfig,
} from "@/types";

const BASE = "/admin/v1/general-config/dormant-cards";
export const DORMANT_CARDS_QUERY_KEY = ["dormant-card-cancel"] as const;
const ITEMS_QUERY_KEY = ["dormant-card-cancel-items"] as const;

/** How often a run that is scanning or closing cards is re-read. */
const WORKING_POLL_MS = 3_000;

/**
 * The dormant card settings, the latest run and the recent ones. Polls while
 * a run is scanning or closing cards, so progress moves on its own.
 */
export function useDormantCardCancel() {
  return useQuery<DormantCardCancelOverview>({
    queryKey: DORMANT_CARDS_QUERY_KEY,
    queryFn: async () =>
      (await api.get<DormantCardCancelOverview>(BASE)).data,
    refetchInterval: (query) => {
      const status = query.state.data?.run?.status;
      return status && isDormantRunWorking(status) ? WORKING_POLL_MS : false;
    },
  });
}

export interface DormantCardItemsQuery {
  filter: DormantCardCancelItemFilter;
  search: string;
  page: number;
  limit: number;
}

/**
 * One page of a run's cards. The run's status is in the key, so the page is
 * read once more when the run stops working.
 */
export function useDormantCardCancelItems(
  runId: string | undefined,
  status: DormantCardCancelRunStatus | undefined,
  query: DormantCardItemsQuery,
  working: boolean,
) {
  return useQuery<DormantCardCancelItemPage>({
    queryKey: [...ITEMS_QUERY_KEY, runId, status, query],
    enabled: !!runId,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<DormantCardCancelItemPage>(`${BASE}/${runId}/items`, {
          params: {
            filter: query.filter,
            page: query.page,
            limit: query.limit,
            ...(query.search.trim() && { search: query.search.trim() }),
          },
        })
      ).data,
    refetchInterval: working ? WORKING_POLL_MS * 2 : false,
  });
}

/**
 * Every card in a run matching `filter` and `search`, page by page, for the
 * CSV export: the same cards the list shows.
 */
export async function fetchAllDormantCardItems(
  runId: string,
  filter: DormantCardCancelItemFilter = "all",
  search = "",
) {
  const limit = 200;
  const term = search.trim();
  const items: DormantCardCancelItemPage["items"] = [];
  for (let page = 1; ; page++) {
    const response = await api.get<DormantCardCancelItemPage>(
      `${BASE}/${runId}/items`,
      { params: { filter, page, limit, ...(term && { search: term }) } },
    );
    items.push(...response.data.items);
    if (
      response.data.items.length < limit ||
      items.length >= response.data.total
    ) {
      return items;
    }
  }
}

/** What saving a settings edit would do. Read-only. */
export const previewDormantCardSettings = (
  changes: UpdateDormantCardCancelConfig,
) =>
  api.post<DormantCardCancelSettingsPreview>(
    `${BASE}/settings/preview`,
    changes,
  );

/**
 * Save a previewed settings edit. Refused (409) when the stored settings
 * changed since the preview; audited with the optional note.
 */
export const saveDormantCardSettings = (
  changes: UpdateDormantCardCancelConfig,
  previewToken: string,
  reason?: string,
) =>
  api.patch<DormantCardCancelSettingsSaved>(`${BASE}/settings`, {
    ...changes,
    previewToken,
    ...(reason ? { reason } : {}),
  });

/** After any change to a run: the run and its cards are stale. */
function useRefreshAfter() {
  const queryClient = useQueryClient();
  return (run: DormantCardCancelRun) => {
    queryClient.setQueryData<DormantCardCancelOverview>(
      DORMANT_CARDS_QUERY_KEY,
      (previous) => (previous ? { ...previous, run } : previous),
    );
    void queryClient.invalidateQueries({ queryKey: DORMANT_CARDS_QUERY_KEY });
    void queryClient.invalidateQueries({ queryKey: ITEMS_QUERY_KEY });
  };
}

/** Preview the dormant cards by the settings in force. Changes no card. */
export function usePreviewDormantCards() {
  const refresh = useRefreshAfter();
  return useMutation<DormantCardCancelRun, Error, void>({
    mutationFn: async () =>
      (await api.post<DormantCardCancelRun>(`${BASE}/preview`)).data,
    onSuccess: refresh,
  });
}

/** Close the previewed cards at Wirex. Irreversible. */
export function useConfirmDormantCards() {
  const refresh = useRefreshAfter();
  return useMutation<
    DormantCardCancelRun,
    Error,
    { runId: string; expectedCount: number }
  >({
    mutationFn: async ({ runId, expectedCount }) =>
      (
        await api.post<DormantCardCancelRun>(`${BASE}/${runId}/confirm`, {
          expectedCount,
        })
      ).data,
    onSuccess: refresh,
  });
}

/** Discard a preview, or stop closing cards. */
export function useStopDormantCards() {
  const refresh = useRefreshAfter();
  return useMutation<DormantCardCancelRun, Error, string>({
    mutationFn: async (runId) =>
      (await api.post<DormantCardCancelRun>(`${BASE}/${runId}/stop`)).data,
    onSuccess: refresh,
  });
}
