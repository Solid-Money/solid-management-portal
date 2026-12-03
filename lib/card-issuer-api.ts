import api from "@/lib/api";
import type {
  IssuerClosureSettingsChange,
  IssuerClosureSettingsEdit,
  IssuerClosureSettingsPreview,
  IssuerClosureSettingsView,
  IssuerRecheckPreview,
  IssuerRecheckResult,
  IssuerRepairPreview,
  IssuerRepairResult,
} from "@/types/card-issuer";

/**
 * The card issuer (Wirex) closing or restricting a cardholder's account
 * (flash-admins-service → accounts-service). Every write is previewed first
 * and confirmed against what the preview showed: the preview hands back a
 * fingerprint or token, and the confirm is refused with a 409 when Wirex or
 * our record moved in between. The admin's name on the audit trail comes from
 * the Firebase token, never from here.
 */

/**
 * Read this cardholder's Wirex account live and say what our record would
 * change to. Read-only. Quiet: the dialog shows its own error.
 */
export const getIssuerRecheckPreview = async (userId: string) =>
  (
    await api.get<{ data: IssuerRecheckPreview }>(
      `/admin/v1/users/${userId}/card/issuer-recheck`,
      { quietErrors: true },
    )
  ).data.data;

/** Apply the re-check the admin previewed. */
export const applyIssuerRecheck = async (
  userId: string,
  body: { fingerprint: string; reason: string },
) =>
  (
    await api.post<{ data: IssuerRecheckResult }>(
      `/admin/v1/users/${userId}/card/issuer-recheck`,
      body,
    )
  ).data.data;

/**
 * Re-read from Wirex every Wirex application whose recorded failure is one of
 * `codes`, and say what each would become. Read-only, but calls Wirex once per
 * row, so it runs only when asked.
 */
export const previewIssuerRepair = async (body: {
  codes?: string[];
  limit?: number;
}) =>
  (
    await api.post<{ data: IssuerRepairPreview }>(
      "/admin/v1/card-issuer-closure/repair/preview",
      body,
      { quietErrors: true },
    )
  ).data.data;

/** Apply a previewed repair: its token and change count must still match. */
export const applyIssuerRepair = async (body: {
  codes?: string[];
  limit?: number;
  previewToken: string;
  expectedCount: number;
  reason: string;
}) =>
  (
    await api.post<{ data: IssuerRepairResult }>(
      "/admin/v1/card-issuer-closure/repair",
      body,
    )
  ).data.data;

/** The settings in force, the defaults, and who changed what. */
export const getIssuerClosureSettings = async () =>
  (
    await api.get<{ data: IssuerClosureSettingsView }>(
      "/admin/v1/card-issuer-closure/settings",
    )
  ).data.data;

/** What saving `edit` would change, with any warnings. Saves nothing. */
export const previewIssuerClosureSettings = async (
  edit: IssuerClosureSettingsEdit,
) =>
  (
    await api.post<{ data: IssuerClosureSettingsPreview }>(
      "/admin/v1/card-issuer-closure/settings/preview",
      { edit },
      { quietErrors: true },
    )
  ).data.data;

/** Save `edit`, if nobody has saved since `expectedRevision` was read. */
export const saveIssuerClosureSettings = async (body: {
  edit: IssuerClosureSettingsEdit;
  expectedRevision: string | null;
  reason: string;
}) =>
  (
    await api.patch<{
      data: IssuerClosureSettingsView & { saved: IssuerClosureSettingsChange };
    }>("/admin/v1/card-issuer-closure/settings", body)
  ).data.data;
