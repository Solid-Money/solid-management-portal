import { describe, expect, it } from "vitest";
import fixtureJson from "@/lib/__tests__/fixtures/revenue-dec9-15.json";
import {
  axisMax,
  axisRange,
  barUsd,
  cardFxCaption,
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
  signedCompactUsd,
  sourcesNote,
  tickUsd,
  signedTotalChange,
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
      isRevenueTabResponse({ ...fixture, notCounted: { ...fixture.notCounted, wirexMarkup: undefined } }),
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
    expect(revenueChange(0, 0, 7)).toBeNull();
  });

  it("says how far a loss moved in dollars, since a percent of a loss means nothing", () => {
    expect(revenueChange(-1059.48, -1607.86, 7)).toEqual({ text: "$548 better than last week", tone: "good" });
    expect(revenueChange(-1607.86, -66.56, 7)).toEqual({ text: "$1,541 worse than last week", tone: "bad" });
    expect(revenueChange(-200, 300, 7)).toEqual({ text: "$500 worse than last week", tone: "bad" });
    expect(revenueChange(100, 0, 30)).toEqual({ text: "$100 better than the previous 30 days", tone: "good" });
    expect(revenueChange(-0.2, 0, 7)).toEqual({ text: "Same as last week", tone: "neutral" });
  });

  it("says when it was collected and what the range before brought in", () => {
    expect(plain(revenueCaption(fixture, true))).toBe(
      "Collected Dec 9 – 15. Last week was $4,791, with 41 memberships bought.",
    );
    expect(plain(revenueCaption(fixture, false))).toBe("Collected Dec 9 – 15.");
    const month = withData((d) => {
      d.range.days = 30;
      d.totals.membershipPayments.previous = 1;
    });
    expect(plain(revenueCaption(month, true))).toContain(
      "The previous 30 days were $4,791, with 1 membership bought.",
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
    const parts = revenueSplit(fixture);
    expect(parts).toEqual([
      { label: "Memberships $2,390", value: 2389.82 },
      { label: "Everyday fees $201", value: 201.09 },
      { label: "Card FX −$1,059", value: -1059.48 },
    ]);
    expect(parts.reduce((sum, p) => sum + p.value, 0)).toBeCloseTo(fixture.totals.revenue.current, 2);
    expect(fixture.totals.revenue.current).toBe(1531.43);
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

  it("says who paid the difference on card FX", () => {
    expect(cardFxCaption(fixture)).toBe(
      "What customers were charged on Wirex card payments, less what Wirex took. Wirex took more, so Solid paid the difference.",
    );
    expect(cardFxCaption(withData((d) => { d.totals.cardFx.current = 300; }))).toContain("Solid kept the difference.");
    expect(cardFxCaption(withData((d) => { d.totals.cardFx.current = 0; }))).toBe(
      "What customers were charged on Wirex card payments, less what Wirex took.",
    );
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
    // Gains and losses: a total, and no bar singled out.
    expect(seriesNote(fixture, "cardFxUsd")).toBe("13 weeks: −$800");
  });

  it("ends the axis on a round number at or above the tallest bar", () => {
    expect(axisMax([27926.93, 6251.64])).toBe(30000);
    expect(axisMax([348.27, 201.09])).toBe(400);
    expect(axisMax([400])).toBe(400);
    expect(axisMax([0, 0])).toBe(1);
    expect(axisMax([])).toBe(1);
  });
});

describe("losses on the chart", () => {
  it("runs the axis below zero only when a bar is a loss", () => {
    expect(axisRange([0, 398, 27926.93])).toEqual({ min: 0, max: 30000 });
    expect(axisRange([723.95, 205.55, -66.56, -1607.86])).toEqual({ min: -2000, max: 800 });
    expect(axisRange([-10, -300])).toEqual({ min: -300, max: 0 });
    expect(axisRange([0, 0])).toEqual({ min: 0, max: 1 });
  });

  it("writes a loss with a real minus sign", () => {
    expect(barUsd(-1607.86)).toBe("−$1.6K");
    expect(barUsd(-66.56)).toBe("−$67");
    expect(barUsd(-0.2)).toBe("−$0.20");
    expect(tickUsd(-2000)).toBe("−$2K");
    expect(signedCompactUsd(-799.98)).toBe("−$800");
    expect(signedCompactUsd(-0.2)).toBe("$0");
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
      "Payers are different customers who paid. The savings fee is 10% of the yield customers earn, so it has no payments. The card FX margin is what customers were charged on Wirex card payments less what Wirex took, counted from Oct 9, 2026. The last card FX payout was from Rain on Nov 30: $70.54.",
    );
    expect(sourcesNote(withData((d) => { d.notCounted.lastPartnerPayout = null; }))).not.toContain("payout");
  });
});

