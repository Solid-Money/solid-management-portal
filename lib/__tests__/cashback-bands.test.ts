import { describe, expect, it } from "vitest";
import {
  applyCashbackBandsEdits,
  bandProgressPct,
  bandsPreviewMonthError,
  cashbackBandsChanges,
  cashbackBandsFieldErrors,
  cashbackBandsPreviewBody,
  cashbackBandsRelease,
  cashbackBandsReleases,
  describeBandsDifference,
  describeCapsUnderBands,
  describeExemptionRelease,
  describePurchaseLimitExceptions,
  describeGrandfatherRelease,
  describeGrandfathering,
  describePurchaseLimit,
  describeRewardsBand,
  describeUserPurchaseLimit,
  formatBandsMonth,
  formatCashbackBandsValue,
  formatRatePoints,
  formatSignedUsd,
  grandfatheredTiers,
  isBandsMonth,
  pendingCashbackBandsEdits,
  purchaseLimitRelease,
  purchaseLimitReleases,
  rebaseCashbackBandsEdits,
  releaseFrom,
  releaseKey,
  releasesCashbackBandsToEveryone,
  settleCashbackBandsEdit,
  supportsPurchaseLimit,
  toCashbackBandsDraft,
  utcMonth,
  withCashbackBandsEdit,
  type CashbackBandsEdits,
} from "@/lib/cashback-bands";
import type { CashbackBandsConfig, CashbackBandsRewards } from "@/types";

/** A config as the backend might send it; the values are only test data. */
function config(overrides: Partial<CashbackBandsConfig> = {}): CashbackBandsConfig {
  return {
    enabled: true,
    audience: "team",
    startsAt: null,
    tier1Rate: 0.03,
    tier2Rate: 0.04,
    tier3Rate: 0.05,
    baseRate: 0.01,
    tier1LimitUsd: 1_000,
    tier2LimitUsd: 2_000,
    tier3LimitUsd: 4_000,
    countCategorySpend: true,
    countCampaignSpend: true,
    grandfatherPaidPrime: true,
    grandfatherPaidUltra: true,
    grandfatherSubscribedBefore: null,
    purchaseLimitEnabled: true,
    purchaseLimitAudience: "team",
    purchaseLimitStartsAt: null,
    purchaseLimitUsd: 500,
    purchaseLimitEur: 500,
    purchaseLimitCampaigns: true,
    purchaseLimitCategory: false,
    purchaseLimitCustomRates: true,
    purchaseLimitExemptPaid: false,
    purchaseLimitExemptBefore: null,
    ...overrides,
  };
}

/** The admin's edits as plain values, each typed against `saved`. */
function typed(
  values: Partial<ReturnType<typeof toCashbackBandsDraft>>,
  saved: CashbackBandsConfig = config(),
): CashbackBandsEdits {
  let edits: CashbackBandsEdits = {};
  for (const [field, value] of Object.entries(values)) {
    edits = withCashbackBandsEdit(
      edits,
      field as keyof CashbackBandsConfig,
      value as never,
      saved,
    );
  }
  return edits;
}

/** Each edit's value, for comparing edits without their baselines. */
const valuesOf = (edits: CashbackBandsEdits) =>
  Object.fromEntries(Object.entries(edits).map(([field, edit]) => [field, edit?.value]));

