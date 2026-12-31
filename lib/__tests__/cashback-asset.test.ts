import { describe, expect, it } from "vitest";
import {
  CASHBACK_ASSET_COPY_FIELDS,
  CASHBACK_ASSET_COPY_GROUPS,
  CASHBACK_ASSET_POOL_BUY_STATUS_LABELS,
  cashbackAssetFieldErrors,
  cashbackAssetPatch,
  cashbackAssetPoolBuyFuse,
  cashbackAssetRewardsByAsset,
  cashbackAssetTopUpToken,
  cashbackAssetWalletNeeds,
  describeCashbackAssetField,
  fillCashbackAssetCopy,
  fitCashbackAssetSample,
  formatCashbackAssetPrice,
  formatCashbackAssetTokenAmount,
  formatCashbackAssetTokenAmounts,
  formatCashbackAssetValue,
  formatResetDate,
  fromCashbackAssetDraft,
  missingPlaceholders,
  moveCashbackAsset,
  isCashbackAssetNotDeployed,
  newCashbackAssetHop,
  parseCountryList,
  rebaseCashbackAssetDraft,
  shortAddress,
  toCashbackAssetDraft,
} from "@/lib/cashback-asset";
import type {
  CashbackAssetConfig,
  CashbackAssetCopy,
  CashbackAssetOwedView,
} from "@/types";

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

  it("leaves out copy lines an older backend does not send, so they never block a save", () => {
    const older: Partial<CashbackAssetCopy> = { ...config.copy };
    delete older.settingsRowTitle;
    const saved = { ...config, copy: older as CashbackAssetCopy };
    const draft = toCashbackAssetDraft(saved);
    expect(draft.copy.settingsRowTitle).toBe("");
    expect(draft.copyNotServed).toEqual(["settingsRowTitle"]);
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    expect(cashbackAssetPatch(saved, fromCashbackAssetDraft(draft))).toEqual(
      {},
    );
    // An unrelated change still saves, without the line the backend lacks.
    draft.claimEnabled = !config.claimEnabled;
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    expect(cashbackAssetPatch(saved, fromCashbackAssetDraft(draft))).toEqual({
      claimEnabled: !config.claimEnabled,
    });
    // A line the backend sends is still required.
    draft.copy.rewardsTitle = " ";
    expect(cashbackAssetFieldErrors(draft)["copy.rewardsTitle"]).toBeTruthy();
  });

  it("takes which copy lines are served from the latest save", () => {
    const older: Partial<CashbackAssetCopy> = { ...config.copy };
    delete older.settingsRowTitle;
    const base = toCashbackAssetDraft({
      ...config,
      copy: older as CashbackAssetCopy,
    });
    const latest = toCashbackAssetDraft(config);
    const { draft } = rebaseCashbackAssetDraft(base, latest, {
      ...base,
      claimEnabled: !config.claimEnabled,
    });
    expect(draft.copyNotServed).toEqual([]);
    expect(draft.copy.settingsRowTitle).toBe(config.copy.settingsRowTitle);
    expect(draft.claimEnabled).toBe(!config.claimEnabled);
  });

  it("drops an edit of a copy line the latest save does not serve", () => {
    const base = toCashbackAssetDraft(config);
    const older: Partial<CashbackAssetCopy> = { ...config.copy };
    delete older.settingsRowTitle;
    const olderConfig = { ...config, copy: older as CashbackAssetCopy };
    const latest = toCashbackAssetDraft(olderConfig);
    const edited = {
      ...base,
      copy: {
        ...base.copy,
        settingsRowTitle: "Edited row",
        rewardsTitle: "Edited title",
      },
    };
    const { draft, conflicts } = rebaseCashbackAssetDraft(base, latest, edited);
    expect(draft.copyNotServed).toEqual(["settingsRowTitle"]);
    expect(draft.copy.settingsRowTitle).toBe("");
    // An edit of a line the backend does serve is kept.
    expect(draft.copy.rewardsTitle).toBe("Edited title");
    expect(conflicts).toEqual([]);
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    expect(
      cashbackAssetPatch(olderConfig, fromCashbackAssetDraft(draft)),
    ).toEqual({ copy: { rewardsTitle: "Edited title" } });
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
    expect(CASHBACK_ASSET_COPY_FIELDS).toHaveLength(86);
    expect(
      CASHBACK_ASSET_COPY_FIELDS.every((spec) => groups.has(spec.group)),
    ).toBe(true);
    expect(
      new Set(CASHBACK_ASSET_COPY_FIELDS.map((spec) => spec.field)).size,
    ).toBe(86);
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
            { status: "held", asset: "FUSE", count: 4, rewardUsd: 7.5 },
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

const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const CBBTC = "0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf";
const FUSE_TOKEN = "0x" + "f".repeat(40);
const POOL = "0x" + "2".repeat(40);
const VAULT = "0x" + "3".repeat(40);
const TELLER = "0x" + "4".repeat(40);

const routed: CashbackAssetConfig = {
  ...config,
  assets: [
    {
      ...config.assets[0],
      route: {
        token: FUSE_TOKEN,
        vault: "",
        teller: "",
        hops: [{ pool: POOL, tickSpacing: 200, tokenOut: FUSE_TOKEN }],
        referenceId: "fuse-network-token",
        marketHours: false,
      },
    },
    {
      ...config.assets[1],
      route: {
        token: CBBTC,
        vault: VAULT,
        teller: TELLER,
        hops: [{ pool: POOL, tickSpacing: 100, tokenOut: CBBTC }],
        referenceId: "bitcoin",
        marketHours: false,
      },
    },
    config.assets[2],
  ],
  payout: {
    router: "0x9Ee35Bf1bd69a03c6F0393582030fCe8Bb93D418",
    quoter: "0x1dDfeC5058180C207F55BB77D95AcDd0d8227868",
    usdc: USDC,
    maxSlippagePercent: 0.5,
    offHoursRule: "hold",
    maxPriceGapPercent: 3,
    fuseMaxClaimUsd: 20,
    recordRewards: false,
  },
};

describe("cashback asset payouts and routes", () => {
  it("round-trips the payout settings and routes with nothing to save", () => {
    const draft = toCashbackAssetDraft(routed);
    expect(draft.payout?.maxSlippagePercent).toBe("0.5");
    expect(draft.payout?.fuseMaxClaimUsd).toBe("20");
    expect(draft.assets[1].route?.hops[0].tickSpacing).toBe("100");
    expect(draft.assets[2].route).toBeNull();
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    const next = fromCashbackAssetDraft(draft);
    expect(next.payout).toEqual(routed.payout);
    expect(next.assets[1].route).toEqual(routed.assets[1].route);
    expect("route" in next.assets[2]).toBe(false);
    expect(cashbackAssetPatch(routed, next)).toEqual({});
  });

  it("opens a route whose saved swaps are not a list, flagged until they are added again", () => {
    const broken: CashbackAssetConfig = {
      ...routed,
      assets: routed.assets.map((entry, index) =>
        index === 1 && entry.route
          ? {
              ...entry,
              route: { ...entry.route, hops: null as never },
            }
          : entry,
      ),
    };
    const draft = toCashbackAssetDraft(broken);
    const btc = draft.assets[1].route;
    if (!btc) throw new Error("no route");
    expect(btc.hops).toEqual([]);
    // The rest of the form opens as saved.
    expect(draft.assets[0].route?.hops[0].tickSpacing).toBe("200");
    expect(cashbackAssetFieldErrors(draft)).toEqual({
      "assets.BTC.route.hops":
        "The saved swaps could not be read. Add this route's swaps again.",
    });
    btc.hops = [{ pool: POOL, tickSpacing: "100", tokenOut: CBBTC }];
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    const next = fromCashbackAssetDraft(draft);
    expect(next.assets[1].route).toEqual(routed.assets[1].route);
    // The repaired route is sent, with the rest of the list as saved.
    expect(cashbackAssetPatch(broken, next)).toEqual({ assets: next.assets });
  });

  it("needs nothing added to a USDC route whose saved swaps are not a list", () => {
    const usdc: CashbackAssetConfig = {
      ...routed,
      assets: routed.assets.map((entry, index) =>
        index === 1 && entry.route
          ? {
              ...entry,
              route: {
                ...entry.route,
                token: USDC,
                vault: VAULT,
                teller: TELLER,
                hops: undefined as never,
              },
            }
          : entry,
      ),
    };
    const draft = toCashbackAssetDraft(usdc);
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    const next = fromCashbackAssetDraft(draft);
    expect(next.assets[1].route?.hops).toEqual([]);
    // Left as it opened, the route is still sent, so the saved swaps become
    // a list again.
    expect(cashbackAssetPatch(usdc, next)).toEqual({ assets: next.assets });
  });

  it("sends only the payout settings that moved", () => {
    const draft = toCashbackAssetDraft(routed);
    if (!draft.payout) throw new Error("no payout");
    draft.payout.recordRewards = true;
    draft.payout.maxSlippagePercent = "1";
    draft.payout.offHoursRule = "pool_price";
    draft.payout.router = `  ${routed.payout?.router}  `;
    expect(cashbackAssetPatch(routed, fromCashbackAssetDraft(draft))).toEqual({
      payout: {
        recordRewards: true,
        maxSlippagePercent: 1,
        offHoursRule: "pool_price",
      },
    });
  });

  it("sends the asset list when a route moves, not for a change of case", () => {
    const draft = toCashbackAssetDraft(routed);
    const btc = draft.assets[1].route;
    if (!btc) throw new Error("no route");
    btc.token = CBBTC.toLowerCase();
    btc.hops[0].tokenOut = CBBTC.toUpperCase().replace("0X", "0x");
    expect(cashbackAssetPatch(routed, fromCashbackAssetDraft(draft))).toEqual(
      {},
    );
    btc.hops[0].tickSpacing = "200";
    const patch = cashbackAssetPatch(routed, fromCashbackAssetDraft(draft));
    expect(patch.assets?.[1].route?.hops[0].tickSpacing).toBe(200);
  });

  it("flags payout settings out of range", () => {
    const draft = toCashbackAssetDraft(routed);
    if (!draft.payout) throw new Error("no payout");
    draft.payout.maxSlippagePercent = "6";
    draft.payout.maxPriceGapPercent = "";
    draft.payout.fuseMaxClaimUsd = "20.555";
    draft.payout.quoter = "0x123";
    const errors = cashbackAssetFieldErrors(draft);
    expect(errors["payout.maxSlippagePercent"]).toBe("Between 0.05% and 5%.");
    expect(errors["payout.maxPriceGapPercent"]).toBeDefined();
    expect(errors["payout.fuseMaxClaimUsd"]).toBe(
      "In whole cents, like $20.50.",
    );
    expect(errors["payout.quoter"]).toBe("A contract address (0x…).");
    expect(errors["payout.router"]).toBeUndefined();
  });

  it("flags a route the form can see is wrong", () => {
    const draft = toCashbackAssetDraft(routed);
    const btc = draft.assets[1].route;
    const fuse = draft.assets[0].route;
    if (!btc || !fuse) throw new Error("no route");
    btc.teller = "";
    btc.referenceId = "Bitcoin!";
    btc.hops[0].tickSpacing = "0";
    btc.hops[0].tokenOut = FUSE_TOKEN;
    fuse.hops = [];
    const errors = cashbackAssetFieldErrors(draft);
    expect(errors["assets.BTC.route.teller"]).toBe("A vault needs its teller.");
    expect(errors["assets.BTC.route.referenceId"]).toBeDefined();
    expect(errors["assets.BTC.route.hops.0.tickSpacing"]).toBe(
      "A whole number from 1 to 16384.",
    );
    expect(errors["assets.BTC.route.hops"]).toBe(
      "The last swap must buy the route's token.",
    );
    expect(errors["assets.FUSE.route.hops"]).toBe(
      "At least one swap from USDC to the token.",
    );
  });

  it("wants no swaps for USDC and at most three for anything else", () => {
    const draft = toCashbackAssetDraft(routed);
    const btc = draft.assets[1].route;
    if (!btc) throw new Error("no route");
    btc.hops = Array.from({ length: 4 }, () => newCashbackAssetHop(btc));
    expect(cashbackAssetFieldErrors(draft)["assets.BTC.route.hops"]).toBe(
      "At most 3 swaps.",
    );
    btc.token = USDC.toLowerCase();
    btc.vault = "";
    btc.teller = "";
    btc.hops = [{ pool: POOL, tickSpacing: "1", tokenOut: USDC }];
    expect(cashbackAssetFieldErrors(draft)["assets.BTC.route.hops"]).toBe(
      "None: the payout wallet holds USDC.",
    );
    btc.hops = [];
    expect(cashbackAssetFieldErrors(draft)["assets.BTC.route.hops"]).toBe(
      undefined,
    );
  });

  it("sends nothing about payouts to a backend without them", () => {
    const draft = toCashbackAssetDraft(config);
    expect(draft.payout).toBeNull();
    const next = fromCashbackAssetDraft(draft);
    expect("payout" in next).toBe(false);
    expect(cashbackAssetPatch(config, next)).toEqual({});
  });

  it("merges payout settings field by field against another save", () => {
    const base = toCashbackAssetDraft(routed);
    if (!base.payout) throw new Error("no payout");
    const draft = {
      ...base,
      payout: { ...base.payout, recordRewards: true, maxSlippagePercent: "1" },
    };
    const latest = toCashbackAssetDraft({
      ...routed,
      payout: {
        ...(routed.payout as NonNullable<CashbackAssetConfig["payout"]>),
        maxSlippagePercent: 0.8,
        maxPriceGapPercent: 5,
      },
    });
    const merged = rebaseCashbackAssetDraft(base, latest, draft);
    expect(merged.draft.payout).toMatchObject({
      recordRewards: true,
      maxSlippagePercent: "1",
      maxPriceGapPercent: "5",
    });
    expect(merged.conflicts).toEqual(["payout.maxSlippagePercent"]);
  });

  it("names and shows payout and route changes", () => {
    expect(describeCashbackAssetField("payout.recordRewards")).toBe(
      "Record rewards in the ledger",
    );
    expect(describeCashbackAssetField("assets.BTC.route.hops")).toBe(
      "Bitcoin · Route swaps",
    );
    expect(describeCashbackAssetField("assets.BTC.route")).toBe(
      "Bitcoin · Payout route",
    );
    expect(formatCashbackAssetValue("payout.maxSlippagePercent", 0.5)).toBe(
      "0.5%",
    );
    expect(formatCashbackAssetValue("payout.fuseMaxClaimUsd", 0)).toBe(
      "No cap",
    );
    expect(formatCashbackAssetValue("payout.fuseMaxClaimUsd", 20)).toBe("$20");
    expect(formatCashbackAssetValue("payout.offHoursRule", "hold")).toBe(
      "Wait for the market to open",
    );
    expect(formatCashbackAssetValue("payout.recordRewards", true)).toBe("On");
    expect(formatCashbackAssetValue("assets.BTC.route.vault", "")).toBe("None");
    expect(formatCashbackAssetValue("assets.USD.route.hops", [])).toBe(
      "None (paid in USDC)",
    );
    expect(
      formatCashbackAssetValue("assets.BTC.route.hops", [
        { pool: POOL, tickSpacing: 100, tokenOut: CBBTC },
      ]),
    ).toBe("0x2222…2222 (tick 100) → 0xcbB7…33Bf");
  });

  it("shortens addresses, token amounts and prices to read", () => {
    expect(shortAddress(` ${CBBTC} `)).toBe("0xcbB7…33Bf");
    expect(shortAddress("not an address")).toBe("not an address");
    expect(formatCashbackAssetTokenAmount("1234567.12345678")).toBe(
      "1,234,567.123456",
    );
    expect(formatCashbackAssetTokenAmount("0.000100")).toBe("0.0001");
    expect(formatCashbackAssetTokenAmount("12.5", 0)).toBe("12");
    expect(formatCashbackAssetTokenAmount(null)).toBe("—");
    expect(formatCashbackAssetTokenAmount("-1")).toBe("-1");
    expect(formatCashbackAssetTokenAmounts("1.5", "2.0000001")).toEqual([
      "1.5",
      "2",
    ]);
    // Dust beyond six decimals shows in full, so a shortfall never reads as
    // holding what is owed.
    expect(formatCashbackAssetTokenAmounts("0.00000001", "0.00000002")).toEqual(
      ["0.00000001", "0.00000002"],
    );
    expect(
      formatCashbackAssetTokenAmounts("0", "0.000000000000000001"),
    ).toEqual(["0", "0.000000000000000001"]);
    expect(formatCashbackAssetPrice(104000)).toBe("$104,000.00");
    expect(formatCashbackAssetPrice(0.0123)).toBe("$0.0123");
    expect(formatCashbackAssetPrice(0.5)).toBe("$0.500");
    expect(formatCashbackAssetPrice(0)).toBe("$0.00");
    expect(formatCashbackAssetPrice(null)).toBe("—");
  });

  it("starts a new swap buying the route's token", () => {
    const route = toCashbackAssetDraft(routed).assets[1].route;
    if (!route) throw new Error("no route");
    expect(newCashbackAssetHop(route)).toEqual({
      pool: "",
      tickSpacing: "",
      tokenOut: CBBTC,
    });
  });
});

describe("cashback asset payout gas margin", () => {
  const withMargin: CashbackAssetConfig = {
    ...routed,
    payout: routed.payout && { ...routed.payout, gasMarginPercent: 50 },
  };

  it("opens the saved margin and sends nothing while it is left alone", () => {
    const draft = toCashbackAssetDraft(withMargin);
    expect(draft.payout?.gasMarginPercent).toBe("50");
    expect(draft.payout?.supportsGasMargin).toBe(true);
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    expect(
      cashbackAssetPatch(withMargin, fromCashbackAssetDraft(draft)),
    ).toEqual({});
  });

  it("sends a changed margin as a number, and refuses one out of range", () => {
    const draft = toCashbackAssetDraft(withMargin);
    if (!draft.payout) throw new Error("no payout");
    draft.payout.gasMarginPercent = "75";
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    expect(
      cashbackAssetPatch(withMargin, fromCashbackAssetDraft(draft)),
    ).toEqual({ payout: { gasMarginPercent: 75 } });
    draft.payout.gasMarginPercent = "0";
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    for (const bad of ["201", "-1", "", "lots"]) {
      draft.payout.gasMarginPercent = bad;
      expect(cashbackAssetFieldErrors(draft)["payout.gasMarginPercent"]).toBe(
        "Between 0% and 200%.",
      );
    }
  });

  it("never asks for or sends the margin to a backend that does not know it", () => {
    const draft = toCashbackAssetDraft(routed);
    expect(draft.payout?.supportsGasMargin).toBe(false);
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    expect(fromCashbackAssetDraft(draft).payout).not.toHaveProperty(
      "gasMarginPercent",
    );
  });

  it("reads as a percent in a change", () => {
    expect(describeCashbackAssetField("payout.gasMarginPercent")).toBe(
      "Gas margin over estimate",
    );
    expect(formatCashbackAssetValue("payout.gasMarginPercent", 50)).toBe("50%");
  });
});

describe("cashback asset old payouts cutoff", () => {
  const withCutoff: CashbackAssetConfig = {
    ...routed,
    payout: routed.payout && {
      ...routed.payout,
      recordRewards: true,
      legacyPayoutsEndAt: null,
    },
  };

  it("opens with no date and sends nothing while it is left alone", () => {
    const draft = toCashbackAssetDraft(withCutoff);
    expect(draft.payout?.legacyPayoutsEndAt).toBe("");
    expect(draft.payout?.supportsCutoff).toBe(true);
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    expect(
      cashbackAssetPatch(withCutoff, fromCashbackAssetDraft(draft)),
    ).toEqual({});
  });

  it("sends the date in UTC, and null once it is cleared", () => {
    const draft = toCashbackAssetDraft(withCutoff);
    if (!draft.payout) throw new Error("no payout");
    draft.payout.legacyPayoutsEndAt = "2027-01-15T09:30";
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    expect(
      cashbackAssetPatch(withCutoff, fromCashbackAssetDraft(draft)),
    ).toEqual({ payout: { legacyPayoutsEndAt: "2027-01-15T09:30:00.000Z" } });

    const saved: CashbackAssetConfig = {
      ...withCutoff,
      payout: withCutoff.payout && {
        ...withCutoff.payout,
        legacyPayoutsEndAt: "2027-01-15T09:30:00.000Z",
      },
    };
    const reopened = toCashbackAssetDraft(saved);
    expect(reopened.payout?.legacyPayoutsEndAt).toBe("2027-01-15T09:30");
    if (!reopened.payout) throw new Error("no payout");
    reopened.payout.legacyPayoutsEndAt = "";
    expect(cashbackAssetPatch(saved, fromCashbackAssetDraft(reopened))).toEqual(
      { payout: { legacyPayoutsEndAt: null } },
    );
  });

  it("refuses a date while rewards are not recorded, or out of range", () => {
    const draft = toCashbackAssetDraft(withCutoff);
    if (!draft.payout) throw new Error("no payout");
    draft.payout.legacyPayoutsEndAt = "2027-01-15T09:30";
    draft.payout.recordRewards = false;
    expect(
      cashbackAssetFieldErrors(draft)["payout.legacyPayoutsEndAt"],
    ).toMatch(/Record rewards in the ledger/);
    draft.payout.recordRewards = true;
    draft.payout.legacyPayoutsEndAt = "1999-01-01T00:00";
    expect(
      cashbackAssetFieldErrors(draft)["payout.legacyPayoutsEndAt"],
    ).toMatch(/between 2024 and 2100/);
  });

  it("never sends the date to a backend that does not know it", () => {
    const draft = toCashbackAssetDraft(routed);
    expect(draft.payout?.supportsCutoff).toBe(false);
    expect(fromCashbackAssetDraft(draft).payout).not.toHaveProperty(
      "legacyPayoutsEndAt",
    );
  });

  it("shows the date in UTC, or Never", () => {
    expect(
      formatCashbackAssetValue(
        "payout.legacyPayoutsEndAt",
        "2027-01-15T09:30:00.000Z",
      ),
    ).toMatch(/2027/);
    expect(formatCashbackAssetValue("payout.legacyPayoutsEndAt", null)).toBe(
      "Never",
    );
  });
});

describe("cashback asset referral pool FUSE buy", () => {
  const POOL = "0x00000000000000000000000000000000000000Aa";
  const withPool: CashbackAssetConfig = {
    ...routed,
    payout: routed.payout && {
      ...routed.payout,
      poolBuyEnabled: false,
      poolBuyRecipient: "",
      poolBuyMinUsd: 25,
      poolBuyMaxUsd: 500,
      poolBuyEveryHours: 24,
      poolBuyReserveUsd: 1000,
    },
  };

  it("opens the saved settings and sends nothing while they are left alone", () => {
    const draft = toCashbackAssetDraft(withPool);
    expect(draft.payout).toMatchObject({
      supportsPoolBuy: true,
      poolBuyEnabled: false,
      poolBuyRecipient: "",
      poolBuyMinUsd: "25",
      poolBuyMaxUsd: "500",
      poolBuyEveryHours: "24",
      poolBuyReserveUsd: "1000",
    });
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    expect(cashbackAssetPatch(withPool, fromCashbackAssetDraft(draft))).toEqual(
      {},
    );
  });

  it("sends the changed settings as numbers and a trimmed wallet", () => {
    const draft = toCashbackAssetDraft(withPool);
    if (!draft.payout) throw new Error("no payout");
    draft.payout.poolBuyEnabled = true;
    draft.payout.poolBuyRecipient = ` ${POOL} `;
    draft.payout.poolBuyMinUsd = "50.25";
    draft.payout.poolBuyMaxUsd = "0";
    draft.payout.poolBuyEveryHours = "12";
    draft.payout.poolBuyReserveUsd = "2500";
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    expect(cashbackAssetPatch(withPool, fromCashbackAssetDraft(draft))).toEqual(
      {
        payout: {
          poolBuyEnabled: true,
          poolBuyRecipient: POOL,
          poolBuyMinUsd: 50.25,
          poolBuyMaxUsd: 0,
          poolBuyEveryHours: 12,
          poolBuyReserveUsd: 2500,
        },
      },
    );
  });

  it("needs the pool's wallet before scheduled buys, and never a payout contract", () => {
    const draft = toCashbackAssetDraft(withPool);
    if (!draft.payout) throw new Error("no payout");
    draft.payout.poolBuyEnabled = true;
    expect(cashbackAssetFieldErrors(draft)["payout.poolBuyRecipient"]).toMatch(
      /Needed for scheduled buys/,
    );
    draft.payout.poolBuyRecipient = "0x1234";
    expect(cashbackAssetFieldErrors(draft)["payout.poolBuyRecipient"]).toBe(
      "A wallet address (0x…) on Base.",
    );
    draft.payout.poolBuyRecipient = USDC.toLowerCase();
    expect(cashbackAssetFieldErrors(draft)["payout.poolBuyRecipient"]).toBe(
      "The referral pool's own wallet, not a payout contract.",
    );
    draft.payout.poolBuyEnabled = false;
    draft.payout.poolBuyRecipient = "";
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
  });

  it("refuses amounts out of range, in fractions of a cent, or a cap under the least", () => {
    const draft = toCashbackAssetDraft(withPool);
    if (!draft.payout) throw new Error("no payout");
    draft.payout.poolBuyMinUsd = "10.005";
    expect(cashbackAssetFieldErrors(draft)["payout.poolBuyMinUsd"]).toBe(
      "In whole cents, like $20.50.",
    );
    draft.payout.poolBuyMinUsd = "100";
    draft.payout.poolBuyMaxUsd = "50";
    expect(cashbackAssetFieldErrors(draft)["payout.poolBuyMaxUsd"]).toMatch(
      /At least the \$100 one buy spends, or 0 for no cap/,
    );
    draft.payout.poolBuyMaxUsd = "-1";
    expect(cashbackAssetFieldErrors(draft)["payout.poolBuyMaxUsd"]).toMatch(
      /0 for no cap/,
    );
    draft.payout.poolBuyMaxUsd = "500";
    draft.payout.poolBuyReserveUsd = "";
    expect(cashbackAssetFieldErrors(draft)["payout.poolBuyReserveUsd"]).toMatch(
      /^Between \$0 and/,
    );
    draft.payout.poolBuyReserveUsd = "1000";
    for (const bad of ["0", "169", "1.5", ""]) {
      draft.payout.poolBuyEveryHours = bad;
      expect(cashbackAssetFieldErrors(draft)["payout.poolBuyEveryHours"]).toBe(
        "Whole hours, 1 to 168.",
      );
    }
  });

  it("never asks for or sends the settings to a backend that does not know them", () => {
    const draft = toCashbackAssetDraft(routed);
    expect(draft.payout?.supportsPoolBuy).toBe(false);
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    const payout = fromCashbackAssetDraft(draft).payout;
    for (const field of [
      "poolBuyEnabled",
      "poolBuyRecipient",
      "poolBuyMinUsd",
      "poolBuyMaxUsd",
      "poolBuyEveryHours",
      "poolBuyReserveUsd",
    ]) {
      expect(payout).not.toHaveProperty(field);
    }
  });

  it("reads plainly in a change", () => {
    expect(describeCashbackAssetField("payout.poolBuyRecipient")).toBe(
      "Referral pool wallet",
    );
    expect(formatCashbackAssetValue("payout.poolBuyMaxUsd", 0)).toBe("No cap");
    expect(formatCashbackAssetValue("payout.poolBuyMaxUsd", 500)).toBe("$500");
    expect(formatCashbackAssetValue("payout.poolBuyReserveUsd", 1000)).toBe(
      "$1,000",
    );
    expect(formatCashbackAssetValue("payout.poolBuyEveryHours", 1)).toBe(
      "Every hour",
    );
    expect(formatCashbackAssetValue("payout.poolBuyEveryHours", 24)).toBe(
      "Every 24 hours",
    );
    expect(formatCashbackAssetValue("payout.poolBuyRecipient", "")).toBe(
      "Not set",
    );
  });

  it("shows what a buy got, or what it was quoted while it runs", () => {
    expect(
      cashbackAssetPoolBuyFuse({ fuseOut: "12345.678", quotedFuse: "12000" }),
    ).toBe("12,345.67");
    expect(
      cashbackAssetPoolBuyFuse({ fuseOut: null, quotedFuse: "12000.5" }),
    ).toBe("~12,000.5");
    expect(cashbackAssetPoolBuyFuse({ fuseOut: null, quotedFuse: null })).toBe(
      "—",
    );
    expect(CASHBACK_ASSET_POOL_BUY_STATUS_LABELS.sending).toBe("Buying");
  });
});

describe("cashback asset FUSE-only rewards and FUSE paid from the balance", () => {
  const fuseOnly: CashbackAssetConfig = {
    ...routed,
    assets: routed.assets.map((entry) =>
      entry.route
        ? {
            ...entry,
            route: { ...entry.route, payFromBalance: entry.key === "FUSE" },
          }
        : entry,
    ),
    payout: routed.payout && {
      ...routed.payout,
      recordRewards: true,
      fuseOnlySources: ["referral", "ai_api_cashback"],
    },
  };

  it("opens both and sends nothing while they are left alone", () => {
    const draft = toCashbackAssetDraft(fuseOnly);
    expect(draft.payout).toMatchObject({
      supportsFuseOnly: true,
      fuseOnlySources: ["referral", "ai_api_cashback"],
    });
    expect(draft.assets[0].route?.payFromBalance).toBe(true);
    expect(draft.assets[1].route?.payFromBalance).toBe(false);
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    expect(cashbackAssetPatch(fuseOnly, fromCashbackAssetDraft(draft))).toEqual(
      {},
    );
  });

  it("sends the sources that moved, in stored order, and a route that moved to its balance", () => {
    const draft = toCashbackAssetDraft(fuseOnly);
    draft.payout!.fuseOnlySources = ["ai_api_cashback"];
    expect(cashbackAssetPatch(fuseOnly, fromCashbackAssetDraft(draft))).toEqual(
      { payout: { fuseOnlySources: ["ai_api_cashback"] } },
    );
    draft.payout!.fuseOnlySources = ["ai_api_cashback", "referral"];
    // The same two in another order: nothing to save.
    expect(cashbackAssetPatch(fuseOnly, fromCashbackAssetDraft(draft))).toEqual(
      {},
    );
    draft.assets[0].route!.payFromBalance = false;
    const patch = cashbackAssetPatch(fuseOnly, fromCashbackAssetDraft(draft));
    expect(patch.assets?.[0].route?.payFromBalance).toBe(false);
  });

  it("never sends either to a backend that does not know them", () => {
    const draft = toCashbackAssetDraft(routed);
    expect(draft.payout?.supportsFuseOnly).toBe(false);
    expect(draft.assets[0].route?.payFromBalance).toBeUndefined();
    const next = fromCashbackAssetDraft(draft);
    expect(next.payout).not.toHaveProperty("fuseOnlySources");
    expect(next.assets[0].route).not.toHaveProperty("payFromBalance");
    expect(cashbackAssetPatch(routed, next)).toEqual({});
  });

  it("merges the sources against another save like any other setting", () => {
    const base = toCashbackAssetDraft(fuseOnly);
    const latest = toCashbackAssetDraft({
      ...fuseOnly,
      payout: fuseOnly.payout && { ...fuseOnly.payout, maxSlippagePercent: 1 },
    });
    const draft = toCashbackAssetDraft(fuseOnly);
    draft.payout!.fuseOnlySources = ["referral"];
    const { draft: merged, conflicts } = rebaseCashbackAssetDraft(
      base,
      latest,
      draft,
    );
    expect(conflicts).toEqual([]);
    expect(merged.payout?.fuseOnlySources).toEqual(["referral"]);
    expect(merged.payout?.maxSlippagePercent).toBe("1");
  });

  it("reads plainly in a change", () => {
    expect(describeCashbackAssetField("payout.fuseOnlySources")).toBe(
      "Paid only in FUSE",
    );
    expect(
      formatCashbackAssetValue("payout.fuseOnlySources", [
        "referral",
        "ai_api_cashback",
      ]),
    ).toBe("Referral rewards, AI API cashback");
    expect(formatCashbackAssetValue("payout.fuseOnlySources", [])).toBe(
      "None: every reward follows the pick",
    );
    expect(describeCashbackAssetField("assets.FUSE.route.payFromBalance")).toBe(
      "FUSE · Route paid from the wallet's balance",
    );
    expect(
      formatCashbackAssetValue("assets.FUSE.route.payFromBalance", true),
    ).toBe("On");
  });

  describe("what the payout wallet needs", () => {
    const owed = (
      over: Partial<CashbackAssetOwedView> = {},
    ): CashbackAssetOwedView => ({
      assets: [
        {
          asset: "FUSE",
          label: "FUSE",
          payoutToken: "FUSE",
          count: 10,
          tokenAmount: "1500.5",
          earnedUsd: 9.9,
          unpricedUsd: 0,
          priceUsdNow: 0.0066,
          costUsdNow: 9.9,
          poolUsd: 0,
          payFromBalance: true,
          walletHolds: "1000",
        },
        {
          asset: "BTC",
          label: "BTC",
          payoutToken: "soBTC",
          count: 2,
          tokenAmount: "0.0001",
          earnedUsd: 9,
          unpricedUsd: 0,
          priceUsdNow: 90000,
          costUsdNow: 9,
          poolUsd: 1,
          payFromBalance: false,
          walletHolds: null,
        },
      ],
      totalEarnedUsd: 18.9,
      totalCostUsdNow: 18.9,
      usdcCostUsdNow: 9,
      poolUsd: 1,
      wallet: { address: "0xwallet", usdc: "8.5", eth: "0.01", tokens: [] },
      ...over,
    });

    it("needs USDC only for what it buys, and the FUSE owed in FUSE", () => {
      const needs = cashbackAssetWalletNeeds(owed());
      expect(needs.usdcCostUsdNow).toBe(9);
      expect(needs.usdcShort).toBe(true);
      expect(needs.balances).toEqual([
        {
          asset: "FUSE",
          label: "FUSE",
          payoutToken: "FUSE",
          owed: "1500.5",
          holds: "1000",
          short: true,
          topUpWith: "FUSE",
        },
      ]);
    });

    it("counts soFUSE the wallet can pay, held or minted, and tops it up with FUSE", () => {
      const view = owed();
      Object.assign(view.assets[0], {
        payoutToken: "soFUSE",
        tokenAmount: "1200",
        walletHolds: "1100.25",
        walletUnderlying: {
          symbol: "FUSE",
          balance: "1200",
          asShares: "1090.25",
        },
      });
      // Still in FUSE: it waits to be converted, and is in no need.
      view.assets.push({
        ...view.assets[0],
        payoutToken: "FUSE",
        payFromBalance: false,
        walletHolds: null,
        walletUnderlying: undefined,
        paidNowAs: "soFUSE",
      });
      // Nor when its asset pays from the balance: it is still not payable.
      view.assets.push({
        ...view.assets[0],
        payoutToken: "FUSE",
        tokenAmount: "300",
        payFromBalance: true,
        walletHolds: "0",
        walletUnderlying: undefined,
        paidNowAs: "soFUSE",
      });
      const needs = cashbackAssetWalletNeeds(view);
      expect(needs.balances).toEqual([
        {
          asset: "FUSE",
          label: "FUSE",
          payoutToken: "soFUSE",
          owed: "1200",
          holds: "1100.25",
          short: true,
          topUpWith: "FUSE",
        },
      ]);
    });

    it("is not short with enough of each, compared exactly", () => {
      const view = owed({
        wallet: { address: "0xwallet", usdc: "9", eth: "0.01" },
      });
      view.assets[0].walletHolds = "1500.50";
      const needs = cashbackAssetWalletNeeds(view);
      expect(needs.usdcShort).toBe(false);
      expect(needs.balances[0].short).toBe(false);
    });

    it("leaves a shortfall unknown when a side cannot be read", () => {
      const view = owed({
        usdcCostUsdNow: null,
        wallet: { address: null, usdc: null, eth: null },
      });
      view.assets[0].walletHolds = null;
      const needs = cashbackAssetWalletNeeds(view);
      expect(needs.usdcShort).toBeNull();
      expect(needs.balances[0].short).toBe(false);
    });

    it("counts everything as bought with USDC from an older backend", () => {
      const view = owed();
      delete view.usdcCostUsdNow;
      for (const row of view.assets) {
        delete row.payFromBalance;
        delete row.walletHolds;
      }
      const needs = cashbackAssetWalletNeeds(view);
      expect(needs.usdcCostUsdNow).toBe(18.9);
      expect(needs.balances).toEqual([]);
    });
  });
});

describe("cashbackAssetTopUpToken", () => {
  it("is the payout token itself with no vault", () => {
    expect(
      cashbackAssetTopUpToken({
        key: "FUSE",
        payoutToken: "FUSE",
        route: { vault: "" },
      }),
    ).toBe("FUSE");
  });

  it("is FUSE for soFUSE minted from it", () => {
    expect(
      cashbackAssetTopUpToken({
        key: "FUSE",
        payoutToken: "soFUSE",
        route: { vault: "0x3fcd0406ea6996d7218aA1301313Cc16E4747835" },
      }),
    ).toBe("FUSE");
  });

  it("names the token a vault mints from when it is not known here", () => {
    expect(
      cashbackAssetTopUpToken({
        key: "AAPL",
        payoutToken: "soAAPL",
        route: { vault: "0xvault" },
      }),
    ).toBe("soAAPL or the token it is minted from");
  });
});

describe("cashback asset exchange pricing and Aero buy share", () => {
  const fuseRoute = routed.assets[0].route!;
  const priced: CashbackAssetConfig = {
    ...routed,
    assets: [
      {
        ...routed.assets[0],
        route: {
          ...fuseRoute,
          payFromBalance: true,
          exchangePair: "FUSEUSDT",
          buyShare: 0,
        },
      },
      routed.assets[1],
      routed.assets[2],
    ],
    payout: routed.payout && { ...routed.payout, maxExchangeGapPercent: 5 },
  };

  it("opens the pair, share and exchange gap, and sends nothing while left alone", () => {
    const draft = toCashbackAssetDraft(priced);
    expect(draft.assets[0].route?.exchangePair).toBe("FUSEUSDT");
    expect(draft.assets[0].route?.buyShare).toBe("0");
    expect(draft.payout?.maxExchangeGapPercent).toBe("5");
    expect(draft.payout?.supportsExchangeGap).toBe(true);
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    expect(cashbackAssetPatch(priced, fromCashbackAssetDraft(draft))).toEqual(
      {},
    );
  });

  it("sends a changed share and gap, and the pair in capitals", () => {
    const draft = toCashbackAssetDraft(priced);
    if (!draft.payout || !draft.assets[0].route) throw new Error("no route");
    draft.assets[0].route.buyShare = "50";
    draft.assets[0].route.exchangePair = " fuseusdt ";
    draft.payout.maxExchangeGapPercent = "8";
    expect(cashbackAssetFieldErrors(draft)).toEqual({});
    const next = fromCashbackAssetDraft(draft);
    expect(next.assets[0].route).toMatchObject({
      exchangePair: "FUSEUSDT",
      buyShare: 50,
    });
    expect(next.payout?.maxExchangeGapPercent).toBe(8);
  });

  it("refuses a share out of range, or on a route that buys it all on Aero", () => {
    const draft = toCashbackAssetDraft(priced);
    const route = draft.assets[0].route!;
    for (const bad of ["101", "-1", "12.5", ""]) {
      route.buyShare = bad;
      expect(
        cashbackAssetFieldErrors(draft)["assets.FUSE.route.buyShare"],
      ).toBe("A whole percent from 0 to 100.");
    }
    route.buyShare = "50";
    route.payFromBalance = false;
    expect(
      cashbackAssetFieldErrors(draft)["assets.FUSE.route.buyShare"],
    ).toMatch(/^Only for a route paid from the wallet's balance/);
  });

  it("refuses a malformed pair, or one with nothing to check it against", () => {
    const draft = toCashbackAssetDraft(priced);
    const route = draft.assets[0].route!;
    route.exchangePair = "FUSE/USDT";
    expect(
      cashbackAssetFieldErrors(draft)["assets.FUSE.route.exchangePair"],
    ).toMatch(/^A MEXC spot pair/);
    route.exchangePair = "FUSEUSDT";
    route.referenceId = "";
    expect(
      cashbackAssetFieldErrors(draft)["assets.FUSE.route.exchangePair"],
    ).toBe("Needs a CoinGecko id to check the exchange price against.");
  });

  it("sends each changed field in the Preview patch", () => {
    const patchAfter = (
      edit: (draft: ReturnType<typeof toCashbackAssetDraft>) => void,
    ) => {
      const draft = toCashbackAssetDraft(priced);
      edit(draft);
      expect(cashbackAssetFieldErrors(draft)).toEqual({});
      return cashbackAssetPatch(priced, fromCashbackAssetDraft(draft));
    };
    expect(
      patchAfter((draft) => {
        draft.payout!.maxExchangeGapPercent = "8";
      }),
    ).toEqual({ payout: { maxExchangeGapPercent: 8 } });
    const share = patchAfter((draft) => {
      draft.assets[0].route!.buyShare = "50";
    });
    expect(share.assets?.[0].route).toMatchObject({ buyShare: 50 });
    const pair = patchAfter((draft) => {
      draft.assets[0].route!.exchangePair = "";
    });
    expect(pair.assets?.[0].route).toMatchObject({ exchangePair: "" });
  });

  it("drops an edited field the latest backend no longer sends when rebasing", () => {
    const base = toCashbackAssetDraft(priced);
    const draft = toCashbackAssetDraft(priced);
    draft.assets[0].route!.buyShare = "50";
    draft.assets[0].route!.exchangePair = "FUSEUSDC";
    const older = toCashbackAssetDraft({
      ...priced,
      assets: [
        { ...priced.assets[0], route: fuseRoute },
        priced.assets[1],
        priced.assets[2],
      ],
    });
    const { draft: rebased } = rebaseCashbackAssetDraft(base, older, draft);
    expect(rebased.assets[0].route).not.toHaveProperty("buyShare");
    expect(rebased.assets[0].route).not.toHaveProperty("exchangePair");
    expect(fromCashbackAssetDraft(rebased).assets[0].route).not.toHaveProperty(
      "buyShare",
    );
  });

  it("never sends the new fields to a backend that does not know them", () => {
    const draft = toCashbackAssetDraft(routed);
    expect(draft.payout?.supportsExchangeGap).toBe(false);
    expect(draft.assets[0].route).not.toHaveProperty("buyShare");
    const next = fromCashbackAssetDraft(draft);
    expect(next.payout).not.toHaveProperty("maxExchangeGapPercent");
    expect(next.assets[0].route).not.toHaveProperty("exchangePair");
    expect(next.assets[0].route).not.toHaveProperty("buyShare");
  });

  it("names and shows the changes", () => {
    expect(describeCashbackAssetField("assets.FUSE.route.buyShare")).toBe(
      "FUSE · Route aero buy share",
    );
    expect(describeCashbackAssetField("payout.maxExchangeGapPercent")).toBe(
      "Max gap, exchange to market price",
    );
    expect(formatCashbackAssetValue("assets.FUSE.route.buyShare", 50)).toBe(
      "50% bought on Aero",
    );
    expect(formatCashbackAssetValue("assets.FUSE.route.buyShare", 0)).toBe(
      "0% Aero buy share",
    );
    expect(formatCashbackAssetValue("assets.FUSE.route.exchangePair", "")).toBe(
      "None (priced at the Aero pool)",
    );
    expect(formatCashbackAssetValue("payout.maxExchangeGapPercent", 5)).toBe(
      "5%",
    );
  });
});
