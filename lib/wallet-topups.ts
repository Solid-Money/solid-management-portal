import { formatCurrency, getExplorerTxUrl } from "@/lib/utils";
import { WALLET_TOPUP_STATUSES, WalletTopup } from "@/types";

type Variant = "success" | "info" | "warning" | "danger" | "muted";

/** Wallet top-up payouts are paid in USDC or EURC on Base. */
const PAYOUT_CHAIN_ID = 8453;

/** Badge variant for a top-up's own status. */
export function walletTopupStatusVariant(status?: string | null): Variant {
  switch (status) {
    case "completed":
      return "success";
    case "pending":
    case "confirmed":
      return "info";
    case "review":
      return "warning";
    case "failed":
      return "danger";
    default:
      // quoted, expired — nothing was charged, nothing is owed.
      return "muted";
  }
}

/** A top-up status in words, as the status filter names it. */
export function walletTopupStatusLabel(status?: string | null): string {
  if (!status) return "Unknown";
  return (
    WALLET_TOPUP_STATUSES.find((option) => option.value === status)?.label ??
    status
  );
}

/** Badge variant for where our payout is. */
export function walletTopupPayoutVariant(status?: string | null): Variant {
  switch (status) {
    case "paid":
      return "success";
    case "queued":
      return "info";
    case "held":
      return "warning";
    case "failed":
      return "danger";
    default:
      return "muted";
  }
}

/**
 * Where our payout is, in words — or null when nothing is owed, which is the
 * case for every top-up Wirex has not completed.
 */
export function walletTopupPayoutLabel(status?: string | null): string | null {
  switch (status) {
    case "queued":
      return "Paying out";
    case "paid":
      return "Paid";
    case "held":
      return "Held (payouts off)";
    case "failed":
      return "Payout failed";
    default:
      return null;
  }
}

export function walletTopupMethodLabel(method?: string | null): string {
  if (method === "apple_pay") return "Apple Pay";
  if (method === "google_pay") return "Google Pay";
  return "Unknown";
}

/**
 * Money in its own currency — `€51.75`, `$50.00`. Falls back to the bare
 * amount and code when the currency is not one the browser can format.
 */
export function formatTopupMoney(
  amount?: string | null,
  currency?: string | null
): string {
  if (amount === null || amount === undefined || amount === "") return "—";
  if (!currency) return amount;
  return formatCurrency(amount, currency) ?? `${amount} ${currency}`;
}

/** What the user asked for: "$50.00 as USDC". */
export function walletTopupReceives(topup: WalletTopup): string {
  const money = formatTopupMoney(topup.amount, topup.currency);
  return topup.payoutToken ? `${money} as ${topup.payoutToken}` : money;
}

/**
 * What the card was charged, fee included: "€51.75 (fee €1.75)". Null before
 * Wirex priced it.
 */
export function walletTopupCardCharge(topup: WalletTopup): string | null {
  if (!topup.sourceAmount) return null;
  const charged = formatTopupMoney(topup.sourceAmount, topup.sourceCurrency);
  if (!topup.feeAmount || Number(topup.feeAmount) === 0) return charged;
  const fee = formatTopupMoney(
    topup.feeAmount,
    topup.feeCurrency ?? topup.sourceCurrency
  );
  return `${charged} (fee ${fee})`;
}

/**
 * What Wirex said: its status and reason, and the first step that failed —
 * "Failed · provider_failed · CardIn failed". Null when Wirex never reported
 * the top-up (a quote that was never paid).
 */
export function walletTopupWirexOutcome(topup: WalletTopup): string | null {
  const failedStep = (topup.activitySteps ?? []).find(
    (step) => step.status?.toLowerCase() === "failed"
  );
  const parts = [
    topup.wirexStatus,
    topup.wirexStatusReason,
    failedStep?.type ? `${failedStep.type} failed` : null,
  ].filter((part): part is string => !!part);
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** The payout on Basescan, or null before one was broadcast. */
export function walletTopupPayoutUrl(topup: WalletTopup): string | null {
  return topup.payoutTxHash
    ? getExplorerTxUrl(topup.payoutTxHash, PAYOUT_CHAIN_ID)
    : null;
}
