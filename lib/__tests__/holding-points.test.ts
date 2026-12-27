import { describe, expect, it } from "vitest";

import {
  correctionPhraseMatches,
  correctionProgress,
  correctionWindow,
  isCorrectionResuming,
  parseUserIds,
  pointsConfigChanges,
  pointsConfigError,
  rewardTypeLabel,
  toggleVault,
  vaultsLabel,
} from "@/lib/holding-points";
import type { HoldingCorrectionRun, PointsEarningConfig } from "@/types";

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
  ...overrides,
});

describe("toggleVault", () => {
  it("keeps the config's order whatever order vaults are picked in", () => {
    expect(toggleVault(["soBtc"], "soUsd", true)).toEqual(["soUsd", "soBtc"]);
    expect(toggleVault(["soUsd", "soBtc"], "soUsd", false)).toEqual(["soBtc"]);
  });

  it("labels the picked vaults", () => {
    expect(vaultsLabel(["soFuse", "soEur"])).toBe("soFUSE, soEURC");
    expect(vaultsLabel([])).toBe("None");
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
        run({ status: "confirming", itemsCredited: 4, itemsAlreadyCorrected: 1 }),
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
      isCorrectionResuming(run({ confirmStartedAt: "2026-12-16T22:00:00.000Z" })),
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
    expect(rewardTypeLabel("something_new")).toBe("something_new");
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
