import { describe, expect, it } from "vitest";
import {
  STUCK_SEND_ACTIONS,
  STUCK_SEND_OUTCOMES,
  shortTxHash,
  stuckSendAge,
  stuckSendConfirmable,
} from "@/lib/stuck-cashback-sends";
import type { StuckSendPreview } from "@/types";

const NOW = Date.parse("2026-12-16T12:00:00.000Z");

const preview = (overrides: Partial<StuckSendPreview>): StuckSendPreview => ({
  cashbackId: "6b0496e6049a9465adb84595",
  userId: "6ad7bb5e3f5d10eec08fbb8a",
  transactionId: "tx-1",
  currency: "USD",
  token: "soUSD",
  status: "Escrowed",
  markedAt: "2026-12-07T10:00:00.000Z",
  shares: "41.419047",
  expectedAmount: "41.419047",
  debtsTaken: "0.0",
  payoutWallet: null,
  userAddress: null,
  searched: [],
  transfers: [],
  outcome: "unclear",
  action: null,
  transfer: null,
  reasons: [],
  rate: null,
  confirmation: null,
  checkedAt: "2026-12-16T12:00:00.000Z",
  ...overrides,
});

describe("stuckSendAge", () => {
  it("reads in minutes, then hours, then days", () => {
    expect(stuckSendAge("2026-12-16T11:59:00.000Z", NOW)).toBe("1 minute");
    expect(stuckSendAge("2026-12-16T11:20:00.000Z", NOW)).toBe("40 minutes");
    expect(stuckSendAge("2026-12-16T07:00:00.000Z", NOW)).toBe("5 hours");
    expect(stuckSendAge("2026-12-15T00:00:00.000Z", NOW)).toBe("36 hours");
    expect(stuckSendAge("2026-12-07T10:00:00.000Z", NOW)).toBe("9 days");
  });

  it("never reads negative when the clocks disagree", () => {
    expect(stuckSendAge("2026-12-16T12:05:00.000Z", NOW)).toBe("0 minutes");
  });
});

describe("stuckSendConfirmable", () => {
  it("is the action the check offered and its code", () => {
    expect(
      stuckSendConfirmable(
        preview({
          outcome: "sent",
          action: "close_paid",
          confirmation: "0123456789abcdef0123456789abcdef",
        }),
      ),
    ).toEqual({
      action: "close_paid",
      confirmation: "0123456789abcdef0123456789abcdef",
    });
  });

  it("is nothing when the check offered nothing, or has not answered", () => {
    expect(stuckSendConfirmable(preview({}))).toBeNull();
    expect(
      stuckSendConfirmable(preview({ action: "release", confirmation: null })),
    ).toBeNull();
    expect(stuckSendConfirmable(undefined)).toBeNull();
  });
});

describe("labels", () => {
  it("names every outcome and action", () => {
    expect(Object.keys(STUCK_SEND_OUTCOMES).sort()).toEqual([
      "not_sent",
      "sent",
      "unclear",
    ]);
    expect(STUCK_SEND_ACTIONS.close_paid.button).toBe("Close as paid");
    expect(STUCK_SEND_ACTIONS.release.button).toBe("Release to pay again");
  });
});

describe("shortTxHash", () => {
  it("shortens a transaction hash and leaves anything else alone", () => {
    expect(
      shortTxHash(
        "0x025a2c8c002e45f03c3921e01ae081df438427757f820dfa45ef8ad2a35a041a",
      ),
    ).toBe("0x025a2c8c…5a041a");
    expect(shortTxHash("pending")).toBe("pending");
  });
});
