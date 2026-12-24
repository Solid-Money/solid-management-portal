import type {
  CardActivationFailureSource,
  CardNameRetryResolved,
  CardNameRetrySetting,
  CardNameRetryState,
  ClearActivationFailureVerdict,
  UpdateCardNameRetryConfig,
} from "@/types";

type BadgeVariant = "success" | "danger" | "warning" | "info" | "muted";

export type CardNameRetryField = keyof Required<UpdateCardNameRetryConfig>;

/** Each editable field, by the setting name the server describes it under. */
export const CARD_NAME_RETRY_FIELDS: ReadonlyArray<{
  name: string;
  field: CardNameRetryField;
}> = [
  { name: "CARD_NAME_RETRY_ENABLED", field: "enabled" },
  { name: "CARD_NAME_RETRY_AFTER_HOURS", field: "afterHours" },
  { name: "CARD_NAME_RETRY_MAX_ATTEMPTS", field: "maxAttempts" },
  { name: "CARD_NAME_RETRY_LIST_LIMIT", field: "listLimit" },
];

/** How each state reads in the list and on the user's card panel. */
export const NAME_RETRY_STATES: Record<
  CardNameRetryState,
  { label: string; variant: BadgeVariant; hint: string }
> = {
  due: {
    label: "Reopens on next visit",
    variant: "info",
    hint: "The retry time has passed: Activate comes back the next time the cardholder opens the card screen.",
  },
  scheduled: {
    label: "Reopens automatically",
    variant: "info",
    hint: "Activate comes back by itself at the time shown.",
  },
  waits_for_issuer_profile: {
    label: "Waits for Wirex to fix the name",
    variant: "warning",
    hint: "Wirex's profile is missing a name. Activate comes back by itself as soon as Wirex corrects it.",
  },
  retries_used: {
    label: "Needs support",
    variant: "danger",
    hint: "Every automatic retry has been used. Clear the error from the user's card panel once Wirex confirms the fix.",
  },
  off: {
    label: "Automatic retries off",
    variant: "muted",
    hint: "Only support clearing the error reopens it.",
  },
  blocked: {
    label: "Held by a separate block",
    variant: "danger",
    hint: "Card activation is held by a block that clearing the error does not lift. Ask engineering.",
  },
  not_name_failure: {
    label: "Not a name error",
    variant: "muted",
    hint: "",
  },
};

export const FAILURE_SOURCES: Record<CardActivationFailureSource, string> = {
  preflight: "Our check of Wirex's profile",
  issuance: "Wirex's card system refused",
};

/** Who raised an error, in words; older errors did not record it. */
export function describeFailureSource(
  source: CardActivationFailureSource | null | undefined,
): string {
  return source ? FAILURE_SOURCES[source] : "Not recorded (older error)";
}

export const CLEAR_VERDICTS: Record<
  ClearActivationFailureVerdict,
  { label: string; tone: "success" | "warning" | "danger" | "muted" }
> = {
  issuer_profile_fixed: { label: "Wirex's profile now has the name", tone: "success" },
  issuer_profile_incomplete: { label: "Wirex's profile still lacks a name", tone: "danger" },
  issuer_confirmation_needed: { label: "Needs Wirex to confirm the fix", tone: "warning" },
  issuer_unreachable: { label: "Wirex did not answer", tone: "warning" },
  not_checked: { label: "Not checked with the issuer", tone: "muted" },
};

/**
 * Time until `retryAt`, as the list words it: "in 3 h", "in 2 d 4 h",
 * "in 25 min", or "due now" once it has passed. Null or unreadable reads "—".
 */
export function describeRetryAt(
  retryAt: string | null | undefined,
  now: Date = new Date(),
): string {
  if (!retryAt) return "—";
  const at = new Date(retryAt).getTime();
  if (Number.isNaN(at)) return "—";
  const minutes = Math.ceil((at - now.getTime()) / 60_000);
  if (minutes <= 0) return "due now";
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `in ${hours} h`;
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return rest ? `in ${days} d ${rest} h` : `in ${days} d`;
}

/** The settings in force, in one sentence. */
export function describeCardNameRetry(resolved: CardNameRetryResolved): string {
  if (!resolved.enabled || resolved.maxAttempts === 0) {
    return "Off: a name error Wirex's card system raised is reopened only when support clears it.";
  }
  const when =
    resolved.afterHours === 0
      ? "on the cardholder's next visit"
      : `${resolved.afterHours} h after it was recorded`;
  const times =
    resolved.maxAttempts === 1 ? "once" : `up to ${resolved.maxAttempts} times`;
  return `A name error Wirex's card system raised is reopened ${when}, ${times} per application.`;
}

/** What the admin typed: a boolean for the switch, text for a number, null to clear. */
export type CardNameRetryDraft = Partial<
  Record<CardNameRetryField, boolean | string | null>
>;

/**
 * Turn the editor's draft into the edit to preview, against the settings as
 * they resolve now. A value is sent unless the dashboard already stores that
 * same value: typing the environment's value stores it, so it stays put when
 * the environment changes. `null` hands a stored value back to the
 * environment. A field the server would refuse is returned in `errors` and
 * left out.
 */
export function cardNameRetryEdit(
  draft: CardNameRetryDraft,
  settings: CardNameRetrySetting[],
  resolved: CardNameRetryResolved,
): {
  changes: UpdateCardNameRetryConfig;
  errors: Partial<Record<CardNameRetryField, string>>;
} {
  const changes: UpdateCardNameRetryConfig = {};
  const errors: Partial<Record<CardNameRetryField, string>> = {};
  for (const { name, field } of CARD_NAME_RETRY_FIELDS) {
    if (!(field in draft)) continue;
    const value = draft[field];
    const setting = settings.find((candidate) => candidate.name === name);
    if (value === null) {
      if (setting?.source === "database") changes[field] = null;
      continue;
    }
    const stored = setting?.source === "database";
    if (field === "enabled") {
      if (
        typeof value === "boolean" &&
        (value !== resolved.enabled || !stored)
      ) {
        changes.enabled = value;
      }
      continue;
    }
    const raw = String(value ?? "").trim();
    if (!/^\d+$/.test(raw)) {
      errors[field] = "Enter a whole number";
      continue;
    }
    const number = Number(raw);
    const min = setting?.min ?? 0;
    const max = setting?.max ?? Number.MAX_SAFE_INTEGER;
    if (number < min || number > max) {
      errors[field] = `Between ${min} and ${max}`;
      continue;
    }
    if (number !== resolved[field] || !stored) changes[field] = number;
  }
  return { changes, errors };
}
