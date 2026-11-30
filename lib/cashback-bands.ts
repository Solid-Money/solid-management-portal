import {
  MAX_CASHBACK_PERCENT,
  formatBandUsd,
  formatCashbackRate,
  fromPercentInput,
  toPercentInput,
} from "@/lib/cashback-percentage";
import { formatUtc, isoToUtcInput, utcInputToIso } from "@/lib/referral-v4";
import { TIER_BALANCE_TIER_LABELS, type BadgeVariant } from "@/lib/tier-balance";
import { formatDateTime, formatUsd } from "@/lib/utils";
import type {
  CashbackBandsAudience,
  CashbackBandsConfig,
  CashbackBandsConfigField,
  CashbackBandsPreviewRequest,
  CashbackBandsRewards,
  CashbackBandsTier,
  CashbackBandsUserReason,
} from "@/types";

/**
 * The cashback bands' form rules and labels (T-284), kept free of React so
 * they are tested once. Every limit, rate and date the bands run on is admin
 * config read from the API: nothing here is a business value, only how the
 * form reads and checks what the admin types.
 */

export const CASHBACK_BANDS_LIMIT_FIELDS = [
  "tier1LimitUsd",
  "tier2LimitUsd",
  "tier3LimitUsd",
] as const;

export const CASHBACK_BANDS_BOOLEAN_FIELDS = [
  "enabled",
  "countCategorySpend",
  "countCampaignSpend",
  "grandfatherPaidPrime",
] as const;

/** ISO instants on the API, edited as UTC `datetime-local` text; null = not set. */
export const CASHBACK_BANDS_DATE_FIELDS = [
  "startsAt",
  "grandfatherSubscribedBefore",
] as const;

export type CashbackBandsLimitField =
  (typeof CASHBACK_BANDS_LIMIT_FIELDS)[number];
export type CashbackBandsBooleanField =
  (typeof CASHBACK_BANDS_BOOLEAN_FIELDS)[number];
export type CashbackBandsDateField = (typeof CASHBACK_BANDS_DATE_FIELDS)[number];
/** The boxes that can hold a value the API would refuse. */
export type CashbackBandsTextField =
  | "baseRate"
  | CashbackBandsLimitField
  | CashbackBandsDateField;

/**
 * The form as the admin edits it: limits kept as typed, the base rate as a
 * percent ("1" for 0.01), dates as UTC `datetime-local` text ("" = not set).
 * Mapped over every config field, so a field added to the contract fails to
 * compile in {@link toCashbackBandsDraft} instead of leaving the form.
 */
export type CashbackBandsDraft = {
  [K in CashbackBandsConfigField]: CashbackBandsConfig[K] extends boolean
    ? boolean
    : K extends "audience"
      ? CashbackBandsAudience
      : string;
};

/** Each tier, its config key, and the field holding its band limit. */
export const CASHBACK_BANDS_TIERS: ReadonlyArray<{
  tier: CashbackBandsTier;
  key: "tier1" | "tier2" | "tier3";
  limitField: CashbackBandsLimitField;
}> = [
  { tier: "core", key: "tier1", limitField: "tier1LimitUsd" },
  { tier: "prime", key: "tier2", limitField: "tier2LimitUsd" },
  { tier: "ultra", key: "tier3", limitField: "tier3LimitUsd" },
];

export const CASHBACK_BANDS_TIER_LABELS: Record<CashbackBandsTier, string> =
  TIER_BALANCE_TIER_LABELS;

/** What each field is called in the form and in a preview's change list. */
export const CASHBACK_BANDS_FIELD_LABELS: Record<
  CashbackBandsConfigField,
  string
> = {
  enabled: "Bands on",
  audience: "Audience",
  startsAt: "Start (UTC)",
  baseRate: "Base rate",
  tier1LimitUsd: "Core band",
  tier2LimitUsd: "Prime band",
  tier3LimitUsd: "Ultra band",
  countCategorySpend: "Count category spend",
  countCampaignSpend: "Count campaign spend",
  grandfatherPaidPrime: "Keep paid Prime on caps",
  grandfatherSubscribedBefore: "Paid Prime subscribed before (UTC)",
};

export const CASHBACK_BANDS_AUDIENCE_LABELS: Record<
  CashbackBandsAudience,
  string
> = {
  team: "Internal team (members tagged “Cashback bands”)",
  everyone: "Everyone",
};

