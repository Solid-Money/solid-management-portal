import { describe, expect, it } from "vitest";
import {
  chainSymbol,
  checkBridge,
  formatPlainUnits,
  formatUnits,
  nativeGasSymbol,
  parseUnits,
  percentTextToBps,
  pickBridgeRoute,
  protocolWithdrawAmount,
  rescale,
  runningBridge,
  sharedWithdrawBps,
  vaultFundsByToken,
} from "@/lib/withdraw-queues";
import type {
  VaultFundsChain,
  VaultFundsRun,
  VaultFundsView,
} from "@/types/withdraw-queues";

const usdc = (whole: number) => BigInt(Math.round(whole * 1_000_000));

describe("sharedWithdrawBps", () => {
  it("takes the same share of every picked protocol to cover the target", () => {
    const deposits = [usdc(30_000), usdc(10_000)];
    const bps = sharedWithdrawBps(deposits, usdc(1_000));

    // 1,000 of 40,000 is 2.5%.
    expect(bps).toBe(250);
    const freed = deposits.reduce(
      (sum, d) => sum + protocolWithdrawAmount(d, bps!),
      BigInt(0)
    );
    expect(freed >= usdc(1_000)).toBe(true);
  });

  it("rounds up so rounding each protocol down never leaves it short", () => {
    const deposits = [BigInt(333), BigInt(333), BigInt(334)];
    const target = BigInt(7);
    const bps = sharedWithdrawBps(deposits, target)!;

    const freed = deposits.reduce(
      (sum, d) => sum + protocolWithdrawAmount(d, bps),
      BigInt(0)
    );
    expect(freed >= target).toBe(true);
  });

  it("caps at 100% when the picked protocols hold less than the target", () => {
    expect(sharedWithdrawBps([usdc(500)], usdc(1_000))).toBe(10_000);
  });

  it("has nothing to compute with no protocols or no target", () => {
    expect(sharedWithdrawBps([], usdc(1))).toBeNull();
    expect(sharedWithdrawBps([usdc(1)], BigInt(0))).toBeNull();
  });
});

describe("token amounts", () => {
  it("formats the smallest unit as whole tokens", () => {
    expect(formatUnits("6499510955", 6)).toBe("6,499.51");
    expect(formatUnits("3992190000", 6, 6)).toBe("3,992.19");
    expect(formatUnits("0", 6)).toBe("0");
    expect(formatUnits(null, 6)).toBe("—");
  });

  it("never shows a dust amount as zero", () => {
    expect(formatUnits("1", 6)).toBe("<0.01");
  });

  it("parses what an admin types, refusing more decimals than the token has", () => {
    expect(parseUnits("1,250.5", 6)).toBe(BigInt(1_250_500_000));
    expect(parseUnits("0.0000001", 6)).toBeNull();
    expect(parseUnits("abc", 6)).toBeNull();
  });

  it("writes an amount as plain input text at full precision", () => {
    expect(formatPlainUnits(BigInt("1250500000000000000000"), 18)).toBe("1250.5");
    expect(formatPlainUnits(BigInt(1), 18)).toBe("0.000000000000000001");
    expect(formatPlainUnits(BigInt(0), 6)).toBe("0");
  });

  it("rescales between decimals, rounding up so a shortfall is never understated", () => {
    expect(rescale(BigInt(1), 18, 6)).toBe(BigInt(1));
    expect(rescale(BigInt(1_500_000), 6, 18)).toBe(BigInt("1500000000000000000"));
  });

  it("reads a typed percentage as basis points", () => {
    expect(percentTextToBps("2.5")).toBe(250);
    expect(percentTextToBps("100")).toBe(10_000);
    expect(percentTextToBps("0")).toBeNull();
    expect(percentTextToBps("101")).toBeNull();
  });
});

// ---------- vault funds and bridges ----------

const fuse = (whole: number) => BigInt(whole) * BigInt(10) ** BigInt(18);

function chain(
  chainId: number,
  overrides: Partial<VaultFundsChain> = {}
): VaultFundsChain {
  return {
    chainId,
    vaultAddress: `0xvault${chainId}`,
    tokenAddress: `0xtoken${chainId}`,
    idle: "0",
    inboundInTransit: "0",
    bridgeSupported: true,
    ...overrides,
  };
}

function run(overrides: Partial<VaultFundsRun> = {}): VaultFundsRun {
  return {
    id: "run-1",
    kind: "bridge",
    tokenId: "sofuse",
    startedAt: "2026-12-15T10:00:00.000Z",
    finishedAt: null,
    status: "running",
    adminEmail: "admin@example.com",
    summary: "Bridge 1 WFUSE from chain 122 to chain 8453",
    detail: [],
    ...overrides,
  };
}

