import { describe, expect, it, vi } from "vitest";
import {
  WALLET_ASSETS,
  autoRefillKey,
  exactAmount,
  forecastWording,
  lowGas,
  monitoredAssets,
  percentOf,
  plainDecimal,
  readChainAsset,
  redTokens,
  refillAmount,
  savedFullApplies,
  subtractDecimal,
  topUpAmount,
  topUpExact,
} from "@/lib/wallets";
import type {
  ChainBalance,
  WalletForecastEstimate,
  WalletInfo,
} from "@/types";

// `@/lib/wallets` imports the API client, which starts Firebase on load; the
// helpers under test never call it. (Hoisted above the imports by vitest.)
vi.mock("@/lib/api", () => ({ default: {} }));

/** The Cashback Payout Wallet's Base row: soEUR plus ETH gas. */
const baseRow: ChainBalance = {
  chainId: 8453,
  chainName: "Base",
  gasBalance: "0.05",
  gasThreshold: "0.01",
  gasStatus: "OK",
  gasTokenSymbol: "ETH",
  usdcBalance: "0",
  usdcThreshold: "0",
  usdcStatus: "N/A",
  usdcAddress: "",
  soEurBalance: "1250.5",
  soEurThreshold: "500",
  soEurStatus: "OK",
  soEurAddress: "0xsoeur",
  needsTopUp: false,
};

describe("soEUR on a chain row", () => {
  it("is a tracked asset", () => {
    expect(WALLET_ASSETS).toContain("soEUR");
  });

  it("reads balance, threshold, status and token from the soEUR fields", () => {
    expect(readChainAsset(baseRow, "soEUR")).toEqual({
      asset: "soEUR",
      label: "soEUR",
      balance: "1250.5",
      threshold: "500",
      status: "OK",
      tokenAddress: "0xsoeur",
    });
  });

  it("is not monitored on a row that does not carry it", () => {
    const fuseRow: ChainBalance = {
      ...baseRow,
      chainId: 122,
      soEurBalance: undefined,
      soEurThreshold: undefined,
      soEurStatus: undefined,
      soEurAddress: undefined,
      soUsdBalance: "900",
      soUsdThreshold: "100",
      soUsdStatus: "OK",
    };

    expect(readChainAsset(fuseRow, "soEUR").status).toBe("N/A");
    expect(monitoredAssets(fuseRow).map((reading) => reading.asset)).toEqual(
      ["gas", "soUSD"]
    );
  });

  it("is listed with the other monitored assets, apart from soUSD", () => {
    expect(monitoredAssets(baseRow).map((reading) => reading.asset)).toEqual([
      "gas",
      "soEUR",
    ]);
  });
});

describe("FUSE on a chain row", () => {
  /** The Cashback Asset Payout Wallet's Base row: ETH gas, USDC and FUSE. */
  const claimsRow: ChainBalance = {
    ...baseRow,
    usdcBalance: "900",
    usdcThreshold: "1000",
    usdcStatus: "OK",
    usdcAddress: "0xusdc",
    soEurBalance: undefined,
    soEurThreshold: undefined,
    soEurStatus: undefined,
    soEurAddress: undefined,
    fuseBalance: "0.0",
    fuseThreshold: "150000",
    fuseStatus: "CRITICAL",
    fuseAddress: "0xfuse",
    percents: { FUSE: 0 },
    needsTopUp: true,
  };

  it("is a tracked asset", () => {
    expect(WALLET_ASSETS).toContain("FUSE");
  });

  it("reads balance, threshold, status and token from the FUSE fields", () => {
    expect(readChainAsset(claimsRow, "FUSE")).toEqual({
      asset: "FUSE",
      label: "FUSE",
      balance: "0.0",
      threshold: "150000",
      status: "CRITICAL",
      tokenAddress: "0xfuse",
    });
  });

  it("is listed after the wallet's gas and USDC, and is red when empty", () => {
    expect(monitoredAssets(claimsRow).map((reading) => reading.asset)).toEqual([
      "gas",
      "USDC",
      "FUSE",
    ]);
    expect(percentOf(claimsRow, readChainAsset(claimsRow, "FUSE"))).toBe(0);
    expect(topUpAmount(readChainAsset(claimsRow, "FUSE"))).toBe(150000);
  });

  it("is not monitored on a row from a backend that does not send it", () => {
    expect(readChainAsset(baseRow, "FUSE").status).toBe("N/A");
    expect(monitoredAssets(baseRow).map((reading) => reading.asset)).toEqual([
      "gas",
      "soEUR",
    ]);
  });
});

