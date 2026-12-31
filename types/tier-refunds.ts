/**
 * Tier refunds (T-453): refunding a user's paid Prime or Ultra membership in
 * USDC from the Tier Refund Payout Wallet. Mirrors accounts-service
 * `tier-refunds/dtos/tier-refund.dto.ts`.
 */

export type TierRefundStatus =
  | "pending_approval"
  | "approved"
  | "sending"
  | "submitted"
  | "confirmed"
  | "failed"
  | "rejected"
  | "expired";

/**
 * Why a refund needs a second team member. `nonce_used_elsewhere`: its
 * transfer was being cancelled when a transaction the backend did not send
 * used that place in the payout wallet, which may have paid the user by hand.
 */
export type TierRefundApprovalReason =
  | "above_threshold"
  | "benefits_paid"
  | "nonce_used_elsewhere";

/**
 * How a team member settled a refund whose transfer paid but whose
 * membership could no longer be ended for it: `ended_membership` ended the
 * membership as it is now; `kept_membership` left it, the amount to be
 * recovered by hand.
 */
export type TierRefundSettleOutcome = "ended_membership" | "kept_membership";

/**
 * How a transfer was found not to have paid. `reverted`: its receipt was
 * read, so it provably moved nothing. `replaced`: its nonce was used
 * elsewhere and no receipt was found, which a lagging node could also
 * cause, so Send now asks the team member to confirm they checked it.
 */
export type TierRefundFailureKind = "reverted" | "replaced";

export interface TierRefundEffectResult {
  ok: boolean;
  summary: string;
  detail?: Record<string, unknown>;
}

export interface TierRefundEffects {
  /** The membership marked refunded and paid, so its benefits stop. */
  membership?: TierRefundEffectResult;
  /** The refund's row in the user's activity, settled as paid. */
  activity?: TierRefundEffectResult;
  cashback?: TierRefundEffectResult;
  referralBonus?: TierRefundEffectResult;
  notification?: TierRefundEffectResult;
}

export interface TierRefundView {
  id: string;
  userId: string;
  username: string | null;
  subscriptionId: string;
  tier: string;
  safeAddress: string;
  amountUsd: string;
  paidUsd: string;
  reason: string;
  status: TierRefundStatus;
  approvalRequired: boolean;
  approvalReasons: TierRefundApprovalReason[];
  /**
   * How many times it came back for approval. An approval names the round
   * it was given for; one given before the refund came back is refused.
   */
  approvalRound: number;
  requestedBy: string;
  requestedAt: string;
  expiresAt: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  rejectedBy: string | null;
  rejectedAt: string | null;
  rejectReason: string | null;
  chainId: number;
  tokenSymbol: string;
  tokenAddress: string;
  payoutWallet: string | null;
  txHash: string | null;
  explorerUrl: string | null;
  previousTxHashes: string[];
  submittedAt: string | null;
  membershipEndedAt: string | null;
  /**
   * The transfer it held when a transaction the backend did not send used
   * its nonce and it came back for approval: what the approver checks.
   */
  heldTransfer: {
    payoutWallet: string | null;
    nonce: number;
    txHash: string;
    voidTxHash: string;
    heldAt: string;
  } | null;
  /** When its transfer was seen mined while it was being cancelled. */
  minedAt: string | null;
  /**
   * Its transfer paid but its membership could not be ended for it: new
   * refunds wait until a team member settles it (Settle as paid).
   */
  awaitingSettlement: boolean;
  /**
   * The period its membership is in, as last checked, while it awaits
   * settling: "End the membership" is sent with it, and refused if the
   * membership moved to another period since.
   */
  endBlockedPeriodStart: string | null;
  /** How a team member settled it by hand, when they did. */
  settlement: {
    outcome: TierRefundSettleOutcome;
    by: string;
    at: string;
    note: string;
  } | null;
  confirmedAt: string | null;
  failedAt: string | null;
  failureReason: string | null;
  /** Null unless failed. */
  failureKind: TierRefundFailureKind | null;
  lastSendError: string | null;
  attempts: number;
  effectsAppliedAt: string | null;
  effects: TierRefundEffects | null;
}

export interface TierRefundConfig {
  enabled: boolean;
  maxRefundUsd: number;
  approvalAboveUsd: number;
  approvalWhenBenefitsPaid: boolean;
  dailyLimitUsd: number;
  requestExpiryHours: number;
  minGasFuse: number;
  rerateHeldCashback: boolean;
  cancelReferralBonus: boolean;
  notifyUser: boolean;
}

export interface TierRefundWalletStatus {
  configured: boolean;
  address: string | null;
  chainId: number;
  tokenAddress: string | null;
  tokenSymbol: string;
  tokenBalanceUsd: string | null;
  gasBalanceFuse: string | null;
  error?: string;
}

