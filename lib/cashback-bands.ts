import {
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
 * form reads and checks what the admin types (against the ranges the backend
 * accepts).
 */

export const CASHBACK_BANDS_LIMIT_FIELDS = [
  "tier1LimitUsd",
  "tier2LimitUsd",
  "tier3LimitUsd",
] as const;

/** Fractions on the API (0.03 = 3%), edited as percents ("3"). */
export const CASHBACK_BANDS_RATE_FIELDS = [
  "tier1Rate",
  "tier2Rate",
  "tier3Rate",
  "baseRate",
] as const;

export const CASHBACK_BANDS_BOOLEAN_FIELDS = [
  "enabled",
  "countCategorySpend",
  "countCampaignSpend",
  "grandfatherPaidPrime",
  "grandfatherPaidUltra",
] as const;

/** ISO instants on the API, edited as UTC `datetime-local` text; null = not set. */
export const CASHBACK_BANDS_DATE_FIELDS = [
  "startsAt",
  "grandfatherSubscribedBefore",
] as const;

export type CashbackBandsLimitField =
  (typeof CASHBACK_BANDS_LIMIT_FIELDS)[number];
export type CashbackBandsRateField = (typeof CASHBACK_BANDS_RATE_FIELDS)[number];
export type CashbackBandsBooleanField =
  (typeof CASHBACK_BANDS_BOOLEAN_FIELDS)[number];
export type CashbackBandsDateField = (typeof CASHBACK_BANDS_DATE_FIELDS)[number];
/** The boxes that can hold a value the API would refuse. */
export type CashbackBandsTextField =
  | CashbackBandsRateField
  | CashbackBandsLimitField
  | CashbackBandsDateField;

/**
 * The form as the admin edits it: limits kept as typed, rates as percents
 * ("1" for 0.01), dates as UTC `datetime-local` text ("" = not set). Mapped
 * over every config field, so a field added to the contract fails to compile
 * in {@link toCashbackBandsDraft} instead of leaving the form.
 */
export type CashbackBandsDraft = {
  [K in CashbackBandsConfigField]: CashbackBandsConfig[K] extends boolean
    ? boolean
    : K extends "audience"
      ? CashbackBandsAudience
      : string;
};

/**
 * One box the admin changed: what it holds, and the saved value it was first
 * typed against. A formatting-only edit ("1000.00" over 1000) is measured
 * against that baseline, not against a newer saved value a refresh brought in
 * meanwhile — otherwise it would read as a change that reverts another
 * admin's save.
 */
export type CashbackBandsEdit<
  K extends CashbackBandsConfigField = CashbackBandsConfigField,
> = {
  value: CashbackBandsDraft[K];
  baseline: CashbackBandsConfig[K];
};

/** The admin's edits, by field: only the boxes they touched. */
export type CashbackBandsEdits = {
  [K in CashbackBandsConfigField]?: CashbackBandsEdit<K>;
};

/** Each tier, its config key, and the fields holding its band rate and limit. */
export const CASHBACK_BANDS_TIERS: ReadonlyArray<{
  tier: CashbackBandsTier;
  key: "tier1" | "tier2" | "tier3";
  rateField: Exclude<CashbackBandsRateField, "baseRate">;
  limitField: CashbackBandsLimitField;
}> = [
  { tier: "core", key: "tier1", rateField: "tier1Rate", limitField: "tier1LimitUsd" },
  { tier: "prime", key: "tier2", rateField: "tier2Rate", limitField: "tier2LimitUsd" },
  { tier: "ultra", key: "tier3", rateField: "tier3Rate", limitField: "tier3LimitUsd" },
];

export const CASHBACK_BANDS_TIER_LABELS: Record<CashbackBandsTier, string> =
  TIER_BALANCE_TIER_LABELS;

/**
 * The ranges the backend accepts, mirrored so the admin hears about a bad
 * value before a 400: rates in PERCENT as the boxes take them, limits in USD.
 * The backend's validation is the authority.
 */
export const CASHBACK_BANDS_BOUNDS: Record<
  CashbackBandsRateField | CashbackBandsLimitField,
  { min: number; max: number }
> = {
  tier1Rate: { min: 0, max: 50 },
  tier2Rate: { min: 0, max: 50 },
  tier3Rate: { min: 0, max: 50 },
  baseRate: { min: 0, max: 20 },
  tier1LimitUsd: { min: 0, max: 10_000_000 },
  tier2LimitUsd: { min: 0, max: 10_000_000 },
  tier3LimitUsd: { min: 0, max: 10_000_000 },
};

/** What each field is called in the form and in a preview's change list. */
export const CASHBACK_BANDS_FIELD_LABELS: Record<
  CashbackBandsConfigField,
  string
> = {
  enabled: "Bands on",
  audience: "Audience",
  startsAt: "Start (UTC)",
  tier1Rate: "Core band rate",
  tier2Rate: "Prime band rate",
  tier3Rate: "Ultra band rate",
  baseRate: "Base rate",
  tier1LimitUsd: "Core band",
  tier2LimitUsd: "Prime band",
  tier3LimitUsd: "Ultra band",
  countCategorySpend: "Count category spend",
  countCampaignSpend: "Count campaign spend",
  grandfatherPaidPrime: "Keep Prime on caps",
  grandfatherPaidUltra: "Keep Ultra on caps",
  grandfatherSubscribedBefore: "Tier held since before (UTC)",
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
    tier1Rate: toPercentInput(config.tier1Rate),
    tier2Rate: toPercentInput(config.tier2Rate),
    tier3Rate: toPercentInput(config.tier3Rate),
    baseRate: toPercentInput(config.baseRate),
    tier1LimitUsd: String(config.tier1LimitUsd),
    tier2LimitUsd: String(config.tier2LimitUsd),
    tier3LimitUsd: String(config.tier3LimitUsd),
    countCategorySpend: config.countCategorySpend,
    countCampaignSpend: config.countCampaignSpend,
    grandfatherPaidPrime: config.grandfatherPaidPrime,
    // Servers that predate the switch grandfather Prime alone.
    grandfatherPaidUltra: config.grandfatherPaidUltra ?? false,
    grandfatherSubscribedBefore: isoToUtcInput(
      config.grandfatherSubscribedBefore,
    ),
  };
}

