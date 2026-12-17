import { describe, expect, it } from "vitest";
import fixtureJson from "@/lib/__tests__/fixtures/revenue-dec9-15.json";
import {
  axisMax,
  barUsd,
  chartSubtitle,
  chartTitle,
  checkRows,
  everydaySplit,
  exactUsd,
  isRevenueTabResponse,
  membershipsCaption,
  membershipsSplit,
  notCountedRows,
  revenueCaption,
  revenueChange,
  revenueSplit,
  seriesNote,
  sourcesNote,
  tickUsd,
} from "@/lib/revenue-tab";
import type { RevenueTabResponse } from "@/types/overview";

// What the backend composes for Dec 9 – 15 2026 from production's numbers.
const fixture = fixtureJson as RevenueTabResponse;
const plain = (text: string) => text.replace(/ /g, " ");
const withData = (change: (data: RevenueTabResponse) => void): RevenueTabResponse => {
  const copy = structuredClone(fixture);
  change(copy);
  return copy;
};

describe("isRevenueTabResponse", () => {
  it("accepts the backend's response", () => {
    expect(isRevenueTabResponse(fixture)).toBe(true);
  });

  it("refuses a payload missing what the tab reads", () => {
    expect(isRevenueTabResponse(null)).toBe(false);
    expect(isRevenueTabResponse({})).toBe(false);
    expect(isRevenueTabResponse({ ...fixture, periods: [] })).toBe(false);
    expect(isRevenueTabResponse({ ...fixture, totals: { ...fixture.totals, revenue: { current: 1 } } })).toBe(false);
    expect(
      isRevenueTabResponse({ ...fixture, checks: { ...fixture.checks, leftOut: { status: "fine", rows: 0, usd: 0 } } }),
    ).toBe(false);
    expect(isRevenueTabResponse({ ...fixture, sources: [{ key: "x", label: "X", usd: "1" }] })).toBe(false);
    expect(
      isRevenueTabResponse({ ...fixture, notCounted: { ...fixture.notCounted, wirexFx: undefined } }),
    ).toBe(false);
  });

  it("accepts a response with no partner payout yet", () => {
    expect(
      isRevenueTabResponse(withData((d) => { d.notCounted.lastPartnerPayout = null; })),
    ).toBe(true);
  });
});

describe("tiles", () => {
  it("writes money to the cent", () => {
    expect(exactUsd(1890.32)).toBe("$1,890.32");
    expect(exactUsd(0)).toBe("$0.00");
    expect(exactUsd(499.5)).toBe("$499.50");
  });

  it("marks more revenue as good news and less as bad", () => {
    expect(revenueChange(2590.91, 6399.22, 7)).toEqual({ text: "−60% vs last week", tone: "bad" });
    expect(revenueChange(201.09, 147.58, 7)).toEqual({ text: "+36% vs last week", tone: "good" });
    expect(revenueChange(100, 100, 7)).toEqual({ text: "0% vs last week", tone: "neutral" });
    expect(revenueChange(100, 0, 7)).toBeNull();
  });

  it("says when it was collected and what the range before brought in", () => {
    expect(plain(revenueCaption(fixture, true))).toBe(
      "Collected Dec 9 – 15. Last week was $6,399, with 41 memberships bought.",
    );
    expect(plain(revenueCaption(fixture, false))).toBe("Collected Dec 9 – 15.");
    const month = withData((d) => {
      d.range.days = 30;
      d.totals.membershipPayments.previous = 1;
    });
    expect(plain(revenueCaption(month, true))).toContain(
      "The previous 30 days were $6,399, with 1 membership bought.",
    );
  });

  it("counts the membership payments by tier", () => {
    expect(membershipsCaption(fixture)).toBe(
      "13 yearly payments: 12 Prime and 1 Ultra. Each is paid once for a full year, so this number jumps around.",
    );
    const none = withData((d) => {
      d.totals.membershipPayments.current = 0;
      d.sources.forEach((s) => {
        if (s.group === "memberships") s.payments = 0;
      });
    });
    expect(membershipsCaption(none)).toMatch(/^No membership payments in this range\./);
  });

  it("splits each tile into parts that add up to it", () => {
    expect(revenueSplit(fixture)).toEqual([
      { label: "Memberships $2,390", value: 2389.82 },
      { label: "Everyday fees $201", value: 201.09 },
    ]);
    expect(membershipsSplit(fixture).map((p) => p.label)).toEqual(["Prime $1,890", "Ultra $500"]);
    const everyday = everydaySplit(fixture);
    expect(everyday.map((p) => p.label)).toEqual([
      "Bank deposit fee $142",
      "Savings fee $36",
      "Swap fee $22",
      "Bridge fee $1",
    ]);
    expect(everyday.reduce((sum, p) => sum + p.value, 0)).toBeCloseTo(201.09, 2);
  });

  it("folds the smallest everyday lines into Other once there are too many", () => {
    const more = withData((d) => {
      d.sources.push({
        key: "setup_fee",
        label: "Card and account setup fee",
        group: "everyday",
        usd: 10,
        payments: 1,
        payers: 1,
        share: 0,
      });
    });
    const parts = everydaySplit(more);
    expect(parts.map((p) => p.label)).toEqual([
      "Bank deposit fee $142",
      "Savings fee $36",
      "Swap fee $22",
      "Other $11",
    ]);
    expect(parts.reduce((sum, p) => sum + p.value, 0)).toBeCloseTo(211.09, 2);
  });
});