describe("not counted here", () => {
  it("lists what looks like revenue and is not in the totals", () => {
    const rows = notCountedRows(fixture);
    expect(rows.map((r) => [r.label, r.size])).toEqual([
      ["Treasury interest", "$122.41"],
      ["Cashback kept back to buy FUSE", "$900.89"],
      ["AI API charges", "$43.61"],
      ["Wirex's 0.5% markup for Solid (estimate)", "About $310"],
      ["Card FX payouts still to come", "Not known yet"],
      ["Fees we waived", "$0 collected"],
      ["Credit interest", "Not recorded"],
    ]);
    expect(rows[3].why).toBe(
      "0.5% of $62.0K of Wirex payments with a foreign-currency fee. It is inside what Wirex took, so the card FX margin already paid it. It counts as revenue on the day Wirex pays it back. No payout from Wirex has been recorded yet.",
    );
    expect(plain(rows[4].why)).toBe(
      "Counted on the day a card partner pays. The last payout was from Rain on Nov 30.",
    );
    expect(rows[5].why).toBe(
      "Card FX on $69.6K of spend (switched off), bank deposit fees on $52.9K of deposits (promotions and free tiers) and other fees on $52.",
    );
  });

  it("stops saying Wirex has not paid once a Wirex payout is recorded", () => {
    const rows = notCountedRows(
      withData((d) => {
        d.notCounted.wirexMarkup.payoutRecorded = true;
        d.notCounted.lastPartnerPayout = { date: "2026-12-10", usd: 300, provider: "wirex" };
      }),
    );
    expect(rows[3].why).not.toContain("No payout from Wirex");
    expect(rows[3].why.endsWith(".")).toBe(true);
    expect(plain(rows[4].why)).toContain("The last payout was from Wirex on Dec 10.");
  });

  it("drops the rows that do not apply", () => {
    const rows = notCountedRows(
      withData((d) => {
        d.notCounted.waived = { cardFxBaseUsd: 0, bankDepositBaseUsd: 0, otherBaseUsd: 0 };
        d.notCounted.creditInterestRecorded = true;
        d.notCounted.lastPartnerPayout = null;
        d.notCounted.wirexMarkup = { estimateUsd: 0, baseUsd: 0, rate: 0.005, payoutRecorded: false };
        d.notCounted.fuseShareUsd = 0;
        d.notCounted.aiApi = { chargedUsd: 0, charges: 0 };
      }),
    );
    expect(rows.map((r) => r.key)).toEqual(["treasury_interest", "partner_payouts"]);
    expect(rows[1].why).toContain("No payout has been recorded yet.");
  });
});

describe("checks", () => {
  it("reads the fixture: four pass, and two Wirex payments have no cost on record", () => {
    const rows = checkRows(fixture);
    expect(rows.map((r) => [r.label, r.value, r.status])).toEqual([
      ["Fees on record match the revenue records", "100%", "ok"],
      ["Membership payments confirmed on-chain", "13 of 13", "ok"],
      ["Savings fee recorded every day", "7 of 7", "ok"],
      ["Broken amounts left out", "0", "ok"],
      ["Wirex card payments with a known cost", "7,983 of 7,985", "watch"],
    ]);
    expect(rows[4].detail).toBe(
      "2 payments have no Wirex cost on record and are left out of the card FX margin.",
    );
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
    const priced = checkRows(
      withData((d) => {
        d.checks.cardFx = { status: "ok", priced: 100, payments: 100 };
      }),
    )[4];
    expect([priced.value, priced.status]).toEqual(["100 of 100", "ok"]);
    expect(priced.detail).toBe("What Wirex took is on record for every payment, so each has a margin.");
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
    const none = checkRows(withData((d) => { d.checks.cardFx = { status: "ok", priced: 0, payments: 0 }; }))[4];
    expect(none.value).toBe("—");
  });
});

describe("signedTotalChange", () => {
  it("compares two positive totals as a percent", () => {
    expect(signedTotalChange(1531, 4791)).toMatchObject({ text: "▼ 68%", tone: "down" });
  });
  it("shows a smaller loss as up, in dollars", () => {
    expect(signedTotalChange(-100, -200)).toMatchObject({ text: "▲ $100", tone: "up" });
  });
  it("shows a fall below zero as down, in dollars", () => {
    expect(signedTotalChange(-100, 200)).toMatchObject({ text: "▼ $300", tone: "down" });
  });
  it("shows a rise from a loss as up", () => {
    expect(signedTotalChange(300, -200)).toMatchObject({ text: "▲ $500", tone: "up" });
  });
  it("has no chip when both are zero", () => {
    expect(signedTotalChange(0, 0).text).toBeNull();
  });
});
