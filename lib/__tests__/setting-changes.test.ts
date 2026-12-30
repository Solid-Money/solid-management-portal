import { describe, expect, it } from "vitest";

import {
  humanizeSetting,
  layeredSettingChanges,
  settingChanges,
} from "@/lib/setting-changes";

describe("humanizeSetting", () => {
  it.each([
    ["tier1MonthlyCapEur", "Tier 1 monthly cap EUR"],
    ["rewards.yield_boost.tier2_apy", "Rewards yield boost tier 2 APY"],
    ["maxDailyPayoutUsd", "Max daily payout USD"],
    ["PK", "PK"],
    ["ai-api", "AI API"],
  ])("reads %s as %s", (key, text) => {
    expect(humanizeSetting(key)).toBe(text);
  });
});

describe("settingChanges", () => {
  it("lists only what differs, and takes a typed number for the stored one", () => {
    expect(
      settingChanges(
        { enabled: true, cap: 50, fee: 1, note: null },
        { enabled: false, cap: "50", fee: "2", note: "" },
      ),
    ).toEqual([
      { label: "Enabled", from: "on", to: "off" },
      { label: "Fee", from: "1", to: "2" },
    ]);
  });

  it("does not call 0 or off 'not set'", () => {
    expect(settingChanges({ cap: null, on: undefined }, { cap: 0, on: false })).toEqual([
      { label: "Cap", from: "not set", to: "0" },
      { label: "On", from: "not set", to: "off" },
    ]);
  });

  it("names nested fields by their place, with the page's own words", () => {
    expect(
      settingChanges(
        { tier1: { apy: 0.05 }, tier2: { apy: 0.07 } },
        { tier1: { apy: 0.05 }, tier2: { apy: 0.08 } },
        {
          labels: { tier2: "Prime" },
          format: ([, field], value) =>
            field === "apy" ? `${Number(value) * 100}%` : undefined,
        },
      ),
    ).toEqual([{ label: "Prime › APY", from: "7.000000000000001%", to: "8%" }]);
  });

  it("shows a list by what was added and removed, and a removed field as not set", () => {
    expect(
      settingChanges(
        { countries: ["PK", "US"], overrides: { NG: 5, KE: 2 } },
        { countries: ["US", "GB"], overrides: { NG: 5 } },
      ),
    ).toEqual([
      { label: "Countries", added: ["GB"], removed: ["PK"] },
      { label: "Overrides › KE", from: "2", to: "not set" },
    ]);
  });

  it("matches a list's entries by id: what changed inside, what came, what went", () => {
    const music = { key: "music", label: "Music", rate: 1 };
    const rides = { key: "rides", label: "Rides", rate: 2 };
    expect(
      settingChanges(
        { categories: [music, rides] },
        {
          categories: [
            { ...music, rate: 3 },
            { key: "ai", label: "AI", rate: 1 },
          ],
        },
      ),
    ).toEqual([
      { label: "Categories › Music › Rate", from: "1", to: "3" },
      { label: "Categories", added: ["AI"], removed: ["Rides"] },
    ]);
    expect(
      settingChanges({ categories: [music, rides] }, { categories: [rides, music] }),
    ).toEqual([
      { label: "Categories", from: "previous order", to: "new order" },
    ]);
  });

  it("never drops a difference it cannot name", () => {
    expect(
      settingChanges({ steps: [{ a: 1 }] }, { steps: [{ a: 2 }] }),
    ).toEqual([{ label: "Steps", from: '[{"a":1}]', to: '[{"a":2}]' }]);
    expect(settingChanges({ list: ["a", "a"] }, { list: ["a"] })).toEqual([
      { label: "List", from: "a, a", to: "a" },
    ]);
  });
});

describe("layeredSettingChanges", () => {
  const setting = {
    name: "LINK",
    label: "Link on session",
    effective: "true",
    environment: "false",
    publishedDefault: "true",
  };

  it("shows what a setting becomes, and what handing it back falls to", () => {
    expect(
      layeredSettingChanges(
        [setting, { ...setting, name: "DAYS", label: "Days", effective: "90", environment: null, publishedDefault: "60" }],
        [
          { name: "LINK", value: null },
          { name: "DAYS", value: null },
          { name: "OTHER", value: 1 },
        ],
      ),
    ).toEqual([
      { label: "Link on session", from: "on", to: "off (from the environment)" },
      { label: "Days", from: "90", to: "60 (the default)" },
    ]);
    expect(
      layeredSettingChanges([setting], [
        { name: "LINK", value: false },
      ]),
    ).toEqual([{ label: "Link on session", from: "on", to: "off" }]);
    expect(layeredSettingChanges([setting], [{ name: "LINK", value: undefined }])).toEqual([]);
  });
});
