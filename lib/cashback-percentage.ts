import { cashbackCurrencyOf } from "@/lib/card-transactions";
import { formatCurrency, formatUsd } from "@/lib/utils";
import {
  CASHBACK_PERCENTAGE_SOURCE_LABELS,
  CashbackCurrency,
  CashbackRowBand,
  TransactionCashbackPercentagePreview,
} from "@/types";

/**
 * Cashback rates are stored as fractions everywhere — 0.03 is 3%, the same way
 * the tier rates on the rewards-config screen are stored — and are shown and
 * typed as percentages. These are the two conversions, in one place, because
 * getting the direction wrong by one factor of a hundred is the mistake that
 * actually costs money here.
 */

/** The highest rate an operator can set: 100% back. Mirrors the backend cap. */
export const MAX_CASHBACK_PERCENT = 100;

/** 0.0325 → "3.25%". Trailing zeros are dropped, so 0.03 reads as "3%". */
export function formatCashbackRate(fraction?: number | null): string {
  if (fraction === null || fraction === undefined || !Number.isFinite(fraction))
    return "—";

  // toFixed then strip: 0.0325 * 100 is 3.2500000000000004 in binary floating
  // point, which would otherwise print in full.
  return `${Number((fraction * 100).toFixed(4))}%`;
}

/** 0.03 → "3", for a percent input. Empty string when nothing is set. */
export function toPercentInput(fraction?: number | null): string {
  if (fraction === null || fraction === undefined || !Number.isFinite(fraction))
    return "";

  return String(Number((fraction * 100).toFixed(4)));
}

/**
 * A percent typed into a form, as the fraction the API takes.
 *
 * Returns `undefined` for anything unusable — a blank, a non-number, a value
 * outside 0–100 — which callers surface as "fix this" rather than sending. Zero
 * is usable: it means this earns nothing, which is a real thing to set.
 */
export function fromPercentInput(value: string): number | undefined {
  const trimmed = value.trim();
  if (trimmed === "") return undefined;

  const percent = Number(trimmed);
  if (!Number.isFinite(percent)) return undefined;
  if (percent < 0 || percent > MAX_CASHBACK_PERCENT) return undefined;

  // Round to the fraction's 6th decimal — 0.0001% granularity — so a typed
  // "3.25" stores as 0.0325 rather than 0.032500000000000001.
  return Number((percent / 100).toFixed(6));
}

/** "3% (this user)" — the rate plus which level decided it. */
export function describeCashbackRate(
  fraction?: number | null,
  source?: string
): string {
  const rate = formatCashbackRate(fraction);
  if (!source) return rate;

  return `${rate} (${CASHBACK_PERCENTAGE_SOURCE_LABELS[source] ?? source})`;
}

/**
 * The monthly cap frozen on a cashback row — "$100/mo cap", or "€50/mo cap"
 * for a euro row's `monthlyCapEur` — or `undefined` for a row from before the
 * cap was stored, which is capped by whatever tier the user holds on payout
 * day.
 */
export function formatMonthlyCap(
  cap?: number | null,
  currency: CashbackCurrency = "USD"
): string | undefined {
  if (cap === null || cap === undefined || !Number.isFinite(cap) || cap < 0)
    return undefined;

  // Whole amounts drop their cents, as caps are configured: "$100", not "$100.00".
  const amount = formatCurrency(Number(cap.toFixed(2)), currency, {
    minimum: 0,
  });

  return `${amount}/mo cap`;
}

/**
 * A cashback band amount in USD: "$1,000" for a whole amount, as the limits
 * are configured, and "$200.50" when there are cents.
 */
export function formatBandUsd(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return formatUsd(safe, Number.isInteger(Number(safe.toFixed(2))) ? 0 : 2);
}

/**
 * How a cashback row counted toward its month's band, for a cardholder on
 * the bands: a short `label` where the cap used to be ("3% + 1%", "1% (past
 * band)") and the `detail` behind it ("$200 at 3%, $300 at 1%").
 *
 * The row's own `cashbackPercentage` is the blended rate the amount is paid
 * at; this is the split it was blended from. A row the band did not price —
 * category, campaign or a pinned rate, which keep their own rate — only says
 * it counted toward the band. Every rate and limit is the row's own.
 */
