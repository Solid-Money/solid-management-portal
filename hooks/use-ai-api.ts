"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import api from "@/lib/api";
import type {
  AiApiAccountAction,
  AiApiAdminOverview,
  AiApiAgentOnboardingPreview,
  AiApiAgentOnboardingSettings,
  AiApiAgentOnboardingStats,
  AiApiAgentOnboardingView,
  AiApiAdminUser,
  AiApiAdminUsersPage,
  AiApiKeyAction,
  AiApiModelStatusReport,
  AiApiRoutingPreview,
  AiApiRoutingSettings,
  AiApiRoutingView,
  AiApiSettings,
  AiApiSettingsPatch,
  AiApiUpstreamCatalog,
} from "@/types/ai-api";

export const AI_API_KEYS = {
  all: ["ai-api"] as const,
  overview: (from?: string, to?: string) =>
    ["ai-api", "overview", from ?? "month", to ?? "now"] as const,
  users: (search: string, page: number, campaignId?: string) =>
    ["ai-api", "users", search, page, campaignId] as const,
  user: (userId: string) => ["ai-api", "user", userId] as const,
  settings: ["ai-api", "settings"] as const,
  upstreamModels: ["ai-api", "upstream-models"] as const,
  routing: ["ai-api", "routing"] as const,
  modelStatus: ["ai-api", "model-status"] as const,
  agentOnboarding: ["ai-api", "agent-onboarding"] as const,
  agentOnboardingStats: (days: number) =>
    ["ai-api", "agent-onboarding-stats", days] as const,
};

export function useAiApiOverview(range: { from?: string; to?: string }) {
  return useQuery<{ data: AiApiAdminOverview; canEdit: boolean }>({
    queryKey: AI_API_KEYS.overview(range.from, range.to),
    queryFn: async () =>
      (await api.get("/admin/v1/ai-api", { params: range })).data,
    placeholderData: keepPreviousData,
  });
}

export function useAiApiUsers(params: {
  search: string;
  campaignId?: string;
  page: number;
  limit?: number;
}) {
  return useQuery<AiApiAdminUsersPage>({
    queryKey: AI_API_KEYS.users(params.search, params.page, params.campaignId),
    queryFn: async () =>
      (
        await api.get("/admin/v1/ai-api/users", {
          params: {
            search: params.search || undefined,
            campaignId: params.campaignId,
            page: params.page,
            limit: params.limit ?? 25,
          },
        })
      ).data,
    // Switching campaigns must not show users from the previous result.
  });
}

export function useAiApiUser(userId: string) {
  return useQuery<{ data: AiApiAdminUser; canEdit: boolean }>({
    queryKey: AI_API_KEYS.user(userId),
    queryFn: async () =>
      (await api.get(`/admin/v1/ai-api/users/${encodeURIComponent(userId)}`))
        .data,
    enabled: !!userId,
  });
}

export function useAiApiSettings() {
  return useQuery<{ data: AiApiSettings; canEdit: boolean }>({
    queryKey: AI_API_KEYS.settings,
    queryFn: async () => (await api.get("/admin/v1/ai-api/settings")).data,
  });
}

/**
 * AntSeed's models with their gateway ids and seller rates. Only read once an
 * admin asks for it: it is a call to the gateway, not to our database.
 */
export function useAiApiUpstreamModels(enabled: boolean) {
  return useQuery<AiApiUpstreamCatalog>({
    queryKey: AI_API_KEYS.upstreamModels,
    queryFn: async () =>
      (await api.get("/admin/v1/ai-api/upstream-models")).data.data,
    enabled,
    staleTime: 60 * 1000,
    retry: false,
  });
}

export function useSaveAiApiSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (patch: AiApiSettingsPatch) =>
      (await api.put("/admin/v1/ai-api/settings", patch)).data as {
        data: AiApiSettings;
        canEdit: boolean;
      },
    onSuccess: (result) =>
      queryClient.setQueryData(AI_API_KEYS.settings, result),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: AI_API_KEYS.all }),
  });
}

/**
 * Every write on one user returns that user as it now is, so the page shows
 * the result without another read. Their audit trail is refreshed too.
 */
function useUserWrite<TInput>(
  userId: string,
  request: (input: TInput) => Promise<{ data: { data: AiApiAdminUser } }>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (response) => {
      const current = queryClient.getQueryData<{
        data: AiApiAdminUser;
        canEdit: boolean;
      }>(AI_API_KEYS.user(userId));
      queryClient.setQueryData(AI_API_KEYS.user(userId), {
        canEdit: current?.canEdit ?? true,
        data: response.data.data,
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: AI_API_KEYS.all });
      void queryClient.invalidateQueries({
        queryKey: ["user-audit-log", userId],
      });
    },
  });
}

