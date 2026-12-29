import { describe, expect, it } from "vitest";

import {
  backfillPhraseMatches,
  backfillProgress,
  correctionPhraseMatches,
  correctionProgress,
  correctionWindow,
  isCorrectionResuming,
  parseUserIds,
  pointsConfigChanges,
  pointsConfigError,
  pointsConfigWarning,
  rewardTypeLabel,
  skipLabel,
  toggleVault,
  vaultsLabel,
  backfillWindow,
  lastBackfillDay,
  seasonOneEndOf,
  msUntilBackfillExpiry,
} from "@/lib/holding-points";
import type {
  HoldingBackfillRun,
  HoldingCorrectionRun,
  PointsEarningConfig,
} from "@/types";

const config = (
  overrides: Partial<PointsEarningConfig> = {},
): PointsEarningConfig => ({
  cardSpendEnabled: true,
  swapEnabled: true,
  holdingFundsEnabled: true,
  cardBalanceEnabled: false,
  cardSpendPointsPerDollar: 1,
  swapPointsPerDollar: 1,
  holdingFundsMultiplier: 5,
  cardBalancePointsPerDollarPerHour: 1,
  holdingFundsCountedVaults: ["soUsd", "soEth", "soFuse", "soEur", "soBtc"],
  holdingFundsMaxBalanceAgeHours: 6,
  holdingCorrectionFailedReadTolerancePercent: 10,
  holdingCorrectionPreviewTtlHours: 24,
  holdingCorrectionEarnsReferralRewards: true,
  holdingFundsDiscoveryAccountsEnabled: true,
  holdingFundsDiscoveryOptedInOnly: true,
  holdingFundsDiscoverySubgraphEnabled: true,
  holdingFundsFirstAccrualLookbackHours: 24,
  holdingBackfillSampleIntervalHours: 3,
  holdingBackfillPreviewTtlHours: 24,
  holdingBackfillEarnsReferralRewards: true,
  ...overrides,
});

describe("toggleVault", () => {
  it("keeps the config's order whatever order vaults are picked in", () => {
    expect(toggleVault(["soBtc"], "soUsd", true)).toEqual(["soUsd", "soBtc"]);
    expect(toggleVault(["soUsd", "soBtc"], "soUsd", false)).toEqual(["soBtc"]);
  });

  it("labels the picked vaults", () => {
    expect(vaultsLabel(["soFuse", "soEur"])).toBe("soFUSE, soEURC");
    expect(vaultsLabel(["soFuseLocked", "soUsd"])).toBe("soUSD, Locked soFUSE");
    expect(vaultsLabel([])).toBe("None");
  });

  it("keeps locked soFUSE last, after the Safe's vaults", () => {
    expect(toggleVault(["soBtc"], "soFuseLocked", true)).toEqual([
      "soBtc",
      "soFuseLocked",
    ]);
  });
});

describe("pointsConfigChanges", () => {
  it("lists only what changed, from and to", () => {
    const changes = pointsConfigChanges(
      config(),
      config({
        holdingFundsCountedVaults: ["soUsd", "soFuse"],
        holdingFundsMaxBalanceAgeHours: 12,
        holdingCorrectionEarnsReferralRewards: false,
      }),
    );
    expect(changes).toEqual([
      {
        label: "Vaults that earn holding points",
        from: "soUSD, soETH, soFUSE, soEURC, soBTC",
        to: "soUSD, soFUSE",
      },
      { label: "Balance measurement good for", from: "6 h", to: "12 h" },
      {
        label: "Correction: counts toward referral rewards",
        from: "On",
        to: "Off",
      },
    ]);
  });

  it("lists the discovery and backfill settings", () => {
    expect(
      pointsConfigChanges(
        config(),
        config({
          holdingFundsDiscoverySubgraphEnabled: false,
          holdingFundsFirstAccrualLookbackHours: 48,
          holdingBackfillSampleIntervalHours: 6,
        }),
      ),
    ).toEqual([
      {
        label: "Find new savers from vault deposits",
        from: "On",
        to: "Off",
      },
      { label: "First award pays back up to", from: "24 h", to: "48 h" },
      {
        label: "Backfill: sample share history every",
        from: "3 h",
        to: "6 h",
      },
    ]);
  });

  it("treats a typed number and a stored one as the same", () => {
    expect(
      pointsConfigChanges(
        config(),
        config({ holdingFundsMultiplier: "5" as unknown as number }),
      ),
    ).toEqual([]);
  });
});

