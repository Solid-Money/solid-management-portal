"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  createInvestorLink,
  createInvestorRoomPreview,
  createInvestorRoomVersion,
  deleteInvestorRoomVersion,
  getInvestorLink,
  getInvestorRoom,
  getInvestorSession,
  listInvestorLinks,
  listInvestorRoomVersions,
  listInvestorSessions,
  previewInvestorRoomNotifications,
  publishInvestorRoomVersion,
  restoreInvestorLink,
  revokeInvestorLink,
  saveInvestorRoomSettings,
  testInvestorRoomNotification,
  updateInvestorLink,
  updateInvestorRoomVersion,
} from "@/lib/investor-room-api";
import type {
  InvestorRoomLinkInput,
  InvestorRoomSessionsQuery,
  InvestorRoomSettingsPatch,
  InvestorRoomUploadedFile,
  InvestorRoomVersionInput,
} from "@/types/investor-room";

export const INVESTOR_ROOM_KEYS = {
  all: ["investor-room"] as const,
  overview: ["investor-room", "overview"] as const,
  links: ["investor-room", "links"] as const,
  link: (id: string) => ["investor-room", "link", id] as const,
  sessions: (query: InvestorRoomSessionsQuery) => ["investor-room", "sessions", query] as const,
  session: (id: string) => ["investor-room", "session", id] as const,
  versions: ["investor-room", "versions"] as const,
  notifyPreview: ["investor-room", "notify-preview"] as const,
};

/** Visits change while someone reads: the views refresh every half minute. */
const LIVE_MS = 30_000;

export function useInvestorRoom() {
  return useQuery({
    queryKey: INVESTOR_ROOM_KEYS.overview,
    queryFn: getInvestorRoom,
    refetchInterval: LIVE_MS,
  });
}

export function useInvestorLinks() {
  return useQuery({
    queryKey: INVESTOR_ROOM_KEYS.links,
    queryFn: listInvestorLinks,
    refetchInterval: LIVE_MS,
  });
}

export function useInvestorLink(id: string | null) {
  return useQuery({
    queryKey: INVESTOR_ROOM_KEYS.link(id ?? ""),
    queryFn: () => getInvestorLink(id!),
    enabled: !!id,
    refetchInterval: LIVE_MS,
  });
}

export function useInvestorSessions(query: InvestorRoomSessionsQuery) {
  return useQuery({
    queryKey: INVESTOR_ROOM_KEYS.sessions(query),
    queryFn: () => listInvestorSessions(query),
    placeholderData: keepPreviousData,
    refetchInterval: LIVE_MS,
  });
}

export function useInvestorSession(id: string | null) {
  return useQuery({
    queryKey: INVESTOR_ROOM_KEYS.session(id ?? ""),
    queryFn: () => getInvestorSession(id!),
    enabled: !!id,
    refetchInterval: LIVE_MS,
  });
}

export function useInvestorRoomVersions() {
  return useQuery({ queryKey: INVESTOR_ROOM_KEYS.versions, queryFn: listInvestorRoomVersions });
}

export function useInvestorRoomNotifyPreview(enabled: boolean) {
  return useQuery({
    queryKey: INVESTOR_ROOM_KEYS.notifyPreview,
    queryFn: previewInvestorRoomNotifications,
    enabled,
    staleTime: 0,
  });
}

/** Every change refreshes the whole page's data: counts, links and versions move together. */
function useRoomMutation<TInput, TResult>(fn: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: INVESTOR_ROOM_KEYS.all }),
  });
}

export function useCreateInvestorLink() {
  return useRoomMutation((input: InvestorRoomLinkInput) => createInvestorLink(input));
}

export function useUpdateInvestorLink() {
  return useRoomMutation(({ id, input }: { id: string; input: InvestorRoomLinkInput }) =>
    updateInvestorLink(id, input),
  );
}

export function useRevokeInvestorLink() {
  return useRoomMutation((id: string) => revokeInvestorLink(id));
}

export function useRestoreInvestorLink() {
  return useRoomMutation((id: string) => restoreInvestorLink(id));
}

export function useCreateInvestorRoomVersion() {
  return useRoomMutation((input: { label?: string; files: InvestorRoomUploadedFile[] }) =>
    createInvestorRoomVersion(input),
  );
}

export function useUpdateInvestorRoomVersion() {
  return useRoomMutation(({ id, input }: { id: string; input: InvestorRoomVersionInput }) =>
    updateInvestorRoomVersion(id, input),
  );
}

export function usePublishInvestorRoomVersion() {
  return useRoomMutation((id: string) => publishInvestorRoomVersion(id));
}

export function useDeleteInvestorRoomVersion() {
  return useRoomMutation((id: string) => deleteInvestorRoomVersion(id));
}

export function useSaveInvestorRoomSettings() {
  return useRoomMutation((patch: InvestorRoomSettingsPatch) => saveInvestorRoomSettings(patch));
}

export function useInvestorRoomPreview() {
  return useMutation({ mutationFn: (versionId?: string) => createInvestorRoomPreview(versionId) });
}

export function useTestInvestorRoomNotification() {
  return useMutation({ mutationFn: testInvestorRoomNotification });
}
