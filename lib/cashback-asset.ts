import {
  formatCashbackRate,
  fromPercentInput,
  toPercentInput,
} from "@/lib/cashback-percentage";
import type {
  CashbackAssetAccessReason,
  CashbackAssetAudience,
  CashbackAssetConfig,
  CashbackAssetConfigPatch,
  CashbackAssetCopy,
  CashbackAssetCopyField,
  CashbackAssetEntry,
  CashbackAssetKey,
} from "@/types";

/**
 * The cashback asset section's form rules and labels (T-505), kept free of
 * React so they are tested once. Every value the picker runs on is admin
 * config read from the API: nothing here is a business value, only how the
 * form reads and checks what the admin types (against the ranges the backend
 * accepts, which stays the authority).
 */

export const CASHBACK_ASSET_KEYS: readonly CashbackAssetKey[] = [
  "FUSE",
  "USD",
  "EUR",
  "BTC",
  "ANT",
  "SPCX",
  "AAPL",
  "NVDA",
];

/** What each key is, for an admin reading a change ("ANT" alone says little). */
export const CASHBACK_ASSET_KEY_NAMES: Record<CashbackAssetKey, string> = {
  FUSE: "FUSE",
  USD: "US dollar",
  EUR: "Euro",
  BTC: "Bitcoin",
  ANT: "Anthropic stock",
  SPCX: "SpaceX stock",
  AAPL: "Apple stock",
  NVDA: "NVIDIA stock",
};

export const CASHBACK_ASSET_AUDIENCE_LABELS: Record<
  CashbackAssetAudience,
  string
> = {
  team: "Tagged team members",
  everyone: "Everyone",
};

export const CASHBACK_ASSET_ACCESS_LABELS: Record<
  CashbackAssetAccessReason,
  string
> = {
  team: "Has the picker (tagged team member)",
  everyone: "Has the picker (released to everyone)",
  "not-tagged": "No picker: not tagged on Internal team",
  disabled: "No picker: switched off",
};

/** The ranges the backend accepts, mirrored so a bad value shows before a 400. */
export const CASHBACK_ASSET_BOUNDS = {
  /** Percent, as the box takes it. */
  fuseSharePercent: [0, 50] as const,
  maxChangesPerMonth: [0, 31] as const,
  labelMax: 24,
  descriptionMax: 80,
  payoutTokenMax: 16,
  copyMax: 200,
  countriesMax: 250,
};

/** Each line of copy: where the app shows it, and the placeholders it may use. */
export const CASHBACK_ASSET_COPY_FIELDS: ReadonlyArray<{
  field: CashbackAssetCopyField;
  label: string;
  help: string;
  /** Placeholders the line is expected to carry. */
  expects: ReadonlyArray<"{asset}" | "{date}">;
  multiline?: boolean;
}> = [
  {
    field: "entryTitle",
    label: "Rewards tab row: title",
    help: "The row on the Rewards tab that opens the picker.",
    expects: [],
  },
  {
    field: "entrySubtitle",
    label: "Rewards tab row: subtitle",
    help: "Under the row's title. {asset} is the user's current asset.",
    expects: ["{asset}"],
  },
  {
    field: "pickerTitle",
    label: "Picker: title",
    help: "Under the cards. {asset} is the user's current asset, whichever card they swipe to.",
    expects: ["{asset}"],
  },
  {
    field: "pickerSubtitle",
    label: "Picker: subtitle",
    help: "Under the title: how often a user may change.",
    expects: [],
    multiline: true,
  },
  {
    field: "confirmLabel",
    label: "Picker: confirm button",
    help: "The button when the card in view can be picked.",
    expects: [],
  },
  {
    field: "selectedLabel",
    label: "Picker: current asset button",
    help: "The button, dimmed, when the card in view is the user's asset.",
    expects: [],
  },
  {
    field: "limitReachedLabel",
    label: "Picker: limit reached",
    help: "The button, dimmed, once the month's changes are used. {date} is when they reset.",
    expects: ["{date}"],
  },
  {
    field: "successTitle",
    label: "Done screen: title",
    help: "After a change. {asset} is the new asset.",
    expects: ["{asset}"],
  },
  {
    field: "successSubtitle",
    label: "Done screen: subtitle",
    help: "Under the title. {asset} is the new asset.",
    expects: ["{asset}"],
    multiline: true,
  },
  {
    field: "successButton",
    label: "Done screen: button",
    help: "Back to the Rewards tab.",
    expects: [],
  },
];

