import { describe, expect, it } from "vitest";

import {
  alreadyPaidCandidates,
  bankDepositStatusLabel,
  canPreviewPayout,
  describeLocation,
  formatCountdown,
  isAddress,
  isTxHash,
  payoutStatusTone,
  secondsLeft,
  settingsChanges,
} from "@/lib/stuck-transfers";
import type {
  PayoutView,
  StuckBankDepositRow,
  StuckTransfersSettingField,
} from "@/types/stuck-transfers";

const row = (overrides: Partial<StuckBankDepositRow> = {}): StuckBankDepositRow => ({
  transferId: "t1",
  status: "failed",
  createdAt: "2026-12-01T13:28:06.000Z",
  location: {
    chainId: 8453,
    network: "Base",
    basis: "bridge_settled",
    amount: "1287250000",
    amountFormatted: "1287.25",
    bridge: { id: "b1", protocol: "RHINO" },
  },
  ...overrides,
});

const FIELDS: StuckTransfersSettingField[] = [
  {
    key: "payoutsEnabled",
    value: true,
    defaultValue: true,
    label: "On",
    description: "",
  },
  {
    key: "maxPayoutUsd",
    value: 10000,
    defaultValue: 10000,
    label: "Max",
    description: "",
    min: 1,
    max: 1_000_000,
    unit: "USD",
  },
];

describe("stuck transfers presentation", () => {
  it("says where a bridged deposit's money is", () => {
    expect(describeLocation(row())).toBe("1287.25 USDC on Base (bridged via RHINO)");
    expect(
      describeLocation(
        row({ location: { chainId: 8453, network: "Base", basis: "bridge_pending" } })
      )
    ).toContain("do not pay");
    expect(
      describeLocation(
        row({
          location: {
            chainId: 1,
            network: "Ethereum",
            basis: "rain_delivery",
            amountFormatted: "1176.5",
            feeUsd: "23.5",
          },
        })
      )
    ).toBe("1176.5 USDC on Ethereum (as Rain delivered it, less $23.5 fee)");
    expect(
      describeLocation(
        row({
          location: {
            chainId: 1,
            network: "Unknown",
            basis: "unknown",
            reason: "two bridges match",
          },
        })
      )
    ).toBe("Where the money is could not be worked out — do not pay (two bridges match)");
  });

  it("names the status the way an operator acts on it", () => {
    expect(bankDepositStatusLabel(row())).toBe("Payout failed");
    expect(bankDepositStatusLabel(row({ status: "received" }))).toBe("Arrived, never routed");
  });

  it("never offers another payout while one is out or after one landed", () => {
    expect(canPreviewPayout(row())).toBe(true);
    const payout = (status: "submitted" | "succeeded" | "failed" | "confirmed") =>
      row({
        payout: {
          id: "p",
          kind: "bank_deposit",
          status,
          chainId: 8453,
          amountFormatted: "1",
          updatedAt: "",
        },
      });
    expect(canPreviewPayout(payout("submitted"))).toBe(false);
    expect(canPreviewPayout(payout("confirmed"))).toBe(false);
    expect(canPreviewPayout(payout("succeeded"))).toBe(false);
    // Failed means nothing moved: it may be tried again.
    expect(canPreviewPayout(payout("failed"))).toBe(true);
  });

  it("counts a preview down and never below zero", () => {
    const now = Date.parse("2026-12-03T10:00:00Z");
    expect(secondsLeft("2026-12-03T10:15:00Z", now)).toBe(900);
    expect(secondsLeft("2026-12-03T09:00:00Z", now)).toBe(0);
    expect(secondsLeft("not a date", now)).toBe(0);
    expect(formatCountdown(905)).toBe("15:05");
  });

  it("colours payouts by outcome", () => {
    expect(payoutStatusTone("succeeded")).toBe("success");
    expect(payoutStatusTone("failed")).toBe("danger");
    expect(payoutStatusTone("submitted")).toBe("warning");
  });

  it("validates hashes and addresses", () => {
    expect(isTxHash(`0x${"a".repeat(64)}`)).toBe(true);
    expect(isTxHash("0x123")).toBe(false);
    expect(isAddress(`0x${"B".repeat(40)}`)).toBe(true);
    expect(isAddress("vitalik.eth")).toBe(false);
  });

  it("reads the already-paid transfers a preview found, ignoring anything malformed", () => {
    const payout = {
      details: {
        alreadyPaid: [
          { chainId: 8453, txHash: "0xabc", amount: "1287.25", to: "0xsafe" },
          { txHash: 5 },
          null,
        ],
      },
    } as unknown as PayoutView;
    expect(alreadyPaidCandidates(payout)).toEqual([
      { chainId: 8453, txHash: "0xabc", amount: "1287.25", to: "0xsafe" },
    ]);
    expect(alreadyPaidCandidates({} as PayoutView)).toEqual([]);
  });
});

describe("settingsChanges", () => {
  it("sends only what changed", () => {
    expect(
      settingsChanges(FIELDS, { payoutsEnabled: true, maxPayoutUsd: "10000" })
    ).toEqual({ changes: {}, errors: {} });
    expect(
      settingsChanges(FIELDS, { payoutsEnabled: false, maxPayoutUsd: " 2500 " })
    ).toEqual({ changes: { payoutsEnabled: false, maxPayoutUsd: 2500 }, errors: {} });
  });

  it("reports out-of-range and non-numeric values instead of sending them", () => {
    expect(settingsChanges(FIELDS, { maxPayoutUsd: "0" }).errors).toEqual({
      maxPayoutUsd: "At least 1",
    });
    expect(settingsChanges(FIELDS, { maxPayoutUsd: "lots" }).errors).toEqual({
      maxPayoutUsd: "Enter a number",
    });
    expect(settingsChanges(FIELDS, { maxPayoutUsd: "" }).changes).toEqual({});
  });
});