/** The form: the saved config with the admin's edits laid over it. */
export function applyCashbackBandsEdits(
  saved: CashbackBandsConfig,
  edits: CashbackBandsEdits,
): CashbackBandsDraft {
  const draft = toCashbackBandsDraft(saved);
  for (const [field, edit] of Object.entries(edits) as Array<
    [CashbackBandsConfigField, CashbackBandsEdit | undefined]
  >) {
    if (edit) Object.assign(draft, { [field]: edit.value });
  }
  return draft;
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
const isRate = (field: CashbackBandsConfigField) =>
  (CASHBACK_BANDS_RATE_FIELDS as readonly string[]).includes(field);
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

/** A saved rate at the precision the form edits it. */
const formRate = (rate: number) => fromPercentInput(toPercentInput(rate));

/**
 * Why each box cannot be saved, by field; empty when the form is valid. Only
 * what makes a value unusable — blank, not a number, outside the range the
 * backend accepts, a date that does not parse. How the values sit against
 * each other is the server's to judge, in the preview's warnings.
 */
export function cashbackBandsFieldErrors(
  draft: CashbackBandsDraft,
): Partial<Record<CashbackBandsTextField, string>> {
  const errors: Partial<Record<CashbackBandsTextField, string>> = {};

  for (const field of CASHBACK_BANDS_RATE_FIELDS) {
    const text = draft[field].trim();
    const percent = parsed(text);
    const { min, max } = CASHBACK_BANDS_BOUNDS[field];
    if (text === "") errors[field] = "Required.";
    else if (percent === null) errors[field] = "Must be a number.";
    else if (percent < min || percent > max) {
      errors[field] = `Must be between ${min}% and ${max}%.`;
    }
  }

  for (const field of CASHBACK_BANDS_LIMIT_FIELDS) {
    const value = parsed(draft[field]);
    const { min, max } = CASHBACK_BANDS_BOUNDS[field];
    if (draft[field].trim() === "") errors[field] = "Required.";
    else if (value === null) errors[field] = "Must be a number.";
    else if (value < min || value > max) {
      errors[field] = `Must be between ${formatBandUsd(min)} and ${formatBandUsd(max)}.`;
    }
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
 * them: rates as fractions, a cleared date as null. Only meaningful for a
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

  for (const field of CASHBACK_BANDS_RATE_FIELDS) {
    const rate = fromPercentInput(draft[field]);
    if (rate !== undefined && rate !== formRate(saved[field])) {
      changes[field] = rate;
    }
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

/**
 * Whether a box means a config value: numbers and rates compared as numbers
 * ("1000.00" means 1000, "1.0" means 0.01), dates as the minute shown.
 */
function meansValue(
  field: CashbackBandsConfigField,
  value: CashbackBandsDraft[CashbackBandsConfigField],
  configValue: CashbackBandsConfig[CashbackBandsConfigField],
): boolean {
  if (typeof value !== "string" || field === "audience") {
    return value === configValue;
  }
  if (isRate(field)) {
    const rate = fromPercentInput(value);
    return (
      rate !== undefined &&
      typeof configValue === "number" &&
      rate === formRate(configValue)
    );
  }
  if (isLimit(field)) return parsed(value) === configValue;
  if (isDate(field)) {
    return value.trim() === isoToUtcInput(configValue as string | null);
  }
  return false;
}

/** Every edit as a [field, edit] pair. */
const editEntries = (edits: CashbackBandsEdits) =>
  Object.entries(edits).filter(([, edit]) => edit !== undefined) as Array<
    [CashbackBandsConfigField, CashbackBandsEdit]
  >;

/** The edits with `keep` applied; `edits` itself when every edit stays. */
function keepEdits(
  edits: CashbackBandsEdits,
  keep: (field: CashbackBandsConfigField, edit: CashbackBandsEdit) => boolean,
): CashbackBandsEdits {
  const entries = editEntries(edits);
  const kept = entries.filter(([field, edit]) => keep(field, edit));
  return kept.length === entries.length
    ? edits
    : (Object.fromEntries(kept) as CashbackBandsEdits);
}

/**
 * The admin's edits after setting one box. An edit equal to the saved text is
 * dropped rather than kept: a box typed back to what is saved must not become
 * a rollback once another admin saves something else there. The baseline is
 * the saved value shown when this input was typed — after a refresh, the
 * refreshed one — so typing a box back to an older value is a real change,
 * kept; only an edit left untouched across a refresh keeps the baseline it
 * was typed against (see {@link rebaseCashbackBandsEdits}).
 */
export function withCashbackBandsEdit<K extends CashbackBandsConfigField>(
  edits: CashbackBandsEdits,
  field: K,
  value: CashbackBandsDraft[K],
  saved: CashbackBandsConfig,
): CashbackBandsEdits {
  const next: CashbackBandsEdits = { ...edits };
  if (holdsSavedText(field, value, saved)) {
    delete next[field];
    return next;
  }
  const edit: CashbackBandsEdit<K> = { value, baseline: saved[field] };
  Object.assign(next, { [field]: edit });
  return next;
}

/**
 * The edits once a box is left: an edit that only reformats the value it was
 * typed against ("1000.00" over 1000, "1.0" over 0.01), or that means the
 * saved value now, is dropped — so it cannot turn into a rollback when a
 * refresh brings another admin's save. A real change stays. Returns `edits`
 * itself when nothing changes.
 */
export function settleCashbackBandsEdit(
  edits: CashbackBandsEdits,
  field: CashbackBandsConfigField,
  saved: CashbackBandsConfig,
): CashbackBandsEdits {
  return keepEdits(
    edits,
    (name, edit) =>
      name !== field ||
      !(
        meansValue(name, edit.value, saved[name]) ||
        meansValue(name, edit.value, edit.baseline)
      ),
  );
}

/**
 * The edits once newer saved settings arrive (a refresh, another admin's
 * save): an edit that only reformats the value it was typed against is
 * dropped where the saved value has since moved, so the newer value shows
 * instead of being reverted. Real changes, and edits whose field did not
 * move, stay as typed. Returns `edits` itself when nothing changes.
 */
export function rebaseCashbackBandsEdits(
  edits: CashbackBandsEdits,
  saved: CashbackBandsConfig,
): CashbackBandsEdits {
  return keepEdits(
    edits,
    (field, edit) =>
      edit.baseline === saved[field] ||
      !meansValue(field, edit.value, edit.baseline),
  );
}

/**
 * The edits still pending after a save: those the saved config now holds are
 * dropped, and edits made while the preview was open — not part of the save —
 * are kept.
 */
export function pendingCashbackBandsEdits(
  edits: CashbackBandsEdits,
  saved: CashbackBandsConfig,
): CashbackBandsEdits {
  return keepEdits(
    edits,
    (field, edit) => !meansValue(field, edit.value, saved[field]),
  );
}

/** Whether a config puts every cardholder on the bands. */
function openToEveryone(
  config: Pick<CashbackBandsConfig, "enabled" | "audience">,
) {
  return config.enabled && config.audience === "everyone";
}

/** An ISO instant as epoch milliseconds, or null when unset or unreadable. */
function instant(value: string | null | undefined): number | null {
  if (!value) return null;
  const at = new Date(value).getTime();
  return Number.isNaN(at) ? null : at;
}

/**
 * Who counts as holding their tier before the change: the cutoff, else the
 * start — and nobody when neither paid tier is grandfathered.
 */
function grandfatherCutoff(
  config: Pick<
    CashbackBandsConfig,
    | "grandfatherPaidPrime"
    | "grandfatherPaidUltra"
    | "grandfatherSubscribedBefore"
    | "startsAt"
  >,
): number | null {
  if (!config.grandfatherPaidPrime && !config.grandfatherPaidUltra) return null;
  return instant(config.grandfatherSubscribedBefore ?? config.startsAt);
}

/** The config fields that decide who is on the bands, and from when. */
export type CashbackBandsReach = Pick<
  CashbackBandsConfig,
  | "enabled"
  | "audience"
  | "startsAt"
  | "grandfatherPaidPrime"
  | "grandfatherPaidUltra"
  | "grandfatherSubscribedBefore"
>;

/**
 * How a save releases the bands to the general audience, if it does — puts
 * purchases on the bands that were held to the caps before the save:
 *
 * - `audience`: the audience widens to everyone while the bands are on, or
 *   bands already set to everyone are switched on;
 * - `start`: on bands open to everyone, the start is cleared, or moved earlier
 *   to the save instant or before it (a start moved earlier but still in the
 *   future only reschedules a release that was already coming);
 * - `grandfather`: members kept on the caps lose that — grandfathering
 *   switched off for Prime or Ultra, or its cutoff moved earlier, to the save
 *   instant or before (a hold that began exactly at the new cutoff is no
 *   longer before it).
 *
 * `at` is the instant of the save.
 */
export function cashbackBandsRelease(
  current: CashbackBandsReach,
  proposed: CashbackBandsReach,
  at: Date,
): "audience" | "start" | "grandfather" | null {
  if (!openToEveryone(proposed)) return null;
  if (!openToEveryone(current)) return "audience";

  const now = at.getTime();
  const startBefore = instant(current.startsAt);
  const startAfter = instant(proposed.startsAt);
  if (
    startBefore !== null &&
    (startAfter === null || (startAfter < startBefore && startAfter <= now))
  ) {
    return "start";
  }

  const cutoffBefore = grandfatherCutoff(current);
  const cutoffAfter = grandfatherCutoff(proposed);
  if (
    cutoffBefore !== null &&
    (cutoffAfter === null || (cutoffAfter < cutoffBefore && cutoffAfter <= now))
  ) {
    return "grandfather";
  }
  // One tier's grandfathering switched off while the other's stays on.
  if (
    cutoffBefore !== null &&
    ((current.grandfatherPaidPrime && !proposed.grandfatherPaidPrime) ||
      (current.grandfatherPaidUltra && !proposed.grandfatherPaidUltra))
  ) {
    return "grandfather";
  }
  return null;
}

/**
 * Whether a save at `at` releases the bands to the general audience (see
 * {@link cashbackBandsRelease}): the save then needs the admin's explicit
 * acknowledgement.
 */
export function releasesCashbackBandsToEveryone(
  current: CashbackBandsReach,
  proposed: CashbackBandsReach,
  at: Date,
): boolean {
  return cashbackBandsRelease(current, proposed, at) !== null;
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
  if (isRate(field)) return formatCashbackRate(number);
  if (isLimit(field)) return formatBandUsd(number);
  return String(value);
}

/**
 * Whether `value` is a 'YYYY-MM' month as the preview takes one: years 2000
 * to 2999, as the backend accepts them.
 */
export function isBandsMonth(value: string): boolean {
  return /^2\d{3}-(0[1-9]|1[0-2])$/.test(value);
}

/** The current 'YYYY-MM' in UTC: the latest month a preview can simulate. */
export function utcMonth(now: Date = new Date()): string {
  return now.toISOString().slice(0, 7);
}

/**
 * Why the month picked for a preview cannot be sent, or null when it can.
 * Blank is fine (the server's default, the last full month); a future month
 * has no purchases to price, so this month (UTC) is the latest.
 */
export function bandsPreviewMonthError(
  month: string,
  now: Date = new Date(),
): string | null {
  const picked = month.trim();
  if (picked === "") return null;
  if (!isBandsMonth(picked)) return "Use a month from 2000 on, as YYYY-MM.";
  // Same-shape 'YYYY-MM' strings sort as the months they name.
  if (picked > utcMonth(now)) {
    return `Pick ${formatBandsMonth(utcMonth(now))} or an earlier month: a future month has no purchases.`;
  }
  return null;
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
 * cutoff the bands actually run on; `now` decides whether the start is still
 * ahead.
 */
export function describeCapsUnderBands(
  config: CashbackBandsReach,
  now: Date = new Date(),
): string {
  if (!config.enabled) {
    return "Cashback bands are off: these monthly caps apply to every cardholder.";
  }
  if (config.audience === "team") {
    const start = instant(config.startsAt);
    return start !== null && start > now.getTime()
      ? `Cashback bands are on for tagged internal team members only: every other cardholder is still held to these monthly caps, and so are tagged members' purchases made before ${formatUtc(config.startsAt)}.`
      : "Cashback bands are on for tagged internal team members only: every other cardholder is still held to these monthly caps.";
  }
  const kept: string[] = [];
  const cutoff = config.grandfatherSubscribedBefore ?? config.startsAt;
  const tiers = grandfatheredTiers(config);
  if (tiers && cutoff) {
    kept.push(
      `${tiers} members who have held their tier since before ${formatUtc(cutoff)}, until that membership renews, FUSE lock ends or Earn hold lapses`,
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

/** "Prime", "Ultra", "Prime and Ultra", or null when neither is grandfathered. */
export function grandfatheredTiers(
  config: Pick<CashbackBandsConfig, "grandfatherPaidPrime" | "grandfatherPaidUltra">,
): string | null {
  const tiers = [
    config.grandfatherPaidPrime && "Prime",
    config.grandfatherPaidUltra && "Ultra",
  ].filter(Boolean);
  return tiers.length > 0 ? tiers.join(" and ") : null;
}

/** How each route keeps a grandfathered member on the caps, for the user card. */
export const CASHBACK_BANDS_GRANDFATHER_ROUTE: Record<
  "subscription" | "lock" | "balance",
  string
> = {
  subscription: "by their USDC membership",
  lock: "by their FUSE lock",
  balance: "by holding in Earn",
};

/**
 * When a grandfathered member's capped terms end, as the user card says it:
 * "until 1 Oct 2027" — or, held in Earn, "for as long as they hold".
 */
export function describeGrandfathering(view: {
  grandfatheredUntil: string | null;
  grandfatheredRoute?: "subscription" | "lock" | "balance" | null;
}): string | null {
  const route = view.grandfatheredRoute
    ? CASHBACK_BANDS_GRANDFATHER_ROUTE[view.grandfatheredRoute]
    : null;
  const when = view.grandfatheredUntil
    ? `until ${formatUtc(view.grandfatheredUntil)}`
    : view.grandfatheredRoute === "balance"
      ? "for as long as they hold"
      : null;
  const parts = [route, when].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : null;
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
    label: "Kept on the capped terms: held their tier since before the bands",
    variant: "info",
  },
  "custom-rate": {
    label: "A cashback rate is pinned to them, which the bands leave alone",
    variant: "warning",
  },
};
