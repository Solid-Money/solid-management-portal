/**
 * Support → Privacy requests: a customer's GDPR request to erase their data
 * (Art. 17) or to get a copy of it (Art. 15). Mirrors accounts-service's
 * `privacy-requests/interfaces/privacy-request.interface.ts`; dates arrive as
 * ISO strings.
 */

export type PrivacyRequestType = "erasure" | "access";
export type PrivacyRequestSource = "app" | "support_chat" | "email" | "other";
export type PrivacyRequestStatus =
  | "open"
  | "awaiting_approval"
  | "in_progress"
  | "completed"
  | "cancelled";
export type PrivacyLocationAction = "erase" | "keep";
export type PrivacyLocationGroup =
  | "profile"
  | "security"
  | "devices"
  | "contacts"
  | "messaging"
  | "marketing"
  | "developer"
  | "operations"
  | "kyc"
  | "financial"
  | "records"
  | "vendors";

export interface PrivacyRequestsConfig {
  appRequestsEnabled: boolean;
  responseDays: number;
  maxExtensionDays: number;
  dueSoonDays: number;
  requireSecondApproval: boolean;
  operators: string[];
  holdRejectLabels: string[];
  holdMinBalanceUsd: number;
  holdWhenBalanceUnknown: boolean;
  holdOnActiveCard: boolean;
  holdRecentActivityDays: number;
  stopMarketingOnRequest: boolean;
  completionEmailTemplateId: number | null;
  /** Erase or keep, per location; only choices that differ from the default. */
  locations: Record<string, PrivacyLocationAction>;
  exportIncludeVendorData: boolean;
  exportMaxRecordsPerLocation: number;
}

/** What a settings save sends: only the fields that changed. */
export type PrivacyConfigPatch = Partial<PrivacyRequestsConfig>;

export interface PrivacyCatalogEntry {
  id: string;
  label: string;
  group: PrivacyLocationGroup;
  erasable: boolean;
  defaultAction: PrivacyLocationAction;
  keepReason?: string;
  eraseNote?: string;
  manualStep?: string;
}

export interface PrivacyHold {
  reason: string;
  by: string;
  at: string;
}

export interface PrivacyCheckRelease {
  checkIds: string[];
  /** Each released check as it failed when released: all it covers. */
  checks?: Array<{ id: string; detail: string }>;
  reason: string;
  by: string;
  at: string;
}

export interface PrivacyErasureApproval {
  requestedBy: string;
  requestedAt: string;
  planFingerprint: string;
  reason?: string;
  releasedChecks?: string[];
  approvedBy?: string;
  approvedAt?: string;
}

export type PrivacyStepOutcome =
  | "erased"
  | "kept"
  | "nothing_found"
  | "deferred"
  | "failed"
  | "manual"
  | "not_configured";

export interface PrivacyStepResult {
  locationId: string;
  label: string;
  outcome: PrivacyStepOutcome;
  count?: number;
  detail?: string;
  at: string;
}

export interface PrivacyExportRecord {
  at: string;
  by: string;
  sections: number;
  records: number;
}

export interface PrivacyRequestView {
  id: string;
  userId: string;
  username: string | null;
  type: PrivacyRequestType;
  source: PrivacyRequestSource;
  status: PrivacyRequestStatus;
  receivedAt: string;
  dueAt: string;
  extendedTo?: string | null;
  extensionReason?: string | null;
  createdBy: string;
  conversationId?: string | null;
  taskRef?: string | null;
  note?: string | null;
  hold?: PrivacyHold | null;
  releases?: PrivacyCheckRelease[];
  approval?: PrivacyErasureApproval | null;
  steps?: PrivacyStepResult[];
  exports?: PrivacyExportRecord[];
  /**
   * Marked running, but its run stopped before it finished (its lease ran
   * out): run it again.
   */
  runStale?: boolean;
  completedAt?: string | null;
  completedBy?: string | null;
  completionNote?: string | null;
  cancelledAt?: string | null;
  cancelledBy?: string | null;
  cancelReason?: string | null;
  createdAt: string;
  updatedAt: string;
  effectiveDueAt: string;
  daysLeft: number;
  dueState: "ok" | "due_soon" | "overdue" | "closed";
}

export type PrivacyVendorKey = "brevo" | "amplitude" | "intercom" | "sumsub";

export interface PrivacyRequestsOverview {
  config: PrivacyRequestsConfig;
  revision: string;
  usingDefaults: boolean;
  unreadable: boolean;
  youAreOperator: boolean;
  catalog: PrivacyCatalogEntry[];
  vendors: Record<PrivacyVendorKey, boolean>;
  requests: PrivacyRequestView[];
  counts: { open: number; dueSoon: number; overdue: number };
}

export interface PrivacyConfigChange {
  field: string;
  from: unknown;
  to: unknown;
}

export interface PrivacyConfigPreview {
  revision: string;
  confirmation: string;
  changes: PrivacyConfigChange[];
  warnings: string[];
  config: PrivacyRequestsConfig;
  refusal?: string;
}

export interface PrivacyConfigSaveRequest {
  patch: PrivacyConfigPatch;
  expectedRevision: string;
  confirmation: string;
  reason?: string;
}

export type PrivacyCheckId =
  | "manual_hold"
  | "kyc_labels"
  | "balance"
  | "balance_unknown"
  | "active_card"
  | "recent_activity";

export interface PrivacyCheck {
  id: PrivacyCheckId;
  ok: boolean;
  title: string;
  detail: string;
  releasable: boolean;
}

export interface PrivacyPlanLocation {
  id: string;
  label: string;
  group: PrivacyLocationGroup;
  action: PrivacyLocationAction;
  erasable: boolean;
  count: number | null;
  note?: string;
  manualStep?: string;
  notConfigured?: boolean;
}

export interface PrivacyErasurePreview {
  requestId: string;
  userId: string;
  username: string | null;
  accountClosed: boolean;
  alreadyErased: boolean;
  checks: PrivacyCheck[];
  blockingChecks: string[];
  locations: PrivacyPlanLocation[];
  planFingerprint: string;
  requireSecondApproval: boolean;
  canRun: boolean;
  refusal?: string;
  approval?: PrivacyErasureApproval | null;
}

export interface PrivacyErasureRequestBody {
  planFingerprint: string;
  reason?: string;
  releaseChecks?: string[];
  releaseReason?: string;
}

export interface PrivacyExportPreview {
  requestId: string;
  userId: string;
  sections: Array<{
    id: string;
    label: string;
    group: PrivacyLocationGroup;
    count: number;
    note?: string;
  }>;
  totalRecords: number;
  canDownload: boolean;
  refusal?: string;
}

export interface PrivacyExport {
  generatedAt: string;
  controller: string;
  userId: string;
  requestId: string;
  sections: Array<{
    id: string;
    label: string;
    group: PrivacyLocationGroup;
    keptBecause?: string;
    count: number;
    truncated?: boolean;
    records?: unknown[];
    note?: string;
  }>;
}

export interface CreatePrivacyRequestBody {
  userId: string;
  type: PrivacyRequestType;
  source: PrivacyRequestSource;
  /** ISO date; the day it reached us. Defaults to now server-side. */
  receivedAt?: string;
  conversationId?: string;
  taskRef?: string;
  note?: string;
}
