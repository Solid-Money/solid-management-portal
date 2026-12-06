import type {
  TierRefundMode,
  TierRefundPolicy,
  TierRefundPolicyEdit,
  TierRefundStatus,
} from "@/types/tier-refunds";

/**
 * Pure helpers for ending a tier membership and refunding it. The backend
 * decides every amount; these only label, validate input before it is sent,
 * and work out which policy fields an admin actually changed.
 */

export const TIER_REFUND_MODES: readonly TierRefundMode[] = [
  "prorated",
  "full",
  "none",
  "custom",
];

export const TIER_REFUND_MODE_LABEL: Record<TierRefundMode, string> = {
  prorated: "Unused days",
  full: "Everything paid",
  none: "No refund",
  custom: "Custom amount",
};

export const TIER_REFUND_MODE_HELP: Record<TierRefundMode, string> = {
  prorated:
    "What was paid for this period, times the whole days left in it. Today counts as used.",
  full: "Everything paid for the current period.",
  none: "End the membership and refund nothing.",
  custom: "Type an amount, up to everything paid for the current period.",
};

export const TIER_REFUND_STATUS_LABEL: Record<TierRefundStatus, string> = {
  owed: "Owed",
  paid: "Paid",
  none: "Nothing owed",
};

export const TIER_REFUND_STATUS_VARIANT: Record<
  TierRefundStatus,
  "warning" | "success" | "muted"
> = {
  owed: "warning",
  paid: "success",
  none: "muted",
};

const TX_HASH = /^0x[0-9a-fA-F]{64}$/;
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
/** Dollars and cents, as the backend accepts a custom amount. */
const USD = /^\d{1,7}(\.\d{1,2})?$/;

export const isTxHash = (value: string): boolean => TX_HASH.test(value.trim());

export const isUsdAmount = (value: string): boolean => USD.test(value.trim());

/** "169.01" → "$169.01"; anything unreadable → the text as given. */
export function formatRefundUsd(value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return value;
  return `$${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** The text the app would show, with the placeholders filled in. */
export function fillRefundTemplate(
  template: string,
  values: { tier: string; amount: string },
): string {
  return template
    .replace(/\{tier\}/g, values.tier)
    .replace(/\{amount\}/g, values.amount);
}

/**
 * Parse the payout wallets an admin typed, one per line or comma-separated.
 * Lowercased and deduplicated; anything that is not an address is returned
 * separately so the form can name it instead of sending it.
 */
export function parsePayoutSenders(text: string): {
  addresses: string[];
  invalid: string[];
} {
  const addresses: string[] = [];
  const invalid: string[] = [];
  for (const part of text.split(/[\s,]+/)) {
    const value = part.trim();
    if (!value) continue;
    if (!ADDRESS.test(value)) {
      invalid.push(value);
      continue;
    }
    const lower = value.toLowerCase();
    if (!addresses.includes(lower)) addresses.push(lower);
  }
  return { addresses, invalid };
}

const TEXT_FIELDS = [
  "endPushTitle",
  "endPushBodyWithRefund",
  "endPushBodyWithoutRefund",
  "payoutPushTitle",
  "payoutPushBody",
  "payoutInstructions",
] as const;

const FLAG_FIELDS = ["notifyOnEnd", "notifyOnPayout", "slackOnEnd"] as const;

/**
 * The edit that turns `current` into `draft`: only the fields that differ,
 * so a save never rewrites a field nobody touched (and so never pins a
 * default that would otherwise follow future code changes).
 */
export function tierRefundPolicyEdit(
  current: TierRefundPolicy,
  draft: TierRefundPolicy,
): TierRefundPolicyEdit {
  const edit: TierRefundPolicyEdit = {};
  if (draft.defaultMode !== current.defaultMode) {
    edit.defaultMode = draft.defaultMode;
  }
  for (const field of FLAG_FIELDS) {
    if (draft[field] !== current[field]) edit[field] = draft[field];
  }
  for (const field of TEXT_FIELDS) {
    if (draft[field].trim() !== current[field].trim()) {
      edit[field] = draft[field].trim();
    }
  }
  const before = [...current.allowedPayoutSenders].sort().join(",");
  const after = [...draft.allowedPayoutSenders].sort().join(",");
  if (before !== after) {
    edit.allowedPayoutSenders = draft.allowedPayoutSenders.length
      ? draft.allowedPayoutSenders
      : null;
  }
  return edit;
}

/** Human names for the policy's fields, for change lists and history. */
export const TIER_REFUND_POLICY_FIELD_LABEL: Record<string, string> = {
  defaultMode: "Default refund",
  notifyOnEnd: "Push when ended",
  endPushTitle: "Ended push title",
  endPushBodyWithRefund: "Ended push body (refund owed)",
  endPushBodyWithoutRefund: "Ended push body (no refund)",
  notifyOnPayout: "Push when paid",
  payoutPushTitle: "Paid push title",
  payoutPushBody: "Paid push body",
  slackOnEnd: "Slack note when a refund is owed",
  payoutInstructions: "Payout instructions",
  allowedPayoutSenders: "Payout wallets",
};
