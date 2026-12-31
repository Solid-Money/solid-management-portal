import { describe, expect, it } from "vitest";

import {
  canApproveTierRefund,
  canRejectTierRefund,
  canRetryTierRefund,
  canSettleTierRefund,
  formatTierRefundValue,
  retryNeedsNotPaidCheck,
  tierRefundNotPaidCheckKey,
  tierRefundSettlePeriodMoved,
  tierRefundTxHashes,
  percent,
  shortAddress,
  canSubmitTierRefundSettlement,
  TIER_REFUND_SETTLE_OUTCOMES,
  usd,
} from "@/lib/tier-refunds";
import { formatDateTime } from "@/lib/utils";
import type { TierRefundView } from "@/types/tier-refunds";

const refund = (overrides: Partial<TierRefundView> = {}): TierRefundView =>
  ({
    id: "r1",
    userId: "u1",
    username: "koriant",
    subscriptionId: "s1",
    tier: "prime",
    safeAddress: "0x54fbc8b7185eadbd956e41a1f8db41207054d144",
    amountUsd: "199.00",
    paidUsd: "199.00",
    reason: "Card account closed",
    status: "pending_approval",
    approvalRequired: true,
    approvalReasons: ["benefits_paid"],
    requestedBy: "gideon@fuse.io",
    requestedAt: "2026-12-02T10:00:00.000Z",
    ...overrides,
  }) as TierRefundView;

describe("tier refunds", () => {
  it("never offers approval to the team member who asked", () => {
    expect(canApproveTierRefund(refund(), "GIDEON@fuse.io")).toBe(false);
    expect(canApproveTierRefund(refund(), "mark@fuse.io")).toBe(true);
    expect(
      canApproveTierRefund(refund({ status: "approved" }), "mark@fuse.io"),
    ).toBe(false);
  });

  it("rejects only what has not been sent, and sends again only what is waiting or failed", () => {
    expect(canRejectTierRefund(refund({ status: "approved" }))).toBe(true);
    expect(canRejectTierRefund(refund({ status: "submitted" }))).toBe(false);
    // Sent again after a failed transfer: the membership already ended, so it is owed.
    expect(
      canRejectTierRefund(
        refund({ status: "approved", membershipEndedAt: "2026-12-01T00:00:00Z" }),
      ),
    ).toBe(false);
    expect(canRetryTierRefund(refund({ status: "failed" }))).toBe(true);
    expect(canRetryTierRefund(refund({ status: "confirmed" }))).toBe(false);
  });

  it("offers Settle as paid only for a paid refund whose membership could not be ended", () => {
    expect(
      canSettleTierRefund(
        refund({ status: "submitted", awaitingSettlement: true }),
      ),
    ).toBe(true);
    expect(
      canSettleTierRefund(
        refund({ status: "submitted", awaitingSettlement: false }),
      ),
    ).toBe(false);
    expect(
      canSettleTierRefund(
        refund({ status: "confirmed", awaitingSettlement: true }),
      ),
    ).toBe(false);
    // Each choice says what it does before it is confirmed.
    const paid = refund({
      status: "submitted",
      awaitingSettlement: true,
      endBlockedPeriodStart: "2027-01-01T00:00:00.000Z",
    });
    expect(TIER_REFUND_SETTLE_OUTCOMES.kept_membership.preview(paid)).toContain(
      "$199.00",
    );
    expect(
      TIER_REFUND_SETTLE_OUTCOMES.ended_membership.preview(paid),
    ).toContain("prime membership ends now");
    // Shown as the same formatter shows it, so the machine's time zone (the
    // period starts at midnight UTC) does not change what is expected.
    expect(
      TIER_REFUND_SETTLE_OUTCOMES.ended_membership.preview(paid),
    ).toContain(formatDateTime("2027-01-01T00:00:00.000Z"));
    // Ending it is sent with the period shown; without one it cannot be.
    expect(canSubmitTierRefundSettlement(paid, "ended_membership")).toBe(true);
    expect(canSubmitTierRefundSettlement(paid, "")).toBe(false);
    const noPeriod = { ...paid, endBlockedPeriodStart: null };
    expect(canSubmitTierRefundSettlement(noPeriod, "ended_membership")).toBe(
      false,
    );
    expect(canSubmitTierRefundSettlement(noPeriod, "kept_membership")).toBe(
      true,
    );

    // Only the period checked when the dialog opened is ever sent: one a
    // refresh brought in since holds ending it until it is checked again.
    const checked = "2027-01-01T00:00:00.000Z";
    expect(tierRefundSettlePeriodMoved(paid, "ended_membership", checked)).toBe(
      false,
    );
    const renewed = {
      ...paid,
      endBlockedPeriodStart: "2028-01-01T00:00:00.000Z",
    };
    expect(
      tierRefundSettlePeriodMoved(renewed, "ended_membership", checked),
    ).toBe(true);
    expect(
      tierRefundSettlePeriodMoved(noPeriod, "ended_membership", checked),
    ).toBe(true);
    // Keeping it sends no period, so a move never holds it.
    expect(
      tierRefundSettlePeriodMoved(renewed, "kept_membership", checked),
    ).toBe(false);
    expect(tierRefundSettlePeriodMoved(renewed, "", checked)).toBe(false);
  });

  it("asks for an explorer check before sending again a refund with no proof it did not pay", () => {
    expect(
      retryNeedsNotPaidCheck(
        refund({ status: "failed", failureKind: "replaced" }),
      ),
    ).toBe(true);
    expect(
      retryNeedsNotPaidCheck(refund({ status: "failed", failureKind: null })),
    ).toBe(true);
    expect(
      retryNeedsNotPaidCheck(
        refund({ status: "failed", failureKind: "reverted" }),
      ),
    ).toBe(false);
    expect(retryNeedsNotPaidCheck(refund({ status: "approved" }))).toBe(false);
    expect(
      tierRefundTxHashes(
        refund({ previousTxHashes: ["0xa", "0xb"], txHash: "0xb" }),
      ),
    ).toEqual(["0xa", "0xb"]);
  });

  it("asks for the explorer check again when another failure or transfer shows up", () => {
    const failed = refund({
      status: "failed",
      failureKind: "replaced",
      failedAt: "2026-12-03T10:00:00.000Z",
      previousTxHashes: ["0xa"],
      txHash: "0xb",
    });
    const key = tierRefundNotPaidCheckKey(failed);
    expect(tierRefundNotPaidCheckKey({ ...failed })).toBe(key);
    expect(
      tierRefundNotPaidCheckKey({ ...failed, txHash: "0xc" }),
    ).not.toBe(key);
    expect(
      tierRefundNotPaidCheckKey({
        ...failed,
        failedAt: "2026-12-03T11:00:00.000Z",
      }),
    ).not.toBe(key);
  });

  it("formats settings and amounts as the preview shows them", () => {
    expect(formatTierRefundValue("maxRefundUsd", 1000)).toBe("$1,000");
    expect(formatTierRefundValue("requestExpiryHours", 72)).toBe("72 hours");
    expect(formatTierRefundValue("enabled", false)).toBe("Off");
    expect(usd("173.27")).toBe("$173.27");
    expect(percent(0.04)).toBe("4%");
    expect(shortAddress("0x54fbc8b7185eadbd956e41a1f8db41207054d144")).toBe(
      "0x54fb…d144",
    );
  });
});
