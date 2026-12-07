import { describe, expect, it } from "vitest";
import {
  CASHBACK_ASSET_COPY_FIELDS,
  CASHBACK_ASSET_COPY_GROUPS,
  cashbackAssetFieldErrors,
  cashbackAssetPatch,
  cashbackAssetRewardsByAsset,
  describeCashbackAssetField,
  fillCashbackAssetCopy,
  fitCashbackAssetSample,
  formatCashbackAssetValue,
  formatResetDate,
  fromCashbackAssetDraft,
  missingPlaceholders,
  moveCashbackAsset,
  isCashbackAssetNotDeployed,
  parseCountryList,
  rebaseCashbackAssetDraft,
  toCashbackAssetDraft,
} from "@/lib/cashback-asset";
import type { CashbackAssetConfig, CashbackAssetCopy } from "@/types";

// Every line, carrying the placeholders it is expected to.
const copy = Object.fromEntries(
  CASHBACK_ASSET_COPY_FIELDS.map((spec) => [
    spec.field,
    [spec.label, ...spec.expects].join(" "),
  ]),
) as unknown as CashbackAssetCopy;

const config: CashbackAssetConfig = {
  enabled: true,
  audience: "team",
  defaultAsset: "FUSE",
  fuseShare: 0.1,
  maxChangesPerMonth: 1,
  teamUnlimitedChanges: true,
  exampleUsd: 10,
  claimEnabled: true,
  minClaimUsd: 1,
  maxClaimUsd: 1000,
  assets: [
    {
      key: "FUSE",
      enabled: true,
      label: "FUSE",
      description: "soFUSE",
      payoutToken: "soFUSE",
      color: "#94F27F",
      apyPercent: 7.5,
      blockedCountries: [],
    },
    {
      key: "BTC",
      enabled: true,
      label: "BTC",
      description: "soBTC",
      payoutToken: "soBTC",
      color: "#F7931A",
      apyPercent: null,
      blockedCountries: [],
    },
    {
      key: "NVDA",
      enabled: true,
      label: "NVIDIA",
      description: "soNVDA",
      payoutToken: "soNVDA",
      color: "#76B900",
      apyPercent: null,
      blockedCountries: ["US"],
    },
  ],
  copy,
};

