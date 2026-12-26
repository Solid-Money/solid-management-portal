import { describe, expect, it } from "vitest";

import {
  ADDRESS_POISONING_FIELDS,
  diffSettings,
  isAddressPoisoningConfig,
  isPoisonedActivityCleanupPreview,
  loosens,
  reasonSummary,
  settingProblem,
  shortAddress,
  withSetting,
} from "@/lib/address-poisoning";
import type {
  AddressPoisoningLimits,
  AddressPoisoningSettings,
  PoisonedActivityCleanupPreview,
} from "@/types/address-poisoning";

const SETTINGS: AddressPoisoningSettings = {
  filterUnlistedSends: true,
  filterZeroValueTransfers: true,
  requireSafeExecution: false,
  lookalikeFilter: true,
  lookalikePrefixLength: 3,
  lookalikeSuffixLength: 4,
  knownRecipientsLimit: 200,
  scheduledCleanupEnabled: true,
  cleanupBatchLimit: 500,
  appRecentFromAppSendsOnly: true,
  appLookalikeWarning: true,
  appLookalikeRequiresConfirmation: true,
  appNewRecipientWarning: true,
  appAddressStartChars: 10,
  appAddressEndChars: 8,
};

const LIMITS: AddressPoisoningLimits = {
  lookalikePrefixLength: { min: 2, max: 10 },
  lookalikeSuffixLength: { min: 2, max: 10 },
  knownRecipientsLimit: { min: 10, max: 2000 },
  cleanupBatchLimit: { min: 10, max: 5000 },
  appAddressStartChars: { min: 6, max: 22 },
  appAddressEndChars: { min: 4, max: 20 },
};

describe("address-poisoning settings on the page", () => {
  it("explains every setting the backend has", () => {
    expect(ADDRESS_POISONING_FIELDS.map((info) => info.field).sort()).toEqual(
      Object.keys(SETTINGS).sort(),
    );
  });

  it("sends only what changed, and calls out what weakens the protection", () => {
    const draft = {
      ...SETTINGS,
      lookalikeFilter: false,
      lookalikePrefixLength: 4,
      appAddressStartChars: 12,
    };
    const diff = diffSettings(SETTINGS, draft, LIMITS);
    expect(diff.payload).toEqual({
      lookalikeFilter: false,
      lookalikePrefixLength: 4,
      appAddressStartChars: 12,
    });
    expect(diff.summary).toHaveLength(3);
    expect(diff.risky).toEqual([
      "Drop lookalike transfers: on → off",
      "Lookalike: matching leading characters: 3 → 4",
    ]);
    expect(diff.problems).toEqual([]);
  });

  it("holds back a draft with a value the server would refuse", () => {
    const diff = diffSettings(
      SETTINGS,
      {
        ...SETTINGS,
        lookalikeSuffixLength: 11,
        appAddressEndChars: Number.NaN,
      },
      LIMITS,
    );
    expect(diff.payload).toBeNull();
    expect(diff.problems).toHaveLength(2);
    expect(settingProblem("lookalikeSuffixLength", 11, LIMITS)).toMatch(
      /2 to 10/,
    );
    expect(settingProblem("lookalikeSuffixLength", 4.5, LIMITS)).toMatch(
      /whole number/,
    );
    expect(diffSettings(SETTINGS, SETTINGS, LIMITS).payload).toBeNull();
  });

  it("keeps the lookalike warning and its acknowledgement consistent", () => {
    const off = withSetting(SETTINGS, "appLookalikeWarning", false);
    expect(off.appLookalikeRequiresConfirmation).toBe(false);
    const on = withSetting(
      { ...off },
      "appLookalikeRequiresConfirmation",
      true,
    );
    expect(on.appLookalikeWarning).toBe(true);
    expect(
      diffSettings(
        SETTINGS,
        { ...SETTINGS, appLookalikeWarning: false },
        LIMITS,
      ).problems,
    ).toContain(
      "The lookalike acknowledgement needs the lookalike warning on.",
    );
  });

  it("knows which direction loosens each rule", () => {
    expect(loosens("appAddressStartChars", 10, 8)).toBe(true);
    expect(loosens("appAddressStartChars", 10, 12)).toBe(false);
    expect(loosens("lookalikeSuffixLength", 4, 5)).toBe(true);
    expect(loosens("requireSafeExecution", false, true)).toBe(false);
    expect(loosens("requireSafeExecution", true, false)).toBe(true);
    expect(loosens("cleanupBatchLimit", 500, 10)).toBe(false);
  });

  it("refuses a config response it cannot render", () => {
    const config = {
      settings: SETTINGS,
      defaults: SETTINGS,
      limits: LIMITS,
      lastUpdate: null,
    };
    expect(isAddressPoisoningConfig(config)).toBe(true);
    expect(
      isAddressPoisoningConfig({
        ...config,
        settings: { ...SETTINGS, lookalikeFilter: "true" },
      }),
    ).toBe(false);
  });
});

describe("poisoned-activity cleanup preview", () => {
  const preview: PoisonedActivityCleanupPreview = {
    mode: "hide",
    userId: null,
    scanned: 1200,
    eligible: 2,
    byReason: { token_not_listed: 1, zero_value: 0, lookalike: 1 },
    stillFlagged: 0,
    duplicates: 0,
    accounts: 1,
    batchLimit: 500,
    hasMore: false,
    canApply: true,
    previewToken: "a".repeat(64),
    rules: { token_not_listed: true, zero_value: true, lookalike: true },
    entries: [
      {
        id: "1",
        userId: "687e21b78b578d8b299c5485",
        type: "send",
        amount: "20",
        symbol: "USDC",
        chainId: 1,
        hash: "0xabc",
        counterparty: "0xb1e1e80b3c3c1ab6fbc6e7f1256bfe776fa97a81",
        createdAt: "2026-12-08T10:00:00.000Z",
        reason: "lookalike",
        imitates: "0xb1e1f7807d802989eae36df7d919e119c1d47a81",
      },
    ],
  };

  it("accepts a well-formed preview and refuses a broken row", () => {
    expect(isPoisonedActivityCleanupPreview(preview)).toBe(true);
    expect(
      isPoisonedActivityCleanupPreview({
        ...preview,
        entries: [{ ...preview.entries[0], chainId: "1" }],
      }),
    ).toBe(false);
    expect(
      isPoisonedActivityCleanupPreview({ ...preview, mode: "delete" }),
    ).toBe(false);
  });

  it("reads where a capped scan stopped, and tolerates servers without it", () => {
    const capped = {
      ...preview,
      scanTruncated: true,
      after: null,
      nextCursor: "687e21b78b578d8b299c5485",
    };
    expect(isPoisonedActivityCleanupPreview(capped)).toBe(true);
    expect(isPoisonedActivityCleanupPreview({ ...capped, nextCursor: 7 })).toBe(
      false,
    );
    expect(
      isPoisonedActivityCleanupPreview({ ...capped, scanTruncated: "yes" }),
    ).toBe(false);
  });

  it("summarises reasons most common first, without empty ones", () => {
    expect(reasonSummary(preview.byReason).map((row) => row.reason)).toEqual([
      "token_not_listed",
      "lookalike",
    ]);
  });

  it("shows enough of each end of an address to tell lookalikes apart", () => {
    expect(shortAddress("0xb1e1e80b3c3c1ab6fbc6e7f1256bfe776fa97a81")).toBe(
      "0xb1e1e80b…6fa97a81",
    );
    expect(shortAddress(null)).toBe("—");
  });
});
