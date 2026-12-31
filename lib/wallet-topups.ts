import { fractionToPercent } from "@/lib/card-fx-pricing";
import { formatCurrency, getExplorerTxUrl } from "@/lib/utils";
import {
  WALLET_TOPUP_STATUSES,
  WalletTopup,
  WalletTopupPayoutWallet,
  WalletTopupPayoutWalletToken,
} from "@/types";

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
 * Solid's own fee and what the payout sends after it: "Solid fee €0.25 (0.5%),
 * pays out €49.75". Null when no fee was priced (the fee was off, the app did
 * not show it, or the tier is free).
 */
export function walletTopupSolidFee(topup: WalletTopup): string | null {
  if (!topup.solidFeeAmount || Number(topup.solidFeeAmount) === 0) return null;
  const fee = formatTopupMoney(topup.solidFeeAmount, topup.currency);
  const rate =
    typeof topup.solidFeeRate === "number"
      ? ` (${fractionToPercent(topup.solidFeeRate)}%)`
      : "";
  const paysOut = topup.receiveAmount
    ? `, pays out ${formatTopupMoney(topup.receiveAmount, topup.currency)}`
    : "";
  return `Solid fee ${fee}${rate}${paysOut}`;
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

/**
 * What the payout wallet card warns about, most urgent first. Each line says
 * what to send: the shortfall clears every owed payout, and below the largest
 * single payout that one cannot move at all while smaller ones go around it.
 */
export function payoutWalletWarnings(wallet: WalletTopupPayoutWallet): string[] {
  const warnings: string[] = [];
  if (!wallet.address) {
    warnings.push("No payout key is configured: top-ups cannot be paid.");
    return warnings;
  }
  if (!wallet.payoutsEnabled) {
    warnings.push(
      "Payouts are switched off (WIREX_WALLET_TOPUP_PAYOUT_ENABLED): completed top-ups are held unpaid."
    );
  }
  for (const token of wallet.tokens) {
    const shortfall = Number(token.shortfall ?? 0);
    if (token.shortfall !== null && shortfall > 0) {
      warnings.push(
        `${token.token} is short by ${token.shortfall} for ${token.owedCount} waiting ` +
          `payout${token.owedCount === 1 ? "" : "s"} (largest ${token.largestOwed ?? "?"}). ` +
          `Send at least ${token.shortfall} ${token.token} to the payout wallet.`
      );
    }
  }
  if (wallet.eth !== null && Number(wallet.eth) < Number(wallet.minEthForGas)) {
    warnings.push(
      `ETH for gas is ${wallet.eth}, below the ${wallet.minEthForGas} a payout needs.`
    );
  }
  return warnings;
}

/** Whether a token's balance covers what it owes; null when unknown. */
export function payoutTokenCovered(
  token: WalletTopupPayoutWalletToken
): boolean | null {
  if (token.shortfall === null) return null;
  return Number(token.shortfall) <= 0;
}
