/**
 * Percent text <-> the fractions `card_fees.fx_pricing.*` stores.
 *
 * Through whole ppm (one ppm is 0.0001%), never float multiplication:
 * 1.1 / 100 is 0.011000000000000001 in floating point.
 */
import { percentToPpm, ppmToPercent } from "@/lib/fee-rate";
import type {
  CardFxPricingDiff,
  CardFxPricingField,
} from "@/types/card-fx-pricing";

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

/**
 * Where a change starts, as the page shows it. A repair starts from the stored
 * string the engine could not read, shown as that string and not as a value.
 */
export function describeFxFrom(
  change: Pick<CardFxPricingDiff, "field" | "from" | "repair">,
): string {
  return change.repair
    ? `"${String(change.from)}" (unreadable)`
    : describeFxValue(change.field, change.from);
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Whether a stored `trackFrom` is a day, or an exact instant the editor can only show as its day. */
export function isTrackFromDay(trackFrom: string): boolean {
  return DAY.test(trackFrom);
}

/** The UTC day a stored `trackFrom` falls on, as the date input takes it. */
export function trackFromDay(trackFrom: string): string {
  if (DAY.test(trackFrom)) return trackFrom;
  const at = new Date(trackFrom);
  return Number.isNaN(at.getTime()) ? trackFrom : at.toISOString().slice(0, 10);
}

/**
 * The cutoff to send for the day in the date input: the stored one, exactly,
 * while the input is still on its day (so a cutoff stored at an exact instant
 * stays where it is when only a rate changes), else the day picked, which
 * starts at its UTC midnight.
 */
export function proposedTrackFrom(day: string, stored: string): string {
  return day === trackFromDay(stored) ? stored : day;
}

/** Today's date, UTC, as the backend compares `track_from`: YYYY-MM-DD. */
export function todayUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}