describe("chart", () => {
  it("names the bars by the range's length", () => {
    expect(chartTitle(7)).toBe("Revenue by week");
    expect(chartTitle(1)).toBe("Revenue by day");
    expect(chartTitle(30)).toBe("Revenue by period");
    expect(plain(chartSubtitle(fixture))).toBe(
      "Each bar is 7 days. The last bar is the selected range, Dec 9 – 15.",
    );
  });

  it("totals each series and names a bar that holds most of it", () => {
    expect(seriesNote(fixture, "membershipsUsd")).toBe("13 weeks: $40.9K, 68% of it in the week of Nov 25");
    expect(seriesNote(fixture, "everydayUsd")).toBe("13 weeks: $2.3K");
  });

  it("ends the axis on a round number at or above the tallest bar", () => {
    expect(axisMax([27926.93, 6251.64])).toBe(30000);
    expect(axisMax([348.27, 201.09])).toBe(400);
    expect(axisMax([400])).toBe(400);
    expect(axisMax([0, 0])).toBe(1);
    expect(axisMax([])).toBe(1);
  });
});

describe("small amounts on the chart", () => {
  it("keeps the cents of a bar under a dollar", () => {
    expect(barUsd(0.08)).toBe("$0.08");
    expect(barUsd(0)).toBe("$0");
    expect(barUsd(45.59)).toBe("$46");
    expect(barUsd(27926.93)).toBe("$27.9K");
  });

  it("writes ticks that tell small amounts apart", () => {
    const max = axisMax([0.08]);
    expect([max, max / 2, 0].map(tickUsd)).toEqual(["$0.08", "$0.04", "$0"]);
    expect([3, 1.5, 0].map(tickUsd)).toEqual(["$3", "$1.50", "$0"]);
    expect([400, 200, 0].map(tickUsd)).toEqual(["$400", "$200", "$0"]);
    expect([30000, 15000, 0].map(tickUsd)).toEqual(["$30K", "$15K", "$0"]);
    expect([1, 0.5, 0].map(tickUsd)).toEqual(["$1", "$0.50", "$0"]);
  });

  it("never splits a cent on the axis", () => {
    expect(axisMax([0.004])).toBe(0.02);
    expect(axisMax([0.01])).toBe(0.02);
    expect(axisMax([0.03])).toBe(0.04);
    expect(axisMax([0.05])).toBe(0.06);
    expect(axisMax([0.37])).toBe(0.4);
    expect(axisMax([0.99])).toBe(1);
    expect(axisMax([0.1])).toBe(0.1);
    expect(axisMax([0.999])).toBe(1);
    expect(axisMax([0.11])).toBe(0.2);
    for (const top of [0.004, 0.01, 0.03, 0.05, 0.08, 0.1, 0.11, 0.25, 0.37, 0.5, 0.99, 0.999]) {
      const halfCents = (axisMax([top]) / 2) * 100;
      expect(Math.abs(halfCents - Math.round(halfCents))).toBeLessThan(1e-9);
      expect(axisMax([top])).toBeGreaterThanOrEqual(top);
    }
  });
});

describe("where it came from", () => {
  it("explains payers and names the last partner payout", () => {
    expect(plain(sourcesNote(fixture))).toBe(
      "Payers are different customers who paid. The savings fee is 10% of the yield customers earn, so it has no payments. The last card FX payout was from Rain on Nov 30: $70.54.",
    );
    expect(sourcesNote(withData((d) => { d.notCounted.lastPartnerPayout = null; }))).not.toContain("payout");
  });
});

