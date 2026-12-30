import { describe, expect, it } from "vitest";

import {
  cardSplitNoticeEdit,
  describeCardSplitNotice,
  describeSplit,
  formatUsd,
} from "@/lib/card-split-notice";
import type { CardSplitNoticeResolved, CardSplitNoticeSetting } from "@/types";

const resolved: CardSplitNoticeResolved = { enabled: true, minUsd: 1 };

const setting = (
  name: string,
  overrides: Partial<CardSplitNoticeSetting> = {},
): CardSplitNoticeSetting => ({
  name,
  configKey: name.toLowerCase(),
  label: name,
  description: "",
  kind: "number",
  stored: null,
  environment: null,
  publishedDefault: null,
  effective: "",
  source: "default",
  ...overrides,
});

const settings: CardSplitNoticeSetting[] = [
  setting("CARD_SPLIT_NOTICE_ENABLED", { kind: "boolean" }),
  setting("CARD_SPLIT_NOTICE_MIN_USD", { min: 0, max: 1000 }),
];

describe("cardSplitNoticeEdit", () => {
  it("sends a changed value and leaves out an untouched one", () => {
    expect(cardSplitNoticeEdit({ minUsd: "10" }, settings, resolved)).toEqual({
      changes: { minUsd: 10 },
      errors: {},
    });
  });

  it("stores the value in force when it only comes from the default", () => {
    // Typing the default stores it, so it stays put if the default changes.
    expect(
      cardSplitNoticeEdit({ minUsd: "1" }, settings, resolved).changes,
    ).toEqual({
      minUsd: 1,
    });
  });

  it("sends nothing for the value already stored", () => {
    const stored = [
      settings[0],
      setting("CARD_SPLIT_NOTICE_MIN_USD", {
        min: 0,
        max: 1000,
        stored: "1",
        source: "database",
      }),
    ];
    expect(
      cardSplitNoticeEdit({ minUsd: "1" }, stored, resolved).changes,
    ).toEqual({});
  });

  it("refuses what the server would refuse", () => {
    expect(
      cardSplitNoticeEdit({ minUsd: "2.5" }, settings, resolved).errors,
    ).toEqual({
      minUsd: "Enter a whole number of dollars",
    });
    expect(
      cardSplitNoticeEdit({ minUsd: "1001" }, settings, resolved).errors,
    ).toEqual({
      minUsd: "Between 0 and 1000",
    });
  });

  it("clears only a stored value", () => {
    expect(
      cardSplitNoticeEdit({ enabled: null }, settings, resolved).changes,
    ).toEqual({});
    const stored = [
      setting("CARD_SPLIT_NOTICE_ENABLED", {
        kind: "boolean",
        stored: "false",
        source: "database",
      }),
      settings[1],
    ];
    expect(
      cardSplitNoticeEdit({ enabled: null }, stored, resolved).changes,
    ).toEqual({
      enabled: null,
    });
  });

  it("turns the notice off", () => {
    expect(
      cardSplitNoticeEdit({ enabled: false }, settings, resolved).changes,
    ).toEqual({
      enabled: false,
    });
  });
});

describe("wording", () => {
  it("says what is in force", () => {
    expect(describeCardSplitNotice(resolved)).toContain("$1 or more");
    expect(describeCardSplitNotice({ enabled: true, minUsd: 0 })).toContain(
      "any amount",
    );
    expect(describeCardSplitNotice({ enabled: false, minUsd: 1 })).toMatch(
      /^Off/,
    );
  });

  it("describes a split as the card screen does", () => {
    expect(
      describeSplit({
        strandedUsd: 9.17,
        largestNetwork: "Fuse",
        otherNetworks: [{ network: "Base", usd: 9.17 }],
      }),
    ).toBe(
      "Shown: $9.17 on Base, not included in Available to spend (paid from Fuse)",
    );
    expect(describeSplit(null)).toBe("Not shown");
    expect(formatUsd(1234.5)).toBe("$1,234.50");
  });
});