describe("cashback asset draft", () => {
  it("round-trips the saved settings with nothing to save", () => {
    const draft = toCashbackAssetDraft(config);
    expect(draft.fuseShare).toBe("10");
    expect(draft.assets[2].blockedCountries).toBe("US");
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    expect(cashbackAssetPatch(config, fromCashbackAssetDraft(draft))).toEqual(
      {},
    );
  });

  it("sends only the scalars and copy lines that moved", () => {
    const draft = toCashbackAssetDraft(config);
    draft.fuseShare = "15";
    draft.copy.pickerTitle = "Pick: {asset}";
    expect(cashbackAssetPatch(config, fromCashbackAssetDraft(draft))).toEqual({
      fuseShare: 0.15,
      copy: { pickerTitle: "Pick: {asset}" },
    });
  });

  it("sends every copy line when the saved settings have none", () => {
    const draft = toCashbackAssetDraft(config);
    const saved = { ...config, copy: undefined } as unknown as typeof config;
    const patch = cashbackAssetPatch(saved, fromCashbackAssetDraft(draft));
    expect(patch.copy).toEqual(copy);
  });

  it("sends the claim settings and example amount that moved", () => {
    const draft = toCashbackAssetDraft(config);
    expect(draft.minClaimUsd).toBe("1");
    draft.claimEnabled = false;
    draft.minClaimUsd = "2.5";
    draft.maxClaimUsd = "0";
    draft.exampleUsd = "20";
    expect(cashbackAssetPatch(config, fromCashbackAssetDraft(draft))).toEqual({
      exampleUsd: 20,
      claimEnabled: false,
      minClaimUsd: 2.5,
      maxClaimUsd: 0,
    });
  });

  it("edits an asset's APY tag, empty for none", () => {
    const draft = toCashbackAssetDraft(config);
    expect(draft.assets[0].apyPercent).toBe("7.5");
    expect(draft.assets[1].apyPercent).toBe("");
    draft.assets[0].apyPercent = "";
    draft.assets[1].apyPercent = "2";
    const patch = cashbackAssetPatch(config, fromCashbackAssetDraft(draft));
    expect(patch.assets?.map((entry) => entry.apyPercent)).toEqual([
      null,
      2,
      null,
    ]);
  });

  it("sends the whole asset list when one asset or the order moves", () => {
    const draft = toCashbackAssetDraft(config);
    draft.assets[1].blockedCountries = "pt, es pt";
    const patch = cashbackAssetPatch(config, fromCashbackAssetDraft(draft));
    expect(patch.assets?.map((entry) => entry.key)).toEqual([
      "FUSE",
      "BTC",
      "NVDA",
    ]);
    expect(patch.assets?.[1].blockedCountries).toEqual(["PT", "ES"]);

    const reordered = toCashbackAssetDraft(config);
    reordered.assets = moveCashbackAsset(reordered.assets, 2, -1);
    expect(
      cashbackAssetPatch(config, fromCashbackAssetDraft(reordered)).assets?.map(
        (entry) => entry.key,
      ),
    ).toEqual(["FUSE", "NVDA", "BTC"]);
  });

  it("flags values the backend would refuse", () => {
    const draft = toCashbackAssetDraft(config);
    draft.fuseShare = "60";
    draft.maxChangesPerMonth = "1.5";
    draft.assets[1].color = "orange";
    draft.assets[1].label = "";
    draft.assets[2].blockedCountries = "USA";
    draft.copy.successButton = " ";
    draft.copy.gotItLabel = "x".repeat(281);
    draft.assets[2].apyPercent = "140";
    draft.exampleUsd = "0";
    draft.minClaimUsd = "";
    expect(Object.keys(cashbackAssetFieldErrors(draft)).sort()).toEqual([
      "assets.BTC.color",
      "assets.BTC.label",
      "assets.NVDA.apyPercent",
      "assets.NVDA.blockedCountries",
      "copy.gotItLabel",
      "copy.successButton",
      "exampleUsd",
      "fuseShare",
      "maxChangesPerMonth",
      "minClaimUsd",
    ]);
  });

  it("requires a maximum claim of at least the minimum, or none", () => {
    const draft = toCashbackAssetDraft(config);
    draft.minClaimUsd = "50";
    draft.maxClaimUsd = "20";
    expect(cashbackAssetFieldErrors(draft).maxClaimUsd).toMatch(/minimum/);
    draft.maxClaimUsd = "0";
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
  });

  it("requires a default that is offered and blocked nowhere", () => {
    const off = toCashbackAssetDraft(config);
    off.assets[0].enabled = false;
    expect(cashbackAssetFieldErrors(off).defaultAsset).toMatch(/offered/);

    const blocked = toCashbackAssetDraft(config);
    blocked.defaultAsset = "NVDA";
    expect(cashbackAssetFieldErrors(blocked).defaultAsset).toMatch(/nowhere/);

    const none = toCashbackAssetDraft(config);
    none.assets.forEach((entry) => (entry.enabled = false));
    expect(cashbackAssetFieldErrors(none).assets).toBeDefined();
  });
});

describe("cashback asset form against another save", () => {
  const base = toCashbackAssetDraft(config);

  it("keeps this admin's edits and takes the other save everywhere else", () => {
    // This admin edits one copy line; another admin turns claims off.
    const draft = { ...base, copy: { ...base.copy, pickerTitle: "Mine" } };
    const latest = toCashbackAssetDraft({ ...config, claimEnabled: false });
    const merged = rebaseCashbackAssetDraft(base, latest, draft);
    expect(merged.conflicts).toEqual([]);
    expect(merged.draft.claimEnabled).toBe(false);
    expect(merged.draft.copy.pickerTitle).toBe("Mine");
    // The patch against the latest settings no longer turns claims back on.
    const patch = cashbackAssetPatch(
      { ...config, claimEnabled: false },
      fromCashbackAssetDraft(merged.draft),
    );
    expect(patch).toEqual({ copy: { pickerTitle: "Mine" } });
  });

  it("merges assets by key, field by field", () => {
    const draft = {
      ...base,
      assets: base.assets.map((entry) =>
        entry.key === "BTC" ? { ...entry, label: "Bitcoin" } : entry,
      ),
    };
    const latest = toCashbackAssetDraft({
      ...config,
      assets: config.assets.map((entry) =>
        entry.key === "NVDA" ? { ...entry, enabled: false } : entry,
      ),
    });
    const merged = rebaseCashbackAssetDraft(base, latest, draft);
    expect(merged.conflicts).toEqual([]);
    const byKey = Object.fromEntries(
      merged.draft.assets.map((entry) => [entry.key, entry]),
    );
    expect(byKey.BTC.label).toBe("Bitcoin");
    expect(byKey.NVDA.enabled).toBe(false);
    expect(merged.draft.assets.map((entry) => entry.key)).toEqual([
      "FUSE",
      "BTC",
      "NVDA",
    ]);
  });

  it("keeps this admin's order only when they reordered", () => {
    const draft = { ...base, assets: [...base.assets].reverse() };
    const merged = rebaseCashbackAssetDraft(base, base, draft);
    expect(merged.draft.assets.map((entry) => entry.key)).toEqual([
      "NVDA",
      "BTC",
      "FUSE",
    ]);
  });

  it("names an order both admins changed differently, keeping this admin's", () => {
    // Saved FUSE, BTC, NVDA; the other admin saved BTC first; this admin
    // put NVDA first.
    const latest = toCashbackAssetDraft({
      ...config,
      assets: [config.assets[1], config.assets[0], config.assets[2]],
    });
    const draft = {
      ...base,
      assets: [base.assets[2], base.assets[1], base.assets[0]],
    };
    const merged = rebaseCashbackAssetDraft(base, latest, draft);
    expect(merged.draft.assets.map((entry) => entry.key)).toEqual([
      "NVDA",
      "BTC",
      "FUSE",
    ]);
    expect(merged.conflicts).toEqual(["assets.order"]);
    // The same order on both sides is no conflict.
    expect(rebaseCashbackAssetDraft(base, draft, draft).conflicts).toEqual([]);
  });

  it("names the fields both admins changed, keeping this admin's value", () => {
    const draft = { ...base, maxClaimUsd: "500" };
    const latest = toCashbackAssetDraft({ ...config, maxClaimUsd: 2000 });
    const merged = rebaseCashbackAssetDraft(base, latest, draft);
    expect(merged.draft.maxClaimUsd).toBe("500");
    expect(merged.conflicts).toEqual(["maxClaimUsd"]);
  });
});

