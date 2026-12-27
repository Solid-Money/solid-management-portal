/**
 * Points Season 2, as the admins-service serves it under `/admin/v1`.
 *
 * Mirrors the cross-repo contract (T-689). Season 2 is scheduled, not
 * deployed: nothing changes until an admin switches it on with a start time
 * (the cut-off). Before that, or while it is off, the Season 1 rules in
 * "Points Earning" keep running. From the start, balances earn per day on the
 * lowest balance of the UTC day, activity earns at the rates below, Prime and
 * Ultra multiply, and first-time bonuses start. A rate of 0 switches that
 * source off.
 */

/** Points per $1 per day, per balance part. */
export interface PointsProgramBalanceRates {
  /** USD Yield (soUSD). */
  usd: number;
  /** EUR Yield (soEUR). */
  eur: number;
  /** BTC vault. */
  btc: number;
  /** ETH vault. */
  eth: number;
  /** FUSE in Earn, not locked. */
  fuse: number;
  /** FUSE locked for a tier. */
  lockedFuse: number;
  /** What the user has borrowed through Credit. */
  creditBorrowed: number;
  /** Balance left on the card (Rain cards only). */
  idleCardBalance: number;
  /** Stock savings vaults (soAAPL…), at the stock's price. */
  stocksVault: number;
  /** Stock tokens (AAPLc…) held in the wallet. */
  stocksWallet: number;
}

export type PointsProgramBalancePart = keyof PointsProgramBalanceRates;

/** One-off points for a user's first-ever action during the season. */
export interface PointsProgramBonuses {
  card: number;
  firstDeposit: number;
  firstSwap: number;
  firstStock: number;
  firstEarnDeposit: number;
  firstAiApiCall: number;
}

export type PointsProgramBonusKey = keyof PointsProgramBonuses;

/** The `points.program` app config key. */
export interface PointsProgramConfig {
  /** Scheduled (with `startAt`) or running. Off: Season 1 only. */
  enabled: boolean;
  /** Stamped on every Season 2 reward. Lowercase letters, digits, dashes. */
  seasonId: string;
  seasonName: string;
  /** The cut-off, ISO 8601 UTC. Null: not scheduled. */
  startAt: string | null;
  /** ISO 8601 UTC. Null: open-ended. */
  endAt: string | null;

  cardSpendPerUsd: number;
  /** Card spend while cashback is taken in FUSE. */
  cardSpendFuseCashbackPerUsd: number;
  /** Fee-booked swaps, stock buys included. */
  swapPerUsd: number;
  /** Swap volume per user per UTC day that earns points. 0: no cap. */
  swapDailyCapUsd: number;
  aiApiPerUsd: number;
  membershipPerUsd: number;

  balanceRates: PointsProgramBalanceRates;
  /** A balance part under this earns nothing. */
  balanceMinUsd: number;
  /** Most balance points per user per day. 0: no cap. */
  balanceDailyCapPoints: number;

  primeMultiplier: number;
  ultraMultiplier: number;
  multiplyMembershipPoints: boolean;
  multiplyBonusPoints: boolean;

  /** A referred friend's boost applies this many days after they sign up. */
  referralBoostWindowDays: number;

  bonuses: PointsProgramBonuses;
  /** What the first Earn deposit must reach to earn its bonus. */
  firstEarnDepositMinUsd: number;

  /** Rank the leaderboard by season points rather than all-time. */
  leaderboardSeasonOnly: boolean;
  /** Fraction (0..1) of Season 1 points counted in the season ranking. */
  carryOverShare: number;
}

/** `GET /admin/v1/points/season/status`. */
export interface PointsSeasonStatus {
  /** Enabled and now within [startAt, endAt). */
  live: boolean;
  /** Enabled and the start is still ahead. */
  scheduled: boolean;
  config: PointsProgramConfig;
  /** Server time, ISO. */
  now: string;
  /** `YYYY-MM-DD`, the first full UTC day whose balances count. */
  firstBalanceDay: string | null;
  totals: {
    users: number;
    points: number;
    byType: Array<{ type: string; rows: number; points: number }>;
  };
  /** Known gaps, as sentences. */
  openItems: string[];
}

export type PointsSeasonJob =
  | "balances"
  | "activity"
  | "season1-missed-holding";

/** `POST /admin/v1/points/season/run`. */
export interface PointsSeasonRunRequest {
  job: PointsSeasonJob;
  /** `YYYY-MM-DD`, balances only. */
  day?: string;
  /** `YYYY-MM-DD`, inclusive: activity and season1-missed-holding. */
  from?: string;
  /** `YYYY-MM-DD`, inclusive. */
  to?: string;
  /** True: preview, writes nothing. */
  dryRun: boolean;
  /** Only with `dryRun`: preview unsaved rates. */
  draftConfig?: Partial<PointsProgramConfig>;
  /**
   * Only on a confirm: the `settingsVersion` its preview returned. The backend
   * refuses the write when the stored settings have changed since.
   */
  previewedSettingsVersion?: string;
}

export interface PointsSeasonRunResult {
  job: string;
  dryRun: boolean;
  /** ISO instants. */
  window: { from: string; to: string };
  /** Users who get points. */
  users: number;
  /** Reward rows written (or that would be). */
  rows: number;
  /** Points awarded (or that would be). */
  points: number;
  /** Rows skipped because they exist already. */
  alreadyAwarded: number;
  byType: Record<string, { rows: number; points: number }>;
  /** Balances only: points per balance part. */
  byPart?: Record<string, number>;
  /** Top 10. */
  top: Array<{ userId: string; walletAddress?: string; points: number }>;
  warnings: string[];
  /**
   * The stored settings the run priced with (absent for a draft preview): a
   * confirm sends it back, so it writes only what the preview showed.
   */
  settingsVersion?: string;
}
