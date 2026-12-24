/**
 * Card-spend blocks: the backend flag that declines every tap on a Wirex card
 * before the chain is read. Mirrors `CardSpendBlockAdminService` in
 * accounts-service.
 */

/**
 * What put a block on a Safe. Mirrors `SpendBlockKind` in accounts-service.
 *
 * - `closure_leftover`: closing the account placed it, and the account is open
 *   again — reopened without lifting it. Declines every payment on an account
 *   that looks healthy. Lifted from the card panel.
 * - `arrears`: a failed sweep — Wirex settled a debit we never collected.
 * - `other`: any other reason.
 * - `account_closure`: closing the account placed it, and the account is still
 *   closed. Expected; Recover account lifts it.
 */
export type SpendBlockKind =
  | "closure_leftover"
  | "arrears"
  | "other"
  | "account_closure";

/** A user's declines over a window. */
export interface DeclineSummary {
  count: number;
  lastAt?: string;
}

/** One blocked card in the list. */
export interface CardSpendBlockRow {
  userId: string;
  username?: string;
  email?: string;
  safeAddress?: string;
  /** As the blocker wrote it. */
  reason?: string;
  kind: SpendBlockKind;
  accountClosed: boolean;
  /** No user row matches the spend config; counted as closed. */
  accountMissing: boolean;
  securityHold: boolean;
  /** When the spend config last changed — not when the block was placed. */
  updatedAt?: string;
  /** Declines over the list's window. */
  declines: DeclineSummary;
}

export interface CardSpendBlockList {
  windowDays: number;
  includeClosed: boolean;
  /** Every block by kind, before the closed-account filter. */
  counts: Record<SpendBlockKind, number>;
  blocks: CardSpendBlockRow[];
}

export interface CardSpendBlockListQuery {
  includeClosed?: boolean;
  windowDays?: number;
}

/** Why a leftover closure block cannot be lifted. */
export type ClosureBlockLiftRefusalCode =
  | "ACCOUNT_CLOSED"
  | "ACCOUNT_SECURITY_CLOSED"
  | "NOT_BLOCKED"
  | "NOT_CLOSURE_BLOCK"
  | "UNCOLLECTED_DEBITS";

/** What lifting a leftover closure block would do, and whether it may. */
export interface ClosureBlockLiftPreview {
  userId: string;
  username?: string;
  safeAddress?: string;
  block: { blocked: boolean; reason?: string; kind?: SpendBlockKind };
  account: { closed: boolean; closedAt?: string; securityHold: boolean };
  /** Card payments Wirex settled that we never collected. Must be none. */
  uncollected: { count: number };
  declines: DeclineSummary & { windowDays: number };
  eligible: boolean;
  refusal?: { code: ClosureBlockLiftRefusalCode; message: string };
  /** What the confirm step accepts. */
  limits: { reasonMaxLength: number };
}

export interface LiftClosureBlockResult {
  userId: string;
  username?: string;
  safeAddress?: string;
  previousReason: string;
  liftedAt: string;
  adminUsername: string;
  reason: string;
  /**
   * Whether the audit row was written. The lift stands either way. Absent from
   * an older backend, which reads as written.
   */
  auditRecorded?: boolean;
}
