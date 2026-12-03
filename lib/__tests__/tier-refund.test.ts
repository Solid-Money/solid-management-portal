import { describe, expect, it } from "vitest";
import {
  fillRefundTemplate,
  formatRefundUsd,
  isTxHash,
  isUsdAmount,
  parsePayoutSenders,
  tierRefundPolicyEdit,
} from "@/lib/tier-refund";
import type { TierRefundPolicy } from "@/types/tier-refunds";

/** A policy as the backend might send it; the values are only test data. */
function policy(overrides: Partial<TierRefundPolicy> = {}): TierRefundPolicy {
  return {
    defaultMode: "prorated",
    notifyOnEnd: true,
    endPushTitle: "Your {tier} membership has ended",
    endPushBodyWithRefund: "A refund of {amount} USDC is on its way.",
    endPushBodyWithoutRefund: "We have ended your membership.",
    notifyOnPayout: true,
    payoutPushTitle: "Your membership refund has arrived",
    payoutPushBody: "{amount} USDC has been sent to your Solid wallet.",
    slackOnEnd: true,
    payoutInstructions: "Pay from the revenue wallet.",
    allowedPayoutSenders: [],
    ...overrides,
  };
}

const SENDER = "0x845703b9ffadfbebad6a9e23e1dde39fdec6a6b0";

describe("tier refund input", () => {
  it("accepts a transaction hash and dollars-and-cents only", () => {
    expect(isTxHash(`0x${"a".repeat(64)}`)).toBe(true);
    expect(isTxHash(` 0x${"A".repeat(64)} `)).toBe(true);
    expect(isTxHash(`0x${"a".repeat(63)}`)).toBe(false);
    expect(isTxHash("not a hash")).toBe(false);

    expect(isUsdAmount("120")).toBe(true);
    expect(isUsdAmount("120.5")).toBe(true);
    expect(isUsdAmount("120.50")).toBe(true);
    expect(isUsdAmount("120.505")).toBe(false);
    expect(isUsdAmount("-1")).toBe(false);
    expect(isUsdAmount("")).toBe(false);
  });

  it("formats amounts as dollars and leaves the unreadable as given", () => {
    expect(formatRefundUsd("169.01")).toBe("$169.01");
    expect(formatRefundUsd("1200")).toBe("$1,200.00");
    expect(formatRefundUsd(null)).toBe("—");
    expect(formatRefundUsd("n/a")).toBe("n/a");
  });

  it("fills every placeholder", () => {
    expect(
      fillRefundTemplate("{tier}: {amount} USDC, {amount} total", {
        tier: "Prime",
        amount: "10.00",
      }),
    ).toBe("Prime: 10.00 USDC, 10.00 total");
  });

  it("parses payout wallets, deduplicating and naming what is not one", () => {
    const parsed = parsePayoutSenders(
      `${SENDER.toUpperCase().replace("0X", "0x")}\n${SENDER}, 0x123 nope`,
    );
    expect(parsed.addresses).toEqual([SENDER]);
    expect(parsed.invalid).toEqual(["0x123", "nope"]);
    expect(parsePayoutSenders("  ")).toEqual({ addresses: [], invalid: [] });
  });
});

describe("tierRefundPolicyEdit", () => {
  it("sends only the fields that changed", () => {
    const current = policy();
    expect(tierRefundPolicyEdit(current, policy())).toEqual({});
    expect(
      tierRefundPolicyEdit(
        current,
        policy({ defaultMode: "none", slackOnEnd: false, endPushTitle: " New " }),
      ),
    ).toEqual({ defaultMode: "none", slackOnEnd: false, endPushTitle: "New" });
  });

  it("sends an emptied text as empty, to hand it back to the default", () => {
    expect(
      tierRefundPolicyEdit(policy(), policy({ payoutInstructions: "  " })),
    ).toEqual({ payoutInstructions: "" });
  });

  it("compares wallets as a set and clears an emptied list with null", () => {
    const other = "0x0000000000000000000000000000000000000001";
    const current = policy({ allowedPayoutSenders: [SENDER, other] });
    expect(
      tierRefundPolicyEdit(
        current,
        policy({ allowedPayoutSenders: [other, SENDER] }),
      ),
    ).toEqual({});
    expect(
      tierRefundPolicyEdit(current, policy({ allowedPayoutSenders: [] })),
    ).toEqual({ allowedPayoutSenders: null });
  });
});