export function describeCashbackRowBand(band: CashbackRowBand): {
  label: string;
  detail: string;
} {
  const spend = formatBandUsd(band.spendUsd);
  const before =
    band.spendBeforeUsd > 0
      ? `; ${formatBandUsd(band.spendBeforeUsd)} was counted before it`
      : "";

  if (!band.priced) {
    return {
      label: "Counts toward band",
      detail: `${spend} counted toward the ${band.month} band${before}. Earns its own rate.`,
    };
  }
  if (band.pending) {
    return {
      label: "Band split pending",
      detail: `${spend} counted toward the ${band.month} band${before}. The split is filled in once the tier is read.`,
    };
  }

  const full = band.fullRate;
  const base = band.baseRate;
  const fullRate = formatCashbackRate(full);
  const baseRate = formatCashbackRate(base);
  const fullSpend = band.fullRateSpendUsd ?? 0;
  const baseSpend = band.baseRateSpendUsd ?? 0;
  const limit =
    band.limitUsd !== undefined && Number.isFinite(band.limitUsd)
      ? formatBandUsd(band.limitUsd)
      : "band";

  if (fullSpend > 0 && baseSpend > 0) {
    return {
      label: `${fullRate} + ${baseRate}`,
      detail: `${formatBandUsd(fullSpend)} at ${fullRate}, ${formatBandUsd(baseSpend)} at ${baseRate}: crossed the monthly ${limit} at ${fullRate}${before}.`,
    };
  }
  if (fullSpend > 0) {
    return {
      label: `${fullRate} (in band)`,
      detail: `${formatBandUsd(fullSpend)} at ${fullRate}, inside the monthly ${limit}${before}.`,
    };
  }
  if (baseSpend > 0) {
    return {
      label: `${baseRate} (past band)`,
      detail: `${formatBandUsd(baseSpend)} at ${baseRate}: past the monthly ${limit} at ${fullRate}${before}.`,
    };
  }
  return {
    label: "No spend counted",
    detail: `Nothing counted toward the ${band.month} band.`,
  };
}

/** The row fields {@link cashbackRowTerms} reads. */
interface CashbackTermsRow {
  currency?: CashbackCurrency | string | null;
  monthlyCapUsd?: number;
  monthlyCapEur?: number;
  cashbackBand?: CashbackRowBand;
}

/**
 * The terms a cashback row was made on, shown after its rate: the band split
 * when the cardholder is on the cashback bands (there is no cap then), else
 * the monthly cap frozen on the row, in the row's own currency. `undefined`
 * for an older row with neither.
 */
export function cashbackRowTerms(
  row?: CashbackTermsRow | null
): { label: string; detail?: string } | undefined {
  if (!row) return undefined;
  if (row.cashbackBand) return describeCashbackRowBand(row.cashbackBand);

  const cap =
    cashbackCurrencyOf(row) === "EUR"
      ? formatMonthlyCap(row.monthlyCapEur, "EUR")
      : formatMonthlyCap(row.monthlyCapUsd);
  return cap ? { label: cap } : undefined;
}

/**
 * The rate dialog's note on the per-purchase cashback limit (T-553): what the
 * purchase earns on now, what a rate saved here would earn on, and — when the
 * purchase has a rate of its own to clear — what clearing would. Undefined
 * when the limit has nothing to say: no cashback yet, a row a new rate would
 * not touch, or a purchase it does not cut.
 */
export function describePurchaseLimitPreview(
  preview: TransactionCashbackPercentagePreview | null | undefined,
  options: { hasOverride: boolean }
): { summary: string; setRate: string; clearRate?: string } | undefined {
  const limit = preview?.repriceable ? preview.purchaseLimit : null;
  if (!limit) return undefined;

  const money = (amount: string) =>
    formatCurrency(amount, limit.fiatCurrency) ?? `${amount} ${limit.fiatCurrency}`;
  const whole = money(limit.fiatAmount);
  const part = money(limit.eligibleAmount);
  const earnsOn = (outcome: "limited" | "whole") =>
    outcome === "limited" ? `the first ${part} only` : `all ${whole}`;

  const summary = limit.lifted
    ? `The per-purchase limit cut this ${whole} purchase to its first ${part}; the rate pinned on it now earns on all of it.`
    : `The per-purchase limit cut this ${whole} purchase: it earns on its first ${part}.`;

  const setRate =
    limit.setRate === null
      ? "Whether the limit covers pinned rates could not be read, so what saving does to this purchase's cashback is not known."
      : limit.setRate === "limited"
        ? `A rate saved here earns on ${earnsOn("limited")}.`
        : `A rate saved here earns on ${earnsOn("whole")}: the limit's settings leave pinned rates whole. ${part} stays what counts on the cashback band.`;

  if (!options.hasOverride) return { summary, setRate };

  const fallback = limit.clearRate;
  let clearRate: string;
  if (!fallback) {
    clearRate = "The rate clearing falls back to could not be read.";
  } else {
    const rate = describeCashbackRate(fallback.percentage, fallback.source);
    clearRate =
      fallback.outcome === null
        ? `Clearing falls back to ${rate}; whether the limit covers it could not be read, so what clearing does to this purchase's cashback is not known.`
        : `Clearing falls back to ${rate}, which earns on ${earnsOn(fallback.outcome)}.`;
  }

  return { summary, setRate, clearRate };
}
