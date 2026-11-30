import { describe, expect, it } from "vitest";
import {
  bandProgressPct,
  cashbackBandsChanges,
  cashbackBandsFieldErrors,
  cashbackBandsPreviewBody,
  describeBandsDifference,
  describeCapsUnderBands,
  describeRewardsBand,
  formatBandsMonth,
  formatCashbackBandsValue,
  formatRatePoints,
  formatSignedUsd,
  isBandsMonth,
  pendingCashbackBandsEdits,
  releasesCashbackBandsToEveryone,
  settleCashbackBandsEdit,
  toCashbackBandsDraft,
  utcMonth,
  withCashbackBandsEdit,
} from "@/lib/cashback-bands";
import type { CashbackBandsConfig, CashbackBandsRewards } from "@/types";

/** A config as the backend might send it; the values are only test data. */
function config(overrides: Partial<CashbackBandsConfig> = {}): CashbackBandsConfig {
  return {
    enabled: true,
    audience: "team",
    startsAt: null,
    baseRate: 0.01,
    tier1LimitUsd: 1_000,
    tier2LimitUsd: 2_000,
    tier3LimitUsd: 4_000,
    countCategorySpend: true,
    countCampaignSpend: true,
    grandfatherPaidPrime: true,
    grandfatherSubscribedBefore: null,
    ...overrides,
  };
}

describe("cashback bands form", () => {
  it("round-trips a saved config with no errors and no changes", () => {
    const saved = config({ startsAt: "2026-12-01T00:00:00.000Z" });
    const draft = toCashbackBandsDraft(saved);
    expect(draft.baseRate).toBe("1");
    expect(draft.tier2LimitUsd).toBe("2000");
    expect(draft.startsAt).toBe("2026-12-01T00:00");
    expect(draft.grandfatherSubscribedBefore).toBe("");
    expect(cashbackBandsFieldErrors(draft)).toEqual({});
    expect(cashbackBandsChanges(draft, saved)).toEqual({});
  });

  it("sends only the fields that changed: the rate as a fraction, limits as numbers", () => {
    const draft = {
      ...toCashbackBandsDraft(config()),
      baseRate: "1.5",
      tier3LimitUsd: "5000",
      tier1LimitUsd: " 1000 ",
      audience: "everyone" as const,
      countCampaignSpend: false,
    };
    expect(cashbackBandsChanges(draft, config())).toEqual({
      baseRate: 0.015,
      tier3LimitUsd: 5_000,
      audience: "everyone",
      countCampaignSpend: false,
    });
  });

  it("sends a set date as ISO and a cleared one as null", () => {
    const saved = config({ grandfatherSubscribedBefore: "2026-11-15T12:00:00.000Z" });
    const draft = {
      ...toCashbackBandsDraft(saved),
      startsAt: "2026-12-01T00:00",
      grandfatherSubscribedBefore: "",
    };
    expect(cashbackBandsChanges(draft, saved)).toEqual({
      startsAt: "2026-12-01T00:00:00.000Z",
      grandfatherSubscribedBefore: null,
    });
  });

  it("does not see a saved instant with seconds as a change", () => {
    const saved = config({ startsAt: "2026-12-01T00:00:30.000Z" });
    expect(cashbackBandsChanges(toCashbackBandsDraft(saved), saved)).toEqual({});
  });

  it("refuses blanks, non-numbers, negative limits and rates outside 0–100%", () => {
    const errors = cashbackBandsFieldErrors({
      ...toCashbackBandsDraft(config()),
      baseRate: "101",
      tier1LimitUsd: "",
      tier2LimitUsd: "abc",
      tier3LimitUsd: "-1",
      startsAt: "not a date",
    });
    expect(errors).toEqual({
      baseRate: "Must be between 0% and 100%.",
      tier1LimitUsd: "Required.",
      tier2LimitUsd: "Must be a number.",
      tier3LimitUsd: "Must be $0 or more.",
      startsAt: "Not a valid date.",
    });
    expect(
      cashbackBandsFieldErrors({ ...toCashbackBandsDraft(config()), baseRate: " " }).baseRate,
    ).toBe("Required.");
    expect(
      cashbackBandsFieldErrors({ ...toCashbackBandsDraft(config()), baseRate: "x" }).baseRate,
    ).toBe("Must be a number.");
    // Zero is a real setting: no cashback past the band, or an empty band.
    expect(
      cashbackBandsFieldErrors({
        ...toCashbackBandsDraft(config()),
        baseRate: "0",
        tier1LimitUsd: "0",
      }),
    ).toEqual({});
  });
});

