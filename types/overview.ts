/**
 * The admin Overview page, `GET /admin/v1/overview`.
 *
 * Mirrors `libs/common/src/types/overview.types.ts` in solid-backend (the
 * composed response only); keep the two in step.
 */

/** A value for the picked range and for the same-length period before it. */
export interface Compared {
  current: number;
  previous: number;
}

/** A ratio or a duration that may not exist (nothing to divide, no samples). */
export interface ComparedNullable {
  current: number | null;
  previous: number | null;
}

export type CardDeclineProvider = "rain" | "wirex";

export interface OverviewFunnelSteps {
  signUps: number;
  gotCard: number;
  firstPurchase: number;
}

/** How money arrives. Chains are the direct-deposit networks; the rest are cash. */
export type MoneyInMethod =
  | "base"
  | "bnb"
  | "arbitrum"
  | "ethereum"
  | "polygon"
  | "fuse"
  /** Networks only rhino.fi serves: Solana, Tron, Bitcoin, Plasma, ... */
  | "other"
  | "bank"
  | "transfi";

/** The open queues Support pulse shows, as they stand now. */
export const OVERVIEW_SUPPORT_QUEUES = [
  "needs_human",
  "ai_handling",
  "escalated",
  "waiting_customer",
] as const;
export type OverviewSupportQueue = (typeof OVERVIEW_SUPPORT_QUEUES)[number];

export const OVERVIEW_MOODS = [
  "happy",
  "neutral",
  "frustrated",
  "angry",
] as const;
export type OverviewMood = (typeof OVERVIEW_MOODS)[number];

/**
 * How customers felt: the latest sentiment label of each case a customer
 * wrote in during the period. Null until cases carry a sentiment.
 */
export interface OverviewSupportMood {
  current: Record<OverviewMood, number>;
  previous: Record<OverviewMood, number>;
  /** The most common reasons behind "angry" in the range. */
  angryReasons: Array<{ reason: string; count: number }>;
}

export interface OverviewRange {
  /** First day of the picked range, `YYYY-MM-DD`. */
  from: string;
  /** Last day of the picked range, inclusive. */
  to: string;
  previousFrom: string;
  previousTo: string;
  days: number;
  /** First day the charts draw (at least 30 days before `to`). */
  chartFrom: string;
  /**
   * Last day the charts draw: `to`, or today when the range ends yesterday,
   * so today's partial bar shows after a "Last 7 days" range.
   */
  chartTo: string;
  /** Today in UTC, and whether `to` is today (its numbers are partial). */
  today: string;
  includesToday: boolean;
}

export interface OverviewKpis {
  cardSpend: {
    usd: Compared;
    payments: Compared;
    averageUsd: ComparedNullable;
    /** Daily settled spend for the 14 days ending on `to`. */
    sparkline: number[];
  };
  activeSpenders: { count: Compared; sparkline: number[] };
  signUps: { count: Compared; deleted: Compared; sparkline: number[] };
  revenue: {
    usd: Compared;
    primeUsd: Compared;
    feesUsd: Compared;
    /**
     * The margin on Wirex card payments, part of `usd`; can be negative.
     * Absent from a backend that predates it.
     */
    cardFxUsd?: Compared;
    primeCharges: Compared;
    sparkline: number[];
  };
  rewardsCost: {
    usd: Compared;
    /** Rewards cost ÷ revenue for the range, when there is revenue. */
    costToRevenue: number | null;
    sparkline: number[];
  };
  declineRate: {
    rate: ComparedNullable;
    declined: Compared;
    attempts: Compared;
    byProvider: Array<{
      provider: CardDeclineProvider;
      declined: Compared;
      attempts: Compared;
      rate: ComparedNullable;
    }>;
    topReasons: Array<{ reason: string; count: number }>;
    /** Lowest and highest daily declines in the range (full days only). */
    dailyDeclines: { min: number; max: number } | null;
    /** `spike` when a day in the range passed 2× its trailing 14-day median. */
    status: "steady" | "spike";
    spikeDays: string[];
    /** Daily decline rate (0–1) for the 14 days ending on `to`. */
    sparkline: Array<number | null>;
  };
}

