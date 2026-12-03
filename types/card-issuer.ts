/**
 * A cardholder's account closed or restricted by the card issuer (Wirex), as
 * the admin routes under `/admin/v1/users/:id/card/issuer-recheck` and
 * `/admin/v1/card-issuer-closure/*` report it. Mirrors the shapes in
 * accounts-service `cards/issuer-closure/`.
 */

/** The two refusals the issuer's own account state can cause. */
export type IssuerBlockCode = "ISSUER_ACCOUNT_CLOSED" | "ISSUER_ACCOUNT_RESTRICTED";

/** How the issuer's account status reads: open, closed (Deleted) or restricted (Blocked). */
export type IssuerAccountState = "open" | "closed" | "restricted";

/** One field a re-check or repair would change, as text. */
export interface IssuerClosureFieldChange {
  field: string;
  before: string;
  after: string;
}

/** The user page's "Re-check with Wirex" preview. Changes nothing. */
export interface IssuerRecheckPreview {
  userId: string;
  cardCustomerId: string | null;
  canApply: boolean;
  blockedReason?: string;
  current: {
    wirexUserStatus: string | null;
    issuerClosedAt: string | null;
    issuerClosureSource: string | null;
    activationFailureCode: string | null;
    activationFailureReason: string | null;
  };
  live: {
    readable: boolean;
    error?: string;
    accountStatus: string | null;
    state: IssuerAccountState | null;
    /** One line support can hand Wirex. */
    trace: string;
  };
  changes: IssuerClosureFieldChange[];
  fingerprint: string;
}

export interface IssuerRecheckResult extends IssuerRecheckPreview {
  applied: IssuerClosureFieldChange[];
}

export interface IssuerBlockCopy {
  reason: string;
  detail: string;
}

export interface IssuerClosureSettings {
  autoApplyFromWebhook: boolean;
  copy: Record<IssuerBlockCode, IssuerBlockCopy>;
}

export interface IssuerClosureSettingsChange {
  at: string;
  by: string;
  reason: string | null;
  changes: IssuerClosureFieldChange[];
}

export interface IssuerClosureSettingsView {
  settings: IssuerClosureSettings;
  defaults: IssuerClosureSettings;
  customised: string[];
  revision: string | null;
  updatedAt: string | null;
  history: IssuerClosureSettingsChange[];
}

/** An edit: a field left out keeps its value, an empty wording goes back to the default. */
export interface IssuerClosureSettingsEdit {
  autoApplyFromWebhook?: boolean;
  copy?: Partial<Record<IssuerBlockCode, Partial<IssuerBlockCopy>>>;
}

export interface IssuerClosureSettingsPreview {
  before: IssuerClosureSettings;
  after: IssuerClosureSettings;
  changes: IssuerClosureFieldChange[];
  warnings: string[];
  revision: string | null;
}

export type IssuerRepairOutcome =
  | "closed"
  | "restricted"
  | "cleared"
  | "reclassified"
  | "unchanged"
  | "unreadable";

export interface IssuerRepairRow {
  userId: string;
  cardCustomerId: string;
  outcome: IssuerRepairOutcome;
  accountStatus: string | null;
  before: { code: string | null; reason: string | null };
  after: { code: string | null; reason: string | null };
  changes: IssuerClosureFieldChange[];
  trace: string;
  error?: string;
}

export interface IssuerRepairPreview {
  codes: string[];
  limit: number;
  total: number;
  scanned: number;
  hasMore: boolean;
  counts: Record<IssuerRepairOutcome, number>;
  rows: IssuerRepairRow[];
  changeCount: number;
  canApply: boolean;
  previewToken: string;
}

export interface IssuerRepairResult {
  applied: number;
  failed: Array<{ userId: string; error: string }>;
  counts: Record<IssuerRepairOutcome, number>;
  /** The preview read again after the apply; null when that read failed. */
  preview: IssuerRepairPreview | null;
}
