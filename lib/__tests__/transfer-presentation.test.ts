import { describe, expect, it } from "vitest";
import {
  buildCounterpartyNames,
  getTransferTitle,
} from "@/lib/transfer-presentation";
import { TransactionStatus, TransactionType } from "@/types";

const SAFE = "0x000acc8042ea362149ce2b2709fc497b6505634e";
const OWN_WALLET = "0x63a61a31f087295a2b3fbe6f546913ccbe8127e8";
const CASHBACK_WALLET = "0x867898c447effd26530c84993c48b2a2a7e9646c";

describe("getTransferTitle with the user's counterparty names", () => {
  const names = buildCounterpartyNames([
    { address: OWN_WALLET, name: "Mine", kind: "contact" },
    { address: CASHBACK_WALLET, name: "Solid Cashback", kind: "solid" },
  ]);

  it("names a receive from the user's own wallet as the app does", () => {
    expect(
      getTransferTitle(
        {
          type: TransactionType.RECEIVE,
          title: "Receive USDC",
          status: TransactionStatus.SUCCESS,
          fromAddress: OWN_WALLET.toUpperCase().replace("0X", "0x"),
          toAddress: SAFE,
        },
        names,
      ),
    ).toBe("Received from Mine");
  });

  it("names a send to one of Solid's wallets", () => {
    expect(
      getTransferTitle(
        {
          type: TransactionType.SEND,
          title: "Send 1700 soUSD",
          status: TransactionStatus.SUCCESS,
          fromAddress: SAFE,
          toAddress: CASHBACK_WALLET,
        },
        names,
      ),
    ).toBe("Sent to Solid Cashback");
  });

  it("falls back to the short address without names", () => {
    expect(
      getTransferTitle({
        type: TransactionType.SEND,
        title: "Send USDC",
        status: TransactionStatus.SUCCESS,
        toAddress: CASHBACK_WALLET,
      }),
    ).toBe("Sent to 0x8678...646c");
  });
});

describe("getTransferTitle for a mint", () => {
  it('says what arrived rather than "Received from 0x0000...0000"', () => {
    expect(
      getTransferTitle({
        type: TransactionType.RECEIVE,
        title: "Receive USDC.E",
        symbol: "USDC.E",
        status: TransactionStatus.SUCCESS,
        fromAddress: "0x0000000000000000000000000000000000000000",
        toAddress: SAFE,
      }),
    ).toBe("Received USDC.e");
  });
});

describe("buildCounterpartyNames", () => {
  it("skips anything malformed rather than rendering it", () => {
    const names = buildCounterpartyNames([
      { address: OWN_WALLET, name: "  " },
      { name: "No address" },
      null,
      "0x123",
      { address: CASHBACK_WALLET, name: 42 },
    ]);
    expect(names.size).toBe(0);
  });

  it("copes with a response that is not a list", () => {
    expect(buildCounterpartyNames({ data: [] }).size).toBe(0);
    expect(buildCounterpartyNames(undefined).size).toBe(0);
  });
});