describe("cashback bands overrides", () => {
  it("drops an override typed back to the saved value", () => {
    const saved = config();
    const edited = withCashbackBandsEdit({}, "tier1LimitUsd", "1500", saved);
    expect(edited).toEqual({ tier1LimitUsd: "1500" });
    expect(withCashbackBandsEdit(edited, "tier1LimitUsd", "1000", saved)).toEqual({});
    expect(withCashbackBandsEdit({}, "enabled", false, saved)).toEqual({ enabled: false });
    expect(withCashbackBandsEdit({ enabled: false }, "enabled", true, saved)).toEqual({});
    expect(withCashbackBandsEdit({ audience: "everyone" }, "audience", "team", saved)).toEqual({});
    expect(withCashbackBandsEdit({ startsAt: "2026-12-01T00:00" }, "startsAt", "", saved)).toEqual(
      {},
    );
  });

  it("keeps a half-typed number as an override while the admin types", () => {
    expect(withCashbackBandsEdit({}, "baseRate", "1.", config())).toEqual({ baseRate: "1." });
    expect(withCashbackBandsEdit({}, "tier2LimitUsd", "", config())).toEqual({ tier2LimitUsd: "" });
  });

  it("drops an override that means the saved value once the box is left", () => {
    const saved = config();
    const typed = { baseRate: "1.0", tier1LimitUsd: "1000.00" };
    expect(cashbackBandsChanges({ ...toCashbackBandsDraft(saved), ...typed }, saved)).toEqual({});
    expect(settleCashbackBandsEdit(typed, "baseRate", saved)).toEqual({ tier1LimitUsd: "1000.00" });
    expect(settleCashbackBandsEdit(typed, "tier1LimitUsd", saved)).toEqual({ baseRate: "1.0" });
    // A real change, a blank or another field's edit stays.
    const kept = { tier1LimitUsd: "1200" };
    expect(settleCashbackBandsEdit(kept, "tier1LimitUsd", saved)).toBe(kept);
    expect(settleCashbackBandsEdit({ baseRate: "" }, "baseRate", saved)).toEqual({ baseRate: "" });
    expect(settleCashbackBandsEdit(kept, "tier2LimitUsd", saved)).toBe(kept);
  });

  it("after a save, keeps only the edits the save did not cover", () => {
    // The base rate and the start were previewed and saved; Ultra's band was
    // edited while the preview was open.
    const saved = config({ baseRate: 0.015, startsAt: "2026-12-01T00:00:00.000Z" });
    expect(
      pendingCashbackBandsEdits(
        {
          baseRate: "1.50",
          startsAt: "2026-12-01T00:00",
          tier3LimitUsd: "5000",
          enabled: true,
        },
        saved,
      ),
    ).toEqual({ tier3LimitUsd: "5000" });
    // A date cleared and saved as null is covered too.
    expect(pendingCashbackBandsEdits({ grandfatherSubscribedBefore: "" }, config())).toEqual({});
  });
});

describe("cashback bands release", () => {
  it("is a release when bands that are on widen to everyone", () => {
    expect(releasesCashbackBandsToEveryone(config(), config({ audience: "everyone" }))).toBe(true);
  });

  it("is a release when bands already set to everyone are switched on", () => {
    expect(
      releasesCashbackBandsToEveryone(
        config({ enabled: false, audience: "everyone" }),
        config({ audience: "everyone" }),
      ),
    ).toBe(true);
  });

  it("is not a release for the team, bands still off, or bands already released", () => {
    expect(releasesCashbackBandsToEveryone(config({ enabled: false }), config())).toBe(false);
    expect(
      releasesCashbackBandsToEveryone(
        config({ enabled: false }),
        config({ enabled: false, audience: "everyone" }),
      ),
    ).toBe(false);
    expect(
      releasesCashbackBandsToEveryone(
        config({ audience: "everyone" }),
        config({ audience: "everyone", baseRate: 0.02 }),
      ),
    ).toBe(false);
  });
});