export interface OverviewSpendChartDay {
  date: string;
  usd: number;
  payments: number;
  inRange: boolean;
  /** Today: drawn hatched and never compared. */
  partial: boolean;
  /** Why the day is marked, when it is. */
  incident: { reason: "notice" | "spend_drop"; label: string } | null;
}

export interface OverviewSpendDaily {
  days: OverviewSpendChartDay[];
  /** The range's best full day, and the last earlier day that beat it. */
  bestDay: { date: string; usd: number; bestSince: string | null } | null;
}

export interface OverviewNewUsers {
  current: OverviewFunnelSteps;
  previous: OverviewFunnelSteps;
  /** The step that lost the most people this period. */
  biggestDrop: { step: "gotCard" | "firstPurchase"; stopped: number } | null;
}

export type MoneyInMethodGroup = "crypto" | "cash";

export interface OverviewMoneyInMethod {
  method: MoneyInMethod;
  label: string;
  group: MoneyInMethodGroup;
  usd: Compared;
  count: Compared;
  /** Change in USD against the previous period; null unless both had deposits. */
  change: number | null;
}

export interface OverviewMoneyInDay {
  date: string;
  inRange: boolean;
  partial: boolean;
  totalUsd: number;
  count: number;
  byMethod: Partial<Record<MoneyInMethod, { usd: number; count: number }>>;
}

/** A run of days where a normally active method wrote no rows. */
export interface OverviewMoneyInGap {
  method: MoneyInMethod;
  /** First and last empty day, inclusive. */
  from: string;
  to: string;
}

/**
 * One sentence about deposits, written by Solid AI at most once an hour and
 * shown only when every number in it matches the card's data.
 */
export interface OverviewInsight {
  /** The bold opening, e.g. "Most money comes in through Base." */
  lead: string;
  text: string;
}

export interface OverviewMoneyIn {
  total: Compared;
  deposits: Compared;
  methods: OverviewMoneyInMethod[];
  daily: OverviewMoneyInDay[];
  gaps: OverviewMoneyInGap[];
  underTenToWallet: Compared;
  refunded: Compared;
  /** Absent until insights are on; hidden when empty. */
  insights?: OverviewInsight[];
}

export interface OverviewSupport {
  newCases: Compared;
  open: Record<OverviewSupportQueue, number>;
  solvedAlone: Compared;
  solvedAloneRate: ComparedNullable;
  firstReplyMedianSeconds: ComparedNullable;
  topIntents: Array<{ intent: string; count: number }>;
  withoutIntent: Compared;
  /** Absent from older responses; null until cases carry a sentiment. */
  mood?: OverviewSupportMood | null;
}

export interface OverviewResponse {
  range: OverviewRange;
  kpis: OverviewKpis;
  spendDaily: OverviewSpendDaily;
  newUsers: OverviewNewUsers;
  moneyIn: OverviewMoneyIn;
  support: OverviewSupport;
  generatedAt: string;
}

/** The page refreshes every five minutes, the backend's cache. */
export const OVERVIEW_REFRESH_MS = 5 * 60_000;

export const OVERVIEW_QUERY_KEYS = {
  all: ["overview"] as const,
  range: (from: string, to: string) => ["overview", from, to] as const,
  goodCustomers: (from: string, to: string) =>
    ["overview", "good-customers", from, to] as const,
  incentives: (from: string, to: string) =>
    ["overview", "incentives", from, to] as const,
  revenue: (from: string, to: string) =>
    ["overview", "revenue", from, to] as const,
};

// ---------------------------------------------------------------------------
// Good customers tab, `GET /admin/v1/overview/good-customers`
// ---------------------------------------------------------------------------

/** The rules a person is counted by; the version goes up when one changes. */
export interface GoodCustomersDefinition {
  version: number;
  windowDays: number;
  minSpendDays: number;
  minSpendUsd: number;
  highValueSpendUsd: number;
  highValueMoneyInUsd: number;
}