describe("cashback asset helpers", () => {
  it("opens an asset stored without countries, with none blocked", () => {
    const stored = {
      ...config,
      assets: config.assets.map((entry) =>
        entry.key === "BTC"
          ? ({
              ...entry,
              blockedCountries: undefined,
            } as unknown as typeof entry)
          : entry,
      ),
    };
    const draft = toCashbackAssetDraft(stored);
    expect(
      draft.assets.find((entry) => entry.key === "BTC")?.blockedCountries,
    ).toBe("");
    // Saving it untouched changes nothing.
    expect(cashbackAssetPatch(stored, fromCashbackAssetDraft(draft))).toEqual(
      {},
    );
  });

  it("fits the sample between the minimum and maximum claim, to the cent", () => {
    const sample = [32.1, 10.72, 4.5];
    const cents = (values: number[]) =>
      Math.round(values.reduce((sum, value) => sum + value, 0) * 100);
    // Already within: unchanged, not rounded.
    expect(fitCashbackAssetSample(sample, 10, 0)).toEqual(sample);
    expect(fitCashbackAssetSample(sample, 0, 100)).toEqual(sample);
    // Under the minimum: scaled up to it exactly, never past the maximum.
    expect(cents(fitCashbackAssetSample(sample, 100, 0))).toBe(10000);
    expect(cents(fitCashbackAssetSample(sample, 100, 100))).toBe(10000);
    expect(cents(fitCashbackAssetSample(sample, 99.99, 0))).toBe(9999);
    // Over the maximum: scaled down to it exactly.
    expect(cents(fitCashbackAssetSample(sample, 0, 20))).toBe(2000);
    // In whole cents.
    const fitted = fitCashbackAssetSample(sample, 100, 0);
    expect(fitted.map((value) => Math.round(value * 100) / 100)).toEqual(
      fitted,
    );
    expect(fitCashbackAssetSample([], 100, 0)).toEqual([]);
  });

  it("keeps claim limits to whole cents", () => {
    const draft = toCashbackAssetDraft(config);
    const errorsFor = (value: string) =>
      cashbackAssetFieldErrors({
        ...draft,
        minClaimUsd: value,
        maxClaimUsd: value,
      });
    for (const value of ["100.005", "100.000000001", "1e2", "1e-9", "1."]) {
      const errors = errorsFor(value);
      expect([value, errors.minClaimUsd]).toEqual([value, expect.any(String)]);
      expect([value, errors.maxClaimUsd]).toEqual([value, expect.any(String)]);
    }
    for (const value of ["0", "10.1", "10.10", " 25 "]) {
      const errors = errorsFor(value);
      expect([value, errors.minClaimUsd]).toEqual([value, undefined]);
      expect([value, errors.maxClaimUsd]).toEqual([value, undefined]);
    }
  });

  it("opens settings missing a copy line, with that line flagged", () => {
    const older: Partial<CashbackAssetCopy> = { ...config.copy };
    delete older.settingsRowTitle;
    const draft = toCashbackAssetDraft({
      ...config,
      copy: older as CashbackAssetCopy,
    });
    expect(draft.copy.settingsRowTitle).toBe("");
    expect(
      cashbackAssetFieldErrors(draft)["copy.settingsRowTitle"],
    ).toBeTruthy();
  });

  it("tells an outage apart from a backend that does not serve it yet", () => {
    const failed = (status: number) => ({ response: { status } });
    expect(isCashbackAssetNotDeployed(failed(404))).toBe(true);
    expect(isCashbackAssetNotDeployed(failed(501))).toBe(true);
    expect(isCashbackAssetNotDeployed(failed(502))).toBe(false);
    expect(isCashbackAssetNotDeployed(failed(503))).toBe(false);
  });

  it("parses country lists", () => {
    expect(parseCountryList(" us,CA\nus ;x1")).toEqual({
      codes: ["US", "CA"],
      invalid: ["x1"],
    });
    expect(parseCountryList("")).toEqual({ codes: [], invalid: [] });
  });

  it("moves an asset within bounds", () => {
    expect(moveCashbackAsset([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(moveCashbackAsset([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(moveCashbackAsset([1, 2, 3], 2, 5)).toEqual([1, 2, 3]);
  });

  it("groups every copy line under a screen the editor shows", () => {
    const groups = new Set(
      CASHBACK_ASSET_COPY_GROUPS.map((group) => group.key),
    );
    expect(CASHBACK_ASSET_COPY_FIELDS).toHaveLength(78);
    expect(
      CASHBACK_ASSET_COPY_FIELDS.every((spec) => groups.has(spec.group)),
    ).toBe(true);
    expect(
      new Set(CASHBACK_ASSET_COPY_FIELDS.map((spec) => spec.field)).size,
    ).toBe(78);
  });

  it("fills and checks placeholders", () => {
    expect(
      fillCashbackAssetCopy("{asset} cashback — {asset}", { asset: "BTC" }),
    ).toBe("BTC cashback — BTC");
    expect(
      fillCashbackAssetCopy("Claim {amount} of {asset}", { amount: "$4.50" }),
    ).toBe("Claim $4.50 of {asset}");
    expect(missingPlaceholders("minClaimNote", "Not enough yet")).toEqual([
      "{min}",
    ]);
    expect(missingPlaceholders("limitReachedLabel", "Come back later")).toEqual(
      ["{date}"],
    );
    expect(
      missingPlaceholders("confirmLabel", "Get cashback in {asset}"),
    ).toEqual([]);
    expect(missingPlaceholders("cancelLabel", "Cancel")).toEqual([]);
  });

  it("names changes and their values", () => {
    expect(describeCashbackAssetField("assets.ANT.color")).toBe(
      "Anthropic stock · Colour",
    );
    expect(describeCashbackAssetField("assets.order")).toBe("Asset order");
    expect(describeCashbackAssetField("copy.pickerTitle")).toBe("Title");
    expect(describeCashbackAssetField("assets.FUSE.apyPercent")).toBe(
      "FUSE · APY tag",
    );
    expect(describeCashbackAssetField("maxClaimUsd")).toBe("Maximum claim");
    expect(formatCashbackAssetValue("maxClaimUsd", 0)).toBe("No maximum");
    expect(formatCashbackAssetValue("minClaimUsd", 2.5)).toBe("$2.5");
    expect(formatCashbackAssetValue("assets.FUSE.apyPercent", null)).toBe(
      "No tag",
    );
    expect(describeCashbackAssetField("fuseShare")).toBe(
      "Referral pool FUSE share",
    );
    expect(formatCashbackAssetValue("audience", "everyone")).toBe("Everyone");
    expect(formatCashbackAssetValue("assets.BTC.blockedCountries", [])).toBe(
      "None",
    );
    expect(formatCashbackAssetValue("enabled", false)).toBe("Off");
  });

  it("adds the ledger up per asset, in the settings' order", () => {
    expect(
      cashbackAssetRewardsByAsset(
        {
          byAsset: [
            { status: "claimed", asset: "USD", count: 2, rewardUsd: 3.6 },
            { status: "claimable", asset: "FUSE", count: 3, rewardUsd: 32.1 },
            { status: "pending", asset: "FUSE", count: 1, rewardUsd: 1.2 },
            { status: "refunded", asset: "FUSE", count: 1, rewardUsd: 9 },
            { status: "claiming", asset: "USD", count: 1, rewardUsd: 0.5 },
          ],
        },
        ["FUSE", "USD"],
      ),
    ).toEqual([
      {
        asset: "FUSE",
        pendingUsd: 1.2,
        readyUsd: 32.1,
        processingUsd: 0,
        claimedUsd: 0,
        count: 4,
      },
      {
        asset: "USD",
        pendingUsd: 0,
        readyUsd: 0,
        processingUsd: 0.5,
        claimedUsd: 3.6,
        count: 3,
      },
    ]);
  });

  it("formats the reset date in UTC", () => {
    expect(formatResetDate("2027-04-01T00:00:00.000Z")).toBe("Apr 1, 2027");
    expect(formatResetDate(null)).toBe("");
  });
});