export interface TierRefundOverview {
  config: TierRefundConfig;
  revision: string;
  ranges: Partial<Record<keyof TierRefundConfig, [number, number]>>;
  updatedAt: string | null;
  lastChange: string | null;
  wallet: TierRefundWalletStatus;
  sentTodayUsd: string;
  remainingTodayUsd: string;
  counts: Partial<Record<TierRefundStatus, number>>;
  open: TierRefundView[];
  recent: TierRefundView[];
  /** A change that loosens the rules, waiting for a second team member. */
  pendingConfigChange: TierRefundConfigRequestView | null;
}

/** A settings change waiting for a second team member. */
export interface TierRefundConfigRequestView {
  id: string;
  changes: TierRefundConfigChange[];
  reason: string | null;
  requestedBy: string;
  requestedAt: string;
  expiresAt: string;
  /** The settings moved since it was asked for: approving it would be refused. */
  stale: boolean;
}

export interface TierRefundConfigChange {
  field: keyof TierRefundConfig;
  from: unknown;
  to: unknown;
}

export interface TierRefundConfigPreview {
  current: TierRefundConfig;
  proposed: TierRefundConfig;
  changes: TierRefundConfigChange[];
  warnings: string[];
  revision: string;
  /** The fields the change loosens. */
  loosens: (keyof TierRefundConfig)[];
  /** Saving it waits for a second team member (it loosens the rules). */
  needsApproval: boolean;
}

export interface TierRefundConfigUpdate extends Partial<TierRefundConfig> {
  expectedRevision: string;
  reason?: string;
}

export interface TierRefundPayment {
  kind: "charge" | "transfer";
  amountUsd: string;
  at: string;
  transactionHash: string | null;
  periodStart: string | null;
  periodEnd: string | null;
}

export interface TierRefundCashbackSummary {
  paidCount: number;
  paidUsd: number;
  paidEur: number;
  heldCount: number;
  heldUsd: number;
  heldEur: number;
  extraPaidUsdEstimate: number;
  extraPaidEurEstimate: number;
}

export interface TierRefundFriendBonus {
  id: string;
  beneficiaryId: string;
  tier: string;
  status: string;
  amountUsd: number;
  credited: boolean;
  open: boolean;
}

export interface TierRefundHeldCashbackRow {
  cashbackId: string;
  transactionId: string;
  merchantName?: string;
  status: string;
  currency: "USD" | "EUR";
  fiatAmount: string;
  purchasedAt: string | null;
  from: { percentage: number; monthlyCap: number | null };
  to: { percentage: number; monthlyCap: number };
  fromAmount: number;
  toAmount: number;
}

export interface TierRefundHeldCashbackPlan {
  rows: TierRefundHeldCashbackRow[];
  skipped: { cashbackId: string; merchantName?: string; reason: string }[];
  keptTierNotLower?: boolean;
  reductionUsd: number;
  reductionEur: number;
}

export interface TierRefundPreview {
  userId: string;
  username: string | null;
  generatedAt: string;
  revision: string;
  subscription: {
    id: string;
    tier: string;
    status: string;
    safeAddress: string;
    priceUsd: string;
    introPriceUsd: string | null;
    subscribedAt: string;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    nextChargeAt: string | null;
  } | null;
  payments: TierRefundPayment[];
  paidUsd: string;
  refundableUsd: string;
  suggestions: {
    fullUsd: string;
    unusedUsd: string;
    netOfExtraCashbackUsd: string | null;
  };
  tiers: { current: string; refunded: string; kept: string };
  benefits: {
    /** True as well when a source could not be read (`unreadable`). */
    paidAny: boolean;
    /** Benefit sources that could not be read, and so count as paid out. */
    unreadable: string[];
    cashback: TierRefundCashbackSummary;
    yieldBoost: { claimCount: number; claimedUsd: number };
    referralBonuses: TierRefundFriendBonus[] | null;
  };
  heldCashbackPlan: TierRefundHeldCashbackPlan | null;
  policy: {
    enabled: boolean;
    maxRefundUsd: number;
    approvalAboveUsd: number;
    approvalWhenBenefitsPaid: boolean;
    approvalReasonsForFull: TierRefundApprovalReason[];
    dailyLimitUsd: number;
    sentTodayUsd: string;
    remainingTodayUsd: string;
  };
  wallet: TierRefundWalletStatus;
  existingRefund: TierRefundView | null;
  blockers: string[];
  warnings: string[];
}

export interface TierRefundRequest {
  subscriptionId: string;
  amountUsd: string;
  reason: string;
  expectedRevision: string;
}

export interface TierRefundActionResult {
  refund: TierRefundView;
  message: string;
}
