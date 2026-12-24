import type {
  PointsProgramBalancePart,
  PointsProgramBonusKey,
  PointsProgramConfig,
  PointsSeasonJob,
  PointsSeasonRunRequest,
} from "@/types/points-program";

/**
 * Pure logic behind Config → Rewards → "Points Season 2": the ranges a save is
 * checked against (the same the backend refuses outside of), the payload a save
 * sends, the season's state, and the day windows the admin jobs run on. Kept
 * apart from the component so it is unit-tested.
 */

const DAY_MS = 86_400_000;

/**
 * Shipped defaults for Points Season 2 (mirrors the contract and the backend).
 * Off and unscheduled until an admin sets a start and switches it on.
 *
 * Like referral v4, only ever fills fields missing from a `pointsProgram` the
 * backend did send — a backend that sends none has no endpoint to save to, and
 * the section says so instead of offering a form.
 */
export const POINTS_PROGRAM_DEFAULTS: PointsProgramConfig = {
  enabled: false,
  seasonId: "season-2",
  seasonName: "Season 2",
  startAt: null,
  endAt: null,
  cardSpendPerUsd: 10,
  cardSpendFuseCashbackPerUsd: 15,
  swapPerUsd: 20,
  swapDailyCapUsd: 10000,
  aiApiPerUsd: 20,
  membershipPerUsd: 50,
  balanceRates: {
    usd: 1,
    eur: 1,
    btc: 2,
    eth: 2,
    fuse: 2,
    lockedFuse: 3,
    creditBorrowed: 2,
    idleCardBalance: 0.5,
    stocksVault: 1,
    stocksWallet: 1,
  },
  balanceMinUsd: 1,
  balanceDailyCapPoints: 0,
  primeMultiplier: 1.5,
  ultraMultiplier: 2,
  multiplyMembershipPoints: false,
  multiplyBonusPoints: false,
  referralBoostWindowDays: 90,
  bonuses: {
    card: 1000,
    firstDeposit: 500,
    firstSwap: 500,
    firstStock: 500,
    firstEarnDeposit: 500,
    firstAiApiCall: 500,
  },
  firstEarnDepositMinUsd: 10,
  leaderboardSeasonOnly: true,
  carryOverShare: 0,
};

/** The balance parts, in the order the form shows them. */
export const BALANCE_PARTS: ReadonlyArray<{
  key: PointsProgramBalancePart;
  label: string;
  help?: string;
}> = [
  { key: "usd", label: "USD Yield (soUSD)" },
  { key: "eur", label: "EUR Yield (soEUR)" },
  { key: "btc", label: "BTC vault" },
  { key: "eth", label: "ETH vault" },
  { key: "fuse", label: "FUSE in Earn (not locked)" },
  { key: "lockedFuse", label: "Locked FUSE" },
  { key: "creditBorrowed", label: "Credit borrowed" },
  { key: "idleCardBalance", label: "Card balance (Rain cards)" },
  {
    key: "stocksVault",
    label: "Stocks in vaults",
    help: "Stock savings vaults (soAAPL…), at the stock's price.",
  },
  {
    key: "stocksWallet",
    label: "Stocks in wallet",
    help: "Stock tokens (AAPLc…) in the wallet. 0 = none, at every tier.",
  },
];

/**
 * Parts added after Season 2 launched. A backend that predates one sends no
 * rate for it, and would refuse a save that names it: the form shows and saves
 * only the ones the backend sent, rather than filling them from the defaults.
 */
export const LATER_BALANCE_PARTS: ReadonlyArray<PointsProgramBalancePart> = [
  "stocksVault",
  "stocksWallet",
];

/**
 * The balance rates the editor starts from: the stored ones, with the shipped
 * defaults for any part the backend left out — except a later part, which
 * stays out (see {@link LATER_BALANCE_PARTS}).
 */
export function fillBalanceRates(
  stored: Partial<PointsProgramConfig["balanceRates"]> | null | undefined,
): PointsProgramConfig["balanceRates"] {
  const defaults = Object.fromEntries(
    Object.entries(POINTS_PROGRAM_DEFAULTS.balanceRates).filter(
      ([key]) => !LATER_BALANCE_PARTS.includes(key as PointsProgramBalancePart),
    ),
  );
  return { ...defaults, ...stored } as PointsProgramConfig["balanceRates"];
}

