import type { TierSubscriptionView } from "@/types";

/**
 * Ending a paid tier membership early and refunding it, as the admin routes
 * under `/admin/v1/users/:id/tier-membership/end`, `/admin/v1/users/:id/tier-refunds`
 * and `/admin/v1/tier-refunds` report it. Mirrors accounts-service
 * `tier-membership/dtos/tier-membership-refund.dto.ts`.
 *
 * The backend never sends money. Ending a membership records the refund owed;
 * the team pays it from the revenue wallet, and pasting the payout's
 * transaction hash marks it paid once the transfer is checked on-chain.
 */

/** How much to give back: the unused days, everything paid, nothing, or a typed amount. */
export type TierRefundMode = "prorated" | "full" | "none" | "custom";

/** The modes the policy may open the dialog on (a custom amount is always typed by hand). */
export type TierRefundDefaultMode = Exclude<TierRefundMode, "custom">;

/** `owed`: recorded, not yet paid. `paid`: payout checked and recorded. `none`: nothing was owed. */
export type TierRefundStatus = "owed" | "paid" | "none";

export interface TierRefundView {
  id: string;
  userId: string;
  subscriptionId: string;
  tier: string;
  safeAddress: string;
  chainId: number;
  tokenAddress: string;
  mode: TierRefundMode;
  paidUsd: string;
  amountUsd: string;
  periodStart: string;
  periodEnd: string;
  totalDays: number;
  unusedDays: number;
  endedAt: string;
  status: TierRefundStatus;
  reason: string;
  createdBy: string;
  createdAt: string | null;
  paidTxHash: string | null;
  paidAmountUsd: string | null;
  paidFrom: string[];
  paidAt: string | null;
  paidRecordedBy: string | null;
  paidRecordedAt: string | null;
  paidNote: string | null;
}

export interface TierPeriodUsage {
  totalDays: number;
  usedDays: number;
  unusedDays: number;
}

export interface TierRefundAmounts {
  prorated: string;
  full: string;
  none: string;
}

/** What ending the membership now would do. Read-only. */
export interface TierRefundEndPreview {
  userId: string;
  subscription: TierSubscriptionView | null;
  /** Ended before; only its refund is left to record. */
  alreadyEnded: boolean;
  tier: string | null;
  safeAddress: string | null;
  chainId: number;
  tokenAddress: string | null;
  period: { start: string; end: string } | null;
  payment: {
    paidUsd: string;
    source: "charge" | "direct_payment" | "none";
    transactionHash: string | null;
    paidAt: string | null;
  };
  usage: TierPeriodUsage | null;
  amounts: TierRefundAmounts;
  mode: TierRefundMode;
  defaultMode: TierRefundDefaultMode;
  amountUsd: string | null;
  amountError: string | null;
  push: { title: string; body: string } | null;
  slackNote: boolean;
  payoutInstructions: string;
  existingRefund: TierRefundView | null;
  warnings: string[];
  blockers: string[];
  canConfirm: boolean;
  fingerprint: string | null;
}

export interface TierRefundEndResult {
  refund: TierRefundView;
  subscription: TierSubscriptionView | null;
  created: boolean;
  pushed: boolean;
  slackNoted: boolean;
}

export interface TierRefundPayoutPreview {
  refund: TierRefundView | null;
  transactionHash: string | null;
  status: "verified" | "pending" | "invalid";
  reason: string | null;
  receivedUsd: string | null;
  transfers: Array<{ from: string; amountUsd: string; counted: boolean }>;
  sentAt: string | null;
  shortfallUsd: string | null;
  overpaidUsd: string | null;
  warnings: string[];
  canRecord: boolean;
  fingerprint: string | null;
}

export interface TierRefundPayoutResult {
  refund: TierRefundView;
  pushed: boolean;
}

export interface TierRefundList {
  rows: TierRefundView[];
  total: number;
  owedTotalUsd: string;
  owedCount: number;
}

export type TierRefundListStatus = "all" | TierRefundStatus;

export interface TierRefundPolicy {
  defaultMode: TierRefundDefaultMode;
  notifyOnEnd: boolean;
  endPushTitle: string;
  endPushBodyWithRefund: string;
  endPushBodyWithoutRefund: string;
  notifyOnPayout: boolean;
  payoutPushTitle: string;
  payoutPushBody: string;
  slackOnEnd: boolean;
  payoutInstructions: string;
  /** Lowercased; empty accepts any sender. */
  allowedPayoutSenders: string[];
}

/**
 * An edit: a field left out keeps its value; an empty text goes back to the
 * default; `allowedPayoutSenders: null` clears the list.
 */
export type TierRefundPolicyEdit = Partial<
  Omit<TierRefundPolicy, "allowedPayoutSenders">
> & { allowedPayoutSenders?: string[] | null };

export interface TierRefundPolicyChange {
  at: string;
  by: string;
  reason: string | null;
  changes: Array<{ field: string; before: string; after: string }>;
}

export interface TierRefundPolicyView {
  policy: TierRefundPolicy;
  defaults: TierRefundPolicy;
  customised: string[];
  revision: string | null;
  updatedAt: string | null;
  history: TierRefundPolicyChange[];
}

export interface TierRefundPolicyPreview {
  before: TierRefundPolicy;
  after: TierRefundPolicy;
  changes: Array<{ field: string; before: string; after: string }>;
  warnings: string[];
  revision: string | null;
}