export interface GoodCustomersLadder {
  cardholders: number;
  /** Funded or spent, ever. */
  realCustomers: number;
  activeSpenders: number;
  qualified: number;
  highValue: number;
  neverFundedOrSpent: number;
  neverFundedTopCountry: { country: string; count: number } | null;
}

/** The window ending on `date`, inclusive. */
export interface GoodCustomersWeek {
  date: string;
  activeSpenders: number;
  qualified: number;
}

export interface GoodCustomersCohort {
  /** `YYYY-MM` of the first card. */
  month: string;
  cardholders: number;
  realCustomers: number;
  firstPurchase: number;
  qualified: number;
  /** Everyone in the month has had their 30 days. */
  complete: boolean;
}

export interface GoodCustomersRetention {
  asOf: string;
  qualified: { people: number; spentAgain: number };
  otherSpenders: { people: number; spentAgain: number };
}

/**
 * How a member holds their tier, counted once each, by this precedence:
 * paid > lock > balance (held in Earn) > trial > legacy.
 */
export type GoodCustomersTierRoute = "paid" | "lock" | "balance" | "trial" | "legacy";

export interface GoodCustomersRouteCounts {
  paid: number;
  lock: number;
  /**
   * Held in Earn. Missing from a backend that predates the route; `tiersOf`
   * reads it as 0, so this is always a number once the block is checked.
   */
  balance: number;
  trial: number;
  legacy: number;
}

export interface GoodCustomersTierRow {
  tier: "ultra" | "prime" | "core";
  cardholders: number;
  byRoute: GoodCustomersRouteCounts;
  spenders: number;
  qualified: number;
  spendUsd: number;
}

export interface GoodCustomersRouteRow {
  route: GoodCustomersTierRoute | "core";
  cardholders: number;
  spenders: number;
  qualified: number;
  spendUsd: number;
}

export interface GoodCustomersBuyersWeek {
  /** The week's last day, inclusive. */
  date: string;
  paid: number;
  lock: number;
}

/**
 * The Tiers section. `source` = "snapshot" when the day's tiers were resolved
 * live that night; "records" when they come from stored records, which can
 * still count a legacy member who has sold the FUSE that kept their tier.
 */
export interface GoodCustomersTiers {
  source: "snapshot" | "records";
  members: {
    prime: number;
    ultra: number;
    withCard: number;
    byRoute: GoodCustomersRouteCounts;
  };
  bought: {
    total: number;
    paid: number;
    lockPrime: number;
    lockUltra: number;
    lastWeek: number;
    primeAnnualUsd: number;
  };
  /** Ultra, Prime, Core. */
  table: GoodCustomersTierRow[];
  /** paid, lock, balance, legacy, trial, core; no balance row from an older backend. */
  routes: GoodCustomersRouteRow[];
  /** 13 weeks, oldest first. */
  weeklyBuyers: GoodCustomersBuyersWeek[];
  trials: {
    gifted: number;
    accepted: number;
    onTrial: number;
    ended: number;
    endedThenBought: number;
    since: string | null;
  };
  legacy: {
    members: number;
    spenders: number;
    spendUsd: number;
    endsOn: string | null;
  };
}

export interface GoodCustomersResponse {
  /** The window's last day, inclusive. */
  asOf: string;
  definition: GoodCustomersDefinition;
  ladder: GoodCustomersLadder;
  spend: { allUsd: number; qualifiedUsd: number };
  /** 13 snapshots, oldest first. */
  weekly: GoodCustomersWeek[];
  retention: GoodCustomersRetention | null;
  /** Today's qualified people over the last `days`. */
  economics: {
    days: number;
    cashbackUsd: number;
    feesUsd: number;
    primeUsd: number;
    coveringOwnCashback: number;
  };
  allCustomers90: { cashbackUsd: number; primeUsd: number };
  referralBar: { spendUsd: number; bunched: number } | null;
  cohorts: GoodCustomersCohort[];
  /**
   * Prime and Ultra members (the Tiers section). Null when the backend could
   * not read them; missing from a backend that predates the section.
   */
  tiers?: GoodCustomersTiers | null;
  feeRevenueUsd90: number | null;
  generatedAt: string;
}