/** The balance parts this program has a rate for, in the form's order. */
export function programBalanceParts(
  program: Pick<PointsProgramConfig, "balanceRates"> | null | undefined,
): typeof BALANCE_PARTS {
  return BALANCE_PARTS.filter(({ key }) =>
    program
      ? program.balanceRates?.[key] !== undefined
      : !LATER_BALANCE_PARTS.includes(key),
  );
}

/** The first-time bonuses, in the order the form shows them. */
export const BONUSES: ReadonlyArray<{
  key: PointsProgramBonusKey;
  label: string;
}> = [
  { key: "card", label: "Getting the card" },
  { key: "firstDeposit", label: "First deposit" },
  { key: "firstSwap", label: "First swap" },
  { key: "firstStock", label: "First stock buy" },
  { key: "firstEarnDeposit", label: "First Earn deposit" },
  { key: "firstAiApiCall", label: "First AI API call" },
];

type TopLevelNumberField = {
  [K in keyof PointsProgramConfig]: PointsProgramConfig[K] extends number
    ? K
    : never;
}[keyof PointsProgramConfig];

/**
 * Every number in the program, nested ones dotted the way
 * `updateConfig("pointsProgram", field, …)` takes them.
 */
export type PointsProgramNumericField =
  | TopLevelNumberField
  | `balanceRates.${PointsProgramBalancePart}`
  | `bonuses.${PointsProgramBonusKey}`;

export interface NumberBound {
  min: number;
  max: number;
  integer?: true;
}

const PER_USD: NumberBound = { min: 0, max: 1000 };
const BALANCE_RATE: NumberBound = { min: 0, max: 100 };
const BONUS: NumberBound = { min: 0, max: 1_000_000, integer: true };

/** The ranges the backend refuses outside of, field by field. */
export const POINTS_PROGRAM_NUMBER_BOUNDS: Record<
  PointsProgramNumericField,
  NumberBound
> = {
  cardSpendPerUsd: PER_USD,
  cardSpendFuseCashbackPerUsd: PER_USD,
  swapPerUsd: PER_USD,
  swapDailyCapUsd: { min: 0, max: 10_000_000 },
  aiApiPerUsd: PER_USD,
  membershipPerUsd: PER_USD,
  "balanceRates.usd": BALANCE_RATE,
  "balanceRates.eur": BALANCE_RATE,
  "balanceRates.btc": BALANCE_RATE,
  "balanceRates.eth": BALANCE_RATE,
  "balanceRates.fuse": BALANCE_RATE,
  "balanceRates.lockedFuse": BALANCE_RATE,
  "balanceRates.creditBorrowed": BALANCE_RATE,
  "balanceRates.idleCardBalance": BALANCE_RATE,
  "balanceRates.stocksVault": BALANCE_RATE,
  "balanceRates.stocksWallet": BALANCE_RATE,
  balanceMinUsd: { min: 0, max: 100_000 },
  balanceDailyCapPoints: { min: 0, max: 100_000_000 },
  primeMultiplier: { min: 1, max: 10 },
  ultraMultiplier: { min: 1, max: 10 },
  referralBoostWindowDays: { min: 0, max: 3650, integer: true },
  "bonuses.card": BONUS,
  "bonuses.firstDeposit": BONUS,
  "bonuses.firstSwap": BONUS,
  "bonuses.firstStock": BONUS,
  "bonuses.firstEarnDeposit": BONUS,
  "bonuses.firstAiApiCall": BONUS,
  firstEarnDepositMinUsd: { min: 0, max: 1_000_000 },
  carryOverShare: { min: 0, max: 1 },
};

const NUMERIC_FIELDS = Object.keys(
  POINTS_PROGRAM_NUMBER_BOUNDS,
) as PointsProgramNumericField[];

/** What each number is called when a save is refused over it. */
export const POINTS_PROGRAM_FIELD_LABELS: Record<
  PointsProgramNumericField,
  string
