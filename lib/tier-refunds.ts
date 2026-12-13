import type {
  TierRefundApprovalReason,
  TierRefundConfig,
  TierRefundStatus,
  TierRefundView,
} from "@/types/tier-refunds";

type BadgeVariant = "success" | "warning" | "danger" | "info" | "muted";

/** A refund's state in the words support uses for it. */
export const TIER_REFUND_STATUS_LABEL: Record<TierRefundStatus, string> = {
  pending_approval: "Waiting for approval",
  approved: "Approved — waiting to send",
  sending: "Sending",
  submitted: "Sent — confirming",
  confirmed: "Refunded",
  failed: "Transfer failed",
  rejected: "Rejected",
  expired: "Lapsed",
};

export const TIER_REFUND_STATUS_VARIANT: Record<TierRefundStatus, BadgeVariant> =
  {
    pending_approval: "warning",
    approved: "info",
    sending: "info",
    submitted: "info",
    confirmed: "success",
    failed: "danger",
    rejected: "muted",
    expired: "muted",
  };

export const TIER_REFUND_APPROVAL_REASON_LABEL: Record<
  TierRefundApprovalReason,
  string
> = {
  above_threshold: "Above the approval threshold",
  benefits_paid: "The tier has already paid out benefits",
  nonce_used_elsewhere:
    "A payout wallet transaction this system did not send took its transfer's place; approve only once you have checked it did not pay the user",
};

/** Each setting's label and what it does, for the settings card and its preview. */
export const TIER_REFUND_FIELDS: Record<
  keyof TierRefundConfig,
  { label: string; help: string; suffix?: string }
> = {
  enabled: {
    label: "Refunds enabled",
    help: "The kill switch. Off refuses every new refund and every send; requests already waiting stay and are sent once it is back on.",
  },
  maxRefundUsd: {
    label: "Refund ceiling",
    help: "The most one refund may send, whatever was paid.",
    suffix: "USD",
  },
  approvalAboveUsd: {
    label: "Second approval above",
    help: "A refund above this needs a second team member to approve it.",
    suffix: "USD",
  },
  approvalWhenBenefitsPaid: {
    label: "Second approval once benefits were paid",
    help: "A refund of a tier that has already paid out cashback, Yield Boost or a referrer's upgrade bonus needs a second team member, whatever its amount.",
  },
  dailyLimitUsd: {
    label: "Daily limit",
    help: "The most all refunds together may send in one UTC day. A refund that would pass it waits.",
    suffix: "USD",
  },
  requestExpiryHours: {
    label: "Approval window",
    help: "How long a refund waiting for approval stays open before it lapses.",
    suffix: "hours",
  },
  minGasFuse: {
    label: "Minimum gas",
    help: "Native FUSE the payout wallet must hold before a refund is sent.",
    suffix: "FUSE",
  },
  rerateHeldCashback: {
    label: "Lower held cashback",
    help: "Once a refund lands, cashback still held for purchases made under the refunded tier moves to the rate and cap of the tier the user keeps.",
  },
  cancelReferralBonus: {
    label: "Cancel the referrer's upgrade bonus",
    help: "Once a refund lands, a referrer's upgrade bonus the refunded purchase earned is cancelled while it is still on hold.",
  },
  notifyUser: {
    label: "Tell the user",
    help: "Send the user a push once the refund has landed.",
  },
};

export const TIER_REFUND_NUMBER_FIELDS = [
  "maxRefundUsd",
  "approvalAboveUsd",
  "dailyLimitUsd",
  "requestExpiryHours",
  "minGasFuse",
] as const satisfies readonly (keyof TierRefundConfig)[];

export const TIER_REFUND_BOOLEAN_FIELDS = [
  "enabled",
  "approvalWhenBenefitsPaid",
  "rerateHeldCashback",
  "cancelReferralBonus",
  "notifyUser",
] as const satisfies readonly (keyof TierRefundConfig)[];

export type TierRefundNumberField = (typeof TIER_REFUND_NUMBER_FIELDS)[number];

/** A setting's value as the preview table shows it. */
export function formatTierRefundValue(
  field: keyof TierRefundConfig,
  value: unknown,
): string {
  if (typeof value === "boolean") return value ? "On" : "Off";
  const suffix = TIER_REFUND_FIELDS[field]?.suffix;
  if (typeof value === "number") {
    return suffix === "USD"
      ? `$${value.toLocaleString("en-US")}`
      : `${value.toLocaleString("en-US")}${suffix ? ` ${suffix}` : ""}`;
  }
  return String(value ?? "—");
}

/** "$199.00" from "199.00". */
export function usd(amount: string | number | null | undefined): string {
  const value = Number(amount ?? 0);
  return `$${(Number.isFinite(value) ? value : 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** "€54.68" from 54.68. */
export function eur(amount: number): string {
  return `€${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** A percentage stored as a fraction: 0.04 → "4%". */
export function percent(fraction: number): string {
  return `${Math.round(fraction * 10000) / 100}%`;
}

export function sameAdmin(a?: string | null, b?: string | null): boolean {
  return Boolean(a && b) && a!.trim().toLowerCase() === b!.trim().toLowerCase();
}

/**
 * Whether `viewerEmail` may approve this refund. The server decides; this only
 * hides a button that would be refused — a refund must be approved by someone
 * other than the team member who asked for it.
 */
export function canApproveTierRefund(
  refund: TierRefundView,
  viewerEmail?: string | null,
): boolean {
  return (
    refund.status === "pending_approval" &&
    !sameAdmin(refund.requestedBy, viewerEmail)
  );
}

/**
 * A refund not yet sent can be rejected; its requester may withdraw it. Not
 * one whose membership has already ended for it (an approved refund sent
 * again after a failed transfer): that money is owed, so it is sent instead.
 */
export function canRejectTierRefund(refund: TierRefundView): boolean {
  return (
    (refund.status === "pending_approval" || refund.status === "approved") &&
    !refund.membershipEndedAt
  );
}

/** Approved and waiting, or failed: "Send now" sends it. */
export function canRetryTierRefund(refund: TierRefundView): boolean {
  return refund.status === "approved" || refund.status === "failed";
}

/** A short address: 0x54fb…d144. */
export function shortAddress(address?: string | null): string {
  if (!address) return "—";
  return address.length > 12
    ? `${address.slice(0, 6)}…${address.slice(-4)}`
    : address;
}

export const FUSE_EXPLORER = "https://explorer.fuse.io";
