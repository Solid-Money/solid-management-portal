import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import api from "@/lib/api";
import type {
  UpdateWirexQuestionnaireSettings,
  WirexQuestionnaireAction,
  WirexQuestionnaireActionPreview,
  WirexQuestionnaireActionResult,
  WirexQuestionnaireDefinitionPreview,
  WirexQuestionnaireDefinitionSource,
  WirexQuestionnaireOverview,
  WirexQuestionnaireSubmissionPage,
  WirexQuestionnaireSubmissionStatus,
} from "@/types";

const BASE = "/admin/v1/general-config/wirex-questionnaire";
export const WIREX_QUESTIONNAIRE_QUERY_KEY = ["wirex-questionnaire"] as const;
const SUBMISSIONS_QUERY_KEY = ["wirex-questionnaire-submissions"] as const;

/**
 * Config → General → Wirex questionnaire: settings, the imported
 * questionnaire, counts and readiness. No polling, so a refetch never swaps
 * values under a half-typed edit.
 */
export function useWirexQuestionnaire() {
  return useQuery<WirexQuestionnaireOverview>({
    queryKey: WIREX_QUESTIONNAIRE_QUERY_KEY,
    queryFn: async () => {
      const response = await api.get<WirexQuestionnaireOverview>(BASE);
      return response.data;
    },
  });
}

/** Every write returns the fresh overview; the submissions list goes stale. */
function useStoreOverview() {
  const queryClient = useQueryClient();
  return async (overview: WirexQuestionnaireOverview) => {
    // An overview read already in flight predates this write; cancel it so it
    // cannot land after and put the old values back.
    await queryClient.cancelQueries({
      queryKey: WIREX_QUESTIONNAIRE_QUERY_KEY,
    });
    queryClient.setQueryData(WIREX_QUESTIONNAIRE_QUERY_KEY, overview);
    void queryClient.invalidateQueries({ queryKey: SUBMISSIONS_QUERY_KEY });
  };
}

export function useUpdateWirexQuestionnaireSettings() {
  const store = useStoreOverview();
  return useMutation<
    WirexQuestionnaireOverview,
    Error,
    UpdateWirexQuestionnaireSettings
  >({
    mutationFn: async (body) => {
      const response = await api.patch<WirexQuestionnaireOverview>(BASE, body);
      return response.data;
    },
    onSuccess: store,
  });
}

/** Read and check a questionnaire. Saves nothing. */
export function usePreviewWirexQuestionnaireDefinition() {
  return useMutation<
    WirexQuestionnaireDefinitionPreview,
    Error,
    WirexQuestionnaireDefinitionSource
  >({
    mutationFn: async (body) => {
      const response = await api.post<WirexQuestionnaireDefinitionPreview>(
        `${BASE}/definition/preview`,
        body,
      );
      return response.data;
    },
  });
}

/** Save the previewed questionnaire; refused (409) if it is not the one seen. */
export function useConfirmWirexQuestionnaireDefinition() {
  const store = useStoreOverview();
  return useMutation<
    WirexQuestionnaireOverview,
    Error,
    WirexQuestionnaireDefinitionSource & {
      hash: string;
      expectedWriteId: string | null;
    }
  >({
    mutationFn: async (body) => {
      const response = await api.post<WirexQuestionnaireOverview>(
        `${BASE}/definition/confirm`,
        body,
      );
      return response.data;
    },
    onSuccess: store,
  });
}

export interface WirexQuestionnaireSubmissionsQuery {
  status: WirexQuestionnaireSubmissionStatus | "all";
  page: number;
  pageSize: number;
}

/** One page of users' submissions. Only once a questionnaire is imported. */
export function useWirexQuestionnaireSubmissions(
  query: WirexQuestionnaireSubmissionsQuery,
  enabled: boolean,
) {
  return useQuery<WirexQuestionnaireSubmissionPage>({
    queryKey: [...SUBMISSIONS_QUERY_KEY, query],
    enabled,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const response = await api.get<WirexQuestionnaireSubmissionPage>(
        `${BASE}/submissions`,
        {
          params: {
            page: query.page,
            pageSize: query.pageSize,
            ...(query.status !== "all" && { status: query.status }),
          },
        },
      );
      return response.data;
    },
  });
}

/** Drop one user's held answers so the app asks them again. */
export function useResetWirexQuestionnaireSubmission() {
  const store = useStoreOverview();
  return useMutation<WirexQuestionnaireOverview, Error, string>({
    mutationFn: async (id) => {
      const response = await api.post<WirexQuestionnaireOverview>(
        `${BASE}/submissions/${id}/reset`,
      );
      return response.data;
    },
    onSuccess: store,
  });
}

/** How many users an action would reach now. Changes nothing. */
export function usePreviewWirexQuestionnaireAction() {
  return useMutation<
    WirexQuestionnaireActionPreview,
    Error,
    WirexQuestionnaireAction
  >({
    mutationFn: async (action) => {
      const response = await api.post<WirexQuestionnaireActionPreview>(
        `${BASE}/actions/${action}/preview`,
      );
      return response.data;
    },
  });
}

/** Run one batch of a previewed action. */
export function useConfirmWirexQuestionnaireAction() {
  const queryClient = useQueryClient();
  return useMutation<
    WirexQuestionnaireActionResult,
    Error,
    { action: WirexQuestionnaireAction; expectedCount: number }
  >({
    mutationFn: async ({ action, expectedCount }) => {
      const response = await api.post<WirexQuestionnaireActionResult>(
        `${BASE}/actions/${action}/confirm`,
        { expectedCount },
      );
      return response.data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: WIREX_QUESTIONNAIRE_QUERY_KEY,
      });
      void queryClient.invalidateQueries({ queryKey: SUBMISSIONS_QUERY_KEY });
    },
  });
}