export function toCashbackBandsDraft(
  config: CashbackBandsConfig,
): CashbackBandsDraft {
  return {
    enabled: config.enabled,
    audience: config.audience,
    startsAt: isoToUtcInput(config.startsAt),
    baseRate: toPercentInput(config.baseRate),
    tier1LimitUsd: String(config.tier1LimitUsd),
    tier2LimitUsd: String(config.tier2LimitUsd),
    tier3LimitUsd: String(config.tier3LimitUsd),
    countCategorySpend: config.countCategorySpend,
    countCampaignSpend: config.countCampaignSpend,
    grandfatherPaidPrime: config.grandfatherPaidPrime,
    grandfatherSubscribedBefore: isoToUtcInput(
      config.grandfatherSubscribedBefore,
    ),
  };
}

/** A typed box as a number, or null when blank or not a number. */
function parsed(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  const number = Number(trimmed);
  return Number.isFinite(number) ? number : null;
}

const isLimit = (field: CashbackBandsConfigField) =>
  (CASHBACK_BANDS_LIMIT_FIELDS as readonly string[]).includes(field);
const isDate = (field: CashbackBandsConfigField) =>
  (CASHBACK_BANDS_DATE_FIELDS as readonly string[]).includes(field);

/**
 * A UTC `datetime-local` value as an ISO instant, or null when it is not one.
 * The shape is checked first: `Date` parses nearly any text into some date.
 */
function utcInputAsIso(value: string): string | null {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) return null;
  return utcInputToIso(trimmed);
}

/** The saved base rate at the precision the form edits it. */
const savedBaseRate = (saved: CashbackBandsConfig) =>
  fromPercentInput(toPercentInput(saved.baseRate));

/**
 * Why each box cannot be saved, by field; empty when the form is valid. Only
 * what makes a value unusable — blank, not a number, a negative limit, a rate
 * outside 0–100%, a date that does not parse. How the values sit against each
 * other is the server's to judge, in the preview's warnings.
 */
export function cashbackBandsFieldErrors(
  draft: CashbackBandsDraft,
): Partial<Record<CashbackBandsTextField, string>> {
  const errors: Partial<Record<CashbackBandsTextField, string>> = {};

  const rate = draft.baseRate.trim();
  if (rate === "") errors.baseRate = "Required.";
  else if (parsed(rate) === null) errors.baseRate = "Must be a number.";
  else if (fromPercentInput(rate) === undefined) {
    errors.baseRate = `Must be between 0% and ${MAX_CASHBACK_PERCENT}%.`;
  }

  for (const field of CASHBACK_BANDS_LIMIT_FIELDS) {
    const value = parsed(draft[field]);
    if (draft[field].trim() === "") errors[field] = "Required.";
    else if (value === null) errors[field] = "Must be a number.";
    else if (value < 0) errors[field] = "Must be $0 or more.";
  }

  for (const field of CASHBACK_BANDS_DATE_FIELDS) {
    const value = draft[field].trim();
    if (value !== "" && utcInputAsIso(value) === null) {
      errors[field] = "Not a valid date.";
    }
  }

  return errors;
}

/**
 * The fields the draft changes against the saved config, as the API takes
 * them: the rate as a fraction, a cleared date as null. Only meaningful for a
 * draft with no field errors.
 */
export function cashbackBandsChanges(
  draft: CashbackBandsDraft,
  saved: CashbackBandsConfig,
): Partial<CashbackBandsConfig> {
  const changes: Partial<CashbackBandsConfig> = {};
  for (const field of CASHBACK_BANDS_BOOLEAN_FIELDS) {
    if (draft[field] !== saved[field]) changes[field] = draft[field];
  }
  if (draft.audience !== saved.audience) changes.audience = draft.audience;

  const rate = fromPercentInput(draft.baseRate);
  if (rate !== undefined && rate !== savedBaseRate(saved)) {
    changes.baseRate = rate;
  }

  for (const field of CASHBACK_BANDS_LIMIT_FIELDS) {
    const value = parsed(draft[field]);
    if (value !== null && value !== saved[field]) changes[field] = value;
  }

  // Compared as the minute the box shows, so a saved instant with seconds is
  // not a change until the admin edits it.
  for (const field of CASHBACK_BANDS_DATE_FIELDS) {
    const value = draft[field].trim();
    if (value === isoToUtcInput(saved[field])) continue;
    if (value === "") changes[field] = null;
    else {
      const iso = utcInputAsIso(value);
      if (iso !== null) changes[field] = iso;
    }
  }
  return changes;
}

/**
 * Whether a box holds exactly the saved value's text, so its override can go.
 * A half-typed "1000." stays an override while the admin types instead of
 * snapping back to "1000".
 */
function holdsSavedText<K extends CashbackBandsConfigField>(
  field: K,
  value: CashbackBandsDraft[K],
  saved: CashbackBandsConfig,
): boolean {
  const current = toCashbackBandsDraft(saved)[field];
  return typeof value === "string" && typeof current === "string"
    ? value.trim() === current
    : value === current;
}

