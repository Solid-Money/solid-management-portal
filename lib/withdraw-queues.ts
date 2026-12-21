import api from "@/lib/api";
import type {
  ProposeSolveResult,
  StartedVaultFundsRun,
  VaultFundsChain,
  VaultFundsRun,
  VaultFundsView,
  WithdrawQueue,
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

/** The coin a chain's gas (and a bridge's messaging fee there) is paid in. */
const NATIVE_GAS: Record<number, string> = {
  1: "ETH",
  10: "ETH",
  56: "BNB",
  122: "FUSE",
  137: "POL",
  8453: "ETH",
  42161: "ETH",
};

export const nativeGasSymbol = (chainId: number) =>
  NATIVE_GAS[chainId] ?? "native gas";

// ---------- vault funds and bridges ----------

/**
 * Each token's vault funds once. Queues that share a token (soFUSE's Fuse and
 * Base queues) each carry their own copy, read for that queue, and an older
 * backend reads a chain's in-transit only for the queue on that chain. So the
 * copies are merged: per chain the first idle read, the largest in-transit
 * any copy knows (null when none does), bridgeable if any copy says so; the
 * runs once each, newest first. Tokens keep the order of their first queue.
 */
export function vaultFundsByToken(
  queues: Array<Pick<WithdrawQueue, "funds">>
): VaultFundsView[] {
  const byToken = new Map<string, VaultFundsView[]>();
  for (const { funds } of queues) {
    if (!funds) continue;
    const copies = byToken.get(funds.tokenId);
    if (copies) copies.push(funds);
    else byToken.set(funds.tokenId, [funds]);
  }
  return [...byToken.values()].map((copies) => {
    const chains = new Map<number, VaultFundsChain>();
    for (const chain of copies.flatMap((copy) => copy.chains)) {
      const seen = chains.get(chain.chainId);
      if (!seen) {
        chains.set(chain.chainId, {
          ...chain,
          inboundInTransit: chain.inboundInTransit ?? null,
        });
        continue;
      }
      chains.set(chain.chainId, {
        ...seen,
        tokenAddress: seen.tokenAddress ?? chain.tokenAddress,
        idle: seen.idle ?? chain.idle,
        inboundInTransit: largerKnown(
          seen.inboundInTransit,
          chain.inboundInTransit
        ),
        bridgeSupported: seen.bridgeSupported || chain.bridgeSupported,
        symbol: seen.symbol ?? chain.symbol,
      });
    }
    const runs = new Map<string, VaultFundsRun>();
    for (const run of copies.flatMap((copy) => copy.runs)) {
      if (!runs.has(run.id)) runs.set(run.id, run);
    }
    return {
      ...copies[0],
      chains: [...chains.values()].sort((a, b) => a.chainId - b.chainId),
      runs: [...runs.values()].sort((a, b) =>
        b.startedAt.localeCompare(a.startedAt)
      ),
    };
  });
}

function largerKnown(
  a: string | null | undefined,
  b: string | null | undefined
): string | null {
  if (a === null || a === undefined) return b ?? null;
  if (b === null || b === undefined) return a;
  return toBigInt(b) > toBigInt(a) ? b : a;
}

/** The token's symbol on `chainId`: the chain's own when the backend sends one. */
export function chainSymbol(
  funds: Pick<VaultFundsView, "symbol" | "chains">,
  chainId: number
): string {
  return (
    funds.chains.find((c) => c.chainId === chainId)?.symbol || funds.symbol
  );
}

/** The bridge started from the page for this token that has not ended yet. */
export function runningBridge(
  funds: Pick<VaultFundsView, "runs">
): VaultFundsRun | null {
  return (
    funds.runs.find((r) => r.kind === "bridge" && r.status === "running") ??
    null
  );
}

/**
 * The route a bridge form shows: the admin's picks while they are still
 * bridgeable chains, otherwise a default. With `lockedTo` (a queue's chain)
 * the destination is fixed and the sources are the other bridgeable chains
 * holding idle funds; without it, any bridgeable chain is a source or a
 * destination. The default source holds the most idle; the destination is
 * the first other bridgeable chain. Never the same chain twice.
 */
export function pickBridgeRoute(
  funds: Pick<VaultFundsView, "chains">,
  picked: { fromChain: number | null; toChain: number | null },
  lockedTo?: number
): {
  fromChain: number | null;
  toChain: number | null;
  sources: VaultFundsChain[];
  destinations: VaultFundsChain[];
} {
  const bridgeable = funds.chains.filter((c) => c.bridgeSupported);
  const sources = bridgeable.filter((c) =>
    lockedTo === undefined
      ? true
      : c.chainId !== lockedTo && toBigInt(c.idle) > BigInt(0)
  );
  const richest = [...sources].sort((a, b) => {
    const diff = toBigInt(b.idle) - toBigInt(a.idle);
    return diff > BigInt(0) ? 1 : diff < BigInt(0) ? -1 : 0;
  })[0];
  const fromChain =
    picked.fromChain !== null &&
    sources.some((c) => c.chainId === picked.fromChain)
      ? picked.fromChain
      : (richest?.chainId ?? null);

  if (lockedTo !== undefined) {
    const locked = funds.chains.find((c) => c.chainId === lockedTo);
    return {
      fromChain,
      toChain: lockedTo,
      sources,
      destinations: locked ? [locked] : [],
    };
  }
  const destinations = bridgeable.filter((c) => c.chainId !== fromChain);
  const toChain =
    picked.toChain !== null &&
    destinations.some((c) => c.chainId === picked.toChain)
      ? picked.toChain
      : (destinations[0]?.chainId ?? null);
  return { fromChain, toChain, sources, destinations };
}

export type BridgeCheck =
  | { ok: true; idle: bigint }
  /** No source or destination, the same chain twice, or one the vault-manager cannot bridge. */
  | { ok: false; reason: "no-route" }
  /** The vault-manager refuses a second bridge for the token while one runs. */
  | { ok: false; reason: "running"; run: VaultFundsRun }
  /** Funds already on their way to the destination: wait for them to land. */
  | { ok: false; reason: "in-transit"; inTransit: bigint }
  | { ok: false; reason: "no-amount" }
  | { ok: false; reason: "over-idle"; idle: bigint };

/** Whether the page may send this bridge, and if not, the first reason. */
export function checkBridge(
  funds: Pick<VaultFundsView, "chains" | "runs">,
  fromChain: number | null,
  toChain: number | null,
  amount: bigint | null
): BridgeCheck {
  const from = funds.chains.find((c) => c.chainId === fromChain);
  const to = funds.chains.find((c) => c.chainId === toChain);
  if (
    !from ||
    !to ||
    from.chainId === to.chainId ||
    !from.bridgeSupported ||
    !to.bridgeSupported
  ) {
    return { ok: false, reason: "no-route" };
  }
  const run = runningBridge(funds);
  if (run) return { ok: false, reason: "running", run };
  const inTransit = toBigInt(to.inboundInTransit);
  if (inTransit > BigInt(0)) return { ok: false, reason: "in-transit", inTransit };
  if (amount === null || amount <= BigInt(0)) {
    return { ok: false, reason: "no-amount" };
  }
  const idle = toBigInt(from.idle);
  if (amount > idle) return { ok: false, reason: "over-idle", idle };
  return { ok: true, idle };
}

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

/** An amount as plain decimal text for an input: no grouping, full precision. */
export function formatPlainUnits(raw: bigint, decimals: number): string {
  const base = BigInt(10) ** BigInt(decimals);
  const whole = raw / base;
  const fraction = (raw % base)
    .toString()
    .padStart(decimals, "0")
    .replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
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
