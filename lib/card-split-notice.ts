import type {
  CardSplitNoticeResolved,
  CardSplitNoticeSetting,
  CardSplitNoticeView,
  UpdateCardSplitNoticeConfig,
} from "@/types";

export type CardSplitNoticeField = keyof Required<UpdateCardSplitNoticeConfig>;

/** Each editable field, by the setting name the server describes it under. */
export const CARD_SPLIT_NOTICE_FIELDS: ReadonlyArray<{
  name: string;
  field: CardSplitNoticeField;
}> = [
  { name: "CARD_SPLIT_NOTICE_ENABLED", field: "enabled" },
  { name: "CARD_SPLIT_NOTICE_MIN_USD", field: "minUsd" },
];

/** "$1,234.50". */
export function formatUsd(amount: number): string {
  return `$${amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** The settings in force, in one sentence. */
export function describeCardSplitNotice(
  resolved: CardSplitNoticeResolved,
): string {
  if (!resolved.enabled) {
    return "Off: Available to spend is shown alone, with nothing said about money on another network.";
  }
  const threshold =
    resolved.minUsd === 0 ? "any amount" : `$${resolved.minUsd} or more`;
  return `On: when another network holds ${threshold} beyond what one payment can use, the card screen, the card panel and Solid AI say so.`;
}

/** A split notice, as the card panel and the preview word it. */
export function describeSplit(notice: CardSplitNoticeView | null): string {
  if (!notice) return "Not shown";
  const elsewhere = notice.otherNetworks
    .map((entry) => `${formatUsd(entry.usd)} on ${entry.network}`)
    .join(", ");
  return `Shown: ${elsewhere}, not included in Available to spend (paid from ${notice.largestNetwork})`;
}

/** What the admin typed: a boolean for the switch, text for a number, null to clear. */
export type CardSplitNoticeDraft = Partial<
  Record<CardSplitNoticeField, boolean | string | null>
>;

/**
 * Turn the editor's draft into the edit to preview, against the settings as
 * they resolve now. A value is sent unless the dashboard already stores that
 * same value: typing the environment's value stores it, so it stays put when
 * the environment changes. `null` hands a stored value back to the
 * environment. A field the server would refuse is returned in `errors` and
 * left out.
 */
export function cardSplitNoticeEdit(
  draft: CardSplitNoticeDraft,
  settings: CardSplitNoticeSetting[],
  resolved: CardSplitNoticeResolved,
): {
  changes: UpdateCardSplitNoticeConfig;
  errors: Partial<Record<CardSplitNoticeField, string>>;
} {
  const changes: UpdateCardSplitNoticeConfig = {};
  const errors: Partial<Record<CardSplitNoticeField, string>> = {};
  for (const { name, field } of CARD_SPLIT_NOTICE_FIELDS) {
    if (!(field in draft)) continue;
    const value = draft[field];
    const setting = settings.find((candidate) => candidate.name === name);
    if (value === null) {
      if (setting?.source === "database") changes[field] = null;
      continue;
    }
    const stored = setting?.source === "database";
    if (field === "enabled") {
      if (
        typeof value === "boolean" &&
        (value !== resolved.enabled || !stored)
      ) {
        changes.enabled = value;
      }
      continue;
    }
    const raw = String(value ?? "").trim();
    if (!/^\d+$/.test(raw)) {
      errors[field] = "Enter a whole number of dollars";
      continue;
    }
    const number = Number(raw);
    const min = setting?.min ?? 0;
    const max = setting?.max ?? Number.MAX_SAFE_INTEGER;
    if (number < min || number > max) {
      errors[field] = `Between ${min} and ${max}`;
      continue;
    }
    if (number !== resolved.minUsd || !stored) changes.minUsd = number;
  }
  return { changes, errors };
}

/**
 * What a setting falls back to once its stored value is cleared: the
 * environment's value when it is usable, else the published default. The
 * same rule the server applies, so the editor shows what saving the clear
 * will put in force rather than an empty control.
 */
export function valueAfterClearing(
  setting: CardSplitNoticeSetting,
): boolean | string | null {
  const usable = (raw: string | null): boolean | string | null => {
    const value = (raw ?? "").trim();
    if (setting.kind === "boolean") {
      const lowered = value.toLowerCase();
      if (lowered === "true") return true;
      if (lowered === "false") return false;
      return null;
    }
    if (!/^\d+$/.test(value)) return null;
    const number = Number(value);
    const min = setting.min ?? 0;
    const max = setting.max ?? Number.MAX_SAFE_INTEGER;
    return number >= min && number <= max ? String(number) : null;
  };
  return usable(setting.environment) ?? usable(setting.publishedDefault);
}
