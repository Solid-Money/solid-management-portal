import { describe, expect, it } from "vitest";

import {
  POINTS_PROGRAM_DEFAULTS,
  addUtcDays,
  balancePartLabel,
  fillBalanceRates,
  fractionToPercent,
  isDayKey,
  isSeasonStarted,
  lastDayBefore,
  pointsProgramPayload,
  pointsProgramRefusal,
  programBalanceParts,
  seasonRunKey,
  seasonRunRefusal,
  seasonRunRequest,
  seasonState,
} from "@/lib/points-program";
import type { PointsProgramConfig } from "@/types/points-program";

const program = (
  overrides: Partial<PointsProgramConfig> = {},
): PointsProgramConfig => ({
  ...POINTS_PROGRAM_DEFAULTS,
  balanceRates: { ...POINTS_PROGRAM_DEFAULTS.balanceRates },
  bonuses: { ...POINTS_PROGRAM_DEFAULTS.bonuses },
  ...overrides,
});

const NOW = Date.parse("2026-12-17T12:00:00Z");

describe("percent conversion", () => {
  it("shows a stored fraction as a rounded percent", () => {
    expect(fractionToPercent(0.07)).toBe(7);
    expect(fractionToPercent(0.333)).toBe(33.3);
    expect(fractionToPercent(1)).toBe(100);
  });

  it("keeps a box cleared mid-edit blank", () => {
    expect(fractionToPercent("" as unknown as number)).toBe("");
  });
});

describe("pointsProgramRefusal", () => {
  it("accepts the shipped defaults", () => {
    expect(pointsProgramRefusal(program(), program(), NOW)).toBeNull();
  });

  it("refuses a cleared box instead of saving 0", () => {
    const draft = program({ swapPerUsd: "" as unknown as number });
    expect(pointsProgramRefusal(draft, null, NOW)).toBe(
      "Fill in Swaps before saving",
    );
  });

  it("refuses numbers outside the contract ranges", () => {
    expect(
      pointsProgramRefusal(program({ cardSpendPerUsd: 1001 }), null, NOW),
    ).toBe("Card spend must be between 0 and 1,000");
    expect(
      pointsProgramRefusal(program({ primeMultiplier: 0.5 }), null, NOW),
    ).toBe("Prime multiplier must be between 1 and 10");
    expect(
      pointsProgramRefusal(program({ carryOverShare: 1.5 }), null, NOW),
    ).toBe("Season 1 carry-over must be between 0% and 100%");
    expect(
      pointsProgramRefusal(
        program({
          balanceRates: { ...POINTS_PROGRAM_DEFAULTS.balanceRates, btc: 101 },
        }),
        null,
        NOW,
      ),
    ).toBe("BTC vault must be between 0 and 100");
  });

  it("refuses a fraction where a whole number belongs", () => {
    expect(
      pointsProgramRefusal(
        program({
          bonuses: { ...POINTS_PROGRAM_DEFAULTS.bonuses, card: 10.5 },
        }),
        null,
        NOW,
      ),
    ).toBe("Bonus — Getting the card must be a whole number");
    expect(
      pointsProgramRefusal(
        program({ referralBoostWindowDays: 1.5 }),
        null,
        NOW,
      ),
    ).toBe("Referral boost window must be a whole number");
  });

  it("checks the season id and name", () => {
    expect(
      pointsProgramRefusal(program({ seasonId: "Season 2" }), null, NOW),
    ).toMatch(/Season id/);
    expect(pointsProgramRefusal(program({ seasonName: "  " }), null, NOW)).toBe(
      "Season name must be 1–40 characters",
    );
  });

  it("needs a start to switch on, and an end after the start", () => {
    expect(pointsProgramRefusal(program({ enabled: true }), null, NOW)).toBe(
      "Set a start (cut-off) before switching Season 2 on",
    );
    expect(
      pointsProgramRefusal(
        program({
          enabled: true,
          startAt: "2027-01-01T00:00:00.000Z",
          endAt: "2027-01-01T00:00:00.000Z",
        }),
        null,
        NOW,
      ),
    ).toBe("The end has to be after the start");
  });

  it("freezes the start and id once the season has started", () => {
    const saved = program({
      enabled: true,
      startAt: "2026-12-01T00:00:00.000Z",
    });
    expect(
      pointsProgramRefusal(
        { ...saved, startAt: "2026-12-02T00:00:00.000Z" },
        saved,
        NOW,
      ),
    ).toMatch(/can no longer move/);
    expect(
      pointsProgramRefusal({ ...saved, seasonId: "season-3" }, saved, NOW),
    ).toMatch(/id can no longer change/);
    // Rates can still change.
    expect(
      pointsProgramRefusal({ ...saved, swapPerUsd: 5 }, saved, NOW),
    ).toBeNull();
  });

  it("compares a started season's id as published, without stray spaces", () => {
    const saved = program({
      enabled: true,
      startAt: "2026-12-01T00:00:00.000Z",
      seasonId: "season-2 ",
    });
    expect(
      pointsProgramRefusal(
        { ...saved, seasonId: " season-2", swapPerUsd: 5 },
        saved,
        NOW,
      ),
    ).toBeNull();
  });

  it("lets a scheduled season's start move", () => {
    const saved = program({
      enabled: true,
      startAt: "2027-01-01T00:00:00.000Z",
    });
    expect(
      pointsProgramRefusal(
        { ...saved, startAt: "2027-02-01T00:00:00.000Z" },
        saved,
        NOW,
      ),
    ).toBeNull();
  });
});