> = {
  cardSpendPerUsd: "Card spend",
  cardSpendFuseCashbackPerUsd: "Card spend with FUSE cashback",
  swapPerUsd: "Swaps",
  swapDailyCapUsd: "Swap daily cap",
  aiApiPerUsd: "AI API spend",
  membershipPerUsd: "Membership payments",
  ...(Object.fromEntries(
    BALANCE_PARTS.map(({ key, label }) => [`balanceRates.${key}`, label]),
  ) as Record<`balanceRates.${PointsProgramBalancePart}`, string>),
  balanceMinUsd: "Balance minimum",
  balanceDailyCapPoints: "Balance daily cap",
  primeMultiplier: "Prime multiplier",
  ultraMultiplier: "Ultra multiplier",
  referralBoostWindowDays: "Referral boost window",
  ...(Object.fromEntries(
    BONUSES.map(({ key, label }) => [`bonuses.${key}`, `Bonus — ${label}`]),
  ) as Record<`bonuses.${PointsProgramBonusKey}`, string>),
  firstEarnDepositMinUsd: "First Earn deposit minimum",
  carryOverShare: "Season 1 carry-over",
};

/** A number field's value, nested ones by their dotted name. */
export function programNumber(
  config: PointsProgramConfig,
  field: PointsProgramNumericField,
): number {
  const [group, key] = field.split(".");
  if (key === undefined) {
    return config[group as TopLevelNumberField];
  }
  const nested = config[group as "balanceRates" | "bonuses"] as unknown as
    | Record<string, number>
    | undefined;
  return nested?.[key] as number;
}

/** A stored fraction as the percent its box shows, or blank mid-edit. */
export function fractionToPercent(value: number): number | string {
  if ((value as unknown) === "") return "";
  return Math.round(Number(value) * 1e6) / 1e4;
}

/** An ISO instant as a time, or NaN for none. */
function timeOf(iso: string | null | undefined): number {
  return iso ? Date.parse(iso) : NaN;
}

/**
 * Whether the season has started: switched on and its cut-off passed. From
 * then its start and id are final — points were already earned and stamped on
 * either side of the cut-off. Mirrors the backend.
 */
export function isSeasonStarted(
  saved: Pick<PointsProgramConfig, "enabled" | "startAt"> | null | undefined,
  now: number = Date.now(),
): boolean {
  if (!saved?.enabled) return false;
  const start = timeOf(saved.startAt);
  return Number.isFinite(start) && start <= now;
}

export type SeasonState = "off" | "scheduled" | "live" | "ended";

/** Where the season stands for a saved program at `now`. */
export function seasonState(
  saved: Pick<PointsProgramConfig, "enabled" | "startAt" | "endAt">,
  now: number = Date.now(),
): SeasonState {
  const start = timeOf(saved.startAt);
  if (!saved.enabled || !Number.isFinite(start)) return "off";
  if (now < start) return "scheduled";
  const end = timeOf(saved.endAt);
  return Number.isFinite(end) && now >= end ? "ended" : "live";
}

/** A number's allowed range as the operator reads it: "0–1,000". */
export function boundText(
  field: PointsProgramNumericField,
  joiner = "–",
): string {
  const { min, max } = POINTS_PROGRAM_NUMBER_BOUNDS[field];
  if (field === "carryOverShare") {
    return `${fractionToPercent(min)}%${joiner}${fractionToPercent(max)}%`;
  }
  const format = (n: number) =>
    new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n);
  return `${format(min)}${joiner}${format(max)}`;
}

const SEASON_ID = /^[a-z0-9-]{1,40}$/;

/**
 * Why this program can't be saved, or null when it can. Mirrors what the
 * backend refuses — a blank box, a number out of its range, a fraction where a
 * whole number belongs, a bad season id or name, switching on without a start,
 * an end not after the start, moving the start or id of a season that has
 * started — so the operator hears it here instead of from a 400.
 */