export const CASHBACK_ASSET_SCALAR_LABELS: Record<string, string> = {
  enabled: "Picker on",
  audience: "Audience",
  defaultAsset: "Default asset",
  fuseShare: "Referral pool FUSE share",
  maxChangesPerMonth: "Changes per month",
  teamUnlimitedChanges: "Team changes without limit",
};

const ENTRY_FIELD_LABELS: Record<string, string> = {
  enabled: "Offered",
  label: "Name",
  description: "Description",
  payoutToken: "Payout token",
  color: "Colour",
  blockedCountries: "Blocked countries",
};

const COLOR = /^#[0-9A-Fa-f]{6}$/;
const COUNTRY = /^[A-Z]{2}$/;

/** An asset as the form edits it: countries as typed ("US, CA"). */
export type CashbackAssetEntryDraft = Omit<
  CashbackAssetEntry,
  "blockedCountries"
> & { blockedCountries: string };

/**
 * The form as the admin edits it: the FUSE share as a percent ("10" for 0.1),
 * the monthly limit as typed, countries as text.
 */
export interface CashbackAssetDraft {
  enabled: boolean;
  audience: CashbackAssetAudience;
  defaultAsset: CashbackAssetKey;
  fuseShare: string;
  maxChangesPerMonth: string;
  teamUnlimitedChanges: boolean;
  assets: CashbackAssetEntryDraft[];
  copy: CashbackAssetCopy;
}

export function toCashbackAssetDraft(
  config: CashbackAssetConfig,
): CashbackAssetDraft {
  return {
    enabled: config.enabled,
    audience: config.audience,
    defaultAsset: config.defaultAsset,
    fuseShare: toPercentInput(config.fuseShare),
    maxChangesPerMonth: String(config.maxChangesPerMonth),
    teamUnlimitedChanges: config.teamUnlimitedChanges,
    assets: config.assets.map((entry) => ({
      ...entry,
      blockedCountries: entry.blockedCountries.join(", "),
    })),
    copy: { ...config.copy },
  };
}

/**
 * Country codes typed as text: split on commas, spaces or new lines,
 * upper-cased, de-duplicated in order. Anything not two letters is returned
 * in `invalid`.
 */
export function parseCountryList(text: string): {
  codes: string[];
  invalid: string[];
} {
  const codes: string[] = [];
  const invalid: string[] = [];
  for (const raw of text.split(/[\s,;]+/)) {
    const code = raw.trim().toUpperCase();
    if (!code) continue;
    if (!COUNTRY.test(code)) {
      if (!invalid.includes(raw.trim())) invalid.push(raw.trim());
      continue;
    }
    if (!codes.includes(code)) codes.push(code);
  }
  return { codes, invalid };
}

/**
 * Every problem in the form, by path (`fuseShare`, `assets.BTC.label`,
 * `copy.pickerTitle`, `defaultAsset`, `assets`). Empty: the form can be
 * previewed.
 */