function funds(overrides: Partial<VaultFundsView> = {}): VaultFundsView {
  return {
    chainId: 122,
    vaultAddress: "0xvault122",
    tokenId: "sofuse",
    symbol: "WFUSE",
    vaultTokenSymbol: "soFUSE",
    decimals: 18,
    isPaused: false,
    chains: [chain(122), chain(8453)],
    protocols: [],
    runs: [],
    ...overrides,
  };
}

describe("vaultFundsByToken", () => {
  it("shows a token two queues share once, with each chain's in-transit from the queue that knows it", () => {
    // An older backend reads in-transit only on the queue's own chain.
    const fuseQueue = funds({
      chainId: 122,
      chains: [
        chain(122, { idle: fuse(100).toString(), inboundInTransit: "0" }),
        chain(8453, { idle: fuse(5).toString(), inboundInTransit: null }),
      ],
    });
    const baseQueue = funds({
      chainId: 8453,
      vaultAddress: "0xvault8453",
      chains: [
        chain(122, { idle: fuse(100).toString(), inboundInTransit: null }),
        chain(8453, {
          idle: fuse(5).toString(),
          inboundInTransit: fuse(7).toString(),
        }),
      ],
    });

    const merged = vaultFundsByToken([
      { funds: fuseQueue },
      { funds: baseQueue },
    ]);

    expect(merged).toHaveLength(1);
    expect(merged[0].chains.map((c) => [c.chainId, c.inboundInTransit])).toEqual([
      [122, "0"],
      [8453, fuse(7).toString()],
    ]);
    expect(merged[0].chains[0].idle).toBe(fuse(100).toString());
  });

  it("keeps an in-transit no copy knows as unknown, also when the field is left out", () => {
    const { inboundInTransit: _omitted, ...withoutTransit } = chain(8453);
    void _omitted;
    const merged = vaultFundsByToken([
      { funds: funds({ chains: [chain(122), withoutTransit] }) },
    ]);

    expect(merged[0].chains[1].inboundInTransit).toBeNull();
  });

  it("lists every run once, newest first, and skips queues without funds", () => {
    const older = run({ id: "a", startedAt: "2026-12-14T00:00:00.000Z" });
    const newer = run({ id: "b", startedAt: "2026-12-15T00:00:00.000Z" });

    const merged = vaultFundsByToken([
      { funds: funds({ runs: [older] }) },
      { funds: null },
      { funds: funds({ runs: [newer, older] }) },
    ]);

    expect(merged[0].runs.map((r) => r.id)).toEqual(["b", "a"]);
  });

  it("keeps separate tokens apart, in the order of their first queue", () => {
    const merged = vaultFundsByToken([
      { funds: funds({ tokenId: "soeth" }) },
      { funds: funds({ tokenId: "sofuse" }) },
      { funds: funds({ tokenId: "soeth" }) },
    ]);

    expect(merged.map((f) => f.tokenId)).toEqual(["soeth", "sofuse"]);
  });
});

describe("chain labels", () => {
  it("uses the chain's own symbol when the backend sends one", () => {
    const view = funds({
      chains: [chain(122), chain(8453, { symbol: "FUSE" })],
    });

    expect(chainSymbol(view, 8453)).toBe("FUSE");
    expect(chainSymbol(view, 122)).toBe("WFUSE");
  });

  it("names the coin each chain's bridge fee is paid in", () => {
    expect(nativeGasSymbol(122)).toBe("FUSE");
    expect(nativeGasSymbol(8453)).toBe("ETH");
    expect(nativeGasSymbol(999)).toBe("native gas");
  });
});

describe("runningBridge", () => {
  it("finds a running bridge, not a running withdraw or a finished bridge", () => {
    expect(runningBridge({ runs: [run({ kind: "withdraw" })] })).toBeNull();
    expect(runningBridge({ runs: [run({ status: "success" })] })).toBeNull();
    expect(runningBridge({ runs: [run()] })?.id).toBe("run-1");
  });
});