// ---------------------------------------------------------------------------
// Incentives tab, `GET /admin/v1/overview/incentives`
// ---------------------------------------------------------------------------

/** How the numbers are counted; the version goes up when a rule changes. */
export interface IncentivesDefinition {
  version: number;
  timezone: string;
  weekStartsOn: string;
}

/** A pair of UTC days, both inclusive. */
export interface IncentivesDaySpan {
  from: string;
  to: string;
}

export interface IncentivesSplit {
  cashback: number;
  referrals: number;
  /** Subscription perks and yield boost. */
  other: number;
}

export interface IncentivesTotals {
  /** Tokens that left the payout wallets in the range, valued when sent. */
  sent: Compared;
  /** Cashback includes every rate and the payout corrections. */
  sentSplit: IncentivesSplit;
  /** Cashback sent in the range that was due before it started. */
  lateCashbackInSentUsd: number;
  /** Owed for the range's activity, minus anything already cancelled. */
  earned: Compared;
  earnedSplit: IncentivesSplit;
  /** When the range's earned cashback and referral rewards pay out. */
  earnedPaysOn: { cashback: IncentivesDaySpan; referrals: IncentivesDaySpan };
  cardSpend: Compared;
  /** Card spend ÷ earned; null when nothing was earned. */
  cardSpendPerIncentiveDollar: {
    current: number | null;
    previous: number | null;
    average13Weeks: number | null;
  };
  /** Earned ÷ card spend, 0–1; null without spend. */
  earnedShareOfCardSpend: number | null;
  /**
   * Whether the daily on-chain check has run for the range's days, so Sent
   * includes payout corrections. Missing from older responses: read as true.
   */
  correctionsKnown?: { current?: boolean; previous?: boolean };
}

/** `live`, or `not_launched` until a program has data; open for later states. */
export type IncentivesProgramStatus = "live" | "not_launched" | (string & {});

/** One row of "Where it went". An open list: new programs need no portal change. */
export interface IncentivesProgram {
  key: string;
  label: string;
  status: IncentivesProgramStatus;
  sentUsd: number | null;
  /** Null where earning does not apply (payout corrections). */
  earnedUsd: number | null;
  payments: number | null;
}

export interface IncentivesWeek {
  /** Monday, `YYYY-MM-DD`. */
  weekStart: string;
  weekEnd: string;
  /** The week is still running. */
  partial: boolean;
  /** The on-chain check has run for the week's days. Missing: read as true. */
  correctionsKnown?: boolean;
  sent: {
    cashback: number;
    referrals: number;
    perks: number;
    yieldBoost: number;
    corrections: number;
    total: number;
  };
  earned: {
    cashback: number;
    referrals: number;
    perks: number;
    yieldBoost: number;
    total: number;
  };
  cardSpend: number;
}

/** One due bucket; the first is the rest of this week, the last ends 30 days out. */
export interface IncentivesDueWeek {
  from: string;
  to: string;
  cashbackAll: number;
  cashbackExpected: number;
  referralsAll: number;
  referralsExpected: number;
}

/** What is already owed, as of now, whatever the range. */
export interface IncentivesComingDue {
  asOf: string;
  /**
   * Share actually paid in the last 4 weeks, 0–1. Null (whole or per part)
   * when there were no payouts to measure: that part's expected amount is
   * then unknown, whatever the `…Expected` fields say.
   */
  rates: { cashback: number | null; referrals: number | null } | null;
  totalAll: number;
  totalExpected: number;
  cashbackAll: number;
  referralsAll: number;
  overdueReferralsUsd: number;
  weeks: IncentivesDueWeek[];
  /** Average earned cashback a week, last 4 full weeks. */
  newCashbackPerWeekUsd: number;
}

export type IncentivesCheckStatus =
  | "on_track"
  | "watch"
  | "off_track"
  | "not_available";

export interface IncentivesCheck {
  key: string;
  label: string;
  /** 0–1 for `percent`; null when not available. */
  value: number | null;
  unit: "percent" | "count" | (string & {});
  status: IncentivesCheckStatus | (string & {});
  detail: string;
}

