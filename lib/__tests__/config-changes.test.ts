import { describe, expect, it } from "vitest";

import { configSectionChanges } from "@/lib/config-changes";

describe("configSectionChanges", () => {
  it("reads a stored fraction as the percentage its box shows", () => {
    expect(
      configSectionChanges(
        "yieldBoost",
        { enabled: true, tier2: { apy: 0.07, maxDepositUsd: 1000 } },
        { enabled: true, tier2: { apy: 0.075, maxDepositUsd: 1500 } },
      ),
    ).toEqual([
      { label: "Tier 2 (Prime) › APY", from: "7%", to: "7.5%" },
      { label: "Tier 2 (Prime) › Max deposit USD", from: "1000", to: "1500" },
    ]);
  });

  it("covers only the fee being published, not another's unsaved edit", () => {
    const saved = { swap: { enabled: true, tier1: 0.005 }, fx: { tier1: 0.01 } };
    const draft = { swap: { enabled: true, tier1: 0.006 }, fx: { tier1: 0.02 } };
    expect(configSectionChanges("productFees", saved, draft, "swap")).toEqual([
      { label: "Swap › Tier 1 (Core)", from: "0.5%", to: "0.6%" },
    ]);
  });

  it("leaves a plain number under a tier alone outside the rate sections", () => {
    expect(
      configSectionChanges("tiers", { tier1: { max: 5 } }, { tier1: { max: 6 } }),
    ).toEqual([{ label: "Tier 1 (Core) › Max", from: "5", to: "6" }]);
  });

  it("shows an emptied number box as the 0 it is saved as", () => {
    expect(
      configSectionChanges(
        "cashback",
        { tier1: { monthlyCap: 50 }, startsAt: "2026-12-01" },
        { tier1: { monthlyCap: "" }, startsAt: "" },
      ),
    ).toEqual([
      { label: "Tier 1 (Core) › Monthly cap", from: "50", to: "0" },
      { label: "Starts at", from: "2026-12-01", to: "not set" },
    ]);
  });

  it("finds nothing to save when nothing differs", () => {
    expect(configSectionChanges("tiers", { tier1: { max: 5 } }, { tier1: { max: "5" } })).toEqual([]);
  });
});
