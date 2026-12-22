/**
 * Response shapes for the Credit tab of the Analytics section.
 *
 * A hand-written copy of solid-backend `libs/common/src/types/credit-analytics.types.ts`,
 * which is the authority. Every amount is in US dollars. "Credit" is the
 * `spendCredit()` path (collateral locked, debt booked); "cash" is `spend()`
 * (tokens sold at purchase).
 */

/** A spend-module core the subgraphs index. */
export type CreditCoreKey = "fuse-v2" | "base-v2" | "base-v3";

/** Did a core's subgraph answer, and how far has it indexed? */
export interface CreditSourceStatus {
  core: CreditCoreKey;
  chainId: number;
  ok: boolean;
  /** Last block the subgraph has indexed. */
  indexedBlock: number | null;
  /** Timestamp of that block, ISO. Lag behind now is how stale this core is. */
  indexedAt: string | null;
  /** Seconds between that block and when this was read. */
  lagSeconds: number | null;
  hasIndexingErrors: boolean;
  error?: string;
}

/** Lifetime credit-book and cash-spend totals, as of now. */
export interface CreditBookTotals {
  /** Live debt: principal plus interest accrued to now, unpaid. */
  debtUsd: number;
  /** Debt booked minus debt removed. */
  principalUsd: number;
  /** Interest accrued to now and not yet paid or written off. */
  unpaidInterestUsd: number;
  /** Every dollar of interest the book has accrued, paid or not. */
  interestAccruedUsd: number;
  creditSpentUsd: number;
  creditSpendCount: number;
  forcedSpentUsd: number;
  reversedUsd: number;
  repaidUsd: number;
  repaidFromCollateralUsd: number;
  liquidatedUsd: number;
  writtenOffUsd: number;
  cashSpentUsd: number;
  cashSpendCount: number;
  /** Collateral in escrow, valued at the core's own price provider now. */
  collateralValueUsd: number;
  /** Debt over collateral value, or null with no collateral. */
  loanToValue: number | null;
  openLoans: number;
  /** Safes whose settled mode allows credit (Credit or Smart). */
  creditModeSafes: number;
  /** Safes with a credit up-rank armed but not yet in effect. */
  pendingCreditSafes: number;
  registeredSafes: number;
}

export interface CreditCoreSummary extends CreditBookTotals {
  core: CreditCoreKey;
  chainId: number;
  address: string;
  /** Fixed borrow rate, as a fraction (0.0392 = 3.92%). */
  borrowApr: number;
}

/** One token in escrow on one core, valued now. */
export interface CreditCollateralToken {
  core: CreditCoreKey;
  chainId: number;
  token: string;
  symbol: string;
  /** Whole tokens. */
  amount: number;
  /** Price the core would value it at now, or null when the read failed. */
  priceUsd: number | null;
  /** The provider's own verdict; an unusable price backs no new credit. */
  priceUsable: boolean;
  /** Where `priceUsd` came from: the provider now, or the core's last spend. */
  priceSource: "provider" | "last_spend" | "none";
  valueUsd: number | null;
  /** Safes holding a non-zero balance of it. */
  holders: number;
}

export interface CreditOverviewResponse {
  asOf: string;
  totals: CreditBookTotals & {
    /** Debt-weighted across cores; equal on every core today. */
    borrowApr: number | null;
  };
  cores: CreditCoreSummary[];
  collateral: CreditCollateralToken[];
  sources: CreditSourceStatus[];
}

/** One UTC day across every core. Flows are that day's; book figures are as of its end. */
export interface CreditDailyPoint {
  /** `YYYY-MM-DD`. */
  date: string;
  creditSpentUsd: number;
  creditSpendCount: number;
  cashSpentUsd: number;
  cashSpendCount: number;
  /** Distinct Safes, summed across cores (a Safe on two cores counts twice). */
  creditSpenders: number;
  cashSpenders: number;
  /** Wallet repayments and repayments from collateral. */
  repaidUsd: number;
  liquidatedUsd: number;
  collateralLockedUsd: number;
  interestAccruedUsd: number;
  /** Debt at the end of the day, interest included. */
  debtUsd: number;
  principalUsd: number;
  cumulativeInterestUsd: number;
  openLoans: number;
}

export interface CreditSeriesResponse {
  startDate: string;
  endDate: string;
  days: CreditDailyPoint[];
  sources: CreditSourceStatus[];
}

