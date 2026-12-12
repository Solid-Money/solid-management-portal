import type {
  IssuerBlockCode,
  IssuerClosureSettings,
  IssuerClosureSettingsEdit,
  IssuerRepairOutcome,
} from "@/types/card-issuer";

/**
 * Pure helpers for the card issuer closure pages. The backend reads Wirex and
 * decides every change; these label what it reports and build the edit an
 * admin made to the settings.
 */

export const ISSUER_BLOCK_CODES: readonly IssuerBlockCode[] = [
  "ISSUER_ACCOUNT_CLOSED",
  "ISSUER_ACCOUNT_RESTRICTED",
];

export const ISSUER_BLOCK_LABEL: Record<IssuerBlockCode, string> = {
  ISSUER_ACCOUNT_CLOSED: "Account closed by the card partner",
  ISSUER_ACCOUNT_RESTRICTED: "Account restricted by the card partner",
};

/** Longest wording the app lays out; the backend refuses anything longer. */
export const ISSUER_COPY_LIMITS = { reason: 160, detail: 1000 } as const;

/** The recorded failures the bulk repair may re-check, and what each means. */
export const ISSUER_REPAIR_CODES: ReadonlyArray<{
  code: string;
  label: string;
  defaultOn: boolean;
}> = [
  {
    code: "COUNTRY_NOT_SUPPORTED",
    label: "“Not available in your country”",
    defaultOn: true,
  },
  {
    code: "ISSUER_ACCOUNT_RESTRICTED",
    label: "Restricted by the card partner",
    defaultOn: false,
  },
  {
    code: "DOCUMENT_COUNTRY_MISMATCH",
    label: "ID document from another country",
    defaultOn: false,
  },
];

export const ISSUER_REPAIR_OUTCOME_LABEL: Record<IssuerRepairOutcome, string> = {
  closed: "Closed by Wirex — recorded as closed",
  restricted: "Blocked by Wirex — reworded to restricted",
  cleared: "Wirex would issue now — failure cleared",
  reclassified: "A different refusal applies — reworded",
  unchanged: "Already right — left alone",
  unreadable: "Wirex could not be read — left alone",
};

export const ISSUER_REPAIR_OUTCOME_VARIANT: Record<
  IssuerRepairOutcome,
  "danger" | "warning" | "success" | "info" | "muted"
> = {
  closed: "danger",
  restricted: "warning",
  cleared: "success",
  reclassified: "info",
  unchanged: "muted",
  unreadable: "muted",
};

/** Outcomes in the order the summary lists them. */
export const ISSUER_REPAIR_OUTCOMES: readonly IssuerRepairOutcome[] = [
  "closed",
  "restricted",
  "cleared",
  "reclassified",
  "unchanged",
  "unreadable",
];

/** What an issuer account state means for the cardholder, in support's words. */
export function describeIssuerState(state: string | null | undefined): string {
  switch (state) {
    case "closed":
      return "Closed by Wirex (user deleted). No card can be issued or replaced.";
    case "restricted":
      return "Restricted by Wirex (user blocked). Cards cannot be issued until Wirex lifts it.";
    case "open":
      return "Open at Wirex.";
    default:
      return "Unknown — Wirex could not be read.";
  }
}

/** How a field name from a change list reads to support. */
export function issuerFieldLabel(field: string): string {
  const labels: Record<string, string> = {
    wirexUserStatus: "Wirex account status",
    wirexUserStatusAt: "Status read at",
    issuerClosedAt: "Closed by issuer at",
    issuerClosureSource: "Closure recorded by",
    cardActivationFailureCode: "Activation failure",
    cardActivationFailureReason: "Shown to the user (headline)",
    cardActivationFailureDetail: "Shown to the user (detail)",
    cardActivationFailureTerminal: "Final (no retry)",
    cardActivationFailedAt: "Failed at",
    autoApplyFromWebhook: "Record closures from the Wirex webhook",
  };
  if (labels[field]) return labels[field];
  const copy = /^copy\.(ISSUER_ACCOUNT_CLOSED|ISSUER_ACCOUNT_RESTRICTED)\.(reason|detail)$/.exec(
    field,
  );
  if (copy) {
    const code = copy[1] as IssuerBlockCode;
    return `${ISSUER_BLOCK_LABEL[code]} — ${copy[2] === "reason" ? "headline" : "detail"}`;
  }
  return field;
}

/**
 * The edit that turns `current` into `draft`: only fields that differ, so a
 * save never pins a default nobody touched. An emptied wording is sent as ""
 * and goes back to the default.
 */
export function issuerClosureSettingsEdit(
  current: IssuerClosureSettings,
  draft: IssuerClosureSettings,
): IssuerClosureSettingsEdit {
  const edit: IssuerClosureSettingsEdit = {};
  if (draft.autoApplyFromWebhook !== current.autoApplyFromWebhook) {
    edit.autoApplyFromWebhook = draft.autoApplyFromWebhook;
  }
  for (const code of ISSUER_BLOCK_CODES) {
    for (const field of ["reason", "detail"] as const) {
      const before = current.copy[code][field].trim();
      const after = draft.copy[code][field].trim();
      if (before === after) continue;
      edit.copy = edit.copy ?? {};
      edit.copy[code] = { ...edit.copy[code], [field]: after };
    }
  }
  return edit;
}

/** True when `edit` changes nothing. */
export const isEmptyIssuerEdit = (edit: IssuerClosureSettingsEdit): boolean =>
  edit.autoApplyFromWebhook === undefined && !edit.copy;