export function pointsProgramRefusal(
  draft: PointsProgramConfig,
  saved: PointsProgramConfig | null | undefined,
  now: number = Date.now(),
): string | null {
  const parts = new Set<string>(
    programBalanceParts(draft).map(({ key }) => `balanceRates.${key}`),
  );
  for (const field of NUMERIC_FIELDS) {
    // A part the backend has no rate for is neither shown nor sent.
    if (field.startsWith("balanceRates.") && !parts.has(field)) continue;
    const raw = programNumber(draft, field) as unknown;
    const label = POINTS_PROGRAM_FIELD_LABELS[field];
    // A cleared box would go out as 0 and quietly switch a source off.
    if (raw === "" || raw === null || raw === undefined) {
      return `Fill in ${label} before saving`;
    }
    const value = Number(raw);
    const { min, max, integer } = POINTS_PROGRAM_NUMBER_BOUNDS[field];
    if (!Number.isFinite(value) || value < min || value > max) {
      return `${label} must be between ${boundText(field, " and ")}`;
    }
    if (integer && !Number.isInteger(value)) {
      return `${label} must be a whole number`;
    }
  }

  const seasonId = (draft.seasonId ?? "").trim();
  if (!SEASON_ID.test(seasonId)) {
    return "Season id must be 1–40 lowercase letters, digits or dashes";
  }
  const seasonName = (draft.seasonName ?? "").trim();
  if (seasonName.length < 1 || seasonName.length > 40) {
    return "Season name must be 1–40 characters";
  }

  const start = timeOf(draft.startAt);
  const end = timeOf(draft.endAt);
  if (draft.enabled && !Number.isFinite(start)) {
    return "Set a start (cut-off) before switching Season 2 on";
  }
  if (Number.isFinite(start) && Number.isFinite(end) && end <= start) {
    return "The end has to be after the start";
  }

  if (saved && isSeasonStarted(saved, now)) {
    if (timeOf(draft.startAt) !== timeOf(saved.startAt)) {
      return "The season has started: its start (cut-off) can no longer move";
    }
    if (seasonId !== (saved.seasonId ?? "").trim()) {
      return "The season has started: its id can no longer change";
    }
  }

  return null;
}

/** The program as a save sends it: numbers as numbers, dates or null. */
export function pointsProgramPayload(
  draft: PointsProgramConfig,
): PointsProgramConfig {
  const num = (field: PointsProgramNumericField) =>
    Number(programNumber(draft, field));

  return {
    enabled: draft.enabled,
    seasonId: draft.seasonId.trim(),
    seasonName: draft.seasonName.trim(),
    startAt: draft.startAt || null,
    endAt: draft.endAt || null,
    cardSpendPerUsd: num("cardSpendPerUsd"),
    cardSpendFuseCashbackPerUsd: num("cardSpendFuseCashbackPerUsd"),
    swapPerUsd: num("swapPerUsd"),
    swapDailyCapUsd: num("swapDailyCapUsd"),
    aiApiPerUsd: num("aiApiPerUsd"),
    membershipPerUsd: num("membershipPerUsd"),
    balanceRates: Object.fromEntries(
      programBalanceParts(draft).map(({ key }) => [
        key,
        num(`balanceRates.${key}`),
      ]),
    ) as unknown as PointsProgramConfig["balanceRates"],
    balanceMinUsd: num("balanceMinUsd"),
    balanceDailyCapPoints: num("balanceDailyCapPoints"),
    primeMultiplier: num("primeMultiplier"),
    ultraMultiplier: num("ultraMultiplier"),
    multiplyMembershipPoints: draft.multiplyMembershipPoints,
    multiplyBonusPoints: draft.multiplyBonusPoints,
    referralBoostWindowDays: num("referralBoostWindowDays"),
    bonuses: Object.fromEntries(
      BONUSES.map(({ key }) => [key, num(`bonuses.${key}`)]),
    ) as unknown as PointsProgramConfig["bonuses"],
    firstEarnDepositMinUsd: num("firstEarnDepositMinUsd"),
    leaderboardSeasonOnly: draft.leaderboardSeasonOnly,
    // Typed as a percent: 33.3 / 100 is 0.33299999999999996 in floating point.
    carryOverShare: Math.round(num("carryOverShare") * 1e6) / 1e6,
  };
}

// --- Day windows for the admin jobs ---------------------------------------

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** `YYYY-MM-DD` of a moment, in UTC. */
export function utcDayKey(at: number | Date = Date.now()): string {
  return new Date(at).toISOString().slice(0, 10);
}

