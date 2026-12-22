import { describe, expect, it } from "vitest";
import {
  formatTopupMoney,
  walletTopupCardCharge,
  walletTopupMethodLabel,
  walletTopupPayoutLabel,
  walletTopupPayoutUrl,
  walletTopupPayoutVariant,
  walletTopupReceives,
  walletTopupStatusLabel,
  walletTopupStatusVariant,
  walletTopupWirexOutcome,
} from "@/lib/wallet-topups";
import type { WalletTopup } from "@/types";

/** One of the production attempts: €50 as EURC, declined at the card step. */
const topup = (overrides: Partial<WalletTopup> = {}): WalletTopup => ({
  id: "6b07f98d3c119708f6d6be34",
  estimationId: "d83c320d-c047-474b-bee5-2f624c694f92",
  userId: "687e21b78b578d8b299c5485",
  username: "mark",
  email: "mark@example.com",
  paymentMethod: "apple_pay",
  platform: "ios",
  currency: "EUR",
  amount: "50.00",
  payoutToken: "EURC",
  sourceAmount: "51.75",
  sourceCurrency: "EUR",
  feeAmount: "1.75",
  feeCurrency: "EUR",
  provider: "Nuvei",
  status: "failed",
  wirexStatus: "Failed",
  wirexStatusReason: "provider_failed",
  activitySteps: [
    { type: "Initiated", status: "Completed" },
    { type: "CardIn", status: "Failed" },
    { type: "Review", status: "Failed" },
  ],
  reviewReason: null,
  reviewDetail: null,
  payoutStatus: "none",
  payoutTxHash: null,
  lastError: null,
  walletAddress: null,
  safeAddress: null,
  quoteExpiresAt: null,
  wirexCreatedAt: null,
  paidAt: null,
  createdAt: "2026-11-26T09:19:09.672Z",
  updatedAt: null,
  ...overrides,
});

describe("status", () => {
  it("colours what happened, with nothing charged reading as muted", () => {
    expect(walletTopupStatusVariant("completed")).toBe("success");
    expect(walletTopupStatusVariant("failed")).toBe("danger");
    expect(walletTopupStatusVariant("review")).toBe("warning");
    expect(walletTopupStatusVariant("pending")).toBe("info");
    expect(walletTopupStatusVariant("expired")).toBe("muted");
    expect(walletTopupStatusVariant("quoted")).toBe("muted");
  });

  it("names a status as the filter does, and passes an unknown one through", () => {
    expect(walletTopupStatusLabel("expired")).toBe("Expired unpaid");
    expect(walletTopupStatusLabel("review")).toBe("In review");
    expect(walletTopupStatusLabel("something-new")).toBe("something-new");
    expect(walletTopupStatusLabel(null)).toBe("Unknown");
  });
});

describe("payout", () => {
  it("says nothing when nothing is owed", () => {
    expect(walletTopupPayoutLabel("none")).toBeNull();
    expect(walletTopupPayoutLabel("paid")).toBe("Paid");
    expect(walletTopupPayoutLabel("held")).toBe("Held (payouts off)");
    expect(walletTopupPayoutVariant("failed")).toBe("danger");
  });

  it("links the payout on Basescan once there is one", () => {
    expect(walletTopupPayoutUrl(topup())).toBeNull();
    expect(walletTopupPayoutUrl(topup({ payoutTxHash: "0xabc" }))).toBe(
      "https://basescan.org/tx/0xabc"
    );
  });
});

describe("amounts", () => {
  it("shows what the user asked for and the token it arrives as", () => {
    expect(walletTopupReceives(topup())).toBe("€50.00 as EURC");
    expect(
      walletTopupReceives(
        topup({ currency: "USD", amount: "10.00", payoutToken: "USDC" })
      )
    ).toBe("$10.00 as USDC");
  });

  it("shows the card charge with its fee, in the card's currency", () => {
    expect(walletTopupCardCharge(topup())).toBe("€51.75 (fee €1.75)");
    expect(walletTopupCardCharge(topup({ feeAmount: "0" }))).toBe("€51.75");
    expect(walletTopupCardCharge(topup({ sourceAmount: null }))).toBeNull();
  });

  it("falls back to the bare amount when it cannot format the money", () => {
    expect(formatTopupMoney("50.00", null)).toBe("50.00");
    expect(formatTopupMoney("", "EUR")).toBe("—");
  });
});

describe("walletTopupWirexOutcome", () => {
  it("reads Wirex's status, reason and the first failed step", () => {
    expect(walletTopupWirexOutcome(topup())).toBe(
      "Failed · provider_failed · CardIn failed"
    );
  });

  it("is empty for a quote Wirex never saw", () => {
    expect(
      walletTopupWirexOutcome(
        topup({
          status: "expired",
          wirexStatus: null,
          wirexStatusReason: null,
          activitySteps: [],
        })
      )
    ).toBeNull();
  });

  it("still reads Wirex's status when the steps list is missing or null", () => {
    for (const activitySteps of [undefined, null]) {
      expect(
        walletTopupWirexOutcome(
          topup({
            activitySteps: activitySteps as unknown as WalletTopup["activitySteps"],
          })
        )
      ).toBe("Failed · provider_failed");
    }
  });
});

describe("walletTopupMethodLabel", () => {
  it("names the wallet", () => {
    expect(walletTopupMethodLabel("apple_pay")).toBe("Apple Pay");
    expect(walletTopupMethodLabel("google_pay")).toBe("Google Pay");
    expect(walletTopupMethodLabel(null)).toBe("Unknown");
  });
});
