import type {
  PrivacyCatalogEntry,
  PrivacyConfigPatch,
  PrivacyErasurePreview,
  PrivacyLocationAction,
  PrivacyLocationGroup,
  PrivacyRequestSource,
  PrivacyRequestStatus,
  PrivacyRequestType,
  PrivacyRequestView,
  PrivacyRequestsConfig,
  PrivacyStepOutcome,
} from "@/types/privacy-requests";

/** Where the dashboard page lives; the user page links here. */
export const PRIVACY_REQUESTS_PATH = "/support/privacy-requests";

export function privacyRequestHref(id: string): string {
  return `${PRIVACY_REQUESTS_PATH}?request=${encodeURIComponent(id)}`;
}

export const PRIVACY_TYPE_LABELS: Record<PrivacyRequestType, string> = {
  erasure: "Erase data",
  access: "Copy of data",
};

export const PRIVACY_SOURCE_LABELS: Record<PrivacyRequestSource, string> = {
  app: "In the app",
  support_chat: "Support chat",
  email: "Email",
  other: "Other",
};

export const PRIVACY_STATUS_LABELS: Record<PrivacyRequestStatus, string> = {
  open: "Open",
  awaiting_approval: "Waiting for approval",
  in_progress: "Running",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const PRIVACY_GROUP_LABELS: Record<PrivacyLocationGroup, string> = {
  profile: "Profile",
  security: "Sign-in and security",
  devices: "Devices and app use",
  contacts: "Contacts",
  messaging: "Messages and notifications",
  marketing: "Marketing and waitlists",
  developer: "Developer keys",
  operations: "Operations",
  kyc: "ID checks (kept by law)",
  financial: "Money movements (kept by law)",
  records: "Records",
  vendors: "Other providers",
};

/** The order groups are shown in. */
export const PRIVACY_GROUP_ORDER: PrivacyLocationGroup[] = [
  "profile",
  "security",
  "devices",
  "contacts",
  "messaging",
  "marketing",
  "developer",
  "operations",
  "vendors",
  "kyc",
  "financial",
  "records",
];

export const PRIVACY_OUTCOME_LABELS: Record<PrivacyStepOutcome, string> = {
  erased: "Erased",
  kept: "Kept",
  nothing_found: "Nothing found",
  deferred: "Accepted, finishing at the provider",
  failed: "Failed",
  manual: "Do by hand",
  not_configured: "Not set up",
};

export const PRIVACY_VENDOR_LABELS = {
  brevo: "Brevo",
  amplitude: "Amplitude",
  intercom: "Intercom",
  sumsub: "Sumsub",
} as const;

/** Every settings field, in the order the editor shows them, with its label. */
export const PRIVACY_FIELD_LABELS: Record<keyof PrivacyRequestsConfig, string> =
  {
    appRequestsEnabled: "Customers can ask from the app",
    responseDays: "Days to answer",
    maxExtensionDays: "Longest extension (days)",
    dueSoonDays: "Due soon (days before)",
    requireSecondApproval: "Second operator approves each erasure",
    operators: "Operators",
    holdRejectLabels: "ID-check labels that hold an erasure",
    holdMinBalanceUsd: "Hold while balances reach (USD)",
    holdWhenBalanceUnknown: "Hold when a balance cannot be read",
    holdOnActiveCard: "Hold while a card is active",
    holdRecentActivityDays: "Hold after money moved within (days)",
    stopMarketingOnRequest: "Stop marketing as soon as erasure is asked",
    completionEmailTemplateId: "Brevo template emailed when done",
    locations: "Erase or keep",
    exportIncludeVendorData: "Copy includes provider data",
    exportMaxRecordsPerLocation: "Most records per section in a copy",
  };

/** How a change's field reads: `locations.app_opens` → "Erase or keep: App opens". */
export function privacyFieldLabel(
  field: string,
  catalog: PrivacyCatalogEntry[] = [],
): string {
  if (field.startsWith("locations.")) {
    const id = field.slice("locations.".length);
    const entry = catalog.find((location) => location.id === id);
    return `Erase or keep: ${entry?.label ?? id}`;
  }
  return PRIVACY_FIELD_LABELS[field as keyof PrivacyRequestsConfig] ?? field;
}

/** A settings value as a person reads it. */
export function describePrivacyValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "none";
  if (typeof value === "boolean") return value ? "on" : "off";
  if (Array.isArray(value)) {
    return value.length === 0 ? "none" : value.map(String).join(", ");
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** The action in force for one location: the stored choice, else its default. */
export function effectivePrivacyAction(
  entry: Pick<PrivacyCatalogEntry, "id" | "erasable" | "defaultAction">,
  locations: Record<string, PrivacyLocationAction>,
): PrivacyLocationAction {
  if (!entry.erasable) return "keep";
  return locations[entry.id] ?? entry.defaultAction;
}

/** Every location's action in force, keyed by id. */
export function effectivePrivacyActions(
  catalog: PrivacyCatalogEntry[],
  locations: Record<string, PrivacyLocationAction>,
): Record<string, PrivacyLocationAction> {
  const out: Record<string, PrivacyLocationAction> = {};
  for (const entry of catalog) {
    out[entry.id] = effectivePrivacyAction(entry, locations);
  }
  return out;
}

/**
 * Comma- or line-separated text as a clean list: trimmed, no blanks, no
 * repeats. `lowercase` for emails.
 */
export function parsePrivacyList(text: string, lowercase = false): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[\n,]/)) {
    const item = lowercase ? raw.trim().toLowerCase() : raw.trim();
    if (!item || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Only what changed between the saved settings and the form. Locations are
 * compared by the action in force, and only the ones that moved are sent: the
 * server merges them into what is stored.
 */
export function privacySettingsPatch(
  saved: PrivacyRequestsConfig,
  draft: PrivacyRequestsConfig,
  catalog: PrivacyCatalogEntry[],
): PrivacyConfigPatch {
  const patch: Record<string, unknown> = {};
  for (const key of Object.keys(PRIVACY_FIELD_LABELS) as Array<
    keyof PrivacyRequestsConfig
  >) {
    if (key === "locations") continue;
    if (!sameValue(saved[key], draft[key])) patch[key] = draft[key];
  }
  const before = effectivePrivacyActions(catalog, saved.locations);
  const after = effectivePrivacyActions(catalog, draft.locations);
  const moved: Record<string, PrivacyLocationAction> = {};
  for (const entry of catalog) {
    if (entry.erasable && before[entry.id] !== after[entry.id]) {
      moved[entry.id] = after[entry.id];
    }
  }
  if (Object.keys(moved).length > 0) patch.locations = moved;
  return patch as PrivacyConfigPatch;
}

/** Problems the form can see before asking the server; the server checks again. */
export function privacySettingsErrors(draft: PrivacyRequestsConfig): string[] {
  const errors: string[] = [];
  const whole = (value: number, min: number, max: number) =>
    Number.isInteger(value) && value >= min && value <= max;
  if (!whole(draft.responseDays, 1, 90)) {
    errors.push("Days to answer must be a whole number from 1 to 90.");
  }
  if (!whole(draft.maxExtensionDays, 0, 60)) {
    errors.push("The longest extension must be a whole number from 0 to 60.");
  }
  if (!whole(draft.dueSoonDays, 1, 30)) {
    errors.push("Due soon must be a whole number from 1 to 30.");
  }
  if (
    !Number.isFinite(draft.holdMinBalanceUsd) ||
    draft.holdMinBalanceUsd < 0 ||
    draft.holdMinBalanceUsd > 1_000_000
  ) {
    errors.push("The balance that holds an erasure must be from 0 to 1,000,000.");
  }
  if (!whole(draft.holdRecentActivityDays, 0, 365)) {
    errors.push("Recent money movement must be a whole number from 0 to 365.");
  }
  if (
    draft.completionEmailTemplateId !== null &&
    !whole(draft.completionEmailTemplateId, 1, 1_000_000)
  ) {
    errors.push("The Brevo template must be a template number, or empty.");
  }
  if (!whole(draft.exportMaxRecordsPerLocation, 1, 20_000)) {
    errors.push("Records per section must be a whole number from 1 to 20,000.");
  }
  const badEmail = draft.operators.find(
    (email) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
  );
  if (badEmail) errors.push(`"${badEmail}" is not an email address.`);
  return errors;
}

/** The deadline as a short phrase: "5 days left", "2 days overdue". */
export function describeDue(request: PrivacyRequestView): string {
  if (request.dueState === "closed") return "Closed";
  const days = request.daysLeft;
  if (days < 0) {
    const late = Math.abs(days);
    return `${late} day${late === 1 ? "" : "s"} overdue`;
  }
  if (days === 0) return "Due today";
  return `${days} day${days === 1 ? "" : "s"} left`;
}

export type BadgeTone =
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "muted"
  | "secondary";

export function dueTone(request: PrivacyRequestView): BadgeTone {
  switch (request.dueState) {
    case "overdue":
      return "danger";
    case "due_soon":
      return "warning";
    case "closed":
      return "muted";
    default:
      return "secondary";
  }
}

export function statusTone(status: PrivacyRequestStatus): BadgeTone {
  switch (status) {
    case "completed":
      return "success";
    case "cancelled":
      return "muted";
    case "awaiting_approval":
      return "warning";
    case "in_progress":
      return "info";
    default:
      return "secondary";
  }
}

export function outcomeTone(outcome: PrivacyStepOutcome): BadgeTone {
  switch (outcome) {
    case "erased":
    case "deferred":
      return "success";
    case "failed":
    case "not_configured":
      return "danger";
    case "manual":
      return "warning";
    case "kept":
      return "info";
    default:
      return "muted";
  }
}

/**
 * An approved erasure that did not finish: back to open with some steps
 * recorded, or still marked running after its run stopped. Run again repeats
 * only what did not finish.
 */
export function canRetryErasure(request: PrivacyRequestView): boolean {
  if (request.type !== "erasure" || !request.approval?.approvedAt) {
    return false;
  }
  if (request.status === "in_progress") return request.runStale === true;
  return request.status === "open" && (request.steps?.length ?? 0) > 0;
}

/** An erasure running now (not one whose run stopped). */
export function isErasureRunning(request: PrivacyRequestView): boolean {
  return request.status === "in_progress" && request.runStale !== true;
}

/**
 * The failing checks a release already made covers, as the server judged in
 * this preview: not blocking, and not among those being released now. A
 * release made for an ask that was withdrawn, or for a failure that has
 * changed since, covers nothing, so the server has it blocking again.
 */
export function checksReleasedBefore(
  preview: Pick<PrivacyErasurePreview, "checks" | "blockingChecks">,
  releasingNow: readonly string[],
): Set<string> {
  return new Set(
    preview.checks
      .filter(
        (check) =>
          !check.ok &&
          check.releasable &&
          !preview.blockingChecks.includes(check.id) &&
          !releasingNow.includes(check.id),
      )
      .map((check) => check.id),
  );
}

export function isOpenRequest(request: PrivacyRequestView): boolean {
  return request.status !== "completed" && request.status !== "cancelled";
}

/** A file name for a copy: no username, only ids and the day. */
export function privacyExportFileName(
  requestId: string,
  generatedAt: string,
): string {
  const day = generatedAt.slice(0, 10) || "copy";
  return `solid-data-copy-${requestId}-${day}.json`;
}