export function useAiApiKeyAction(userId: string) {
  return useUserWrite(
    userId,
    (input: { keyId: string; action: AiApiKeyAction; reason: string }) =>
      api.post(
        `/admin/v1/ai-api/keys/${encodeURIComponent(input.keyId)}/${input.action}`,
        { reason: input.reason },
      ),
  );
}

export function useAiApiKeyLimit(userId: string) {
  return useUserWrite(
    userId,
    (input: { keyId: string; monthlyLimitUsd: number; reason: string }) =>
      api.post(
        `/admin/v1/ai-api/keys/${encodeURIComponent(input.keyId)}/limit`,
        { monthlyLimitUsd: input.monthlyLimitUsd, reason: input.reason },
      ),
  );
}

export function useAiApiAccountAction(userId: string) {
  return useUserWrite(
    userId,
    (input: { action: AiApiAccountAction; reason: string }) =>
      api.post(
        `/admin/v1/ai-api/users/${encodeURIComponent(userId)}/${input.action}`,
        { reason: input.reason },
      ),
  );
}

/** The seller routing and key limits: what runs now, what is saved, each field's range. */
export function useAiApiRouting() {
  return useQuery<{ data: AiApiRoutingView; canEdit: boolean }>({
    queryKey: AI_API_KEYS.routing,
    queryFn: async () => (await api.get("/admin/v1/ai-api/routing")).data,
  });
}

/** What saving these routing settings would change. Saves nothing. */
export function usePreviewAiApiRouting() {
  return useMutation({
    mutationFn: async (settings: AiApiRoutingSettings) =>
      (
        (await api.post("/admin/v1/ai-api/routing/preview", { settings }))
          .data as { data: AiApiRoutingPreview }
      ).data,
  });
}

/** Save exactly the routing settings previewed under `previewHash`. */
export function useConfirmAiApiRouting() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      settings: AiApiRoutingSettings;
      previewHash: string;
      note?: string;
    }) =>
      (await api.post("/admin/v1/ai-api/routing/confirm", input)).data as {
        data: AiApiRoutingView;
        canEdit: boolean;
      },
    onSuccess: (result) =>
      queryClient.setQueryData(AI_API_KEYS.routing, result),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: AI_API_KEYS.routing });
      void queryClient.invalidateQueries({ queryKey: AI_API_KEYS.modelStatus });
    },
  });
}

/**
 * Every model live, from the accounts service's last seller lists: served or
 * hidden, by which seller, and why not. Refreshed while the page is open.
 */
export function useAiApiModelStatus(refreshMs = 30_000) {
  return useQuery<{ data: AiApiModelStatusReport }>({
    queryKey: AI_API_KEYS.modelStatus,
    queryFn: async () =>
      // The section shows its own error and a retry: no toast every 30 seconds.
      (await api.get("/admin/v1/ai-api/model-status", { quietErrors: true }))
        .data,
    refetchInterval: refreshMs,
    refetchIntervalInBackground: false,
  });
}

/**
 * Onboarding through an agent: what runs now, what is saved, each field's
 * range, the agents on offer and the public links.
 */
export function useAgentOnboarding() {
  return useQuery<{ data: AiApiAgentOnboardingView; canEdit: boolean }>({
    queryKey: AI_API_KEYS.agentOnboarding,
    queryFn: async () =>
      (await api.get("/admin/v1/ai-api/agent-onboarding")).data,
  });
}

/** What saving these agent onboarding settings would change. Saves nothing. */
export function usePreviewAgentOnboarding() {
  return useMutation({
    mutationFn: async (settings: AiApiAgentOnboardingSettings) =>
      (
        (
          await api.post("/admin/v1/ai-api/agent-onboarding/preview", {
            settings,
          })
        ).data as { data: AiApiAgentOnboardingPreview }
      ).data,
  });
}

/** Save exactly the agent onboarding settings previewed under `previewHash`. */
export function useConfirmAgentOnboarding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      settings: AiApiAgentOnboardingSettings;
      previewHash: string;
      note?: string;
    }) =>
      (await api.post("/admin/v1/ai-api/agent-onboarding/confirm", input))
        .data as { data: AiApiAgentOnboardingView; canEdit: boolean },
    onSuccess: (result) =>
      queryClient.setQueryData(AI_API_KEYS.agentOnboarding, result),
    onSettled: () =>
      void queryClient.invalidateQueries({
        queryKey: AI_API_KEYS.agentOnboarding,
      }),
  });
}

/** Setup file reads, sign-ins, connections and what followed, over `days`. */
export function useAgentOnboardingStats(days: number) {
  return useQuery<{ data: AiApiAgentOnboardingStats }>({
    queryKey: AI_API_KEYS.agentOnboardingStats(days),
    queryFn: async () =>
      // The panel shows its own error and a retry.
      (
        await api.get("/admin/v1/ai-api/agent-onboarding/stats", {
          params: { days },
          quietErrors: true,
        })
      ).data,
    placeholderData: keepPreviousData,
  });
}
