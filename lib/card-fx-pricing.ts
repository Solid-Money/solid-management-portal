/**
 * Percent text <-> the fractions `card_fees.fx_pricing.*` stores.
 *
 * Through whole ppm (one ppm is 0.0001%), never float multiplication:
 * 1.1 / 100 is 0.011000000000000001 in floating point.
 */
import { percentToPpm, ppmToPercent } from "@/lib/fee-rate";
import type { CardFxPricingField } from "@/types/card-fx-pricing";

/** "1.5" -> 0.015. Null when the text is not a percent with up to four decimals. */
export function percentToFraction(text: string): number | null {
  const ppm = percentToPpm(text);
  return ppm === null ? null : ppm / 1_000_000;
}

/** 0.015 -> "1.5". */
export function fractionToPercent(fraction: number): string {
  return ppmToPercent(Math.round(fraction * 1_000_000));
}

/** A value of one field as the page shows it: rates and guards as percents. */
export function describeFxValue(
  field: CardFxPricingField,
  value: string | number,
): string {
  if (typeof value === "number") return `${fractionToPercent(value)}%`;
  return field === "mode" ? value.toUpperCase() : value;
}

/** Today's date, UTC, as the backend compares `track_from`: YYYY-MM-DD. */
export function todayUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}