/** Whether a box means the saved value: numbers and rates compared as numbers. */
function meansSavedValue(
  field: CashbackBandsConfigField,
  value: CashbackBandsDraft[CashbackBandsConfigField],
  saved: CashbackBandsConfig,
): boolean {
  if (typeof value !== "string" || field === "audience") {
    return value === saved[field];
  }
  if (field === "baseRate") {
    const rate = fromPercentInput(value);
    return rate !== undefined && rate === savedBaseRate(saved);
  }
  if (isLimit(field)) return parsed(value) === saved[field];
  if (isDate(field)) {
    return value.trim() === isoToUtcInput(saved[field] as string | null);
  }
  return false;
}

/**
 * The admin's overrides after setting one box. An override equal to the saved
 * value is dropped rather than kept: a box typed back to what is saved must
 * not become a rollback once another admin saves something else there.
 */
export function withCashbackBandsEdit<K extends CashbackBandsConfigField>(
  edits: Partial<CashbackBandsDraft>,
  field: K,
  value: CashbackBandsDraft[K],
  saved: CashbackBandsConfig,
): Partial<CashbackBandsDraft> {
  const next = { ...edits };
  if (holdsSavedText(field, value, saved)) delete next[field];
  else next[field] = value;
  return next;
}

/**
 * The overrides still pending after a save: those the saved config now holds
 * are dropped, and edits made while the preview was open — not part of the
 * save — are kept.
 */
export function pendingCashbackBandsEdits(
  edits: Partial<CashbackBandsDraft>,
  saved: CashbackBandsConfig,
): Partial<CashbackBandsDraft> {
  const next: Partial<CashbackBandsDraft> = {};
  for (const [field, value] of Object.entries(edits) as Array<
    [CashbackBandsConfigField, CashbackBandsDraft[CashbackBandsConfigField]]
  >) {
    if (!meansSavedValue(field, value, saved)) {
      Object.assign(next, { [field]: value });
    }
  }
  return next;
}

/**
 * The overrides once a box is left: an override that means the saved value
 * ("1000.00" over 1000, "1.0" over 0.01) is dropped, so it cannot turn into a
 * rollback when a refresh brings another admin's save. Returns `edits` itself
 * when nothing changes.
 */
export function settleCashbackBandsEdit(
  edits: Partial<CashbackBandsDraft>,
  field: CashbackBandsConfigField,
  saved: CashbackBandsConfig,
): Partial<CashbackBandsDraft> {
  if (!(field in edits)) return edits;
  const value = edits[field] as CashbackBandsDraft[CashbackBandsConfigField];
  if (!meansSavedValue(field, value, saved)) return edits;
  const next = { ...edits };
  delete next[field];
  return next;
}

/** Whether a config puts every cardholder on the bands. */
function openToEveryone(
  config: Pick<CashbackBandsConfig, "enabled" | "audience">,
) {
  return config.enabled && config.audience === "everyone";
}

/**
 * Whether going from `current` to `proposed` releases the bands to every
 * cardholder: the audience widening while they are on, or bands already set to
 * everyone being switched on.
 */
export function releasesCashbackBandsToEveryone(
  current: Pick<CashbackBandsConfig, "enabled" | "audience">,
  proposed: Pick<CashbackBandsConfig, "enabled" | "audience">,
): boolean {
  return !openToEveryone(current) && openToEveryone(proposed);
}

/** A config value as the preview's change list shows it. */
export function formatCashbackBandsValue(
  field: CashbackBandsConfigField,
  value: unknown,
): string {
  if (isDate(field)) {
    return typeof value === "string" && value ? formatUtc(value) : "Not set";
  }
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (field === "audience") {
    return (
      CASHBACK_BANDS_AUDIENCE_LABELS[value as CashbackBandsAudience] ??
      String(value)
    );
  }
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(number)) return String(value);
  if (field === "baseRate") return formatCashbackRate(number);
  if (isLimit(field)) return formatBandUsd(number);
  return String(value);
}

