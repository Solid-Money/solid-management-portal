import { describe, expect, it } from "vitest";
import {
  describeTierPricingValue,
  dollarsToCents,
  formatCents,
  formatUsd,
} from "@/lib/deposit-fee-tier-pricing";

describe("dollarsToCents", () => {
  it("reads whole dollars and cents exactly", () => {
    expect(dollarsToCents("1")).toBe(100);
    expect(dollarsToCents("1.5")).toBe(150);
    expect(dollarsToCents(" 0.07 ")).toBe(7);
    expect(dollarsToCents("0")).toBe(0);
  });

  it("refuses anything that is not a dollar amount", () => {
    expect(dollarsToCents("")).toBeNull();
    expect(dollarsToCents("1.234")).toBeNull();
    expect(dollarsToCents("-1")).toBeNull();
    expect(dollarsToCents("$1")).toBeNull();
    expect(dollarsToCents("1e2")).toBeNull();
  });
});

describe("formatting", () => {
  it("shows cents and dollars with two places", () => {
    expect(formatCents(100)).toBe("$1.00");
    expect(formatUsd(1234.5)).toBe("$1,234.50");
  });

  it("describes each kind of tier pricing change", () => {
    expect(describeTierPricingValue("flat_fee", 100)).toBe("$1.00");
    expect(describeTierPricingValue("charges_route_rate", false)).toBe(
      "no route rate",
    );
    expect(describeTierPricingValue("max_flat_share", 100_000)).toBe(
      "10% of the deposit",
    );
    expect(describeTierPricingValue("flat_fee", undefined)).toBe("—");
  });
});