export function cashbackAssetFieldErrors(
  draft: CashbackAssetDraft,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const [shareMin, shareMax] = CASHBACK_ASSET_BOUNDS.fuseSharePercent;
  const share = Number(draft.fuseShare.trim());
  if (
    draft.fuseShare.trim() === "" ||
    !Number.isFinite(share) ||
    share < shareMin ||
    share > shareMax
  ) {
    errors.fuseShare = `Between ${shareMin}% and ${shareMax}%.`;
  }
  const [limitMin, limitMax] = CASHBACK_ASSET_BOUNDS.maxChangesPerMonth;
  const limit = Number(draft.maxChangesPerMonth.trim());
  if (
    draft.maxChangesPerMonth.trim() === "" ||
    !Number.isInteger(limit) ||
    limit < limitMin ||
    limit > limitMax
  ) {
    errors.maxChangesPerMonth = `A whole number from ${limitMin} to ${limitMax}.`;
  }

  for (const entry of draft.assets) {
    const at = `assets.${entry.key}`;
    const label = entry.label.trim();
    if (!label || label.length > CASHBACK_ASSET_BOUNDS.labelMax) {
      errors[`${at}.label`] =
        `1 to ${CASHBACK_ASSET_BOUNDS.labelMax} characters.`;
    }
    if (entry.description.trim().length > CASHBACK_ASSET_BOUNDS.descriptionMax) {
      errors[`${at}.description`] =
        `Up to ${CASHBACK_ASSET_BOUNDS.descriptionMax} characters.`;
    }
    const token = entry.payoutToken.trim();
    if (!token || token.length > CASHBACK_ASSET_BOUNDS.payoutTokenMax) {
      errors[`${at}.payoutToken`] =
        `1 to ${CASHBACK_ASSET_BOUNDS.payoutTokenMax} characters.`;
    }
    if (!COLOR.test(entry.color.trim())) {
      errors[`${at}.color`] = "A colour like #94F27F.";
    }
    const countries = parseCountryList(entry.blockedCountries);
    if (countries.invalid.length > 0) {
      errors[`${at}.blockedCountries`] =
        `Not two-letter country codes: ${countries.invalid.join(", ")}.`;
    } else if (countries.codes.length > CASHBACK_ASSET_BOUNDS.countriesMax) {
      errors[`${at}.blockedCountries`] =
        `At most ${CASHBACK_ASSET_BOUNDS.countriesMax} countries.`;
    }
  }

  if (!draft.assets.some((entry) => entry.enabled)) {
    errors.assets = "Offer at least one asset.";
  }
  const fallback = draft.assets.find(
    (entry) => entry.key === draft.defaultAsset,
  );
  if (!fallback?.enabled) {
    errors.defaultAsset = "The default asset must be offered.";
  } else if (parseCountryList(fallback.blockedCountries).codes.length > 0) {
    errors.defaultAsset =
      "The default asset must be blocked nowhere: it is what everyone falls back to.";
  }

  for (const { field } of CASHBACK_ASSET_COPY_FIELDS) {
    const line = draft.copy[field].trim();
    if (!line || line.length > CASHBACK_ASSET_BOUNDS.copyMax) {
      errors[`copy.${field}`] =
        `1 to ${CASHBACK_ASSET_BOUNDS.copyMax} characters.`;
    }
  }
  return errors;
}

/** The form as settings; call only when {@link cashbackAssetFieldErrors} is empty. */
export function fromCashbackAssetDraft(
  draft: CashbackAssetDraft,
): CashbackAssetConfig {
  const copy = {} as CashbackAssetCopy;
  for (const { field } of CASHBACK_ASSET_COPY_FIELDS) {
    copy[field] = draft.copy[field].trim();
  }
  return {
    enabled: draft.enabled,
    audience: draft.audience,
    defaultAsset: draft.defaultAsset,
    fuseShare: fromPercentInput(draft.fuseShare) ?? 0,
    maxChangesPerMonth: Number(draft.maxChangesPerMonth.trim()),
    teamUnlimitedChanges: draft.teamUnlimitedChanges,
    assets: draft.assets.map((entry) => ({
      key: entry.key,
      enabled: entry.enabled,
      label: entry.label.trim(),
      description: entry.description.trim(),
      payoutToken: entry.payoutToken.trim(),
      color: entry.color.trim().toUpperCase(),
      blockedCountries: parseCountryList(entry.blockedCountries).codes,
    })),
    copy,
  };
}

function sameEntry(a: CashbackAssetEntry, b: CashbackAssetEntry): boolean {
  return (
    a.key === b.key &&
    a.enabled === b.enabled &&
    a.label === b.label &&
    a.description === b.description &&
    a.payoutToken === b.payoutToken &&
    a.color.toUpperCase() === b.color.toUpperCase() &&
    a.blockedCountries.length === b.blockedCountries.length &&
    a.blockedCountries.every((code, index) => b.blockedCountries[index] === code)
  );
}

