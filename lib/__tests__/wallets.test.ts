import { describe, expect, it, vi } from "vitest";
import {
  WALLET_ASSETS,
  autoRefillKey,
  exactAmount,
  monitoredAssets,
  percentOf,
  readChainAsset,
  redTokens,
  subtractDecimal,
  topUpAmount,
  topUpExact,
  waitingCount,
  waitingOn,
  waitingOnLabel,
} from "@/lib/wallets";
import type {
  ChainBalance,
  WalletInfo,
  WalletPayoutQueueItem,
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

describe("the payout queue", () => {
  const fuseRow: ChainBalance = {
    ...baseRow,
    chainId: 122,
    chainName: "Fuse",
    gasTokenSymbol: "FUSE",
  };
  const wallets = [
    {
      name: "Cashback Payout Wallet",
      description: "",
      address: "0xpay",
      chains: [baseRow, fuseRow],
    },
  ] as WalletInfo[];
  const item = (
    over: Partial<WalletPayoutQueueItem> = {}
  ): WalletPayoutQueueItem => ({
    walletName: "Cashback Payout Wallet",
    source: "cashback_payout",
    tokens: [
      { chainId: 8453, asset: "soUSD" },
      { chainId: 122, asset: "soUSD" },
    ],
    userId: "user-1",
    action: "Card cashback (soUSD)",
    waitingSince: "2026-11-20T00:00:00.000Z",
    cause: "holds 1 soUSD but needs 4",
    ...over,
  });

  it("lists a payout under every token that can pay it", () => {
    const items = [item()];
    expect(waitingOn(items, "Cashback Payout Wallet", 8453, "soUSD")).toEqual(
      items
    );
    expect(waitingOn(items, "Cashback Payout Wallet", 122, "soUSD")).toEqual(
      items
    );
    expect(waitingOn(items, "Cashback Payout Wallet", 8453, "soEUR")).toEqual(
      []
    );
    expect(waitingOn(items, "Card Refund Payout Wallet", 8453, "soUSD")).toEqual(
      []
    );
  });

  it("counts people, not payouts, unless nobody is named", () => {
    expect(waitingCount([item(), item(), item({ userId: "user-2" })])).toBe(
      "2 users"
    );
    expect(waitingCount([item()])).toBe("1 user");
    expect(
      waitingCount([item({ userId: undefined }), item({ userId: undefined })])
    ).toBe("2 payouts");
  });

  it("says what it waits on in the board's own names", () => {
    expect(waitingOnLabel(wallets, item())).toBe("soUSD on Base or Fuse");
    expect(
      waitingOnLabel(
        wallets,
        item({ tokens: [{ chainId: 122, asset: "gas" }] })
      )
    ).toBe("FUSE on Fuse");
    expect(
      waitingOnLabel(
        wallets,
        item({
          tokens: [
            { chainId: 8453, asset: "USDC" },
            { chainId: 8453, asset: "EURC" },
          ],
        })
      )
    ).toBe("USDC on Base or EURC on Base");
    // Before the balances load, still readable.
    expect(waitingOnLabel(undefined, item())).toBe(
      "soUSD on chain 8453 or chain 122"
    );
  });
});