describe("not counted here", () => {
  it("lists treasury interest, card FX on Wirex cards, the payouts to come, waived fees and credit interest", () => {
    const rows = notCountedRows(fixture);
    expect(rows.map((r) => [r.label, r.size])).toEqual([
      ["Treasury interest", "$122.41"],
      ["Card FX on Wirex cards", "−$421.81"],
      ["Wirex's 0.5% markup for Solid (estimate)", "About $310"],
      ["Card FX payouts still to come", "Not known yet"],
      ["Fees we waived", "$0 collected"],
      ["Credit interest", "Not recorded"],
    ]);
    expect(rows[1].why).toBe(
      "Customers paid $629.95 in card FX fees and Wirex charged us $1,051.76 for the same purchases. Neither is in the totals.",
    );
    expect(rows[2].why).toBe(
      "0.5% of $62.0K of Wirex purchases with a foreign-currency fee. Wirex collects it inside its charge, and it counts on the day Wirex pays it to us. No payout from Wirex has been recorded yet.",
    );
    expect(plain(rows[3].why)).toBe(
      "Counted on the day a card partner pays. The last payout was from Rain on Nov 30.",
    );
    expect(rows[4].why).toBe(
      "Card FX on $69.6K of spend (switched off), bank deposit fees on $52.9K of deposits (promotions and free tiers) and other fees on $52.",
    );
  });

  it("stops saying Wirex has not paid once a Wirex payout is recorded", () => {
    const rows = notCountedRows(
      withData((d) => {
        d.notCounted.wirexFx.payoutRecorded = true;
        d.notCounted.lastPartnerPayout = { date: "2026-12-10", usd: 300, provider: "wirex" };
      }),
    );
    expect(rows[2].why).not.toContain("No payout from Wirex");
    expect(plain(rows[3].why)).toContain("The last payout was from Wirex on Dec 10.");
  });

  it("drops the rows that do not apply", () => {
    const rows = notCountedRows(
      withData((d) => {
        d.notCounted.waived = { cardFxBaseUsd: 0, bankDepositBaseUsd: 0, otherBaseUsd: 0 };
        d.notCounted.creditInterestRecorded = true;
        d.notCounted.lastPartnerPayout = null;
        d.notCounted.wirexFx = {
          feesUsd: 0,
          wirexChargedUsd: 0,
          netUsd: 0,
          markupEstimateUsd: 0,
          markupBaseUsd: 0,
          markupRate: 0.005,
          payoutRecorded: false,
        };
      }),
    );
    expect(rows.map((r) => r.key)).toEqual(["treasury_interest", "partner_payouts"]);
    expect(rows[1].why).toContain("No payout has been recorded yet.");
  });

  it("shows a positive card FX result without a minus sign", () => {
    const rows = notCountedRows(
      withData((d) => {
        d.notCounted.wirexFx.feesUsd = 500;
        d.notCounted.wirexFx.wirexChargedUsd = 200;
        d.notCounted.wirexFx.netUsd = 300;
      }),
    );
    expect(rows[1].size).toBe("$300.00");
  });
});

describe("checks", () => {
  it("reads all four as passing on the fixture", () => {
    const rows = checkRows(fixture);
    expect(rows.map((r) => [r.label, r.value, r.status])).toEqual([
      ["Fees on record match the revenue records", "100%", "ok"],
      ["Membership payments confirmed on-chain", "13 of 13", "ok"],
      ["Savings fee recorded every day", "7 of 7", "ok"],
      ["Broken amounts left out", "0", "ok"],
    ]);
    expect(plain(rows[0].detail)).toBe("Dec 9 – 15. 300 fee charges, $165.16 in both places.");
    expect(rows[1].detail).toBe("All 13 payments in the range have an on-chain transaction.");
    expect(rows[2].detail).toBe("Every day in the range has a savings fee entry.");
  });

  it("spells out what is wrong when a check fails", () => {
    const rows = checkRows(
      withData((d) => {
        d.checks.feeRecords = { status: "watch", revenueUsd: 165.1, recordsUsd: 165.16, rows: 300 };
        d.checks.memberships = { status: "watch", withTransaction: 12, payments: 13 };
        d.checks.savingsFee = { status: "watch", recorded: 5, days: 7 };
        d.checks.leftOut = { status: "watch", rows: 2, usd: 1049999 };
      }),
    );
    expect(rows[0].value).toBe("99.9%");
    expect(plain(rows[0].detail)).toBe(
      "Dec 9 – 15. 300 fee charges: $165.16 on record, $165.10 in the revenue records.",
    );
    expect(rows[1].detail).toBe("1 payment in the range has no on-chain transaction.");
    expect(rows[2].detail).toBe("2 days in the range have no savings fee entry.");
    expect(rows[3].detail).toBe(
      "2 rows worth $1,049,999 left out: voided, impossible, or a single fee of $1,000 or more.",
    );
    expect(rows.every((r) => r.status === "watch")).toBe(true);
  });

  it("shows a dash where there is nothing to check", () => {
    const rows = checkRows(
      withData((d) => {
        d.checks.feeRecords = { status: "ok", revenueUsd: 0, recordsUsd: 0, rows: 0 };
        d.checks.memberships = { status: "ok", withTransaction: 0, payments: 0 };
        d.checks.savingsFee = { status: "ok", recorded: 0, days: 0 };
      }),
    );
    expect(rows.slice(0, 3).map((r) => r.value)).toEqual(["—", "—", "—"]);
  });
});