describe("a token's level", () => {
  it("takes the backend's percent when it sends one", () => {
    const row = { ...baseRow, percents: { soEUR: 12.5 } };
    expect(percentOf(row, readChainAsset(row, "soEUR"))).toBe(12.5);
  });

  it("works it out, rounded down to a tenth, for a backend that predates it", () => {
    // 1250.5 of 500 is 250.1%.
    expect(percentOf(baseRow, readChainAsset(baseRow, "soEUR"))).toBe(250.1);
    const low = { ...baseRow, soEurBalance: "33.33", soEurThreshold: "1000" };
    expect(percentOf(low, readChainAsset(low, "soEUR"))).toBe(3.3);
    // Float division puts this a hair under 10%.
    const line = { ...baseRow, soEurBalance: "0.3", soEurThreshold: "3" };
    expect(percentOf(line, readChainAsset(line, "soEUR"))).toBe(10);
  });

  it("reads a token with no full amount as full rather than empty", () => {
    const unset = { ...baseRow, soEurThreshold: "0" };
    expect(percentOf(unset, readChainAsset(unset, "soEUR"))).toBe(100);
  });
});

describe("what brings a token back to full", () => {
  it("is the gap to its full amount", () => {
    const low = { ...baseRow, soEurBalance: "40", soEurThreshold: "500" };
    expect(topUpAmount(readChainAsset(low, "soEUR"))).toBe(460);
  });

  it("is never negative", () => {
    expect(topUpAmount(readChainAsset(baseRow, "soEUR"))).toBe(0);
    expect(topUpExact(readChainAsset(baseRow, "soEUR"))).toBe("0");
  });

  it("is exact, so the amount copied is the amount a send form takes", () => {
    const gas = { ...baseRow, gasBalance: "0.1", gasThreshold: "0.3" };
    // Float subtraction gives 0.19999999999999998.
    expect(topUpExact(readChainAsset(gas, "gas"))).toBe("0.2");
    expect(subtractDecimal("1000", "0.000000000000000001")).toBe(
      "999.999999999999999999"
    );
    expect(subtractDecimal("5", "5.0")).toBe("0");
    expect(subtractDecimal("12.50", "0.5")).toBe("12");
  });
});

describe("the manual Refill queue", () => {
  const wallet = (
    name: string,
    chains: ChainBalance[],
    active?: boolean
  ): WalletInfo => ({
    name,
    description: "",
    address: "0xabc",
    ...(active === undefined ? {} : { active }),
    chains,
  });
  const red = (percent: number): ChainBalance => ({
    ...baseRow,
    soEurBalance: String(percent * 5),
    soEurThreshold: "500",
    soEurStatus: "CRITICAL",
    percents: { soEUR: percent },
  });

  it("holds only red tokens on active wallets, emptiest first", () => {
    const queue = redTokens([
      wallet("A", [red(8)]),
      wallet("B", [baseRow]),
      wallet("C", [red(2)]),
      wallet("Off", [red(1)], false),
    ]);

    expect(queue.map((item) => [item.wallet.name, item.percent])).toEqual([
      ["C", 2],
      ["A", 8],
    ]);
    expect(queue[0].amount).toBe("490");
  });
});

describe("a token's auto-refill switch", () => {
  it("is keyed the way the backend stores it", () => {
    expect(autoRefillKey("Paymaster (Base)", 8453, "gas")).toBe(
      "Paymaster (Base):8453:gas"
    );
  });
});

describe("an amount in the History trail", () => {
  it("is shown digit for digit, so a small change never reads as none", () => {
    expect(exactAmount("1000.1")).toBe("1,000.1");
    expect(exactAmount("1000.2")).toBe("1,000.2");
    expect(exactAmount("1000.000000000000000001")).toBe(
      "1,000.000000000000000001"
    );
    expect(exactAmount("1000.000000000000000002")).toBe(
      "1,000.000000000000000002"
    );
  });

  it("drops trailing zeros and groups thousands", () => {
    expect(exactAmount("1234567.500")).toBe("1,234,567.5");
    expect(exactAmount("0.05")).toBe("0.05");
    expect(exactAmount("12")).toBe("12");
  });

  it("leaves anything that is not a plain decimal as it is", () => {
    expect(exactAmount(undefined)).toBe("—");
    expect(exactAmount("n/a")).toBe("n/a");
  });
});

