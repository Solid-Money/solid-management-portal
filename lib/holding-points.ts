import type {
  HoldingBackfillAudience,
  HoldingBackfillRun,
  HoldingCorrectionReason,
  HoldingCorrectionRun,
  HoldingCorrectionRunStatus,
  HoldingPointsVaultKey,
  PointsEarningConfig,
} from "@/types";
import type { PointsProgramConfig } from "@/types/points-program";

/**
 * The season settings Season 1's end is read from. The backend also stamps
 * when Season 1 ended (the first season's start, fixed once passed) and
 * when the current season launched; the status endpoint returns them.
 */
type SeasonOneEndSource = Pick<PointsProgramConfig, "enabled" | "startAt"> & {
  seasonOneEndedAt?: string | null;
  launchedAt?: string | null;
};

/**
 * The savings vaults holding points can count, in the order the rewards
 * config stores them. Every vault is valued at its Accountant's rate on
 * Ethereum, Fuse and Base alike; locked soFUSE is soFUSE locked in the tier
 * lock, valued the same way.
 */
export const HOLDING_POINTS_VAULTS: ReadonlyArray<{
  key: HoldingPointsVaultKey;
  label: string;
}> = [
  { key: "soUsd", label: "soUSD" },
  { key: "soEth", label: "soETH" },
  { key: "soFuse", label: "soFUSE" },
  { key: "soEur", label: "soEURC" },
  { key: "soBtc", label: "soBTC" },
  { key: "soFuseLocked", label: "Locked soFUSE" },
];

export const ALL_HOLDING_POINTS_VAULTS: HoldingPointsVaultKey[] =
  HOLDING_POINTS_VAULTS.map((vault) => vault.key);

/** `vaults` with `key` turned on or off, kept in the config's order. */
export function toggleVault(
  vaults: HoldingPointsVaultKey[],
  key: HoldingPointsVaultKey,
  on: boolean,
): HoldingPointsVaultKey[] {
  const next = new Set(vaults);
  if (on) next.add(key);
  else next.delete(key);
  return ALL_HOLDING_POINTS_VAULTS.filter((vault) => next.has(vault));
}

export function vaultsLabel(vaults: HoldingPointsVaultKey[]): string {
  if (vaults.length === 0) return "None";
  return HOLDING_POINTS_VAULTS.filter((vault) => vaults.includes(vault.key))
    .map((vault) => vault.label)
    .join(", ");
}

/** The points fields, labelled and formatted, for the review before saving. */
const POINTS_FIELDS: ReadonlyArray<{
  field: keyof PointsEarningConfig;
  label: string;
  format?: (value: unknown) => string;
}> = [
  { field: "cardSpendEnabled", label: "Card spend rewards" },
  { field: "cardSpendPointsPerDollar", label: "Card spend points per $1" },
  { field: "swapEnabled", label: "Swap rewards" },
  { field: "swapPointsPerDollar", label: "Swap points per $1" },
  { field: "holdingFundsEnabled", label: "Holding funds rewards" },
  {
    field: "holdingFundsMultiplier",
    label: "Holding funds multiplier",
    format: (value) => `${String(value)}x`,
  },
  {
    field: "holdingFundsCountedVaults",
    label: "Vaults that earn holding points",
    format: (value) =>
      vaultsLabel(
        Array.isArray(value) ? (value as HoldingPointsVaultKey[]) : [],
      ),
  },
  {
    field: "holdingFundsMaxBalanceAgeHours",
    label: "Balance measurement good for",
    format: (value) => `${String(value)} h`,
  },
  { field: "cardBalanceEnabled", label: "Card balance rewards" },
  {
    field: "cardBalancePointsPerDollarPerHour",
    label: "Card balance points per $1 per hour",
  },
  {
    field: "holdingCorrectionFailedReadTolerancePercent",
    label: "Correction: failed-read tolerance",
    format: (value) => `${String(value)}%`,
  },
  {
    field: "holdingCorrectionPreviewTtlHours",
    label: "Correction: preview can be confirmed for",
    format: (value) => `${String(value)} h`,
  },
  {
    field: "holdingCorrectionEarnsReferralRewards",
    label: "Correction: counts toward referral rewards",
  },
  {
    field: "holdingFundsDiscoveryAccountsEnabled",
    label: "Find new savers from measured savings",
  },
  {
    field: "holdingFundsDiscoveryOptedInOnly",
    label: "Find new savers: opted-in users only",
  },
  {
    field: "holdingFundsDiscoverySubgraphEnabled",
    label: "Find new savers from vault deposits",
  },
  {
    field: "holdingFundsFirstAccrualLookbackHours",
    label: "First award pays back up to",
    format: (value) => `${String(value)} h`,
  },
  {
    field: "holdingBackfillSampleIntervalHours",
    label: "Backfill: sample share history every",
    format: (value) => `${String(value)} h`,
  },
  {
    field: "holdingBackfillPreviewTtlHours",
    label: "Backfill: preview can be confirmed for",
    format: (value) => `${String(value)} h`,
  },
  {
    field: "holdingBackfillEarnsReferralRewards",
    label: "Backfill: counts toward referral rewards",
  },
];