/**
 * Only what moved between the saved settings and the form: scalars that
 * differ, the whole asset list if any asset or the order moved (the server
 * replaces the list), and only the copy lines that differ (the server merges
 * them). Empty: nothing to save.
 */
export function cashbackAssetPatch(
  saved: CashbackAssetConfig,
  next: CashbackAssetConfig,
): CashbackAssetConfigPatch {
  const patch: CashbackAssetConfigPatch = {};
  if (next.enabled !== saved.enabled) patch.enabled = next.enabled;
  if (next.audience !== saved.audience) patch.audience = next.audience;
  if (next.defaultAsset !== saved.defaultAsset) {
    patch.defaultAsset = next.defaultAsset;
  }
  if (next.fuseShare !== saved.fuseShare) patch.fuseShare = next.fuseShare;
  if (next.maxChangesPerMonth !== saved.maxChangesPerMonth) {
    patch.maxChangesPerMonth = next.maxChangesPerMonth;
  }
  if (next.teamUnlimitedChanges !== saved.teamUnlimitedChanges) {
    patch.teamUnlimitedChanges = next.teamUnlimitedChanges;
  }
  const assetsMoved =
    next.assets.length !== saved.assets.length ||
    next.assets.some((entry, index) => !sameEntry(entry, saved.assets[index]));
  if (assetsMoved) patch.assets = next.assets;
  const copy: Partial<CashbackAssetCopy> = {};
  for (const { field } of CASHBACK_ASSET_COPY_FIELDS) {
    if (next.copy[field] !== saved.copy[field]) copy[field] = next.copy[field];
  }
  if (Object.keys(copy).length > 0) patch.copy = copy;
  return patch;
}

/** The asset list with the one at `index` moved by `delta` places (clamped). */
export function moveCashbackAsset<T>(list: T[], index: number, delta: number): T[] {
  const target = Math.min(Math.max(index + delta, 0), list.length - 1);
  if (target === index || index < 0 || index >= list.length) return list;
  const next = [...list];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

/** A line of copy with `{asset}` and `{date}` filled in, as the app shows it. */
export function fillCashbackAssetCopy(
  template: string,
  values: { asset?: string; date?: string },
): string {
  return template
    .replace(/\{asset\}/g, values.asset ?? "")
    .replace(/\{date\}/g, values.date ?? "");
}

/** The placeholders a line is expected to carry but does not. */
export function missingPlaceholders(
  field: CashbackAssetCopyField,
  line: string,
): string[] {
  const spec = CASHBACK_ASSET_COPY_FIELDS.find((entry) => entry.field === field);
  return (spec?.expects ?? []).filter((token) => !line.includes(token));
}

/** A change's field path as an admin reads it: "assets.BTC.color" → "Bitcoin · Colour". */
export function describeCashbackAssetField(field: string): string {
  if (field in CASHBACK_ASSET_SCALAR_LABELS) {
    return CASHBACK_ASSET_SCALAR_LABELS[field];
  }
  if (field === "assets.order") return "Asset order";
  const asset = /^assets\.([A-Z]+)\.(\w+)$/.exec(field);
  if (asset) {
    const name =
      CASHBACK_ASSET_KEY_NAMES[asset[1] as CashbackAssetKey] ?? asset[1];
    return `${name} · ${ENTRY_FIELD_LABELS[asset[2]] ?? asset[2]}`;
  }
  const copy = /^copy\.(\w+)$/.exec(field);
  if (copy) {
    return (
      CASHBACK_ASSET_COPY_FIELDS.find((entry) => entry.field === copy[1])
        ?.label ?? field
    );
  }
  return field;
}

/** A change's value as text. */
export function formatCashbackAssetValue(field: string, value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (field === "fuseShare" && typeof value === "number") {
    return formatCashbackRate(value);
  }
  if (field === "audience" && typeof value === "string") {
    return (
      CASHBACK_ASSET_AUDIENCE_LABELS[value as CashbackAssetAudience] ?? value
    );
  }
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (Array.isArray(value)) return value.length ? value.join(", ") : "None";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** "Mar 1, 2027" for a reset instant, in UTC (the month boundary is UTC). */
export function formatResetDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