/** Whether `value` is a 'YYYY-MM' month, as the preview takes one. */
export function isBandsMonth(value: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

/** The current 'YYYY-MM' in UTC: the latest month a preview can simulate. */
export function utcMonth(now: Date = new Date()): string {
  return now.toISOString().slice(0, 7);
}

/** "October 2026" for '2026-10'; the text itself when it is not a month. */
export function formatBandsMonth(month: string): string {
  if (!isBandsMonth(month)) return month;
  return formatDateTime(`${month}-01T00:00:00.000Z`, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * A preview's body: the changes, and the month to simulate when one is picked
 * (left out otherwise, so the server uses its default).
 */
export function cashbackBandsPreviewBody(
  changes: Partial<CashbackBandsConfig>,
  month: string,
): CashbackBandsPreviewRequest {
  const picked = month.trim();
  return isBandsMonth(picked) ? { ...changes, month: picked } : { ...changes };
}

/**
 * Bands against caps for a simulated month, in words: "$1,234.50 more than
 * the caps", "$80.00 less than the caps", or "The same as the caps".
 * Positive is more cashback paid on the bands.
 */
export function describeBandsDifference(differenceUsd: number): {
  text: string;
  tone: "more" | "less" | "same";
} {
  const rounded = Number.isFinite(differenceUsd)
    ? Math.round(differenceUsd * 100) / 100
    : 0;
  if (rounded > 0) {
    return { text: `${formatUsd(rounded)} more than the caps`, tone: "more" };
  }
  if (rounded < 0) {
    return { text: `${formatUsd(-rounded)} less than the caps`, tone: "less" };
  }
  return { text: "The same as the caps", tone: "same" };
}

/** "+$12.50", "−$3.00" or "$0.00": a difference in a table column. */
export function formatSignedUsd(value: number): string {
  const rounded = Number.isFinite(value) ? Math.round(value * 100) / 100 : 0;
  if (rounded > 0) return `+${formatUsd(rounded)}`;
  if (rounded < 0) return `−${formatUsd(-rounded)}`;
  return formatUsd(0);
}

/**
 * Who the monthly caps still apply to under the saved bands config, for the
 * note beside the cap fields. Read from the config, so it names the start and
 * cutoff the bands actually run on.
 */
export function describeCapsUnderBands(
  config: Pick<
    CashbackBandsConfig,
    | "enabled"
    | "audience"
    | "startsAt"
    | "grandfatherPaidPrime"
    | "grandfatherSubscribedBefore"
  >,
): string {
  if (!config.enabled) {
    return "Cashback bands are off: these monthly caps apply to every cardholder.";
  }
  if (config.audience === "team") {
    return "Cashback bands are on for tagged internal team members only: every other cardholder is still held to these monthly caps.";
  }
  const kept: string[] = [];
  const cutoff = config.grandfatherSubscribedBefore ?? config.startsAt;
  if (config.grandfatherPaidPrime && cutoff) {
    kept.push(
      `paid Prime members who subscribed before ${formatUtc(cutoff)}, until their renewal`,
    );
  }
  if (config.startsAt) {
    kept.push(`purchases made before ${formatUtc(config.startsAt)}`);
  }
  return `Cashback bands are on for everyone: these monthly caps now apply only to cardholders not on the bands${
    kept.length > 0 ? ` — ${kept.join(", and ")}` : ""
  }.`;
}

/** 0–100: how much of the band's full-rate spend is used. An empty band is full. */
export function bandProgressPct(spentUsd: number, limitUsd: number): number {
  if (!Number.isFinite(limitUsd) || limitUsd <= 0) return 100;
  const share = (spentUsd / limitUsd) * 100;
  if (!Number.isFinite(share)) return 0;
  return Math.min(100, Math.max(0, share));
}

/** 3 → "3%": a rate in PERCENTAGE POINTS, as the app's rewards payload sends it. */
export function formatRatePoints(points: number): string {
  if (!Number.isFinite(points)) return "—";
  return `${Number(points.toFixed(4))}%`;
}

/**
 * The rewards payload's band (percentage points) in one line, in place of the
 * cap: "$450 of $1,000 at 3% · $550 left, then 1%", or "Past the $1,000 at
 * 3% · 1% now".
 */
export function describeRewardsBand(bands: CashbackBandsRewards): string {
  const full = formatRatePoints(bands.fullRate);
  const base = formatRatePoints(bands.baseRate);
  const limit = formatBandUsd(bands.limitUsd);
  if (bands.state === "after") {
    return `Past the ${limit} at ${full} · ${formatRatePoints(bands.currentRate)} now`;
  }
  return `${formatBandUsd(bands.spentUsd)} of ${limit} at ${full} · ${formatBandUsd(
    bands.remainingFullRateUsd,
  )} left, then ${base}`;
}

/** Why a user is, or is not, on the bands, as the user card says it. */
export const CASHBACK_BANDS_USER_REASON: Record<
  CashbackBandsUserReason,
  { label: string; variant: BadgeVariant }
> = {
  team: { label: "Tagged “Cashback bands” on the internal team", variant: "success" },
  everyone: { label: "Released to everyone", variant: "success" },
  "not-tagged": {
    label: "Not tagged — the bands are staged to tagged team members",
    variant: "muted",
  },
  disabled: { label: "The bands are switched off", variant: "warning" },
  "not-started": { label: "The bands have not started yet", variant: "info" },
  grandfathered: {
    label: "Paid Prime kept on the capped terms until renewal",
    variant: "info",
  },
  "custom-rate": {
    label: "A cashback rate is pinned to them, which the bands leave alone",
    variant: "warning",
  },
};