/** What one token did on one core over the window, on both paths. */
export interface CreditTokenFlow {
  core: CreditCoreKey;
  chainId: number;
  token: string;
  symbol: string;
  /** Sold on the cash path. */
  cashSpentUsd: number;
  cashSpentAmount: number;
  cashSpendCount: number;
  /** Locked as collateral, at the value the core gave it then. */
  collateralLockedUsd: number;
  collateralLockedAmount: number;
  /** Withdrawn, taken to repay, or seized. */
  collateralOutAmount: number;
}

export interface CreditTokensResponse {
  startDate: string;
  endDate: string;
  tokens: CreditTokenFlow[];
  sources: CreditSourceStatus[];
}

/** 0 Debit (cash), 1 Credit, 2 Smart: the core's own enum. */
export type CreditSpendMode = "debit" | "credit" | "smart";

/** One user's credit position and their spending on each path. */
export interface CreditUserRow {
  /** From `cashOperations`; null for a Safe that never reached the card engine. */
  userId: string | null;
  username: string | null;
  safeAddress: string;
  cores: CreditCoreKey[];
  /** The most permissive settled mode across the user's cores. */
  mode: CreditSpendMode;
  /** An armed up-rank, if any. */
  pendingMode: CreditSpendMode | null;
  creditEnabledAt: string | null;
  debtUsd: number;
  collateralValueUsd: number;
  loanToValue: number | null;
  collateral: Array<{
    symbol: string;
    amount: number;
    valueUsd: number | null;
  }>;
  /** In the window. */
  creditSpentUsd: number;
  creditSpendCount: number;
  cashSpentUsd: number;
  cashSpendCount: number;
  /** Lifetime, for context next to the window. */
  lifetimeCreditSpentUsd: number;
  lifetimeCashSpentUsd: number;
  lifetimeRepaidUsd: number;
  lastCreditAt: string | null;
}

/** Spending by one group of Safes over the window. */
export interface CreditCohortStats {
  safes: number;
  /** Safes that spent at all in the window. */
  activeSafes: number;
  spentUsd: number;
  spendCount: number;
  /** Of `spentUsd`, what went through credit. Zero for the cash cohort. */
  creditSpentUsd: number;
  avgSpendPerActiveSafeUsd: number | null;
  medianSpendPerActiveSafeUsd: number | null;
  avgTicketUsd: number | null;
}

export interface CreditUsersResponse {
  startDate: string;
  endDate: string;
  /** Every Safe that ever allowed credit or carries debt, largest debt first. */
  users: CreditUserRow[];
  cohorts: {
    /** Safes whose mode allows credit now, whether or not they used it. */
    credit: CreditCohortStats;
    /**
     * Safes in Debit mode that spent in the window. A spender on a chain whose
     * snapshot failed is left out: its mode there is unknown.
     */
    cash: CreditCohortStats;
  };
  /** Per core: the snapshot's status and the window read's, the worse of the two. */
  sources: CreditSourceStatus[];
  /**
   * Whether Safes were matched to users. When false, `userId` and `username`
   * are null on every row they could not be read for, not because the Safe has
   * no user: `error` says which lookup failed.
   */
  identity: { ok: boolean; error: string | null };
}

// ---------------------------------------------------------------------------
// Portal-only: labels, colours, query keys
// ---------------------------------------------------------------------------

export const CREDIT_CORE_LABELS: Record<CreditCoreKey, string> = {
  "fuse-v2": "Fuse",
  "base-v2": "Base v2",
  "base-v3": "Base v3",
};

export const CREDIT_MODE_LABELS: Record<CreditSpendMode, string> = {
  debit: "Cash",
  credit: "Credit",
  smart: "Smart",
};

/** Credit and cash drawn in the same two colours on every chart of the tab. */
export const CREDIT_COLORS = {
  credit: "#7c3aed",
  cash: "#0ea5e9",
  repaid: "#10b981",
  interest: "#f59e0b",
  debt: "#7c3aed",
  collateral: "#0ea5e9",
} as const;

export const CREDIT_QUERY_KEYS = {
  all: ["analytics", "credit"] as const,
  overview: () => ["analytics", "credit", "overview"] as const,
  series: (query: string) => ["analytics", "credit", "series", query] as const,
  tokens: (query: string) => ["analytics", "credit", "tokens", query] as const,
  users: (query: string) => ["analytics", "credit", "users", query] as const,
};

/** The subgraphs index within seconds; the backend caches a minute. */
export const CREDIT_REFRESH_INTERVALS = {
  overview: 2 * 60 * 1000,
  series: 5 * 60 * 1000,
  tokens: 5 * 60 * 1000,
  users: 5 * 60 * 1000,
};
