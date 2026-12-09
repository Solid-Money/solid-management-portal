import api from "@/lib/api";
import type {
  InvestorRoomLink,
  InvestorRoomLinkDetail,
  InvestorRoomLinkInput,
  InvestorRoomNotifyPreview,
  InvestorRoomNotifyTestResult,
  InvestorRoomOverview,
  InvestorRoomPreviewLink,
  InvestorRoomSession,
  InvestorRoomSessionDetail,
  InvestorRoomSessionsQuery,
  InvestorRoomSettings,
  InvestorRoomSettingsPatch,
  InvestorRoomUploadedFile,
  InvestorRoomVersion,
  InvestorRoomVersionInput,
} from "@/types/investor-room";

/**
 * The investor room (`/admin/v1/investor-room/*`), proxied by admins-service
 * to flash-support-service. Every portal admin can use it; changes record who
 * made them.
 */
const base = "/admin/v1/investor-room";

export const getInvestorRoom = async () =>
  (await api.get<InvestorRoomOverview>(base)).data;

// ---- Links ------------------------------------------------------------------

export const listInvestorLinks = async () =>
  (await api.get<InvestorRoomLink[]>(`${base}/links`)).data;

export const getInvestorLink = async (id: string) =>
  (await api.get<InvestorRoomLinkDetail>(`${base}/links/${id}`)).data;

export const createInvestorLink = async (input: InvestorRoomLinkInput) =>
  (await api.post<InvestorRoomLink>(`${base}/links`, input)).data;

export const updateInvestorLink = async (id: string, input: InvestorRoomLinkInput) =>
  (await api.patch<InvestorRoomLink>(`${base}/links/${id}`, input)).data;

export const revokeInvestorLink = async (id: string) =>
  (await api.post<InvestorRoomLink>(`${base}/links/${id}/revoke`)).data;

export const restoreInvestorLink = async (id: string) =>
  (await api.post<InvestorRoomLink>(`${base}/links/${id}/restore`)).data;

// ---- Visits -----------------------------------------------------------------

export const listInvestorSessions = async (query: InvestorRoomSessionsQuery) =>
  (await api.get<InvestorRoomSession[]>(`${base}/sessions`, { params: query })).data;

export const getInvestorSession = async (id: string) =>
  (await api.get<InvestorRoomSessionDetail>(`${base}/sessions/${id}`)).data;

// ---- Content ----------------------------------------------------------------

/** One file of a new version; the version is made from all of them afterwards. */
export const uploadInvestorRoomFile = async (path: string, file: Blob) => {
  const form = new FormData();
  form.append("path", path);
  form.append("file", file, path.split("/").pop() || "file");
  return (await api.post<InvestorRoomUploadedFile>(`${base}/files`, form, { quietErrors: true })).data;
};

export const listInvestorRoomVersions = async () =>
  (await api.get<InvestorRoomVersion[]>(`${base}/versions`)).data;

export const createInvestorRoomVersion = async (input: {
  label?: string;
  files: InvestorRoomUploadedFile[];
}) => (await api.post<InvestorRoomVersion>(`${base}/versions`, input)).data;

export const updateInvestorRoomVersion = async (id: string, input: InvestorRoomVersionInput) =>
  (await api.patch<InvestorRoomVersion>(`${base}/versions/${id}`, input)).data;

export const publishInvestorRoomVersion = async (id: string) =>
  (await api.post<InvestorRoomVersion>(`${base}/versions/${id}/publish`)).data;

export const deleteInvestorRoomVersion = async (id: string) =>
  (await api.delete<{ deleted: true }>(`${base}/versions/${id}`)).data;

/** A short-lived link to look at a version as investors would; never counted or notified. */
export const createInvestorRoomPreview = async (versionId?: string) =>
  (
    await api.post<InvestorRoomPreviewLink>(`${base}/previews`, versionId ? { versionId } : {}, {
      quietErrors: true,
    })
  ).data;

// ---- Settings ---------------------------------------------------------------

/** A 409 means someone saved since the form was loaded; the caller shows that itself. */
export const saveInvestorRoomSettings = async (patch: InvestorRoomSettingsPatch) =>
  (await api.put<InvestorRoomSettings>(`${base}/settings`, patch, { quietErrors: true })).data;

export const previewInvestorRoomNotifications = async () =>
  (await api.get<InvestorRoomNotifyPreview>(`${base}/notifications/preview`)).data;

export const testInvestorRoomNotification = async (input: {
  channel: "slack" | "email";
  slackWebhookUrl?: string;
}) => (await api.post<InvestorRoomNotifyTestResult>(`${base}/notifications/test`, input)).data;
