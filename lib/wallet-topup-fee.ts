/** How the Apple Pay / Google Pay top-up fee editor shows a stored value. */
import { fractionToPercent } from "@/lib/card-fx-pricing";
import type { WalletTopupFeeDiff } from "@/types/wallet-topup-fee";

/** A value of one field as the page shows it: the switch as On/Off, rates as percents. */
export function describeTopupFeeValue(value: string | number | boolean): string {
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (typeof value === "number") return `${fractionToPercent(value)}%`;
  return value;
}

/**
 * Where a change starts, as the page shows it. A repair starts from the stored
 * string the engine could not read, shown as that string and not as a value.
 */
export function describeTopupFeeFrom(
  change: Pick<WalletTopupFeeDiff, "from" | "repair">,
): string {
  return change.repair
    ? `"${String(change.from)}" (unreadable)`
    : describeTopupFeeValue(change.from);
}