describe("cashback bands preview", () => {
  it("formats a change's from and to values by field", () => {
    expect(formatCashbackBandsValue("baseRate", 0.01)).toBe("1%");
    expect(formatCashbackBandsValue("tier1LimitUsd", 1000)).toBe("$1,000");
    expect(formatCashbackBandsValue("tier2LimitUsd", 1500.5)).toBe("$1,500.50");
    expect(formatCashbackBandsValue("enabled", false)).toBe("Off");
    expect(formatCashbackBandsValue("audience", "everyone")).toBe("Everyone");
    expect(formatCashbackBandsValue("startsAt", null)).toBe("Not set");
    expect(formatCashbackBandsValue("startsAt", "2026-12-01T00:00:00.000Z")).toBe(
      "Dec 1, 2026, 00:00 UTC",
    );
  });

  it("adds the simulated month only when one is picked", () => {
    expect(cashbackBandsPreviewBody({ baseRate: 0.02 }, "")).toEqual({ baseRate: 0.02 });
    expect(cashbackBandsPreviewBody({}, "2026-10")).toEqual({ month: "2026-10" });
    expect(cashbackBandsPreviewBody({}, "2026-13")).toEqual({});
  });

  it("reads months as the API spells them", () => {
    expect(isBandsMonth("2026-01")).toBe(true);
    expect(isBandsMonth("2026-1")).toBe(false);
    expect(isBandsMonth("")).toBe(false);
    expect(utcMonth(new Date("2026-11-30T23:59:59.000Z"))).toBe("2026-11");
    expect(utcMonth(new Date("2026-12-01T00:00:00.000Z"))).toBe("2026-12");
    expect(formatBandsMonth("2026-10")).toBe("October 2026");
    expect(formatBandsMonth("soon")).toBe("soon");
  });

  it("says how the bands compare with the caps", () => {
    expect(describeBandsDifference(1234.5)).toEqual({
      text: "$1,234.50 more than the caps",
      tone: "more",
    });
    expect(describeBandsDifference(-80)).toEqual({
      text: "$80.00 less than the caps",
      tone: "less",
    });
    expect(describeBandsDifference(0.001)).toEqual({ text: "The same as the caps", tone: "same" });
  });

  it("signs a difference for a table column", () => {
    expect(formatSignedUsd(12.5)).toBe("+$12.50");
    expect(formatSignedUsd(-3)).toBe("−$3.00");
    expect(formatSignedUsd(0)).toBe("$0.00");
  });
});

describe("the caps under the bands", () => {
  it("says who the caps still apply to, from the saved config", () => {
    expect(describeCapsUnderBands(config({ enabled: false }))).toBe(
      "Cashback bands are off: these monthly caps apply to every cardholder.",
    );
    expect(describeCapsUnderBands(config())).toMatch(/tagged internal team members only/);
    expect(
      describeCapsUnderBands(
        config({ audience: "everyone", startsAt: "2026-12-01T00:00:00.000Z" }),
      ),
    ).toBe(
      "Cashback bands are on for everyone: these monthly caps now apply only to cardholders not on the bands — paid Prime members who subscribed before Dec 1, 2026, 00:00 UTC, until their renewal, and purchases made before Dec 1, 2026, 00:00 UTC.",
    );
    // No start and no cutoff: nobody is kept on the caps by date.
    expect(describeCapsUnderBands(config({ audience: "everyone" }))).toBe(
      "Cashback bands are on for everyone: these monthly caps now apply only to cardholders not on the bands.",
    );
    expect(
      describeCapsUnderBands(
        config({
          audience: "everyone",
          grandfatherPaidPrime: false,
          grandfatherSubscribedBefore: "2026-11-01T00:00:00.000Z",
        }),
      ),
    ).toBe(
      "Cashback bands are on for everyone: these monthly caps now apply only to cardholders not on the bands.",
    );
  });
});

describe("a user's band", () => {
  const bands = (overrides: Partial<CashbackBandsRewards> = {}): CashbackBandsRewards => ({
    month: "2026-11",
    resetsAt: "2026-12-01T00:00:00.000Z",
    tier: "core",
    spentUsd: 450,
    limitUsd: 1_000,
    remainingFullRateUsd: 550,
    fullRate: 3,
    baseRate: 1,
    currentRate: 3,
    state: "inside",
    tiers: [],
    ...overrides,
  });

  it("measures progress through the band", () => {
    expect(bandProgressPct(450, 1000)).toBe(45);
    expect(bandProgressPct(1500, 1000)).toBe(100);
    expect(bandProgressPct(-5, 1000)).toBe(0);
    expect(bandProgressPct(0, 0)).toBe(100);
  });

  it("reads percentage points as percents", () => {
    expect(formatRatePoints(3)).toBe("3%");
    expect(formatRatePoints(1.25)).toBe("1.25%");
    expect(formatRatePoints(Number.NaN)).toBe("—");
  });

  it("describes the band in place of the cap", () => {
    expect(describeRewardsBand(bands())).toBe("$450 of $1,000 at 3% · $550 left, then 1%");
    expect(
      describeRewardsBand(
        bands({ spentUsd: 1200, remainingFullRateUsd: 0, currentRate: 1, state: "after" }),
      ),
    ).toBe("Past the $1,000 at 3% · 1% now");
  });
});
