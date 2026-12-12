import api from "@/lib/api";
import type {
  ProposeSolveResult,
  StartedVaultFundsRun,
  WithdrawQueuesView,
} from "@/types/withdraw-queues";

/**
 * Admin → Treasury → Withdrawals: the Earn withdrawal queues, whether each
 * vault can pay its queue, and the actions that get it paid. The backend reads
 * everything from the chain and the vault-manager; this module calls its
 * endpoints and does the page's arithmetic on token amounts.
 */
const BASE = "/admin/v1/withdraw-queues";

// ---------- API ----------

export const getWithdrawQueues = () =>
  api
    .get<WithdrawQueuesView>(BASE, { quietErrors: true })
    .then((r) => r.data);

/**
 * The three actions carry `actionId`, one per confirmation: the backend acts
 * once per id and answers a repeat with the first result.
 */
export const proposeSolve = (input: {
  solverId: string;
  assetOut: string;
  actionId: string;
}) =>
  api
    .post<ProposeSolveResult>(
      `${BASE}/${encodeURIComponent(input.solverId)}/propose`,
      { assetOut: input.assetOut, actionId: input.actionId }
    )
    .then((r) => r.data);

export const withdrawFromProtocols = (input: {
  tokenId: string;
  withdrawals: Array<{ protocolId: string; share: number }>;
  actionId: string;
}) =>
  api
    .post<StartedVaultFundsRun>(`${BASE}/withdraw-from-protocols`, input)
    .then((r) => r.data);

export const bridgeVaultFunds = (input: {
  tokenId: string;
  fromChain: number;
  toChain: number;
  amount: string;
  actionId: string;
}) =>
  api.post<StartedVaultFundsRun>(`${BASE}/bridge`, input).then((r) => r.data);

// ---------- chains ----------

const CHAIN_NAMES: Record<number, string> = {
  1: "Ethereum",
  10: "Optimism",
  56: "BNB Chain",
  122: "Fuse",
  137: "Polygon",
  8453: "Base",
  42161: "Arbitrum",
};

export const chainName = (chainId: number) =>
  CHAIN_NAMES[chainId] ?? `Chain ${chainId}`;

// ---------- token amounts ----------

/** An integer-string amount as a bigint; 0 for anything unparseable. */
export function toBigInt(value: string | null | undefined): bigint {
  if (!value || !/^-?[0-9]+$/.test(value)) return BigInt(0);
  return BigInt(value);
}

/** `raw` in whole tokens, grouped, with up to `maxFraction` decimals. */
export function formatUnits(
  raw: string | bigint | null | undefined,
  decimals: number,
  maxFraction = 2
): string {
  if (raw === null || raw === undefined) return "—";
  const value = typeof raw === "bigint" ? raw : toBigInt(raw);
  const negative = value < BigInt(0);
  const abs = negative ? -value : value;
  const base = BigInt(10) ** BigInt(decimals);
  const whole = abs / base;
  const fraction = abs % base;
  let fractionText = fraction
    .toString()
    .padStart(decimals, "0")
    .slice(0, Math.min(maxFraction, decimals))
    .replace(/0+$/, "");
  // Never show a non-zero amount as 0.
  if (whole === BigInt(0) && fraction > BigInt(0) && !fractionText) {
    fractionText = "0".repeat(Math.max(maxFraction - 1, 0)) + "1";
    return `${negative ? "-" : ""}<0.${fractionText}`;
  }
  const wholeText = whole.toLocaleString("en-US");
  return `${negative ? "-" : ""}${wholeText}${fractionText ? `.${fractionText}` : ""}`;
}

/** A decimal string typed by the admin ("1,250.5") in the smallest unit, or null. */
export function parseUnits(text: string, decimals: number): bigint | null {
  const cleaned = text.replace(/,/g, "").trim();
  if (!/^[0-9]+(\.[0-9]*)?$/.test(cleaned)) return null;
  const [whole, fraction = ""] = cleaned.split(".");
  if (fraction.length > decimals) return null;
  return (
    BigInt(whole) * BigInt(10) ** BigInt(decimals) +
    BigInt(fraction.padEnd(decimals, "0") || "0")
  );
}

/** Move an amount from one token's decimals to another's (rounding up). */
export function rescale(amount: bigint, from: number, to: number): bigint {
  if (to === from) return amount;
  if (to > from) return amount * BigInt(10) ** BigInt(to - from);
  const divisor = BigInt(10) ** BigInt(from - to);
  return (amount + divisor - BigInt(1)) / divisor;
}

/** What a protocol releases for `bps` of its deposit, as the backend computes it. */
export function protocolWithdrawAmount(deposit: bigint, bps: number): bigint {
  return (deposit * BigInt(bps)) / BigInt(10_000);
}

/**
 * One share, in basis points, that taken from every picked protocol frees at
 * least `target`: the deposits are pooled, so the same percentage of each adds
 * up to the target. Capped at 100%; null when nothing is picked.
 */
export function sharedWithdrawBps(
  deposits: bigint[],
  target: bigint
): number | null {
  const total = deposits.reduce((sum, d) => sum + d, BigInt(0));
  if (total <= BigInt(0) || target <= BigInt(0)) return null;
  const ceiling = (target * BigInt(10_000) + total - BigInt(1)) / total;
  let bps = ceiling > BigInt(10_000) ? 10_000 : Number(ceiling);
  // Each protocol's amount is rounded down, so the pooled share can leave the
  // sum a few units short: step up until it covers the target, or hits 100%.
  const freed = (share: number) =>
    deposits.reduce(
      (sum, d) => sum + protocolWithdrawAmount(d, share),
      BigInt(0)
    );
  while (bps < 10_000 && freed(bps) < target) bps += 1;
  return bps;
}

export const bpsToPercentText = (bps: number) =>
  (bps / 100).toFixed(2).replace(/\.?0+$/, "");

/** A percentage typed by the admin ("12.5") in basis points, or null if invalid. */
export function percentTextToBps(text: string): number | null {
  const value = Number(text.trim());
  if (!Number.isFinite(value) || value <= 0 || value > 100) return null;
  const bps = Math.round(value * 100);
  return bps >= 1 && bps <= 10_000 ? bps : null;
}
