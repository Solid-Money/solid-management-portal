import type {
  AddressPoisoningConfig,
  AddressPoisoningField,
  AddressPoisoningLimits,
  AddressPoisoningSettings,
  PoisonedActivityCleanupEntry,
  PoisonedActivityCleanupPreview,
  PoisonedActivityReason,
  UpdateAddressPoisoningConfig,
} from "@/types/address-poisoning";

/** How the page and the cleanup name each rule. */
export const POISONED_REASON_LABELS: Record<PoisonedActivityReason, string> = {
  token_not_listed: "Fake token (not on the token list)",
  zero_value: "Zero-value transfer",
  lookalike: "Lookalike of a known recipient",
};

export interface AddressPoisoningFieldInfo {
  field: AddressPoisoningField;
  label: string;
  description: string;
  kind: "boolean" | "integer";
  /** Integers: what the number counts, shown after the input. */
  unit?: string;
  /**
   * Which way loosens the protection. Booleans: turning it `off` (or `on`, for
   * the opt-in checks that hide more). Integers: `lower` or `higher` values.
   */
  loosensWhen: "off" | "on" | "lower" | "higher" | "never";
}

export interface AddressPoisoningSection {
  id: string;
  title: string;
  description: string;
  fields: AddressPoisoningFieldInfo[];
}

/**
 * Every setting, in the sections the page shows. The backend owns the meaning
 * and the ranges; this is how the page explains them.
 */
export const ADDRESS_POISONING_SECTIONS: AddressPoisoningSection[] = [
  {
    id: "indexer-filters",
    title: "Activity filters",
    description:
      "Planted transfers the activity indexers don't record. Applies to new transfers right away; clean up rows already stored from Scripts → Poisoned activity.",
    fields: [
      {
        field: "filterUnlistedSends",
        label: "Drop fake-token sends",
        description:
          "A send of a token not on the token list — a fake “USDC” made to look like the user paid a lookalike address.",
        kind: "boolean",
        loosensWhen: "off",
      },
      {
        field: "filterZeroValueTransfers",
        label: "Drop zero-value transfers",
        description:
          "A transfer of 0 tokens, either way. Anyone can make a zero-value transferFrom “from” any wallet.",
        kind: "boolean",
        loosensWhen: "off",
      },
      {
        field: "lookalikeFilter",
        label: "Drop lookalike transfers",
        description:
          "A transfer whose other side shares its first and last characters with someone the user pays from the app or keeps as a contact.",
        kind: "boolean",
        loosensWhen: "off",
      },
      {
        field: "lookalikePrefixLength",
        label: "Lookalike: matching leading characters",
        description:
          "Hex characters after 0x a lookalike shares with the real address. Lower catches more; scammers commonly match 3–4.",
        kind: "integer",
        unit: "characters",
        loosensWhen: "higher",
      },
      {
        field: "lookalikeSuffixLength",
        label: "Lookalike: matching trailing characters",
        description:
          "Hex characters at the end a lookalike shares with the real address. Scammers commonly match 4.",
        kind: "integer",
        unit: "characters",
        loosensWhen: "higher",
      },
      {
        field: "knownRecipientsLimit",
        label: "Known recipients compared",
        description:
          "Most recent addresses each user paid from the app that lookalikes are checked against, plus their contacts.",
        kind: "integer",
        unit: "addresses",
        loosensWhen: "lower",
      },
      {
        field: "requireSafeExecution",
        label: "Only record sends the wallet executed",
        description:
          "Reads each unrecognised send's receipt and drops it unless the user's Safe ran it. Off by default: allowance pulls the user agreed to (x402 payments, card funding, bridges) would be hidden too.",
        kind: "boolean",
        loosensWhen: "off",
      },
    ],
  },
  {
    id: "scheduled-cleanup",
    title: "Scheduled cleanup",
    description:
      "The twice-daily spam sweep also hides poisoned rows already stored, on the rules above.",
    fields: [
      {
        field: "scheduledCleanupEnabled",
        label: "Hide poisoned rows on schedule",
        description:
          "At 03:00 and 15:00 UTC. Rows are hidden, not deleted, and Scripts → Poisoned activity can put them back.",
        kind: "boolean",
        loosensWhen: "off",
      },
      {
        field: "cleanupBatchLimit",
        label: "Rows per batch",
        description:
          "Rows one cleanup batch changes at most — scheduled or from Scripts.",
        kind: "integer",
        unit: "rows",
        loosensWhen: "never",
      },
    ],
  },
  {
    id: "send-screen",
    title: "App: Send screen",
    description:
      "What the app does before a user sends. Apps pick changes up the next time they load the setting (on launch and when the Send screen opens).",
    fields: [
      {
        field: "appRecentFromAppSendsOnly",
        label: "Recent shows only sends made in the app",
        description:
          "Recent recipients come from sends the user made in Solid, never from transfers that just appeared in the history.",
        kind: "boolean",
        loosensWhen: "off",
      },
      {
        field: "appLookalikeWarning",
        label: "Warn about lookalike recipients",
        description:
          "On review, warn when the recipient shares its first and last characters with someone the user already pays.",
        kind: "boolean",
        loosensWhen: "off",
      },
      {
        field: "appLookalikeRequiresConfirmation",
        label: "Lookalike warning must be acknowledged",
        description:
          "The user ticks “I checked the full address” before they can send.",
        kind: "boolean",
        loosensWhen: "off",
      },
      {
        field: "appNewRecipientWarning",
        label: "Note first-time recipients",
        description:
          "On review, say when the user has never sent to this address before.",
        kind: "boolean",
        loosensWhen: "off",
      },
      {
        field: "appAddressStartChars",
        label: "Address characters shown at the start",
        description:
          "Including 0x. More characters make a lookalike easier to spot.",
        kind: "integer",
        unit: "characters",
        loosensWhen: "lower",
      },
      {
        field: "appAddressEndChars",
        label: "Address characters shown at the end",
        description: "Characters shown after the ellipsis.",
        kind: "integer",
        unit: "characters",
        loosensWhen: "lower",
      },
    ],
  },
];