function formatValue(value: unknown, format?: (value: unknown) => string) {
  if (format) return format(value);
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (value === undefined || value === null || value === "") return "—";
  return String(value);
}

function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
  }
  if (typeof a === "number" || typeof b === "number") {
    return Number(a) === Number(b);
  }
  return a === b;
}

/** What saving the points section would change, field by field. */
export function pointsConfigChanges(
  before: PointsEarningConfig | undefined,
  after: PointsEarningConfig,
): Array<{ label: string; from: string; to: string }> {
  return POINTS_FIELDS.filter(
    ({ field }) => !same(before?.[field], after[field]),
  ).map(({ field, label, format }) => ({
    label,
    from: formatValue(before?.[field], format),
    to: formatValue(after[field], format),
  }));
}

/** Why a points field cannot be saved as it stands, or null. */
export function pointsConfigError(config: PointsEarningConfig): string | null {
  if (config.holdingFundsCountedVaults.length === 0) {
    return "Pick at least one vault that earns holding points.";
  }
  const hours = numberOrNaN(config.holdingFundsMaxBalanceAgeHours);
  if (!Number.isInteger(hours) || hours < 1 || hours > 168) {
    return "The balance measurement window must be 1–168 hours.";
  }
  const tolerance = numberOrNaN(
    config.holdingCorrectionFailedReadTolerancePercent,
  );
  if (!Number.isFinite(tolerance) || tolerance < 0 || tolerance > 100) {
    return "The failed-read tolerance must be 0–100%.";
  }
  const ttl = numberOrNaN(config.holdingCorrectionPreviewTtlHours);
  if (!Number.isInteger(ttl) || ttl < 1 || ttl > 168) {
    return "The correction preview window must be 1–168 hours.";
  }
  const lookback = numberOrNaN(config.holdingFundsFirstAccrualLookbackHours);
  if (!Number.isInteger(lookback) || lookback < 1 || lookback > 168) {
    return "The first award look-back must be 1–168 hours.";
  }
  const interval = numberOrNaN(config.holdingBackfillSampleIntervalHours);
  if (!Number.isInteger(interval) || interval < 1 || interval > 24) {
    return "The backfill sample interval must be 1–24 hours.";
  }
  const backfillTtl = numberOrNaN(config.holdingBackfillPreviewTtlHours);
  if (!Number.isInteger(backfillTtl) || backfillTtl < 1 || backfillTtl > 168) {
    return "The backfill preview window must be 1–168 hours.";
  }
  return null;
}

/**
 * A setting that saves but is likely a mistake, or null: with both routes
 * off, no saver who was never paid is ever found again.
 */
export function pointsConfigWarning(
  config: PointsEarningConfig,
): string | null {
  if (
    config.holdingFundsEnabled &&
    !config.holdingFundsDiscoveryAccountsEnabled &&
    !config.holdingFundsDiscoverySubgraphEnabled
  ) {
    return "Both ways of finding new savers are off: only savers already paid will earn holding points.";
  }
  return null;
}

/**
 * A numeric input's value as a number. A cleared input is stored as "", which
 * `Number` reads as 0; that would pass a 0–100 check and save a value nobody
 * entered, so a blank reads as NaN and fails every range check.
 */
function numberOrNaN(value: unknown): number {
  if (value === null || value === undefined) return Number.NaN;
  if (typeof value === "string" && value.trim() === "") return Number.NaN;
  return Number(value);
}

// --- Correction runs ---------------------------------------------------------

export const CORRECTION_STATUS_LABEL: Record<
  HoldingCorrectionRunStatus,
  string
> = {
  running: "Previewing",
  ready: "Ready to confirm",
  failed: "Failed",
  confirming: "Crediting",
  confirmed: "Credited",
};

