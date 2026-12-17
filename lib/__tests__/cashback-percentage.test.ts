import { describe, expect, it } from "vitest";
import {
  cashbackRowTerms,
  describeCashbackRowBand,
  describePurchaseLimitPreview,
  formatBandUsd,
  formatMonthlyCap,
} from "@/lib/cashback-percentage";
import type {
  CashbackRowBand,
  TransactionCashbackPercentagePreview,
} from "@/types";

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

describe("describePurchaseLimitPreview", () => {
  // $2,000 that earns on its first $500.
  const preview = (
    limit: Partial<
      NonNullable<TransactionCashbackPercentagePreview["purchaseLimit"]>
    > = {}
  ): TransactionCashbackPercentagePreview => ({
    transactionId: "txn-1",
    accrued: true,
    repriceable: true,
    purchaseLimit: {
      fiatAmount: "2000.00",
      fiatCurrency: "USD",
      eligibleAmount: "500.00",
      lifted: false,
      setRate: "limited",
      clearRate: { percentage: 0.03, source: "Tier", outcome: "limited" },
      ...limit,
    },
  });

  it("says a saved rate earns on the limited part when pinned rates are limited", () => {
    expect(
      describePurchaseLimitPreview(preview(), { hasOverride: false })
    ).toEqual({
      summary:
        "The per-purchase limit cut this $2,000.00 purchase: it earns on its first $500.00.",
      setRate: "A rate saved here earns on the first $500.00 only.",
    });
  });

  it("says a saved rate earns on all of it when the settings leave pinned rates whole", () => {
    const note = describePurchaseLimitPreview(preview({ setRate: "whole" }), {
      hasOverride: false,
    });

    expect(note?.setRate).toBe(
      "A rate saved here earns on all $2,000.00: the limit's settings leave pinned rates whole. $500.00 stays what counts on the cashback band."
    );
  });

  it("says what clearing falls back to, and what that earns on, when there is a rate to clear", () => {
    expect(
      describePurchaseLimitPreview(preview({ setRate: "whole" }), {
        hasOverride: true,
      })?.clearRate
    ).toBe(
      "Clearing falls back to 3% (tier default), which earns on the first $500.00 only."
    );
    expect(
      describePurchaseLimitPreview(
        preview({
          clearRate: { percentage: 0.04, source: "User", outcome: "whole" },
        }),
        { hasOverride: true }
      )?.clearRate
    ).toBe(
      "Clearing falls back to 4% (this user), which earns on all $2,000.00."
    );
  });

  it("names a lifted purchase and shows a euro one in euros", () => {
    const note = describePurchaseLimitPreview(
      preview({
        fiatAmount: "800.00",
        fiatCurrency: "EUR",
        lifted: true,
        setRate: "whole",
      }),
      { hasOverride: false }
    );

    expect(note?.summary).toBe(
      "The per-purchase limit cut this €800.00 purchase to its first €500.00; the rate pinned on it now earns on all of it."
    );
  });

  it("says what could not be read rather than guessing", () => {
    const note = describePurchaseLimitPreview(
      preview({ setRate: null, clearRate: null }),
      { hasOverride: true }
    );

    expect(note?.setRate).toBe(
      "Whether the limit covers pinned rates could not be read, so what saving does to this purchase's cashback is not known."
    );
    expect(note?.clearRate).toBe(
      "The rate clearing falls back to could not be read."
    );
    expect(
      describePurchaseLimitPreview(
        preview({
          clearRate: { percentage: 0.04, source: "User", outcome: null },
        }),
        { hasOverride: true }
      )?.clearRate
    ).toBe(
      "Clearing falls back to 4% (this user); whether the limit covers it could not be read, so what clearing does to this purchase's cashback is not known."
    );
  });

  it("has nothing to say when the limit does not apply to the rate", () => {
    const none = { hasOverride: true };
    expect(describePurchaseLimitPreview(undefined, none)).toBeUndefined();
    expect(
      describePurchaseLimitPreview(
        { ...preview(), purchaseLimit: null },
        none
      )
    ).toBeUndefined();
    expect(
      describePurchaseLimitPreview({ ...preview(), repriceable: false }, none)
    ).toBeUndefined();
    expect(
      describePurchaseLimitPreview(
        {
          transactionId: "txn-1",
          accrued: false,
          repriceable: false,
          purchaseLimit: null,
        },
        none
      )
    ).toBeUndefined();
  });
});
