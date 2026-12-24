import { describe, expect, it } from "vitest";
import { foldDepositSiblings } from "@/lib/deposit-siblings";
import { ActivityGroup, groupTransactionsByTime } from "@/lib/utils";
import { Activity, TransactionStatus, TransactionType } from "@/types";

const row = (overrides: Partial<Activity>): Activity => ({
  id: overrides.clientTxId ?? "id",
  _id: overrides.clientTxId ?? "id",
  type: TransactionType.DEPOSIT,
  amount: "1",
  symbol: "USDC",
  status: TransactionStatus.SUCCESS,
  createdAt: "2026-11-27T19:40:07.774Z",
  timestamp: "1795808407",
  ...overrides,
});

describe("foldDepositSiblings", () => {
  const deposit = row({
    clientTxId: "mwzdyj3l-z3y6upcl",
    title: "Deposit USDC",
  });

  it("shows a savings deposit once, as its deposit row", () => {
    const ids = foldDepositSiblings([
      deposit,
      row({
        clientTxId: "mwzdyj3l-z3y6upcl_savings",
        title: "Deposit soUSD to Savings",
        symbol: "soUSD",
      }),
    ]).map((activity) => activity.clientTxId);

    expect(ids).toEqual(["mwzdyj3l-z3y6upcl"]);
  });

  it("shows a card deposit once, as its deposit row", () => {
    const ids = foldDepositSiblings([
      row({ clientTxId: "trk-1", type: TransactionType.CARD_DEPOSIT }),
      row({ clientTxId: "trk-1_card", type: TransactionType.CARD_DEPOSIT }),
    ]).map((activity) => activity.clientTxId);

    expect(ids).toEqual(["trk-1"]);
  });

  it("keeps a _savings row whose deposit row is not there", () => {
    expect(
      foldDepositSiblings([row({ clientTxId: "other_savings" })]),
    ).toHaveLength(1);
  });

  it("leaves out a deposit's delivery leg", () => {
    const delivery = row({
      clientTxId: "blockscout_8453_0xba65_incoming",
      type: TransactionType.RECEIVE,
      metadata: {
        transferContext: {
          kind: "deposit_delivery",
          linkedClientTxId: "direct_deposit_1",
        },
      },
    });

    expect(foldDepositSiblings([delivery])).toHaveLength(0);
  });

  it("shows a cross-chain swap once, not again as its delivered output", () => {
    const ids = foldDepositSiblings([
      row({
        clientTxId: "mwwhfumm-lpd84sf1",
        type: TransactionType.SWAP,
        metadata: { destinationTxHash: "0xF2F6" },
      }),
      row({
        clientTxId: "blockscout_122_0xf2f6_incoming",
        type: TransactionType.RECEIVE,
        hash: "0xf2f6",
      }),
    ]).map((activity) => activity.clientTxId);

    expect(ids).toEqual(["mwwhfumm-lpd84sf1"]);
  });

  it("folds only in the user view; the admin view lists every row", () => {
    const savings = row({ clientTxId: "mwzdyj3l-z3y6upcl_savings" });
    const count = (showStuck: boolean) =>
      groupTransactionsByTime([deposit, savings], showStuck).filter(
        (item) => item.type !== ActivityGroup.HEADER,
      ).length;

    expect(count(true)).toBe(2);
    expect(count(false)).toBe(1);
  });
});