describe("pointsConfigError", () => {
  it("refuses no counted vault and out-of-range windows", () => {
    expect(pointsConfigError(config())).toBeNull();
    expect(
      pointsConfigError(config({ holdingFundsCountedVaults: [] })),
    ).toMatch(/at least one vault/);
    expect(
      pointsConfigError(config({ holdingFundsMaxBalanceAgeHours: 0 })),
    ).toMatch(/1–168 hours/);
    expect(
      pointsConfigError(
        config({ holdingCorrectionFailedReadTolerancePercent: 101 }),
      ),
    ).toMatch(/0–100%/);
    expect(
      pointsConfigError(config({ holdingFundsFirstAccrualLookbackHours: 200 })),
    ).toMatch(/look-back must be 1–168/);
    expect(
      pointsConfigError(config({ holdingBackfillSampleIntervalHours: 25 })),
    ).toMatch(/sample interval must be 1–24/);
    expect(
      pointsConfigError(config({ holdingBackfillSampleIntervalHours: 1.5 })),
    ).toMatch(/sample interval/);
    expect(
      pointsConfigError(config({ holdingBackfillPreviewTtlHours: 0 })),
    ).toMatch(/backfill preview window/);
    expect(
      pointsConfigError(
        config({
          holdingBackfillSampleIntervalHours: "" as unknown as number,
        }),
      ),
    ).toMatch(/sample interval/);
  });
});

describe("pointsConfigWarning", () => {
  it("warns when no route finds new savers", () => {
    expect(pointsConfigWarning(config())).toBeNull();
    expect(
      pointsConfigWarning(
        config({
          holdingFundsDiscoveryAccountsEnabled: false,
          holdingFundsDiscoverySubgraphEnabled: false,
        }),
      ),
    ).toMatch(/Both ways of finding new savers are off/);
    expect(
      pointsConfigWarning(
        config({
          holdingFundsEnabled: false,
          holdingFundsDiscoveryAccountsEnabled: false,
          holdingFundsDiscoverySubgraphEnabled: false,
        }),
      ),
    ).toBeNull();
  });

  it("refuses a cleared field instead of reading it as zero", () => {
    const cleared = "" as unknown as number;
    expect(
      pointsConfigError(
        config({ holdingCorrectionFailedReadTolerancePercent: cleared }),
      ),
    ).toMatch(/0–100%/);
    expect(
      pointsConfigError(
        config({ holdingCorrectionFailedReadTolerancePercent: 0 }),
      ),
    ).toBeNull();
    expect(
      pointsConfigError(config({ holdingFundsMaxBalanceAgeHours: cleared })),
    ).toMatch(/1–168 hours/);
  });
});

describe("parseUserIds", () => {
  it("splits a pasted list and sets aside what is not a user id", () => {
    const id = "64b7f0c2a1d3e4f5a6b7c8d9";
    expect(parseUserIds(`${id}, someone\n${id}`)).toEqual({
      ids: [id],
      invalid: ["someone"],
    });
  });
});

describe("correctionProgress", () => {
  const run = (overrides: Partial<HoldingCorrectionRun>) =>
    ({
      status: "running",
      usersProcessed: 25,
      usersTotal: 100,
      itemsOwed: 10,
      itemsCredited: 0,
      itemsAlreadyCorrected: 0,
      ...overrides,
    }) as HoldingCorrectionRun;

  it("counts users while previewing and awards while crediting", () => {
    expect(correctionProgress(run({}))).toBe(25);
    expect(
      correctionProgress(
        run({
          status: "confirming",
          itemsCredited: 4,
          itemsAlreadyCorrected: 1,
        }),
      ),
    ).toBe(50);
  });
});