export const CORRECTION_REASON_LABEL: Record<HoldingCorrectionReason, string> =
  {
    vault_rate: "Vault rate missing",
    failed_read: "Failed balance read",
  };

const SKIP_LABEL: Record<string, string> = {
  already_corrected: "Already corrected",
  backfill: "Recalculation top-ups",
  no_period: "No award period",
  no_wallet: "No wallet",
  unreadable: "History unreadable",
  before_opt_in: "Before rewards opt-in",
  nothing_owed: "Paid right",
  not_opted_in: "Not opted in",
  nothing_uncovered: "Every hour paid",
  nothing_held: "Held nothing counted",
  shared_wallet: "Wallet shared with another user",
};

export function skipLabel(reason: string): string {
  return SKIP_LABEL[reason] ?? reason.replace(/_/g, " ");
}

/** Whether the run is still working, so it should be polled. */
export function isCorrectionWorking(status: HoldingCorrectionRunStatus) {
  return status === "running" || status === "confirming";
}

/** How far a working run has got, in percent. */
export function correctionProgress(run: HoldingCorrectionRun): number {
  const [done, total] =
    run.status === "confirming"
      ? [run.itemsCredited + run.itemsAlreadyCorrected, run.itemsOwed]
      : [run.usersProcessed, run.usersTotal];
  if (total <= 0) return run.status === "running" ? 0 : 100;
  return Math.min(100, Math.floor((done / total) * 100));
}

/**
 * Whether a confirm has already started on this run, so part of it may be
 * credited. Its stored counters can then lag what was credited (a confirm
 * that stopped records them before each award, or could not read them at
 * all), so the panel must not promise the full preview amount from them.
 */
export function isCorrectionResuming(
  run: Pick<
    HoldingCorrectionRun | HoldingBackfillRun,
    "status" | "confirmStartedAt" | "itemsCredited"
  >,
): boolean {
  return (
    run.status === "confirming" ||
    run.confirmStartedAt !== null ||
    run.itemsCredited > 0
  );
}

/** User ids from a pasted list: commas, spaces or new lines between them. */
export function parseUserIds(raw: string): {
  ids: string[];
  invalid: string[];
} {
  const tokens = [
    ...new Set(
      raw
        .split(/[\s,;]+/)
        .map((token) => token.trim())
        .filter(Boolean),
    ),
  ];
  const valid = /^[a-f0-9]{24}$/i;
  return {
    ids: tokens.filter((token) => valid.test(token)),
    invalid: tokens.filter((token) => !valid.test(token)),
  };
}

// --- Reward types --------------------------------------------------------------

const REWARD_TYPE_LABEL: Record<string, string> = {
  holding_deposited_funds: "Holding savings",
  holding_points_correction: "Holding savings correction",
  holding_points_backfill: "Holding savings (missed hours)",
  holding_card_balance: "Holding card balance",
  card_spend: "Card spend",
  swap: "Swaps",
  referral_signup: "Referral signup",
  recurring_referral: "Referral share",
  boost: "Boost",
  daily_login: "Daily login",
  first_deposit: "First deposit",
};

/** A reward type as people read it; an unknown one shown as it is stored. */
export function rewardTypeLabel(type: string): string {
  return REWARD_TYPE_LABEL[type] ?? type;
}

/**
 * The window a correction looks at, from two picked days (UTC): the whole of
 * each day, the end no later than now, since the server refuses a future end.
 */
export function correctionWindow(
  fromDay: string,
  toDay: string,
  now: Date = new Date(),
): { from: string; to: string } | null {
  const from = new Date(`${fromDay}T00:00:00.000Z`);
  const endOfDay = new Date(`${toDay}T23:59:59.999Z`);
  if (Number.isNaN(from.getTime()) || Number.isNaN(endOfDay.getTime())) {
    return null;
  }
  const to = endOfDay > now ? now : endOfDay;
  if (from >= to) return null;
  return { from: from.toISOString(), to: to.toISOString() };
}

/**
 * When Season 1's hourly holding points ended, read as the backend reads it:
 * the end it stamped once a season started, else the start of a season
 * switched on. Null while Season 1 rules apply, or before the settings load.
 */
export function seasonOneEndOf(
  config: SeasonOneEndSource | null | undefined,
): Date | null {
  if (!config) return null;
  const end =
    config.seasonOneEndedAt ??
    config.launchedAt ??
    (config.enabled ? config.startAt : null);
  if (!end) return null;
  const at = new Date(end);
  return Number.isNaN(at.getTime()) ? null : at;
}