describe("season state", () => {
  it("is off until switched on with a start", () => {
    expect(seasonState(program(), NOW)).toBe("off");
    expect(seasonState(program({ startAt: "2026-12-01T00:00:00Z" }), NOW)).toBe(
      "off",
    );
  });

  it("reads scheduled, live and ended from the dates", () => {
    expect(
      seasonState(
        program({ enabled: true, startAt: "2027-01-01T00:00:00Z" }),
        NOW,
      ),
    ).toBe("scheduled");
    expect(
      seasonState(
        program({ enabled: true, startAt: "2026-12-01T00:00:00Z" }),
        NOW,
      ),
    ).toBe("live");
    expect(
      seasonState(
        program({
          enabled: true,
          startAt: "2026-11-01T00:00:00Z",
          endAt: "2026-12-01T00:00:00Z",
        }),
        NOW,
      ),
    ).toBe("ended");
  });

  it("counts a season as started only when on and past its start", () => {
    expect(
      isSeasonStarted({ enabled: false, startAt: "2026-12-01T00:00:00Z" }, NOW),
    ).toBe(false);
    expect(
      isSeasonStarted({ enabled: true, startAt: "2026-12-01T00:00:00Z" }, NOW),
    ).toBe(true);
    expect(
      isSeasonStarted({ enabled: true, startAt: "2027-01-01T00:00:00Z" }, NOW),
    ).toBe(false);
  });
});

describe("pointsProgramPayload", () => {
  it("sends numbers as numbers and blank dates as null", () => {
    const payload = pointsProgramPayload(
      program({
        seasonName: " Season 2 ",
        swapPerUsd: "25" as unknown as number,
        startAt: "" as unknown as null,
        carryOverShare: 0.33299999999999996,
        balanceRates: {
          ...POINTS_PROGRAM_DEFAULTS.balanceRates,
          usd: "1.5" as unknown as number,
        },
      }),
    );
    expect(payload.swapPerUsd).toBe(25);
    expect(payload.balanceRates.usd).toBe(1.5);
    expect(payload.startAt).toBeNull();
    expect(payload.seasonName).toBe("Season 2");
    expect(payload.carryOverShare).toBe(0.333);
    expect(Object.keys(payload.bonuses).sort()).toEqual(
      Object.keys(POINTS_PROGRAM_DEFAULTS.bonuses).sort(),
    );
  });
});

describe("stocks held rates", () => {
  const earlier = () => {
    const rates: Partial<PointsProgramConfig["balanceRates"]> = {
      ...POINTS_PROGRAM_DEFAULTS.balanceRates,
    };
    delete rates.stocksVault;
    delete rates.stocksWallet;
    return rates;
  };

  it("shows, checks and saves both stock rates the backend sent, 0 included", () => {
    const draft = program({
      balanceRates: fillBalanceRates({
        ...earlier(),
        stocksVault: 1,
        stocksWallet: 0,
      }),
    });
    expect(programBalanceParts(draft).map(({ key }) => key)).toEqual(
      expect.arrayContaining(["stocksVault", "stocksWallet"]),
    );
    expect(pointsProgramRefusal(draft, null, NOW)).toBeNull();
    const payload = pointsProgramPayload(draft);
    expect(payload.balanceRates.stocksVault).toBe(1);
    expect(payload.balanceRates.stocksWallet).toBe(0);

    expect(
      pointsProgramRefusal(
        program({
          balanceRates: {
            ...draft.balanceRates,
            stocksWallet: "" as unknown as number,
          },
        }),
        null,
        NOW,
      ),
    ).toBe("Fill in Stocks in wallet before saving");
  });

  it("leaves the stock rates out for a backend that has none, rather than sending the defaults", () => {
    const rates = fillBalanceRates(earlier());
    expect(rates).not.toHaveProperty("stocksVault");
    expect(rates.btc).toBe(POINTS_PROGRAM_DEFAULTS.balanceRates.btc);

    const draft = program({ balanceRates: rates });
    expect(programBalanceParts(draft).map(({ key }) => key)).not.toContain(
      "stocksWallet",
    );
    expect(pointsProgramRefusal(draft, null, NOW)).toBeNull();
    expect(pointsProgramPayload(draft).balanceRates).not.toHaveProperty(
      "stocksVault",
    );
  });

  it("names the stock parts in a run's split", () => {
    expect(balancePartLabel("stocksVault")).toBe("Stocks in vaults");
    expect(balancePartLabel("stocksWallet")).toBe("Stocks in wallet");
  });
});