/** Costs that look like incentives but stay out of the totals. */
export interface IncentivesNotIncluded {
  key: string;
  label: string;
  /** Preformatted by the backend. */
  size: string;
  why: string;
}

/**
 * The Overview range shape; the tab only relies on the picked days, the
 * previous range and the length.
 */
export type IncentivesRange = Pick<
  OverviewRange,
  "from" | "to" | "previousFrom" | "previousTo" | "days"
> &
  Partial<Omit<OverviewRange, "from" | "to" | "previousFrom" | "previousTo" | "days">>;

export interface IncentivesResponse {
  range: IncentivesRange;
  definition: IncentivesDefinition;
  generatedAt: string;
  totals: IncentivesTotals;
  programs: IncentivesProgram[];
  /** 13 full weeks, then the partial week if any, oldest first. */
  weekly: IncentivesWeek[];
  weeklyTotals13: { sent: number; earned: number };
  comingDue: IncentivesComingDue;
  checks: IncentivesCheck[];
  notIncluded: IncentivesNotIncluded[];
}

// ---------------------------------------------------------------------------
// Revenue tab, `GET /admin/v1/overview/revenue`
// ---------------------------------------------------------------------------

export type RevenueTabGroup = "memberships" | "everyday" | "cardFx";

/** One line of "Where it came from". */
export interface RevenueTabSource {
  key: string;
  label: string;
  group: RevenueTabGroup;
  usd: number;
  /** Null where the line is not made of customer payments. */
  payments: number | null;
  payers: number | null;
  /** Share of the range's revenue, 0 to 1. */
  share: number;
}

/** One bar: a period as long as the range. The last one is the range. */
export interface RevenueTabPeriod {
  from: string;
  to: string;
  membershipsUsd: number;
  everydayUsd: number;
  /** The margin on Wirex card payments. Can be negative. */
  cardFxUsd: number;
}

export type RevenueTabCheckStatus = "ok" | "watch";

export interface RevenueTabResponse {
  range: {
    from: string;
    to: string;
    previousFrom: string;
    previousTo: string;
    days: number;
    today: string;
    includesToday: boolean;
  };
  totals: {
    revenue: Compared;
    memberships: Compared;
    everyday: Compared;
    /** What customers were charged on Wirex card payments less what Wirex took. Can be negative. */
    cardFx: Compared;
    membershipPayments: Compared;
  };
  sources: RevenueTabSource[];
  /** Customer payments across every source. */
  payments: number;
  periods: RevenueTabPeriod[];
  notCounted: {
    treasuryInterestUsd: number;
    /** `provider` is the card partner that paid, lower case. */
    lastPartnerPayout: { date: string; usd: number; provider: string } | null;
    /**
     * The markup Wirex collects for Solid inside its charge: an estimate until
     * Wirex pays it out. Wirex's whole charge is already in the card FX margin.
     */
    wirexMarkup: { estimateUsd: number; baseUsd: number; rate: number; payoutRecorded: boolean };
    /** Cashback kept back to buy FUSE: a lower rewards cost, not revenue. */
    fuseShareUsd: number;
    /** AI API charges: what the models cost is not on record, so no margin is counted. */
    aiApi: { chargedUsd: number; charges: number };
    waived: { cardFxBaseUsd: number; bankDepositBaseUsd: number; otherBaseUsd: number };
    creditInterestRecorded: boolean;
  };
  checks: {
    feeRecords: { status: RevenueTabCheckStatus; revenueUsd: number; recordsUsd: number; rows: number };
    memberships: { status: RevenueTabCheckStatus; withTransaction: number; payments: number };
    savingsFee: { status: RevenueTabCheckStatus; recorded: number; days: number };
    leftOut: { status: RevenueTabCheckStatus; rows: number; usd: number };
    /** Wirex card payments whose margin could be worked out. */
    cardFx: { status: RevenueTabCheckStatus; priced: number; payments: number };
  };
  generatedAt: string;
}