describe("cashback bands form", () => {
  it("round-trips a saved config with no errors and no changes", () => {
    const saved = config({ startsAt: "2026-12-01T00:00:00.000Z" });
    const draft = toCashbackBandsDraft(saved);
    expect(draft.baseRate).toBe("1");
    expect(draft.tier3Rate).toBe("5");
    expect(draft.tier2LimitUsd).toBe("2000");
    expect(draft.startsAt).toBe("2026-12-01T00:00");
    expect(draft.grandfatherSubscribedBefore).toBe("");
    expect(cashbackBandsFieldErrors(draft)).toEqual({});
    expect(cashbackBandsChanges(draft, saved)).toEqual({});
  });

  it("sends only the fields that changed: rates as fractions, limits as numbers", () => {
    const draft = {
      ...toCashbackBandsDraft(config()),
      baseRate: "1.5",
      tier2Rate: "4.5",
      tier1Rate: "3.0",
      tier3LimitUsd: "5000",
      tier1LimitUsd: " 1000 ",
      audience: "everyone" as const,
      countCampaignSpend: false,
    };
    expect(cashbackBandsChanges(draft, config())).toEqual({
      baseRate: 0.015,
      tier2Rate: 0.045,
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

  it("refuses blanks, non-numbers and values outside the ranges the backend accepts", () => {
    const errors = cashbackBandsFieldErrors({
      ...toCashbackBandsDraft(config()),
      baseRate: "21",
      tier1Rate: "50.5",
      tier2Rate: "-1",
      tier1LimitUsd: "",
      tier2LimitUsd: "abc",
      tier3LimitUsd: "-1",
      startsAt: "not a date",
    });
    expect(errors).toEqual({
      baseRate: "Must be between 0% and 20%.",
      tier1Rate: "Must be between 0% and 50%.",
      tier2Rate: "Must be between 0% and 50%.",
      tier1LimitUsd: "Required.",
      tier2LimitUsd: "Must be a number.",
      tier3LimitUsd: "Must be between $0 and $10,000,000.",
      startsAt: "Not a valid date.",
    });
    expect(
      cashbackBandsFieldErrors({ ...toCashbackBandsDraft(config()), tier3Rate: " " }).tier3Rate,
    ).toBe("Required.");
    expect(
      cashbackBandsFieldErrors({ ...toCashbackBandsDraft(config()), baseRate: "x" }).baseRate,
    ).toBe("Must be a number.");
    expect(
      cashbackBandsFieldErrors({ ...toCashbackBandsDraft(config()), tier3LimitUsd: "10000001" })
        .tier3LimitUsd,
    ).toBe("Must be between $0 and $10,000,000.");
    // The ends of each range, and zero, are real settings.
    expect(
      cashbackBandsFieldErrors({
        ...toCashbackBandsDraft(config()),
        baseRate: "0",
        tier1Rate: "50",
        tier1LimitUsd: "0",
        tier3LimitUsd: "10000000",
      }),
    ).toEqual({});
  });
});

describe("cashback bands edits", () => {
  it("lays the edits over the saved config", () => {
    const saved = config();
    const draft = applyCashbackBandsEdits(saved, typed({ tier1Rate: "3.5", enabled: false }));
    expect(draft.tier1Rate).toBe("3.5");
    expect(draft.enabled).toBe(false);
    expect(draft.tier2Rate).toBe("4");
  });

  it("drops an edit typed back to the saved value", () => {
    const saved = config();
    const edited = withCashbackBandsEdit({}, "tier1LimitUsd", "1500", saved);
    expect(edited).toEqual({ tier1LimitUsd: { value: "1500", baseline: 1_000 } });
    expect(withCashbackBandsEdit(edited, "tier1LimitUsd", "1000", saved)).toEqual({});
    expect(valuesOf(withCashbackBandsEdit({}, "enabled", false, saved))).toEqual({ enabled: false });
    expect(withCashbackBandsEdit(typed({ enabled: false }), "enabled", true, saved)).toEqual({});
    expect(
      withCashbackBandsEdit(typed({ audience: "everyone" }), "audience", "team", saved),
    ).toEqual({});
    expect(
      withCashbackBandsEdit(typed({ startsAt: "2026-12-01T00:00" }), "startsAt", "", saved),
    ).toEqual({});
  });

  it("keeps a half-typed number as an edit while the admin types", () => {
    expect(valuesOf(typed({ baseRate: "1." }))).toEqual({ baseRate: "1." });
    expect(valuesOf(typed({ tier2LimitUsd: "" }))).toEqual({ tier2LimitUsd: "" });
  });

  it("measures input against the settings shown when it was typed, so typing back an older value is kept", () => {
    const first = withCashbackBandsEdit({}, "tier1LimitUsd", "1100", config());
    expect(first.tier1LimitUsd).toEqual({ value: "1100", baseline: 1_000 });
    // A refresh brought another admin's 1,200; the admin then types 1,000.
    const refreshed = config({ tier1LimitUsd: 1_200 });
    const reverted = withCashbackBandsEdit(first, "tier1LimitUsd", "1000", refreshed);
    expect(reverted.tier1LimitUsd).toEqual({ value: "1000", baseline: 1_200 });
    // Leaving the box keeps it: a deliberate change back, not a reformat.
    const settled = settleCashbackBandsEdit(reverted, "tier1LimitUsd", refreshed);
    expect(cashbackBandsChanges(applyCashbackBandsEdits(refreshed, settled), refreshed)).toEqual({
      tier1LimitUsd: 1_000,
    });
  });

  it("drops an edit that only reformats the saved value once the box is left", () => {
    const saved = config();
    const edits = typed({ baseRate: "1.0", tier1LimitUsd: "1000.00", tier2Rate: "4.00" });
    expect(cashbackBandsChanges(applyCashbackBandsEdits(saved, edits), saved)).toEqual({});
    expect(Object.keys(settleCashbackBandsEdit(edits, "baseRate", saved))).toEqual([
      "tier1LimitUsd",
      "tier2Rate",
    ]);
    expect(Object.keys(settleCashbackBandsEdit(edits, "tier2Rate", saved))).toEqual([
      "baseRate",
      "tier1LimitUsd",
    ]);
    // A real change, a blank or another field's edit stays.
    const kept = typed({ tier1LimitUsd: "1200" });
    expect(settleCashbackBandsEdit(kept, "tier1LimitUsd", saved)).toBe(kept);
    expect(valuesOf(settleCashbackBandsEdit(typed({ baseRate: "" }), "baseRate", saved))).toEqual({
      baseRate: "",
    });
    expect(settleCashbackBandsEdit(kept, "tier2LimitUsd", saved)).toBe(kept);
  });

  it("measures a formatting-only edit against the value it was typed against, not a newer save", () => {
    // "1000.00" typed over a saved 1,000; another admin then saved 1,200.
    const edits = typed({ tier1LimitUsd: "1000.00" });
    const refreshed = config({ tier1LimitUsd: 1_200 });

    // Leaving the box: it only reformatted 1,000, so it must not revert 1,200.
    expect(settleCashbackBandsEdit(edits, "tier1LimitUsd", refreshed)).toEqual({});

    // The refresh itself, before the box is left: the newer value shows.
    const rebased = rebaseCashbackBandsEdits(edits, refreshed);
    expect(rebased).toEqual({});
    expect(cashbackBandsChanges(applyCashbackBandsEdits(refreshed, rebased), refreshed)).toEqual(
      {},
    );
  });

  it("keeps a real change through a refresh, and edits whose field did not move", () => {
    const edits = typed({ tier1LimitUsd: "1500", baseRate: "1.0" });
    const refreshed = config({ tier1LimitUsd: 1_200 });
    const rebased = rebaseCashbackBandsEdits(edits, refreshed);
    expect(valuesOf(rebased)).toEqual({ tier1LimitUsd: "1500", baseRate: "1.0" });
    expect(settleCashbackBandsEdit(rebased, "tier1LimitUsd", refreshed)).toBe(rebased);
    expect(cashbackBandsChanges(applyCashbackBandsEdits(refreshed, rebased), refreshed)).toEqual({
      tier1LimitUsd: 1_500,
    });
    // Nothing moved: the same edits come back.
    expect(rebaseCashbackBandsEdits(edits, config())).toBe(edits);
  });

  it("after a save, keeps only the edits the save did not cover", () => {
    // The base rate, a band rate and the start were previewed and saved;
    // Ultra's band was edited while the preview was open.
    const before = config();
    const saved = config({
      baseRate: 0.015,
      tier1Rate: 0.035,
      startsAt: "2026-12-01T00:00:00.000Z",
    });
    expect(
      valuesOf(
        pendingCashbackBandsEdits(
          typed(
            {
              baseRate: "1.50",
              tier1Rate: "3.5",
              startsAt: "2026-12-01T00:00",
              tier3LimitUsd: "5000",
              enabled: false,
            },
            before,
          ),
          saved,
        ),
      ),
    ).toEqual({ tier3LimitUsd: "5000", enabled: false });
    // A date cleared and saved as null is covered too.
    expect(
      pendingCashbackBandsEdits(
        typed({ grandfatherSubscribedBefore: "" }, config({ grandfatherSubscribedBefore: "2026-11-01T00:00:00.000Z" })),
        config(),
      ),
    ).toEqual({});
  });
});

describe("cashback bands release", () => {
  const at = new Date("2026-12-10T12:00:00.000Z");
  const open = (overrides: Partial<CashbackBandsConfig> = {}) =>
    config({ audience: "everyone", ...overrides });

  it("is a release when bands that are on widen to everyone", () => {
    expect(releasesCashbackBandsToEveryone(config(), config({ audience: "everyone" }), at)).toBe(
      true,
    );
    expect(cashbackBandsRelease(config(), open(), at)).toBe("audience");
  });

  it("is a release when bands already set to everyone are switched on", () => {
    expect(releasesCashbackBandsToEveryone(open({ enabled: false }), open(), at)).toBe(true);
  });

  it("is a release when the start of open bands is cleared", () => {
    expect(
      cashbackBandsRelease(open({ startsAt: "2027-01-01T00:00:00.000Z" }), open(), at),
    ).toBe("start");
  });

  it("is a release when the start of open bands moves to now or the past", () => {
    const future = open({ startsAt: "2027-01-01T00:00:00.000Z" });
    expect(
      cashbackBandsRelease(future, open({ startsAt: "2026-12-01T00:00:00.000Z" }), at),
    ).toBe("start");
    expect(cashbackBandsRelease(future, open({ startsAt: at.toISOString() }), at)).toBe("start");
  });

  it("is not a release when a future start is moved but stays in the future", () => {
    const future = open({ startsAt: "2027-01-01T00:00:00.000Z" });
    expect(
      releasesCashbackBandsToEveryone(future, open({ startsAt: "2026-12-20T00:00:00.000Z" }), at),
    ).toBe(false);
    // Nor when it moves later.
    expect(
      releasesCashbackBandsToEveryone(future, open({ startsAt: "2027-02-01T00:00:00.000Z" }), at),
    ).toBe(false);
  });

  it("judges the start against the save instant", () => {
    const current = open({ startsAt: "2027-01-01T00:00:00.000Z" });
    const proposed = open({ startsAt: "2026-12-10T12:05:00.000Z" });
    expect(releasesCashbackBandsToEveryone(current, proposed, at)).toBe(false);
    expect(
      releasesCashbackBandsToEveryone(current, proposed, new Date("2026-12-10T12:06:00.000Z")),
    ).toBe(true);
  });

  it("is a release when grandfathered members on open bands lose their capped terms", () => {
    const kept = open({ grandfatherSubscribedBefore: "2026-12-01T00:00:00.000Z" });
    // Either tier's grandfathering switched off, while the other's stays on.
    expect(cashbackBandsRelease(kept, open({ ...kept, grandfatherPaidPrime: false }), at)).toBe(
      "grandfather",
    );
    expect(cashbackBandsRelease(kept, open({ ...kept, grandfatherPaidUltra: false }), at)).toBe(
      "grandfather",
    );
    // Switched back on is not a release.
    expect(
      cashbackBandsRelease(open({ ...kept, grandfatherPaidUltra: false }), kept, at),
    ).toBeNull();
    expect(
      cashbackBandsRelease(
        kept,
        open({ grandfatherSubscribedBefore: "2026-11-01T00:00:00.000Z" }),
        at,
      ),
    ).toBe("grandfather");
    // A cutoff moved to exactly the save instant: a membership that began at
    // that instant is no longer before it, and loses its capped terms.
    const keptUntilLater = open({ grandfatherSubscribedBefore: "2026-12-20T00:00:00.000Z" });
    expect(
      cashbackBandsRelease(
        keptUntilLater,
        open({ grandfatherSubscribedBefore: at.toISOString() }),
        at,
      ),
    ).toBe("grandfather");
  });

  it("names every way one save releases the bands", () => {
    const kept = open({
      startsAt: "2027-01-01T00:00:00.000Z",
      grandfatherSubscribedBefore: "2026-12-01T00:00:00.000Z",
    });
    const proposed = open({
      startsAt: null,
      grandfatherSubscribedBefore: "2026-12-01T00:00:00.000Z",
      grandfatherPaidUltra: false,
    });
    expect(cashbackBandsReleases(kept, proposed, at)).toEqual(["start", "grandfather"]);
    expect(cashbackBandsRelease(kept, proposed, at)).toBe("start");
    expect(cashbackBandsReleases(config(), open(), at)).toEqual(["audience"]);
    expect(cashbackBandsReleases(open(), open(), at)).toEqual([]);
  });

  it("names grandfathering ending in the same save that widens the audience", () => {
    const team = config({ grandfatherSubscribedBefore: "2026-12-01T00:00:00.000Z" });
    expect(
      cashbackBandsReleases(
        team,
        open({
          grandfatherSubscribedBefore: "2026-12-01T00:00:00.000Z",
          grandfatherPaidUltra: false,
        }),
        at,
      ),
    ).toEqual(["audience", "grandfather"]);
    expect(
      cashbackBandsReleases(
        team,
        open({ grandfatherPaidPrime: false, grandfatherPaidUltra: false }),
        at,
      ),
    ).toEqual(["audience", "grandfather"]);
    // Widening alone stays one effect.
    expect(
      cashbackBandsReleases(
        team,
        open({ grandfatherSubscribedBefore: "2026-12-01T00:00:00.000Z" }),
        at,
      ),
    ).toEqual(["audience"]);
  });

  it("does not add a start to a widening: its warning names when", () => {
    // No release to everyone was scheduled before the save, so a start moved
    // into the past only says when the widening applies.
    const cutoff = { grandfatherSubscribedBefore: "2026-12-01T00:00:00.000Z" };
    const team = config({ ...cutoff, startsAt: "2027-01-01T00:00:00.000Z" });
    const proposed = open({ ...cutoff, startsAt: "2026-12-10T12:01:00.000Z" });
    const keyAt = (instant: string, to = proposed, from = team) =>
      releaseKey(cashbackBandsReleases(from, to, new Date(instant)));
    expect(keyAt("2026-12-10T12:00:50.000Z")).toBe("audience");
    expect(keyAt("2026-12-10T12:01:05.000Z")).toBe("audience");
    expect(cashbackBandsReleases(team, open({ ...cutoff, startsAt: null }), at)).toEqual([
      "audience",
    ]);
    // With the cutoff following the start, the moved start passing does take
    // members off the caps, and the admin is asked again.
    const byStart = config({ startsAt: "2027-01-01T00:00:00.000Z" });
    const moved = open({ startsAt: "2026-12-10T12:01:00.000Z" });
    expect(keyAt("2026-12-10T12:00:50.000Z", moved, byStart)).toBe("audience");
    expect(keyAt("2026-12-10T12:01:05.000Z", moved, byStart)).toBe("audience+grandfather");
  });

  it("says which grandfathered members lose their capped terms", () => {
    const kept = open({ grandfatherSubscribedBefore: "2026-12-01T00:00:00.000Z" });
    expect(describeGrandfatherRelease(kept, open({ ...kept, grandfatherPaidUltra: false }))).toBe(
      "Ultra members who were kept on the caps earn on the bands from now on. Prime members keep their capped terms.",
    );
    expect(
      describeGrandfatherRelease(
        kept,
        open({ ...kept, grandfatherPaidPrime: false, grandfatherPaidUltra: false }),
      ),
    ).toMatch(/^Members who were kept on the caps/);
    expect(
      describeGrandfatherRelease(
        kept,
        open({ grandfatherSubscribedBefore: "2026-11-01T00:00:00.000Z" }),
      ),
    ).toMatch(/^Of the Prime and Ultra members, only those who held their tier before .+ stay on the caps/);
  });

  it("says grandfathered members move at a start still ahead, not now", () => {
    // Widening team bands that start on January 1 and dropping Ultra's
    // grandfathering on December 10: nobody is on the bands before the start.
    const team = config({ grandfatherSubscribedBefore: "2026-12-01T00:00:00.000Z" });
    const proposed = open({
      startsAt: "2027-01-01T00:00:00.000Z",
      grandfatherSubscribedBefore: "2026-12-01T00:00:00.000Z",
      grandfatherPaidUltra: false,
    });
    expect(cashbackBandsReleases(team, proposed, at)).toEqual(["audience", "grandfather"]);
    const ahead = describeGrandfatherRelease(team, proposed, at);
    expect(ahead).toMatch(/^Ultra members who were kept on the caps earn on the bands from .*2027/);
    expect(ahead).not.toMatch(/from now on/);
    // Once the start has passed, they move now.
    expect(
      describeGrandfatherRelease(team, proposed, new Date("2027-01-02T00:00:00.000Z")),
    ).toMatch(/earn on the bands from now on\./);
  });

  it("is not a release for the team, bands still off, or open bands that change nothing of the kind", () => {
    expect(releasesCashbackBandsToEveryone(config({ enabled: false }), config(), at)).toBe(false);
    expect(
      releasesCashbackBandsToEveryone(
        config({ enabled: false }),
        config({ enabled: false, audience: "everyone" }),
        at,
      ),
    ).toBe(false);
    expect(releasesCashbackBandsToEveryone(open(), open({ baseRate: 0.02 }), at)).toBe(false);
    // A start set where there was none keeps more on the caps, not fewer.
    expect(
      releasesCashbackBandsToEveryone(open(), open({ startsAt: "2026-12-01T00:00:00.000Z" }), at),
    ).toBe(false);
    // Clearing the start of team-only bands releases nothing to everyone.
    expect(
      releasesCashbackBandsToEveryone(config({ startsAt: "2027-01-01T00:00:00.000Z" }), config(), at),
    ).toBe(false);
  });
});

describe("cashback bands preview", () => {
  it("formats a change's from and to values by field", () => {
    expect(formatCashbackBandsValue("baseRate", 0.01)).toBe("1%");
    expect(formatCashbackBandsValue("tier3Rate", 0.05)).toBe("5%");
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
    expect(cashbackBandsPreviewBody({}, "1999-12")).toEqual({});
  });

  it("reads months as the API spells them: years 2000 to 2999", () => {
    expect(isBandsMonth("2026-01")).toBe(true);
    expect(isBandsMonth("2000-01")).toBe(true);
    expect(isBandsMonth("2999-12")).toBe(true);
    expect(isBandsMonth("1999-12")).toBe(false);
    expect(isBandsMonth("3000-01")).toBe(false);
    expect(isBandsMonth("2026-1")).toBe(false);
    expect(isBandsMonth("")).toBe(false);
    expect(utcMonth(new Date("2026-11-30T23:59:59.000Z"))).toBe("2026-11");
    expect(utcMonth(new Date("2026-12-01T00:00:00.000Z"))).toBe("2026-12");
    expect(formatBandsMonth("2026-10")).toBe("October 2026");
    expect(formatBandsMonth("soon")).toBe("soon");
  });

  it("refuses a malformed or future month before the preview is sent", () => {
    const now = new Date("2026-11-30T23:59:00.000Z");
    expect(bandsPreviewMonthError("", now)).toBeNull();
    expect(bandsPreviewMonthError("2026-11", now)).toBeNull();
    expect(bandsPreviewMonthError("2026-10", now)).toBeNull();
    expect(bandsPreviewMonthError("2026-12", now)).toBe(
      "Pick November 2026 or an earlier month: a future month has no purchases.",
    );
    expect(bandsPreviewMonthError("1999-12", now)).toBe("Use a month from 2000 on, as YYYY-MM.");
    expect(bandsPreviewMonthError("2026-1", now)).toBe("Use a month from 2000 on, as YYYY-MM.");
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
  const now = new Date("2026-11-30T12:00:00.000Z");

  it("says who the caps still apply to, from the saved config", () => {
    expect(describeCapsUnderBands(config({ enabled: false }), now)).toBe(
      "Cashback bands are off: these monthly caps apply to every cardholder.",
    );
    expect(
      describeCapsUnderBands(
        config({ audience: "everyone", startsAt: "2026-12-01T00:00:00.000Z" }),
        now,
      ),
    ).toBe(
      "Cashback bands are on for everyone: these monthly caps now apply only to cardholders not on the bands — Prime and Ultra members who have held their tier since before Dec 1, 2026, 00:00 UTC, until that membership renews, FUSE lock ends or Earn hold lapses, and purchases made before Dec 1, 2026, 00:00 UTC.",
    );
    // No start and no cutoff: nobody is kept on the caps by date.
    expect(describeCapsUnderBands(config({ audience: "everyone" }), now)).toBe(
      "Cashback bands are on for everyone: these monthly caps now apply only to cardholders not on the bands.",
    );
    expect(
      describeCapsUnderBands(
        config({
          audience: "everyone",
          grandfatherPaidPrime: false,
          grandfatherPaidUltra: false,
          grandfatherSubscribedBefore: "2026-11-01T00:00:00.000Z",
        }),
        now,
      ),
    ).toBe(
      "Cashback bands are on for everyone: these monthly caps now apply only to cardholders not on the bands.",
    );
    expect(
      describeCapsUnderBands(
        config({
          audience: "everyone",
          grandfatherPaidPrime: false,
          grandfatherSubscribedBefore: "2026-11-01T00:00:00.000Z",
        }),
        now,
      ),
    ).toContain("— Ultra members who have held their tier since before Nov 1, 2026");
  });

  it("names the tiers kept on the caps, and how a member is kept", () => {
    expect(grandfatheredTiers(config())).toBe("Prime and Ultra");
    expect(grandfatheredTiers(config({ grandfatherPaidUltra: false }))).toBe("Prime");
    expect(
      grandfatheredTiers(config({ grandfatherPaidPrime: false, grandfatherPaidUltra: false })),
    ).toBeNull();

    expect(
      describeGrandfathering({
        grandfatheredUntil: "2027-10-01T00:00:00.000Z",
        grandfatheredRoute: "lock",
      }),
    ).toBe("by their FUSE lock, until Oct 1, 2027, 00:00 UTC");
    expect(
      describeGrandfathering({ grandfatheredUntil: null, grandfatheredRoute: "balance" }),
    ).toBe("by holding in Earn, for as long as they hold");
    // An older server names no route.
    expect(describeGrandfathering({ grandfatheredUntil: "2027-11-27T00:00:00.000Z" })).toBe(
      "until Nov 27, 2027, 00:00 UTC",
    );
    expect(describeGrandfathering({ grandfatheredUntil: null })).toBeNull();
  });

  it("for the team, keeps tagged members' purchases before a future start on the caps", () => {
    const teamOnly =
      "Cashback bands are on for tagged internal team members only: every other cardholder is still held to these monthly caps.";
    expect(describeCapsUnderBands(config(), now)).toBe(teamOnly);
    expect(describeCapsUnderBands(config({ startsAt: "2026-12-01T00:00:00.000Z" }), now)).toBe(
      "Cashback bands are on for tagged internal team members only: every other cardholder is still held to these monthly caps, and so are tagged members' purchases made before Dec 1, 2026, 00:00 UTC.",
    );
    // A start already passed: the current wording.
    expect(describeCapsUnderBands(config({ startsAt: "2026-11-01T00:00:00.000Z" }), now)).toBe(
      teamOnly,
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

describe("the per-purchase limit settings", () => {
  it("round-trips the limit with no errors and no changes", () => {
    const saved = config({
      purchaseLimitStartsAt: "2027-01-15T00:00:00.000Z",
      purchaseLimitEur: 450,
    });
    const draft = toCashbackBandsDraft(saved);
    expect(draft.purchaseLimitUsd).toBe("500");
    expect(draft.purchaseLimitEur).toBe("450");
    expect(draft.purchaseLimitAudience).toBe("team");
    expect(draft.purchaseLimitStartsAt).toBe("2027-01-15T00:00");
    expect(cashbackBandsFieldErrors(draft)).toEqual({});
    expect(cashbackBandsChanges(draft, saved)).toEqual({});
  });

  it("sends the limit changes as the API takes them", () => {
    const saved = config();
    const form = applyCashbackBandsEdits(
      saved,
      typed({
        purchaseLimitAudience: "everyone",
        purchaseLimitUsd: "750",
        purchaseLimitCategory: true,
        purchaseLimitStartsAt: "2027-02-01T00:00",
      }),
    );
    expect(cashbackBandsChanges(form, saved)).toEqual({
      purchaseLimitAudience: "everyone",
      purchaseLimitUsd: 750,
      purchaseLimitCategory: true,
      purchaseLimitStartsAt: "2027-02-01T00:00:00.000Z",
    });
  });

  it("refuses a limit below one unit, blank or not a number", () => {
    const form = applyCashbackBandsEdits(
      config(),
      typed({
        purchaseLimitUsd: "0",
        purchaseLimitEur: "",
        purchaseLimitExemptBefore: "soon",
      }),
    );
    const errors = cashbackBandsFieldErrors(form);
    expect(errors.purchaseLimitUsd).toBe("Must be between $1 and $10,000,000.");
    expect(errors.purchaseLimitEur).toBe("Required.");
    expect(errors.purchaseLimitExemptBefore).toBe("Not a valid date.");
  });

  it("sends nothing for an untouched form on a server that predates Ultra grandfathering and the limit", () => {
    const older = config();
    for (const field of [
      "grandfatherPaidUltra",
      "purchaseLimitEnabled",
      "purchaseLimitAudience",
      "purchaseLimitStartsAt",
      "purchaseLimitUsd",
      "purchaseLimitEur",
      "purchaseLimitCampaigns",
      "purchaseLimitCategory",
      "purchaseLimitCustomRates",
      "purchaseLimitExemptPaid",
      "purchaseLimitExemptBefore",
    ] as const) {
      delete (older as Partial<CashbackBandsConfig>)[field];
    }
    const draft = toCashbackBandsDraft(older);
    expect(draft.grandfatherPaidUltra).toBe(false);
    expect(cashbackBandsChanges(draft, older)).toEqual({});
    // A base-rate edit sends the base rate alone.
    expect(
      cashbackBandsChanges(
        applyCashbackBandsEdits(older, typed({ baseRate: "2" }, older)),
        older,
      ),
    ).toEqual({ baseRate: 0.02 });
    // Switching Ultra grandfathering on is still a change.
    expect(
      cashbackBandsChanges(
        applyCashbackBandsEdits(older, typed({ grandfatherPaidUltra: true }, older)),
        older,
      ),
    ).toEqual({ grandfatherPaidUltra: true });
  });

  it("leaves the limit out entirely for a server that predates it", () => {
    const older = config();
    for (const field of [
      "purchaseLimitEnabled",
      "purchaseLimitAudience",
      "purchaseLimitStartsAt",
      "purchaseLimitUsd",
      "purchaseLimitEur",
      "purchaseLimitCampaigns",
      "purchaseLimitCategory",
      "purchaseLimitCustomRates",
      "purchaseLimitExemptPaid",
      "purchaseLimitExemptBefore",
    ] as const) {
      delete (older as Partial<CashbackBandsConfig>)[field];
    }
    expect(supportsPurchaseLimit(older)).toBe(false);
    expect(supportsPurchaseLimit(config())).toBe(true);
    const draft = toCashbackBandsDraft(older);
    // Its blank boxes are no error, and no change is sent for them.
    expect(
      cashbackBandsFieldErrors(draft, { purchaseLimit: false }),
    ).toEqual({});
    expect(
      cashbackBandsChanges({ ...draft, baseRate: "2" }, older),
    ).toEqual({ baseRate: 0.02 });
    expect(describePurchaseLimit(older)).toBeNull();
  });

  it("shows the limit values in a preview's change list", () => {
    expect(formatCashbackBandsValue("purchaseLimitUsd", 500)).toBe("$500");
    expect(formatCashbackBandsValue("purchaseLimitEur", 450)).toMatch(/€\s?450/);
    expect(formatCashbackBandsValue("purchaseLimitAudience", "team")).toBe(
      "Internal team (members tagged “Per-purchase cashback limit”)",
    );
    expect(formatCashbackBandsValue("purchaseLimitCategory", false)).toBe("Off");
  });

  it("describes the saved limit for the status badge", () => {
    expect(describePurchaseLimit(config())).toMatch(
      /^First \$500 \/ €\s?500 of each purchase · team only$/,
    );
    expect(
      describePurchaseLimit(config({ purchaseLimitAudience: "everyone" })),
    ).toMatch(/· everyone$/);
    expect(
      describePurchaseLimit(config({ purchaseLimitEnabled: false })),
    ).toBeNull();
  });
});

describe("releasing the per-purchase limit", () => {
  const at = new Date("2027-01-10T00:00:00.000Z");
  const open = { purchaseLimitAudience: "everyone" as const };

  it("asks when the limit reaches every cardholder", () => {
    expect(purchaseLimitRelease(config(), config(open), at)).toBe("audience");
    // Set to everyone while off, then switched on.
    expect(
      purchaseLimitRelease(
        config({ ...open, purchaseLimitEnabled: false }),
        config(open),
        at,
      ),
    ).toBe("audience");
    // Back to the team is no release.
    expect(purchaseLimitRelease(config(open), config(), at)).toBeNull();
    expect(purchaseLimitRelease(config(open), config(open), at)).toBeNull();
  });

  it("asks when a start is cleared or brought forward to now, not when it is rescheduled ahead", () => {
    const ahead = config({
      ...open,
      purchaseLimitStartsAt: "2027-02-01T00:00:00.000Z",
    });
    expect(
      purchaseLimitRelease(
        ahead,
        config({ ...open, purchaseLimitStartsAt: null }),
        at,
      ),
    ).toBe("start");
    expect(
      purchaseLimitRelease(
        ahead,
        config({ ...open, purchaseLimitStartsAt: "2027-01-05T00:00:00.000Z" }),
        at,
      ),
    ).toBe("start");
    expect(
      purchaseLimitRelease(
        ahead,
        config({ ...open, purchaseLimitStartsAt: "2027-01-20T00:00:00.000Z" }),
        at,
      ),
    ).toBeNull();
  });

  it("asks when exempt paid members lose the exemption", () => {
    const exempt = config({
      ...open,
      purchaseLimitExemptPaid: true,
      purchaseLimitExemptBefore: "2027-01-01T00:00:00.000Z",
    });
    expect(
      purchaseLimitRelease(
        exempt,
        config({ ...open, purchaseLimitExemptPaid: false }),
        at,
      ),
    ).toBe("exemption");
    expect(
      purchaseLimitRelease(
        exempt,
        config({
          ...open,
          purchaseLimitExemptPaid: true,
          purchaseLimitExemptBefore: "2026-12-01T00:00:00.000Z",
        }),
        at,
      ),
    ).toBe("exemption");
  });
});

describe("releasing the per-purchase limit in more than one way", () => {
  const open = { purchaseLimitAudience: "everyone" as const };
  // An enabled limit open to everyone, starting 12:02 with paid members
  // exempt until then.
  const current = config({
    ...open,
    purchaseLimitStartsAt: "2027-01-10T12:02:00.000Z",
    purchaseLimitExemptPaid: true,
    purchaseLimitExemptBefore: "2027-01-01T00:00:00.000Z",
  });

  it("names the exemption ending when the same save moves the start", () => {
    const proposed = config({
      ...open,
      purchaseLimitStartsAt: "2027-01-10T11:00:00.000Z",
      purchaseLimitExemptPaid: false,
    });
    expect(
      purchaseLimitReleases(current, proposed, new Date("2027-01-10T12:00:00.000Z")),
    ).toEqual(["start", "exemption"]);
    expect(describeExemptionRelease(proposed)).toMatch(
      /^Prime and Ultra members who were earning on the whole purchase/,
    );
  });

  it("names the exemption ending in the same save that widens the audience", () => {
    const team = config({
      purchaseLimitExemptPaid: true,
      purchaseLimitExemptBefore: "2027-01-01T00:00:00.000Z",
    });
    const at = new Date("2027-01-10T12:00:00.000Z");
    expect(
      purchaseLimitReleases(
        team,
        config({ ...open, purchaseLimitExemptPaid: false }),
        at,
      ),
    ).toEqual(["audience", "exemption"]);
    expect(
      purchaseLimitReleases(
        team,
        config({
          ...open,
          purchaseLimitExemptPaid: true,
          purchaseLimitExemptBefore: "2027-01-01T00:00:00.000Z",
        }),
        at,
      ),
    ).toEqual(["audience"]);
    // A start moved into the past while widening stays the widening alone.
    expect(
      purchaseLimitReleases(
        config({ purchaseLimitStartsAt: "2027-01-10T12:02:00.000Z" }),
        config({ ...open, purchaseLimitStartsAt: "2027-01-10T11:00:00.000Z" }),
        at,
      ),
    ).toEqual(["audience"]);
  });

  it("says paid members are limited from a start still ahead, not now", () => {
    const team = config({
      purchaseLimitStartsAt: "2027-01-01T00:00:00.000Z",
      purchaseLimitExemptPaid: true,
      purchaseLimitExemptBefore: "2026-12-01T00:00:00.000Z",
    });
    const proposed = config({
      ...open,
      purchaseLimitStartsAt: "2027-01-01T00:00:00.000Z",
      purchaseLimitExemptPaid: false,
    });
    const at = new Date("2026-12-10T12:00:00.000Z");
    expect(purchaseLimitReleases(team, proposed, at)).toEqual(["audience", "exemption"]);
    const ahead = describeExemptionRelease(proposed, at);
    expect(ahead).toMatch(/earn on its first part only from .*2027/);
    expect(ahead).not.toMatch(/from now on/);
    expect(describeExemptionRelease(proposed, new Date("2027-01-02T00:00:00.000Z"))).toMatch(
      /only from now on\.$/,
    );
  });

  it("times an acknowledgement by a start still ahead, else from now on", () => {
    const at = new Date("2026-12-10T00:00:00.000Z");
    const ahead = releaseFrom("2027-01-01T00:00:00.000Z", at);
    expect(ahead).toMatch(/^from /);
    expect(ahead).not.toBe("from now on");
    expect(releaseFrom("2026-12-01T00:00:00.000Z", at)).toBe("from now on");
    expect(releaseFrom(null, at)).toBe("from now on");
    expect(releaseFrom("not a date", at)).toBe("from now on");
  });

  it("asks again once the save instant passes a moved start", () => {
    const proposed = config({
      ...open,
      purchaseLimitStartsAt: "2027-01-10T12:01:00.000Z",
      purchaseLimitExemptPaid: false,
    });
    const before = releaseKey(
      purchaseLimitReleases(current, proposed, new Date("2027-01-10T12:00:50.000Z")),
    );
    const after = releaseKey(
      purchaseLimitReleases(current, proposed, new Date("2027-01-10T12:01:05.000Z")),
    );
    expect(before).toBe("exemption");
    expect(after).toBe("start+exemption");
    expect(after).not.toBe(before);
    expect(releaseKey([])).toBe("");
  });

  it("says who stays exempt when the cutoff moves earlier", () => {
    expect(
      describeExemptionRelease(
        config({
          ...open,
          purchaseLimitExemptPaid: true,
          purchaseLimitExemptBefore: "2026-12-01T00:00:00.000Z",
        }),
      ),
    ).toMatch(/^Only Prime and Ultra members who held their tier before .+ stay exempt/);
  });
});

describe("what the per-purchase limit leaves whole", () => {
  it("names the exempt paid members and the rates it does not cut", () => {
    // The defaults: category cashback is not limited.
    expect(describePurchaseLimitExceptions(config())).toBe(
      "Category cashback still pays on the whole purchase.",
    );
    expect(
      describePurchaseLimitExceptions(
        config({
          purchaseLimitCampaigns: false,
          purchaseLimitCustomRates: false,
          purchaseLimitExemptPaid: true,
          purchaseLimitStartsAt: "2027-01-01T00:00:00.000Z",
        }),
      ),
    ).toBe(
      "Exempt paid members still earn on the whole purchase, and campaign, category and pinned-rate cashback still pays on it.",
    );
    expect(
      describePurchaseLimitExceptions(
        config({
          purchaseLimitCategory: true,
          purchaseLimitExemptPaid: true,
          purchaseLimitExemptBefore: "2027-01-01T00:00:00.000Z",
        }),
      ),
    ).toBe("Exempt paid members still earn on the whole purchase.");
  });

  it("says nothing when the limit cuts every purchase and rate", () => {
    expect(describePurchaseLimitExceptions(config({ purchaseLimitCategory: true }))).toBeNull();
    // An exemption with no cutoff and no start exempts nobody.
    expect(
      describePurchaseLimitExceptions(
        config({ purchaseLimitCategory: true, purchaseLimitExemptPaid: true }),
      ),
    ).toBeNull();
    // Settings an older server does not send are not claimed either way.
    expect(
      describePurchaseLimitExceptions({
        purchaseLimitEnabled: true,
        purchaseLimitAudience: "everyone",
      }),
    ).toBeNull();
  });
});

describe("a user on the per-purchase limit", () => {
  const view = {
    limited: true,
    reason: "team" as const,
    limitUsd: 500,
    limitEur: 450,
    startsAt: null,
    exemptUntil: null,
    exemptRoute: null,
  };

  it("says what part of each purchase earns", () => {
    expect(describeUserPurchaseLimit(view)).toMatch(
      /^Cashback on the first \$500 \(€\s?450 on a euro card\) of each purchase the limit covers\.$/,
    );
  });

  it("says how and until when an exempt member earns on the whole purchase", () => {
    expect(
      describeUserPurchaseLimit({
        ...view,
        limited: false,
        reason: "exempt",
        exemptRoute: "lock",
        exemptUntil: "2027-10-01T00:00:00.000Z",
      }),
    ).toMatch(
      /^Earns on the whole purchase by their FUSE lock, until .+; then on the first \$500 .+ of each purchase the limit covers\.$/,
    );
    expect(
      describeUserPurchaseLimit({ ...view, limited: false, reason: "disabled" }),
    ).toBe("Earns on the whole purchase.");
  });
});