describe("pickBridgeRoute", () => {
  const view = funds({
    chains: [
      chain(1, { idle: fuse(3).toString() }),
      chain(122, { idle: fuse(100).toString() }),
      chain(8453, { idle: fuse(5).toString() }),
      chain(42161, { idle: fuse(50).toString(), bridgeSupported: false }),
    ],
  });

  it("defaults to the bridgeable chain with the most idle, into the first other one", () => {
    const route = pickBridgeRoute(view, { fromChain: null, toChain: null });

    expect(route.fromChain).toBe(122);
    expect(route.toChain).toBe(1);
    expect(route.sources.map((c) => c.chainId)).toEqual([1, 122, 8453]);
    expect(route.destinations.map((c) => c.chainId)).toEqual([1, 8453]);
  });

  it("keeps the admin's picks, either way round", () => {
    expect(
      pickBridgeRoute(view, { fromChain: 8453, toChain: 122 })
    ).toMatchObject({ fromChain: 8453, toChain: 122 });
    expect(
      pickBridgeRoute(view, { fromChain: 122, toChain: 8453 })
    ).toMatchObject({ fromChain: 122, toChain: 8453 });
  });

  it("drops a pick that is no longer bridgeable, and never routes a chain to itself", () => {
    expect(
      pickBridgeRoute(view, { fromChain: 42161, toChain: 122 })
    ).toMatchObject({ fromChain: 122, toChain: 1 });
    expect(
      pickBridgeRoute(view, { fromChain: 8453, toChain: 8453 })
    ).toMatchObject({ fromChain: 8453, toChain: 1 });
  });

  it("with a locked destination offers only other chains holding idle funds", () => {
    const route = pickBridgeRoute(
      funds({
        chains: [
          chain(1, { idle: "0" }),
          chain(122, { idle: fuse(100).toString() }),
          chain(8453, { idle: fuse(5).toString() }),
        ],
      }),
      { fromChain: null, toChain: null },
      8453
    );

    expect(route.sources.map((c) => c.chainId)).toEqual([122]);
    expect(route).toMatchObject({ fromChain: 122, toChain: 8453 });
  });

  it("has no route when fewer than two chains are bridgeable", () => {
    const route = pickBridgeRoute(
      funds({ chains: [chain(122), chain(8453, { bridgeSupported: false })] }),
      { fromChain: null, toChain: null }
    );

    expect(route.toChain).toBeNull();
  });
});

describe("checkBridge", () => {
  const view = funds({
    chains: [
      chain(122, { idle: fuse(100).toString() }),
      chain(8453, { idle: fuse(5).toString() }),
    ],
  });

  it("lets a bridge in either direction through up to the source's idle", () => {
    expect(checkBridge(view, 122, 8453, fuse(100))).toEqual({
      ok: true,
      idle: fuse(100),
    });
    expect(checkBridge(view, 8453, 122, fuse(5)).ok).toBe(true);
  });

  it("refuses more than the source holds idle", () => {
    expect(checkBridge(view, 8453, 122, fuse(6))).toEqual({
      ok: false,
      reason: "over-idle",
      idle: fuse(5),
    });
  });

  it("refuses a missing or zero amount", () => {
    expect(checkBridge(view, 122, 8453, null)).toMatchObject({
      reason: "no-amount",
    });
    expect(checkBridge(view, 122, 8453, BigInt(0))).toMatchObject({
      reason: "no-amount",
    });
  });

  it("refuses the same chain twice and a chain without a bridge", () => {
    expect(checkBridge(view, 122, 122, fuse(1))).toMatchObject({
      reason: "no-route",
    });
    expect(checkBridge(view, null, 8453, fuse(1))).toMatchObject({
      reason: "no-route",
    });
    expect(
      checkBridge(
        funds({ chains: [chain(122), chain(8453, { bridgeSupported: false })] }),
        122,
        8453,
        fuse(1)
      )
    ).toMatchObject({ reason: "no-route" });
  });

  it("waits while funds are already on their way to the destination, not the source", () => {
    const landing = funds({
      chains: [
        chain(122, { idle: fuse(100).toString() }),
        chain(8453, { idle: "0", inboundInTransit: fuse(7).toString() }),
      ],
    });

    expect(checkBridge(landing, 122, 8453, fuse(1))).toEqual({
      ok: false,
      reason: "in-transit",
      inTransit: fuse(7),
    });
    expect(checkBridge(landing, 8453, 122, BigInt(0))).toMatchObject({
      reason: "no-amount",
    });
  });

  it("waits while a bridge for the token runs, before looking at the amount", () => {
    expect(
      checkBridge({ ...view, runs: [run()] }, 122, 8453, null)
    ).toMatchObject({ reason: "running" });
  });

  it("does not block on an in-transit the backend does not report", () => {
    const unknown = funds({
      chains: [
        chain(122, { idle: fuse(100).toString() }),
        chain(8453, { inboundInTransit: null }),
      ],
    });

    expect(checkBridge(unknown, 122, 8453, fuse(1)).ok).toBe(true);
  });
});