export const ADDRESS_POISONING_FIELDS: AddressPoisoningFieldInfo[] =
  ADDRESS_POISONING_SECTIONS.flatMap((section) => section.fields);

const FIELD_INFO = new Map(
  ADDRESS_POISONING_FIELDS.map((info) => [info.field, info]),
);

export function fieldInfo(
  field: AddressPoisoningField,
): AddressPoisoningFieldInfo {
  return FIELD_INFO.get(field) as AddressPoisoningFieldInfo;
}

const describeValue = (info: AddressPoisoningFieldInfo, value: unknown) =>
  info.kind === "boolean" ? (value ? "on" : "off") : String(value);

/** Why a draft value cannot be saved, or null. Mirrors the server's check. */
export function settingProblem(
  field: AddressPoisoningField,
  value: unknown,
  limits: AddressPoisoningLimits,
): string | null {
  const info = fieldInfo(field);
  if (info.kind === "boolean") {
    return typeof value === "boolean"
      ? null
      : `${info.label} must be on or off.`;
  }
  const range = limits[field];
  if (typeof value !== "number" || !Number.isInteger(value)) {
    return `${info.label} must be a whole number.`;
  }
  if (range && (value < range.min || value > range.max)) {
    return `${info.label} must be from ${range.min} to ${range.max}.`;
  }
  return null;
}

/** Whether a change makes the protection weaker, and so needs a second look. */
export function loosens(
  field: AddressPoisoningField,
  from: unknown,
  to: unknown,
): boolean {
  const info = fieldInfo(field);
  switch (info.loosensWhen) {
    case "off":
      return from === true && to === false;
    case "on":
      return from === false && to === true;
    case "lower":
      return typeof from === "number" && typeof to === "number" && to < from;
    case "higher":
      return typeof from === "number" && typeof to === "number" && to > from;
    default:
      return false;
  }
}

export interface AddressPoisoningDiff {
  /** Only the fields that changed, or null when nothing did. */
  payload: UpdateAddressPoisoningConfig | null;
  /** One line per change: "Drop lookalike transfers: on → off". */
  summary: string[];
  /** The changes that weaken the protection. */
  risky: string[];
  /** Reasons the draft cannot be saved as it is. */
  problems: string[];
}

/** What changed between the saved settings and a draft. */
export function diffSettings(
  saved: AddressPoisoningSettings,
  draft: AddressPoisoningSettings,
  limits: AddressPoisoningLimits,
): AddressPoisoningDiff {
  const payload: Record<string, unknown> = {};
  const summary: string[] = [];
  const risky: string[] = [];
  const problems: string[] = [];
  for (const info of ADDRESS_POISONING_FIELDS) {
    const from = saved[info.field];
    const to = draft[info.field];
    if (from === to) continue;
    const problem = settingProblem(info.field, to, limits);
    if (problem) {
      problems.push(problem);
      continue;
    }
    payload[info.field] = to;
    const line = `${info.label}: ${describeValue(info, from)} → ${describeValue(info, to)}`;
    summary.push(line);
    if (loosens(info.field, from, to)) risky.push(line);
  }
  if (draft.appLookalikeRequiresConfirmation && !draft.appLookalikeWarning) {
    problems.push(
      "The lookalike acknowledgement needs the lookalike warning on.",
    );
  }
  return {
    payload:
      summary.length > 0 && problems.length === 0
        ? (payload as UpdateAddressPoisoningConfig)
        : null,
    summary,
    risky,
    problems,
  };
}