describe("isCorrectionResuming", () => {
  const run = (overrides: Partial<HoldingCorrectionRun>) =>
    ({
      status: "ready",
      confirmStartedAt: null,
      itemsCredited: 0,
      ...overrides,
    }) as HoldingCorrectionRun;

  it("is false for a preview nobody has confirmed yet", () => {
    expect(isCorrectionResuming(run({}))).toBe(false);
  });

  it("is true once a confirm has started, even with nothing counted as credited", () => {
    // A confirm that stopped and could not read the totals leaves the
    // counters at whatever they were, possibly 0.
    expect(
      isCorrectionResuming(
        run({ confirmStartedAt: "2026-12-16T22:00:00.000Z" }),
      ),
    ).toBe(true);
    expect(isCorrectionResuming(run({ status: "confirming" }))).toBe(true);
    expect(isCorrectionResuming(run({ itemsCredited: 3 }))).toBe(true);
  });
});

describe("rewardTypeLabel", () => {
  it("names the correction and leaves an unknown type as stored", () => {
    expect(rewardTypeLabel("holding_points_correction")).toBe(
      "Holding savings correction",
    );
    expect(rewardTypeLabel("holding_points_backfill")).toBe(
      "Holding savings (missed hours)",
    );
    expect(rewardTypeLabel("something_new")).toBe("something_new");
  });

  it("names the backfill's skips", () => {
    expect(skipLabel("nothing_uncovered")).toBe("Every hour paid");
    expect(skipLabel("shared_wallet")).toBe("Wallet shared with another user");
  });
});

describe("backfill runs", () => {
  const run = (overrides: Partial<HoldingBackfillRun>) =>
    ({
      status: "running",
      usersProcessed: 10,
      usersTotal: 40,
      itemsOwed: 8,
      itemsCredited: 0,
      itemsAlreadyCovered: 0,
      ...overrides,
    }) as HoldingBackfillRun;

  it("counts users while previewing and stretches while crediting", () => {
    expect(backfillProgress(run({}))).toBe(25);
    expect(
      backfillProgress(
        run({ status: "confirming", itemsCredited: 5, itemsAlreadyCovered: 1 }),
      ),
    ).toBe(75);
    expect(backfillProgress(run({ usersTotal: 0 }))).toBe(0);
  });

  it("asks for the stretch count to confirm", () => {
    expect(backfillPhraseMatches(" backfill 8 ", 8)).toBe(true);
    expect(backfillPhraseMatches("CREDIT 8", 8)).toBe(false);
  });

  describe("msUntilBackfillExpiry", () => {
    const now = new Date("2026-12-28T12:00:00.000Z");
    const ready = (
      expiresAt: string | null,
      confirmable = true,
      confirmStartedAt: string | null = null,
    ) => ({
      status: "ready" as const,
      confirmable,
      expiresAt,
      confirmStartedAt,
    });

    it("waits for the soonest confirmable preview to expire, then a second more", () => {
      expect(
        msUntilBackfillExpiry(
          [
            ready("2026-12-28T12:30:00.000Z"),
            ready("2026-12-28T12:10:00.000Z"),
          ],
          now,
        ),
      ).toBe(10 * 60 * 1_000 + 1_000);
    });

    it("waits at most an hour, and is asked again after each read", () => {
      expect(
        msUntilBackfillExpiry([ready("2026-12-30T12:00:00.000Z")], now),
      ).toBe(60 * 60 * 1_000);
    });

    it("re-reads a preview that expired here but was read as confirmable, for a short while", () => {
      // Read just before its expiry, or re-rendered inside the margin.
      expect(
        msUntilBackfillExpiry([ready("2026-12-28T11:59:59.500Z")], now),
      ).toBe(5_000);
      expect(
        msUntilBackfillExpiry(
          [
            ready("2026-12-28T11:58:30.000Z"),
            ready("2026-12-28T12:10:00.000Z"),
          ],
          now,
        ),
      ).toBe(5_000);
      // Not forever: two minutes past its expiry, it is left to the next read.
      expect(
        msUntilBackfillExpiry([ready("2026-12-28T11:57:59.000Z")], now),
      ).toBeNull();
    });

    it("does not re-read a run kept confirmable by a confirm that started", () => {
      expect(
        msUntilBackfillExpiry(
          [ready("2026-12-28T11:59:00.000Z", true, "2026-12-28T11:50:00.000Z")],
          now,
        ),
      ).toBeNull();
    });

    it("has nothing to wait for once no preview can expire", () => {
      expect(msUntilBackfillExpiry([], now)).toBeNull();
      expect(
        msUntilBackfillExpiry(
          [
            ready("2026-12-28T12:10:00.000Z", false),
            ready(null),
            ready("not a date"),
            {
              status: "confirmed",
              confirmable: false,
              expiresAt: "2026-12-28T13:00:00.000Z",
              confirmStartedAt: "2026-12-28T11:00:00.000Z",
            },
          ],
          now,
        ),
      ).toBeNull();
    });
  });
});

