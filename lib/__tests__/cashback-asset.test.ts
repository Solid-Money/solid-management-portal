import { describe, expect, it } from "vitest";
import {
  cashbackAssetFieldErrors,
  cashbackAssetPatch,
  describeCashbackAssetField,
  fillCashbackAssetCopy,
  formatCashbackAssetValue,
  formatResetDate,
  fromCashbackAssetDraft,
  missingPlaceholders,
  moveCashbackAsset,
  parseCountryList,
  toCashbackAssetDraft,
} from "@/lib/cashback-asset";
import type { CashbackAssetConfig } from "@/types";

const config: CashbackAssetConfig = {
  enabled: true,
  audience: "team",
  defaultAsset: "FUSE",
  fuseShare: 0.1,
  maxChangesPerMonth: 1,
  teamUnlimitedChanges: true,
  assets: [
    {
      key: "FUSE",
      enabled: true,
      label: "FUSE",
      description: "soFUSE",
      payoutToken: "soFUSE",
      color: "#94F27F",
      blockedCountries: [],
    },
    {
      key: "BTC",
      enabled: true,
      label: "BTC",
      description: "soBTC",
      payoutToken: "soBTC",
      color: "#F7931A",
      blockedCountries: [],
    },
    {
      key: "NVDA",
      enabled: true,
      label: "NVIDIA",
      description: "soNVDA",
      payoutToken: "soNVDA",
      color: "#76B900",
      blockedCountries: ["US"],
    },
  ],
  copy: {
    entryTitle: "Cashback asset",
    entrySubtitle: "Get your cashback in {asset}",
    pickerTitle: "Cashback asset: {asset}",
    pickerSubtitle: "Once a month.",
    confirmLabel: "Confirm",
    selectedLabel: "Selected",
    limitReachedLabel: "You can change again on {date}",
    successTitle: "{asset} cashback — All set",
    successSubtitle: "Future purchases earn {asset} cashback",
    successButton: "Back",
  },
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
    expect(Object.keys(cashbackAssetFieldErrors(draft)).sort()).toEqual([
      "assets.BTC.color",
      "assets.BTC.label",
      "assets.NVDA.blockedCountries",
      "copy.successButton",
      "fuseShare",
      "maxChangesPerMonth",
    ]);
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

describe("cashback asset helpers", () => {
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

  it("fills and checks placeholders", () => {
    expect(
      fillCashbackAssetCopy("{asset} cashback — {asset}", { asset: "BTC" }),
    ).toBe("BTC cashback — BTC");
    expect(missingPlaceholders("limitReachedLabel", "Come back later")).toEqual(
      ["{date}"],
    );
    expect(missingPlaceholders("confirmLabel", "Confirm")).toEqual([]);
  });

  it("names changes and their values", () => {
    expect(describeCashbackAssetField("assets.ANT.color")).toBe(
      "Anthropic stock · Colour",
    );
    expect(describeCashbackAssetField("assets.order")).toBe("Asset order");
    expect(describeCashbackAssetField("copy.pickerTitle")).toBe(
      "Picker: title",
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

  it("formats the reset date in UTC", () => {
    expect(formatResetDate("2027-04-01T00:00:00.000Z")).toBe("Apr 1, 2027");
    expect(formatResetDate(null)).toBe("");
  });
});