/** Whether `value` is a real `YYYY-MM-DD` day. */
export function isDayKey(value: string | null | undefined): value is string {
  if (!value || !DAY_KEY.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && utcDayKey(date) === value;
}

/** `day` moved by `days` (negative: earlier). */
export function addUtcDays(day: string, days: number): string {
  return utcDayKey(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS);
}

/**
 * The last whole UTC day that ends at or before `startAt` — the latest a
 * Season 1 window may end on. Null with no start.
 */
export function lastDayBefore(
  startAt: string | null | undefined,
): string | null {
  const start = timeOf(startAt);
  if (!Number.isFinite(start)) return null;
  // The start's own day ends after the start (at midnight, a whole day after),
  // so the last day that ends by it is always the one before.
  return addUtcDays(utcDayKey(start), -1);
}

export const SEASON_JOB_LABELS: Record<PointsSeasonJob, string> = {
  balances: "Balance points for a day",
  activity: "Activity catch-up",
  "season1-missed-holding": "Season 1 missed holding points",
};

/** What a job runs on: a day for balances, a window for the others. */
export interface SeasonRunParams {
  day?: string;
  from?: string;
  to?: string;
}

export interface SeasonRunContext {
  /** Today in UTC, `YYYY-MM-DD`. */
  today: string;
  /** The first UTC day whose balances count, from the status endpoint. */
  firstBalanceDay: string | null;
  /** The saved Season 2 start. */
  startAt: string | null;
  /** A preview with unsaved changes: the backend judges its own days. */
  draft?: boolean;
}

/**
 * Why a job can't run with these params, or null when it can. Only the rules
 * the contract states; the backend checks the rest and says why.
 */
export function seasonRunRefusal(
  job: PointsSeasonJob,
  params: SeasonRunParams,
  context: SeasonRunContext,
): string | null {
  if (job === "balances") {
    if (!isDayKey(params.day)) return "Pick the UTC day to compute";
    if (params.day >= context.today) {
      return "Pick a finished UTC day: today isn't over yet";
    }
    if (!context.draft) {
      if (!context.firstBalanceDay) {
        return "Season 2 has no start yet, so no day earns balance points. To try rates first, change them above and use “Preview with unsaved changes”.";
      }
      if (params.day < context.firstBalanceDay) {
        return `Balance points count from ${context.firstBalanceDay}, the first full UTC day of the season`;
      }
    }
    return null;
  }

  if (!isDayKey(params.from) || !isDayKey(params.to)) {
    return "Pick the first and last UTC day of the window";
  }
  if (params.from > params.to) {
    return "The window has to start on or before its last day";
  }

  if (job === "activity") {
    if (params.to > context.today) return "The window can't end in the future";
    return null;
  }

  // season1-missed-holding: credited from finished daily Earn balances, and
  // only for Season 1 — the window ends before the cut-off.
  if (params.to >= context.today) {
    return "Pick finished UTC days: the window has to end before today";
  }
  const lastDay = lastDayBefore(context.startAt);
  if (lastDay && params.to > lastDay) {
    return `The window has to end before the Season 2 start (last day ${lastDay})`;
  }
  return null;
}

/** The request body for a job, carrying only the params it uses. */
export function seasonRunRequest(
  job: PointsSeasonJob,
  params: SeasonRunParams,
  dryRun: boolean,
  draftConfig?: Partial<PointsProgramConfig>,
  /** A confirm's preview `settingsVersion`: the write is bound to it. */
  previewedSettingsVersion?: string,
): PointsSeasonRunRequest {
  return {
    job,
    ...(job === "balances"
      ? { day: params.day }
      : { from: params.from, to: params.to }),
    dryRun,
    // Unsaved rates are for previews only: a confirm runs on what is saved.
    ...(dryRun && draftConfig ? { draftConfig } : {}),
    ...(!dryRun && previewedSettingsVersion
      ? { previewedSettingsVersion }
      : {}),
  };
}

/**
 * What makes two runs "the same" for Confirm: the job, its day or window, and
 * the saved program it runs on — so saving new rates after a preview asks for
 * a fresh one.
 */
export function seasonRunKey(
  job: PointsSeasonJob,
  params: SeasonRunParams,
  saved: PointsProgramConfig | null | undefined,
): string {
  const request = seasonRunRequest(job, params, false);
  return JSON.stringify([
    request.job,
    request.day,
    request.from,
    request.to,
    saved ?? null,
  ]);
}

// --- Labels for results -----------------------------------------------------

/** Reward types as the points history and the job results name them. */
export const REWARD_TYPE_LABELS: Record<string, string> = {
  card_spend: "Card spend",
  swap: "Swaps",
  recurring_referral: "Referral share",
  boost: "Referral boost",
  holding_deposited_funds: "Holding (Season 1)",
  holding_card_balance: "Card balance (Season 1)",
  season_balance: "Balances (Season 2)",
  ai_api_spend: "AI API spend",
  membership: "Membership",
  bonus: "First-time bonuses",
};

export function rewardTypeLabel(type: string): string {
  return REWARD_TYPE_LABELS[type] ?? type.replace(/_/g, " ");
}

export function balancePartLabel(part: string): string {
  return BALANCE_PARTS.find(({ key }) => key === part)?.label ?? part;
}
