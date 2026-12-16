import type { ReferralRewardStatus } from "@/types";

/**
 * Referrals → Review: the shapes rewards-service returns for the review
 * queue, the bulk decisions, blocked referrers and the re-check of unpaid
 * rewards (via admins-service `/referral-review`).
 */

/** Why a reward is held for review. */
export type ReferralReviewReason =
  | "manual_hold"
  | "referrer_blocked"
  | "velocity_over_monthly_threshold";

/**
 * How a referrer is blocked: `hold` stops each reward for a decision, `void`
 * cancels them, `withhold_referrer` pays the friends and not the referrer.
 */
export type ReferralBlockMode = "hold" | "void" | "withhold_referrer";

export type ReferralDecisionAction =
  | "hold"
  | "approve"
  | "approve_friend_only"
  | "approve_goodwill"
  | "reject"
  /** A paid reward whose clawback is held: reverse it and book what it owes back. */
  | "clawback"
  /** A paid reward whose clawback is held: keep it paid and stop holding it. */
  | "keep_paid";

/**
 * What a goodwill approval pays: `keep` the reward's own terms, or the
 * `original` ones ($75 bar, $15 each side in soUSD). Never a typed amount.
 */
export type ReferralGoodwillTerms = "keep" | "original";

/**
 * The review table's status filter; `unpaid` is pending + qualified + under
 * review, and `clawback_held` is the paid rewards whose clawback waits on an
 * admin.
 */
export type ReferralReviewStatusFilter =
  | "under_review"
  | "clawback_held"
  | "qualified"
  | "pending"
  | "unpaid"
  | "reversed"
  | "expired"
  | "paid";

export interface ReferralReviewRow {
  referredUserId: string;
  username: string;
  referrerId: string;
  referrerUsername: string;
  status: ReferralRewardStatus;
  signupAt: string;
  qualifiedAt?: string;
  payoutDueAt?: string;
  spendUsd: number;
  merchantCount: number;
  spendTargetUsd: number;
  merchantTarget: number;
  /** $0 when the referrer's share is withheld. */
  referrerRewardUsd: number;
  newUserRewardUsd: number;
  reviewReasons: string[];
  heldAt?: string;
  heldBy?: string;
  reviewApprovedAt?: string;
  reviewApprovedBy?: string;
  /** Approved as a goodwill exception: pays without the spend checks. */
  spendCheckWaivedAt?: string;
  spendCheckWaivedBy?: string;
  reversedAt?: string;
  reversalReason?: string;
  reversedBy?: string;
  referrerLegWithheld: boolean;
  /** How the referrer is blocked, if they are. */
  referrerBlockMode?: ReferralBlockMode;
  /** A leg has been initiated or sent: nothing here can stop it. */
  payoutInFlight: boolean;
  /**
   * Paid, and its clawback is held: the friend's spend fell under the bar
   * with no refund to explain it. Waits for Claw back or Keep paid.
   */
  clawbackHeldAt?: string;
  clawbackHeldReason?: string;
  /** An admin chose Keep paid on a held clawback. */
  clawbackHoldClearedAt?: string;
  clawbackHoldClearedBy?: string;
}

export interface ReferralReviewPage {
  rows: ReferralReviewRow[];
  total: number;
  page: number;
  limit: number;
  /**
   * Rewards per status across the whole ledger, plus `clawback_held`: the
   * paid rewards whose clawback waits on an admin.
   */
  counts: Partial<Record<ReferralRewardStatus | "clawback_held", number>>;
}

export interface ReferralReviewQuery {
  status: ReferralReviewStatusFilter;
  reason?: string;
  referrer?: string;
  users?: string;
  page: number;
  limit: number;
}

export interface ReferralDecisionOutcome {
  /** The username or id as it was given. */
  input: string;
  referredUserId?: string;
  username?: string;
  ok: boolean;
  previousStatus?: ReferralRewardStatus;
  status?: ReferralRewardStatus;
  /** Why it was left alone. */
  error?: string;
}

export interface ReferralDecisionResult {
  action: ReferralDecisionAction;
  changed: number;
  unchanged: number;
  outcomes: ReferralDecisionOutcome[];
}

export interface ReferralBlockedReferrerRow {
  referrerId: string;
  username: string;
  mode: ReferralBlockMode;
  reason: string;
  blockedBy: string;
  blockedAt: string;
  /** Their rewards per status. */
  rewards: Partial<Record<ReferralRewardStatus, number>>;
}

export interface ReferralBlockResult {
  referrerId: string;
  username: string;
  mode: ReferralBlockMode;
  applied: {
    held: number;
    voided: number;
    withheld: number;
    /** Already decided by an admin, so left as decided. */
    kept: number;
    /** Payout in flight, or changed meanwhile. */
    skipped: number;
  };
}

export interface ReferralUnblockResult {
  referrerId: string;
  username: string;
  released: number;
  restored: number;
}

interface RecheckEntry {
  referredUserId: string;
  username?: string;
}

export interface ReferralRecheckRun {
  id: string;
  dryRun: boolean;
  status: "running" | "done" | "failed";
  startedBy: string;
  reason?: string;
  startedAt: string;
  finishedAt?: string;
  total: number;
  processed: number;
  counts: {
    stays: number;
    needsPurchase: number;
    hold: number;
    void: number;
    skipped: number;
  };
  hold: (RecheckEntry & { reasons: string[] })[];
  void: (RecheckEntry & { reason: string })[];
  needsPurchase: RecheckEntry[];
  skipped: (RecheckEntry & { error: string })[];
  error?: string;
}

/** Where a debt stands for a refund. */
export type DebtRefundState =
  | "ready"
  | "retry"
  | "paid"
  | "pending"
  /** Owed back once a payout it was netted from settles — see `note`. */
  | "waiting"
  | "not_refundable";

export interface DebtRefundLine {
  debtId: string;
  userId: string;
  username: string;
  referredUserId: string;
  side: string;
  step: string;
  debtStatus: string;
  /** What was netted under the debt — what a refund pays back. */
  amountUsd: number;
  token: string;
  state: DebtRefundState;
  note?: string;
  txHash?: string;
}

export interface DebtRefundPreview {
  lines: DebtRefundLine[];
  toSend: { count: number; amountUsd: number };
  unknownIds: string[];
}

export interface DebtRefundResult {
  lines: DebtRefundLine[];
  sent: { count: number; amountUsd: number };
  failed: number;
  unknownIds: string[];
}