describe("correctionWindow", () => {
  const now = new Date("2026-12-16T12:00:00.000Z");

  it("covers whole days and stops at now", () => {
    expect(correctionWindow("2026-07-01", "2026-12-16", now)).toEqual({
      from: "2026-07-01T00:00:00.000Z",
      to: "2026-12-16T12:00:00.000Z",
    });
    expect(correctionWindow("2026-07-01", "2026-07-31", now)?.to).toBe(
      "2026-07-31T23:59:59.999Z",
    );
  });

  it("refuses a missing day or an empty window", () => {
    expect(correctionWindow("", "2026-07-31", now)).toBeNull();
    expect(correctionWindow("2026-12-17", "2026-12-17", now)).toBeNull();
  });

  it("asks for the award count to confirm", () => {
    expect(correctionPhraseMatches(" credit 12 ", 12)).toBe(true);
    expect(correctionPhraseMatches("CREDIT 11", 12)).toBe(false);
  });
});

describe("Season 1's end and the backfill window", () => {
  const program = (overrides: Record<string, unknown>) =>
    ({
      enabled: true,
      startAt: "2026-12-21T00:00:00.000Z",
      ...overrides,
    }) as never;
  const now = new Date("2026-12-28T19:00:00.000Z");
  const end = new Date("2026-12-21T00:00:00.000Z");

  it("reads Season 1's end as the backend does", () => {
    expect(seasonOneEndOf(program({}))).toEqual(end);
    expect(seasonOneEndOf(program({ enabled: false }))).toBeNull();
    // Stamped once a season started: fixed, whatever is set now.
    expect(
      seasonOneEndOf(
        program({
          enabled: false,
          startAt: "2027-03-01T00:00:00.000Z",
          seasonOneEndedAt: "2026-12-21T00:00:00.000Z",
        }),
      ),
    ).toEqual(end);
    expect(seasonOneEndOf(undefined)).toBeNull();
  });

  it("ends a backfill by Season 1's end, and offers its last day", () => {
    expect(lastBackfillDay(end, now)).toBe("2026-12-20");
    expect(backfillWindow("2026-12-01", "2026-12-27", end, now)).toEqual({
      from: "2026-12-01T00:00:00.000Z",
      to: "2026-12-21T00:00:00.000Z",
    });
    expect(backfillWindow("2026-12-01", "2026-12-20", end, now)).toEqual({
      from: "2026-12-01T00:00:00.000Z",
      to: "2026-12-20T23:59:59.999Z",
    });
    // Nothing of Season 1 left in the window.
    expect(backfillWindow("2026-12-22", "2026-12-27", end, now)).toBeNull();
  });

  it("runs to now while Season 1 still runs", () => {
    const later = new Date("2027-01-15T00:00:00.000Z");
    expect(lastBackfillDay(later, now)).toBe("2026-12-28");
    expect(lastBackfillDay(null, now)).toBe("2026-12-28");
    expect(backfillWindow("2026-12-27", "2026-12-28", later, now)?.to).toBe(
      now.toISOString(),
    );
  });
});