describe("day helpers", () => {
  it("recognises real UTC days only", () => {
    expect(isDayKey("2026-12-16")).toBe(true);
    expect(isDayKey("2026-02-30")).toBe(false);
    expect(isDayKey("16/12/2026")).toBe(false);
    expect(isDayKey("")).toBe(false);
  });

  it("moves days across month ends", () => {
    expect(addUtcDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addUtcDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("gives the last whole day before the start", () => {
    expect(lastDayBefore("2027-01-01T00:00:00.000Z")).toBe("2026-12-31");
    expect(lastDayBefore("2027-01-01T12:00:00.000Z")).toBe("2026-12-31");
    expect(lastDayBefore(null)).toBeNull();
  });
});

describe("seasonRunRefusal", () => {
  const context = {
    today: "2026-12-17",
    firstBalanceDay: "2026-12-10",
    startAt: "2026-12-10T00:00:00.000Z",
  };

  it("runs balances only for a finished day in the season", () => {
    expect(
      seasonRunRefusal("balances", { day: "2026-12-16" }, context),
    ).toBeNull();
    expect(
      seasonRunRefusal("balances", { day: "2026-12-17" }, context),
    ).toMatch(/finished UTC day/);
    expect(
      seasonRunRefusal("balances", { day: "2026-12-09" }, context),
    ).toMatch(/count from 2026-12-10/);
  });

  it("leaves days before the season to the backend for a draft preview", () => {
    expect(
      seasonRunRefusal(
        "balances",
        { day: "2026-12-09" },
        { ...context, firstBalanceDay: null, draft: true },
      ),
    ).toBeNull();
  });

  it("needs an ordered window, not in the future, for activity", () => {
    expect(
      seasonRunRefusal(
        "activity",
        { from: "2026-12-16", to: "2026-12-17" },
        context,
      ),
    ).toBeNull();
    expect(
      seasonRunRefusal(
        "activity",
        { from: "2026-12-17", to: "2026-12-16" },
        context,
      ),
    ).toMatch(/start on or before/);
    expect(
      seasonRunRefusal(
        "activity",
        { from: "2026-12-16", to: "2026-12-18" },
        context,
      ),
    ).toMatch(/future/);
  });

  it("ends a Season 1 window before the Season 2 start", () => {
    expect(
      seasonRunRefusal(
        "season1-missed-holding",
        { from: "2026-11-01", to: "2026-12-09" },
        context,
      ),
    ).toBeNull();
    expect(
      seasonRunRefusal(
        "season1-missed-holding",
        { from: "2026-11-01", to: "2026-12-10" },
        context,
      ),
    ).toMatch(/before the Season 2 start/);
    expect(
      seasonRunRefusal(
        "season1-missed-holding",
        { from: "", to: "2026-12-09" },
        context,
      ),
    ).toMatch(/first and last UTC day/);
  });
});

describe("run requests", () => {
  it("carries only the params a job uses, and a draft only on a preview", () => {
    const draftConfig = { swapPerUsd: 30 };
    expect(
      seasonRunRequest(
        "balances",
        { day: "2026-12-16", from: "x", to: "y" },
        true,
        draftConfig,
      ),
    ).toEqual({
      job: "balances",
      day: "2026-12-16",
      dryRun: true,
      draftConfig,
    });
    expect(
      seasonRunRequest(
        "activity",
        { day: "2026-12-16", from: "2026-12-15", to: "2026-12-16" },
        false,
        draftConfig,
      ),
    ).toEqual({
      job: "activity",
      from: "2026-12-15",
      to: "2026-12-16",
      dryRun: false,
    });
  });

  it("binds a confirm to the settings its preview priced with", () => {
    expect(
      seasonRunRequest(
        "activity",
        { from: "2026-12-15", to: "2026-12-16" },
        false,
        undefined,
        "abc123",
      ),
    ).toEqual({
      job: "activity",
      from: "2026-12-15",
      to: "2026-12-16",
      dryRun: false,
      previewedSettingsVersion: "abc123",
    });
    // A preview never carries one.
    expect(
      seasonRunRequest(
        "balances",
        { day: "2026-12-16" },
        true,
        undefined,
        "abc123",
      ),
    ).toEqual({ job: "balances", day: "2026-12-16", dryRun: true });
  });

  it("asks for a new preview when the day or the saved program changes", () => {
    const saved = program();
    const key = seasonRunKey("balances", { day: "2026-12-16" }, saved);
    expect(seasonRunKey("balances", { day: "2026-12-16" }, program())).toBe(
      key,
    );
    expect(seasonRunKey("balances", { day: "2026-12-15" }, saved)).not.toBe(
      key,
    );
    expect(
      seasonRunKey(
        "balances",
        { day: "2026-12-16" },
        program({ swapPerUsd: 1 }),
      ),
    ).not.toBe(key);
  });
});
