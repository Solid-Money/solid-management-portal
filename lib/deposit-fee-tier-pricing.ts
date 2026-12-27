/**
 * Dollars and descriptions for the deposit flat fee by tier.
 *
 * Done on strings, never floats, as lib/fee-rate does: the backend only
 * accepts whole cents.
 */
import { ppmToPercent } from "@/lib/fee-rate";
import type { DepositFeeTierPricingDiff } from "@/types/deposit-fees";

/** "1", "1.5" or "1.50" dollars -> 150 cents. Null when it is not a dollar amount. */
export function dollarsToCents(text: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** 150 -> "$1.50". */
export function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** A dollar figure with cents, and thousands separators: 1234.5 -> "$1,234.50". */
export function formatUsd(value: number): string {
  return `$${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/** One change as the review dialog and the history show it. */
export function describeTierPricingValue(
  field: DepositFeeTierPricingDiff["field"],
  value: number | boolean | undefined,
): string {
  if (value === undefined) return "—";
  switch (field) {
    case "flat_fee":
      return formatCents(Number(value));
    case "charges_route_rate":
      return value ? "pays the route rate" : "no route rate";
    case "max_flat_share":
      return `${ppmToPercent(Number(value))}% of the deposit`;
  }
}
