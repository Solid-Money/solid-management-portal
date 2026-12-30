import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import api from "@/lib/api";
import { settingsSaveWarning } from "@/lib/wirex-recheck";
import type {
  CardNameRetryConfig,
  CardSplitNoticeConfig,
  GeneralConfig,
  SumsubLinkConfig,
  UpdateRainRtfConfig,
  UpdateRainSunsetConfig,
  UpdateSumsubLinkConfig,
  UpdateWirexRecheckConfig,
  WirexRecheckConfig,
} from "@/types";

export const GENERAL_CONFIG_QUERY_KEY = ["general-config"] as const;
export const SUMSUB_LINK_QUERY_KEY = ["general-config", "sumsub-link"] as const;
export const WIREX_RECHECK_QUERY_KEY = [
  "general-config",
  "wirex-recheck",
] as const;
export const CARD_NAME_RETRY_QUERY_KEY = [
  "general-config",
  "card-name-retry",
] as const;
export const CARD_SPLIT_NOTICE_QUERY_KEY = [
  "general-config",
  "card-split-notice",
] as const;

/**
 * The one-off operational settings on Config → General.
 *
 * No polling. These change only when somebody on this page changes them, and
 * a background refetch mid-edit would swap the values under a half-typed
 * address.
 */
export function useGeneralConfig() {
  return useQuery<GeneralConfig>({
    queryKey: GENERAL_CONFIG_QUERY_KEY,
    queryFn: async () => {
      const response = await api.get<GeneralConfig>("/admin/v1/general-config");
      return response.data;
    },
  });
}

/**
 * Save a change to the Real-Time Funding settings.
 *
 * The response is the settings as they now resolve, written straight into the
 * cache. That matters more here than on an ordinary form: clearing a field
 * falls back to the environment rather than to blank, so what an operator
 * typed and what the app will now use are routinely different, and only the
 * server can say which.
 */
export function useUpdateRainRtfConfig() {
  const queryClient = useQueryClient();

  return useMutation<GeneralConfig, Error, UpdateRainRtfConfig>({
    mutationFn: async (changes) => {
      const response = await api.patch<GeneralConfig>(
        "/admin/v1/general-config/rain-rtf",
        changes,
      );
      return response.data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(GENERAL_CONFIG_QUERY_KEY, data);
    },
  });
}

/**
 * Save a change to the Rain sunset settings. Same contract as the RTF save:
 * the response is the whole page as it now resolves, written into the cache.
 */
export function useUpdateRainSunsetConfig() {
  const queryClient = useQueryClient();

  return useMutation<GeneralConfig, Error, UpdateRainSunsetConfig>({
    mutationFn: async (changes) => {
      const response = await api.patch<GeneralConfig>(
        "/admin/v1/general-config/rain-sunset",
        changes,
      );
      return response.data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(GENERAL_CONFIG_QUERY_KEY, data);
    },
  });
}

/**
 * Existing Sumsub checks: the linking settings and the Rain users whose move
 * to Wirex waits on a check they already had. Its own request, so a Sumsub
 * outage or a refused token never blanks the rest of the page.
 */
export function useSumsubLinkConfig() {
  return useQuery<SumsubLinkConfig>({
    queryKey: SUMSUB_LINK_QUERY_KEY,
    queryFn: async () => {
      const response = await api.get<SumsubLinkConfig>(
        "/admin/v1/general-config/sumsub-link",
      );
      return response.data;
    },
  });
}

/** Save the linking settings; the response is the block as it now resolves. */
export function useUpdateSumsubLinkConfig() {
  const queryClient = useQueryClient();

  return useMutation<SumsubLinkConfig, Error, UpdateSumsubLinkConfig>({
    mutationFn: async (changes) => {
      const response = await api.patch<SumsubLinkConfig>(
        "/admin/v1/general-config/sumsub-link",
        changes,
      );
      return response.data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(SUMSUB_LINK_QUERY_KEY, data);
    },
  });
}

/**
 * Waiting on Wirex: its settings and the users registered with Wirex who are
 * still undecided. Its own request, like the Sumsub block, so a failure here
 * leaves the rest of the page working.
 */
export function useWirexRecheckConfig() {
  return useQuery<WirexRecheckConfig>({
    queryKey: WIREX_RECHECK_QUERY_KEY,
    queryFn: async () => {
      const response = await api.get<WirexRecheckConfig>(
        "/admin/v1/general-config/wirex-recheck",
      );
      return response.data;
    },
  });
}

/** Save the re-check settings; the response is the block as it now resolves. */
export function useUpdateWirexRecheckConfig() {
  const queryClient = useQueryClient();

  return useMutation<WirexRecheckConfig, Error, UpdateWirexRecheckConfig>({
    mutationFn: async (changes) => {
      const response = await api.patch<WirexRecheckConfig>(
        "/admin/v1/general-config/wirex-recheck",
        changes,
      );
      return response.data;
    },
    // Said here, not in the editor: the editor can unmount (its section
    // collapsed) before the save answers, and a per-call callback then never
    // runs. An unaudited save is said only here, so it stays until closed.
    onSuccess: (data) => {
      queryClient.setQueryData(WIREX_RECHECK_QUERY_KEY, data);
      const warning = settingsSaveWarning(data);
      if (warning) {
        toast.warning(warning, {
          duration: Number.POSITIVE_INFINITY,
          closeButton: true,
        });
      } else {
        toast.success("Wirex re-check settings saved.");
      }
    },
  });
}

/**
 * Card name errors: when a name refusal from Wirex's card system reopens by
 * itself, and the applications stuck on one. Its own request, so a failure
 * here leaves the rest of the page working. Saving goes through a preview
 * (`previewCardNameRetryConfig` / `saveCardNameRetryConfig` in `lib/api`).
 */
export function useCardNameRetryConfig() {
  return useQuery<CardNameRetryConfig>({
    queryKey: CARD_NAME_RETRY_QUERY_KEY,
    queryFn: async () => {
      const response = await api.get<CardNameRetryConfig>(
        "/admin/v1/general-config/card-name-retry",
      );
      return response.data;
    },
  });
}

/**
 * The card balance split notice: whether the app, the card panel and Solid AI
 * say when a card balance is split across Fuse and Base, and from what
 * amount. Saved through a server preview and a confirm
 * (`previewCardSplitNoticeConfig` / `saveCardSplitNoticeConfig` in `lib/api`).
 */
export function useCardSplitNoticeConfig() {
  return useQuery<CardSplitNoticeConfig>({
    queryKey: CARD_SPLIT_NOTICE_QUERY_KEY,
    queryFn: async () => {
      const response = await api.get<CardSplitNoticeConfig>(
        "/admin/v1/general-config/card-split-notice",
      );
      return response.data;
    },
  });
}