describe("a token judged by a payout estimate", () => {
  const estimate: WalletForecastEstimate = {
    available: true,
    kind: "cashback_asset_claims",
    hours: 24,
    readyNow: "4625.0",
    expected: "1700.5",
    expectedParts: {
      cardCashback: "90.0",
      otherRewards: "47.5",
      heldReleased: "1563.0",
      awaitingPrice: "0.0",
    },
    need: "6325.5",
    balance: "4000.0",
    send: "2326.0",
    savedFull: "1000.0",
  };
  const usdcRow: ChainBalance = {
    ...baseRow,
    usdcBalance: "4000.0",
    usdcThreshold: "6325.5",
    usdcStatus: "CRITICAL",
    usdcAddress: "0xusdc",
    soEurBalance: undefined,
    soEurThreshold: undefined,
    soEurStatus: undefined,
    percents: { USDC: 63.2 },
    forecasts: { USDC: estimate },
  };

  it("is sent the estimate's figure, the one Slack and auto-refill use", () => {
    expect(refillAmount(usdcRow, readChainAsset(usdcRow, "USDC"))).toBe("2326");
  });

  it("is sent back to full when its estimate is unavailable", () => {
    const row: ChainBalance = {
      ...usdcRow,
      usdcThreshold: "1000",
      usdcBalance: "100",
      forecasts: {
        USDC: {
          available: false,
          kind: "cashback_asset_claims",
          hours: 24,
          reason: "The estimate could not be worked out just now.",
        },
      },
    };
    expect(refillAmount(row, readChainAsset(row, "USDC"))).toBe("900");
  });

  it("is queued for Refill with that figure", () => {
    const [item] = redTokens([
      { name: "Cashback Asset Payout Wallet", description: "", address: "0x1", chains: [usdcRow] },
    ]);
    expect(item.amount).toBe("2326");
  });

  it("is sent its own estimate's figure for FUSE, in FUSE, beside the USDC", () => {
    const row: ChainBalance = {
      ...usdcRow,
      fuseBalance: "140000.0",
      fuseThreshold: "210000.0",
      fuseStatus: "CRITICAL",
      fuseAddress: "0xfuse",
      percents: { USDC: 63.2, FUSE: 66.6 },
      forecasts: {
        USDC: estimate,
        FUSE: {
          ...estimate,
          readyNow: "180000.0",
          expected: "30000.0",
          need: "210000.0",
          balance: "140000.0",
          send: "70000.0",
          savedFull: "150000.0",
        },
      },
    };
    expect(refillAmount(row, readChainAsset(row, "FUSE"))).toBe("70000");
    expect(refillAmount(row, readChainAsset(row, "USDC"))).toBe("2326");
  });

  it("reads amounts without a trailing .0", () => {
    expect(plainDecimal("9687.0")).toBe("9687");
    expect(plainDecimal("12.50")).toBe("12.5");
    expect(plainDecimal("0.000100")).toBe("0.0001");
    expect(plainDecimal("42")).toBe("42");
  });
});

describe("a card refund estimate", () => {
  // 16 Dec, ~10:00 UTC: 16 euro refunds (€2,818) waiting, €3,011 on the
  // busiest day of the last two weeks, 1.59 EURC in the wallet.
  const refunds: WalletForecastEstimate = {
    available: true,
    kind: "card_refunds",
    hours: 24,
    readyNow: "2818.0",
    readyNowCount: 16,
    expected: "3011.0",
    expectedParts: { busiestRefunds: "3011.0" },
    lookbackDays: 14,
    need: "5829.0",
    balance: "1.59",
    send: "5828.0",
    savedFull: "5000.0",
    savedFullRole: "fallback",
  };

  it("reads as refunds waiting and the busiest day, not as claims", () => {
    const wording = forecastWording(refunds);
    expect(wording.readyNow).toBe("Refunds waiting to be paid (16)");
    expect(wording.expected).toBe("Refunds expected in the next 24 hours");
    expect(wording.shortNow).toBe("not enough for the refunds already waiting");
    expect(wording.parts).toEqual([
      {
        key: "busiestRefunds",
        label: "Busiest 24 hours of the last 14 days",
        amount: "3011.0",
      },
    ]);
  });

  it("never tops up to the saved full amount, which is only a fallback", () => {
    expect(savedFullApplies({ ...refunds, need: "100.0" })).toBe(false);
  });

  it("keeps the cashback estimate's floor, and its wording", () => {
    const claims: WalletForecastEstimate = {
      ...refunds,
      kind: "cashback_asset_claims",
      expectedParts: { cardCashback: "90.0", otherRewards: "0.0" },
      need: "500.0",
      savedFull: "1000.0",
      savedFullRole: undefined,
    };
    expect(savedFullApplies(claims)).toBe(true);
    const wording = forecastWording(claims);
    expect(wording.readyNow).toBe("Ready to claim now");
    // A part at 0 is left out.
    expect(wording.parts.map((part) => part.key)).toEqual(["cardCashback"]);
  });

  it("flags the chain's gas when it is yellow or red", () => {
    const low: ChainBalance = {
      ...baseRow,
      gasBalance: "0.0043",
      gasThreshold: "0.025",
      gasStatus: "LOW",
    };
    expect(lowGas(low)).toMatchObject({
      label: "ETH",
      balance: "0.0043",
      threshold: "0.025",
    });
    expect(lowGas(baseRow)).toBeUndefined();
  });
});