/**
 * A draft with one setting changed, keeping the pair that depends on each
 * other consistent: turning the lookalike warning off also turns off its
 * acknowledgement, and requiring the acknowledgement turns the warning on.
 */
export function withSetting<K extends AddressPoisoningField>(
  draft: AddressPoisoningSettings,
  field: K,
  value: AddressPoisoningSettings[K],
): AddressPoisoningSettings {
  const next = { ...draft, [field]: value };
  if (field === "appLookalikeWarning" && value === false) {
    next.appLookalikeRequiresConfirmation = false;
  }
  if (field === "appLookalikeRequiresConfirmation" && value === true) {
    next.appLookalikeWarning = true;
  }
  return next;
}

const isNullableString = (value: unknown) =>
  value === null || typeof value === "string";

const isCountRecord = (value: unknown) =>
  !!value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.values(value).every((count) => typeof count === "number");

/** Whether the page can render this config response. */
export function isAddressPoisoningConfig(
  value: unknown,
): value is AddressPoisoningConfig {
  if (!value || typeof value !== "object") return false;
  const config = value as Partial<AddressPoisoningConfig>;
  const complete = (settings: unknown) =>
    !!settings &&
    typeof settings === "object" &&
    ADDRESS_POISONING_FIELDS.every(({ field, kind }) => {
      const setting = (settings as Record<string, unknown>)[field];
      return kind === "boolean"
        ? typeof setting === "boolean"
        : typeof setting === "number";
    });
  return (
    complete(config.settings) &&
    complete(config.defaults) &&
    !!config.limits &&
    typeof config.limits === "object" &&
    (config.lastUpdate === null ||
      (!!config.lastUpdate && typeof config.lastUpdate.at === "string"))
  );
}

/** Whether one preview row has every field the table renders. */
export function isPoisonedActivityCleanupEntry(
  value: unknown,
): value is PoisonedActivityCleanupEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Partial<PoisonedActivityCleanupEntry>;
  return (
    typeof entry.id === "string" &&
    typeof entry.userId === "string" &&
    typeof entry.type === "string" &&
    typeof entry.amount === "string" &&
    typeof entry.symbol === "string" &&
    (entry.chainId === null || typeof entry.chainId === "number") &&
    isNullableString(entry.hash) &&
    isNullableString(entry.counterparty) &&
    isNullableString(entry.createdAt) &&
    typeof entry.reason === "string" &&
    isNullableString(entry.imitates)
  );
}

/** Whether a preview response has the shape the panel renders, rows included. */
export function isPoisonedActivityCleanupPreview(
  value: unknown,
): value is PoisonedActivityCleanupPreview {
  if (!value || typeof value !== "object") return false;
  const preview = value as Partial<PoisonedActivityCleanupPreview>;
  return (
    (preview.mode === "hide" || preview.mode === "restore") &&
    isNullableString(preview.userId) &&
    typeof preview.scanned === "number" &&
    typeof preview.eligible === "number" &&
    typeof preview.stillFlagged === "number" &&
    typeof preview.duplicates === "number" &&
    typeof preview.accounts === "number" &&
    typeof preview.batchLimit === "number" &&
    typeof preview.hasMore === "boolean" &&
    (preview.scanTruncated === undefined ||
      typeof preview.scanTruncated === "boolean") &&
    (preview.after === undefined || isNullableString(preview.after)) &&
    (preview.nextCursor === undefined ||
      isNullableString(preview.nextCursor)) &&
    typeof preview.canApply === "boolean" &&
    typeof preview.previewToken === "string" &&
    isCountRecord(preview.byReason) &&
    !!preview.rules &&
    typeof preview.rules === "object" &&
    Array.isArray(preview.entries) &&
    preview.entries.every(isPoisonedActivityCleanupEntry)
  );
}

/** The reasons in a preview, most common first, without the empty ones. */
export function reasonSummary(
  byReason: PoisonedActivityCleanupPreview["byReason"],
): { reason: string; label: string; count: number }[] {
  return Object.entries(byReason)
    .filter(([, count]) => typeof count === "number" && count > 0)
    .map(([reason, count]) => ({
      reason,
      label: POISONED_REASON_LABELS[reason as PoisonedActivityReason] ?? reason,
      count,
    }))
    .sort((a, b) => b.count - a.count);
}

/** A long address as the table shows it: enough of each end to compare. */
export function shortAddress(address: string | null, chars = 8): string {
  if (!address) return "—";
  if (address.length <= chars * 2 + 3) return address;
  return `${address.slice(0, chars + 2)}…${address.slice(-chars)}`;
}