/**
 * The hours a backfill pays, as a correction's window but ending by Season
 * 1's end: from then, Season 2 pays balances per day, and the backend
 * refuses a backfill past it.
 */
export function backfillWindow(
  fromDay: string,
  toDay: string,
  seasonOneEnd: Date | null,
  now: Date = new Date(),
): { from: string; to: string } | null {
  return correctionWindow(
    fromDay,
    toDay,
    seasonOneEnd && seasonOneEnd < now ? seasonOneEnd : now,
  );
}

/**
 * The last UTC day a backfill can reach: the day Season 1's last moment fell
 * on once it has ended, else today.
 */
export function lastBackfillDay(
  seasonOneEnd: Date | null,
  now: Date = new Date(),
): string {
  const end =
    seasonOneEnd && seasonOneEnd < now
      ? new Date(seasonOneEnd.getTime() - 1)
      : now;
  return end.toISOString().slice(0, 10);
}

/** What the admin types to confirm crediting a correction. */
export function correctionConfirmPhrase(awards: number): string {
  return `CREDIT ${awards}`;
}

export function correctionPhraseMatches(typed: string, awards: number) {
  return typed.trim().toUpperCase() === correctionConfirmPhrase(awards);
}

// --- Backfill runs -------------------------------------------------------------

export const BACKFILL_AUDIENCE_LABEL: Record<HoldingBackfillAudience, string> =
  {
    savers: "Opted-in users with savings now",
    all_opted_in: "Every opted-in user with a wallet",
    named: "Named users",
  };

/** How far a working backfill has got, in percent. */
export function backfillProgress(run: HoldingBackfillRun): number {
  const [done, total] =
    run.status === "confirming"
      ? [run.itemsCredited + run.itemsAlreadyCovered, run.itemsOwed]
      : [run.usersProcessed, run.usersTotal];
  if (total <= 0) return run.status === "running" ? 0 : 100;
  return Math.min(100, Math.floor((done / total) * 100));
}

/** Re-read a run this long after its preview expires, so the server has. */
const EXPIRY_REFRESH_MARGIN_MS = 1_000;
/** The longest wait before re-reading runs that are waiting on an expiry. */
const MAX_EXPIRY_REFRESH_MS = 60 * 60 * 1_000;
/** How often to re-read a preview that has expired here but not yet there. */
const STALE_EXPIRY_RETRY_MS = 5_000;
/** How long after an expiry to keep re-reading a run still shown as confirmable. */
const STALE_EXPIRY_RETRY_WINDOW_MS = 2 * 60 * 1_000;

/**
 * How long until the backfills should be read again because a confirmable
 * preview reaches its expiry, or null when none will. Whether a run can still
 * be confirmed is the server's call, so this only says when to ask again.
 *
 * A preview that has expired here but was last read as confirmable may have
 * been read just before its expiry (or read again inside the margin), so it is
 * re-read every few seconds for a short while: long enough to cover a small
 * clock difference, and never forever. A run a confirm has started on stays
 * confirmable after its expiry on purpose (the confirm can be finished), so it
 * is not re-read for that.
 */
export function msUntilBackfillExpiry(
  runs: Pick<
    HoldingBackfillRun,
    "status" | "confirmable" | "expiresAt" | "confirmStartedAt"
  >[],
  now: Date = new Date(),
): number | null {
  const waits = runs
    .filter((run) => run.status === "ready" && run.confirmable && run.expiresAt)
    .map((run) => {
      const wait = Date.parse(run.expiresAt as string) - now.getTime();
      if (!Number.isFinite(wait)) return null;
      if (wait > 0) return wait + EXPIRY_REFRESH_MARGIN_MS;
      if (run.confirmStartedAt) return null;
      return -wait <= STALE_EXPIRY_RETRY_WINDOW_MS
        ? STALE_EXPIRY_RETRY_MS
        : null;
    })
    .filter((wait): wait is number => wait !== null);
  if (!waits.length) return null;
  return Math.min(Math.min(...waits), MAX_EXPIRY_REFRESH_MS);
}

/** What the admin types to confirm crediting a backfill. */
export function backfillConfirmPhrase(gaps: number): string {
  return `BACKFILL ${gaps}`;
}

export function backfillPhraseMatches(typed: string, gaps: number) {
  return typed.trim().toUpperCase() === backfillConfirmPhrase(gaps);
}
