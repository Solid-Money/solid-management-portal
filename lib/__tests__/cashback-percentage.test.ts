import { describe, expect, it } from "vitest";
import {
  cashbackRowTerms,
  describeCashbackRowBand,
  formatBandUsd,
  formatMonthlyCap,
} from "@/lib/cashback-percentage";
import type { CashbackRowBand } from "@/types";

describe("formatMonthlyCap", () => {
  it("shows a USD cap as before", () => {
    expect(formatMonthlyCap(100)).toBe("$100/mo cap");
    expect(formatMonthlyCap(12.5)).toBe("$12.5/mo cap");
    expect(formatMonthlyCap(0)).toBe("$0/mo cap");
  });

  it("shows a euro row's cap in euros", () => {
    expect(formatMonthlyCap(50, "EUR")).toBe("€50/mo cap");
    expect(formatMonthlyCap(12.5, "EUR")).toBe("€12.5/mo cap");
    expect(formatMonthlyCap(1000, "EUR")).toBe("€1,000/mo cap");
  });

  it("is undefined when no cap is frozen on the row", () => {
    expect(formatMonthlyCap(undefined)).toBeUndefined();
    expect(formatMonthlyCap(null, "EUR")).toBeUndefined();
    expect(formatMonthlyCap(-1)).toBeUndefined();
    expect(formatMonthlyCap(Number.NaN, "EUR")).toBeUndefined();
  });
});

/** A priced band as the backend might send it; the values are only test data. */
function band(overrides: Partial<CashbackRowBand> = {}): CashbackRowBand {
  return {
    month: "2026-11",
    spendUsd: 500,
    spendBeforeUsd: 800,
    priced: true,
    tier: "core",
    limitUsd: 1_000,
    fullRate: 0.03,
    baseRate: 0.01,
    fullRateSpendUsd: 200,
    baseRateSpendUsd: 300,
    ...overrides,
  };
}

describe("describeCashbackRowBand", () => {
  it("shows both rates for a purchase that crossed the band", () => {
    expect(describeCashbackRowBand(band())).toEqual({
      label: "3% + 1%",
      detail:
        "$200 at 3%, $300 at 1%: crossed the monthly $1,000 at 3%; $800 was counted before it.",
    });
  });

  it("shows the full rate for a purchase inside the band", () => {
    expect(
      describeCashbackRowBand(
        band({ spendUsd: 200, spendBeforeUsd: 0, fullRateSpendUsd: 200, baseRateSpendUsd: 0 }),
      ),
    ).toEqual({ label: "3% (in band)", detail: "$200 at 3%, inside the monthly $1,000." });
  });

  it("explains the base rate for a purchase past the band", () => {
    expect(
      describeCashbackRowBand(
        band({ spendBeforeUsd: 1200, fullRateSpendUsd: 0, baseRateSpendUsd: 300.5 }),
      ),
    ).toEqual({
      label: "1% (past band)",
      detail: "$300.50 at 1%: past the monthly $1,000 at 3%; $1,200 was counted before it.",
    });
  });

  it("says a row the band did not price only counted toward it", () => {
    expect(describeCashbackRowBand(band({ priced: false, spendBeforeUsd: 0 }))).toEqual({
      label: "Counts toward band",
      detail: "$500 counted toward the 2026-11 band. Earns its own rate.",
    });
  });

  it("says when the split is still to come", () => {
    expect(describeCashbackRowBand(band({ pending: true })).label).toBe("Band split pending");
  });
});

describe("cashbackRowTerms", () => {
  it("shows the band split instead of the cap when the row has one", () => {
    expect(cashbackRowTerms({ monthlyCapUsd: 100, cashbackBand: band() })?.label).toBe("3% + 1%");
  });

  it("keeps the cap for a row without a band, in the row's currency", () => {
    expect(cashbackRowTerms({ monthlyCapUsd: 100 })).toEqual({ label: "$100/mo cap" });
    expect(cashbackRowTerms({ currency: "EUR", monthlyCapEur: 50 })).toEqual({
      label: "€50/mo cap",
    });
    expect(cashbackRowTerms({})).toBeUndefined();
    expect(cashbackRowTerms(undefined)).toBeUndefined();
  });

  it("formats band amounts without cents unless they have some", () => {
    expect(formatBandUsd(1000)).toBe("$1,000");
    expect(formatBandUsd(1000.5)).toBe("$1,000.50");
    expect(formatBandUsd(Number.NaN)).toBe("$0");
  });
});
