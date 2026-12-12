import { describe, expect, it } from "vitest";

import {
  describeMerchantAliasIssue,
  findMerchantAliasIssues,
  normalizeMerchantAlias,
} from "@/lib/subscription-merchant-aliases";
import type { SubscriptionDiscountCategory } from "@/types";

const categories: SubscriptionDiscountCategory[] = [
  {
    key: "streaming",
    label: "Streaming",
    merchants: ["Netflix", "HBO Max", "Max", "Amazon Prime"],
  },
  {
    key: "music",
    label: "Music",
    merchants: ["Spotify", "YouTube Premium", "amazon-prime"],
  },
  {
    key: "gaming",
    label: "Gaming",
    merchants: ["Netflix Games", "Xbox"],
    enabled: false,
  },
];

describe("normalizeMerchantAlias", () => {
  it("strips case and punctuation like the matcher", () => {
    expect(normalizeMerchantAlias("NETFLIX.COM 866")).toBe("netflixcom866");
    expect(normalizeMerchantAlias("Disney+")).toBe("disney");
  });
});

describe("findMerchantAliasIssues", () => {
  it("flags an alias shorter than the matcher's minimum", () => {
    expect(findMerchantAliasIssues(categories, 0, 4)).toEqual([
      { kind: "too-short", alias: "Max" },
    ]);
  });

  it("reports nothing on length without the backend's minimum", () => {
    expect(findMerchantAliasIssues(categories, 0)).toEqual([]);
  });

  it("flags the same alias in a later category as never matching", () => {
    expect(findMerchantAliasIssues(categories, 1, 4)).toEqual([
      {
        kind: "duplicate",
        alias: "amazon-prime",
        byCategoryLabel: "Streaming",
        byAlias: "Amazon Prime",
      },
    ]);
  });

  it("flags an alias an earlier, shorter one always beats", () => {
    const shadowing: SubscriptionDiscountCategory[] = [
      { key: "music", label: "Music", merchants: ["YouTube"] },
      { key: "streaming", label: "Streaming", merchants: ["YouTube Premium"] },
    ];

    expect(findMerchantAliasIssues(shadowing, 1, 4)).toEqual([
      {
        kind: "shadowed",
        alias: "YouTube Premium",
        byCategoryLabel: "Music",
        byAlias: "YouTube",
      },
    ]);
  });

  it("ignores a paused category on both sides", () => {
    // Gaming is paused: its "Netflix Games" is not shadowed by Streaming.
    expect(findMerchantAliasIssues(categories, 2, 4)).toEqual([]);

    const pausedFirst: SubscriptionDiscountCategory[] = [
      { key: "music", label: "Music", merchants: ["YouTube"], enabled: false },
      { key: "streaming", label: "Streaming", merchants: ["YouTube Premium"] },
    ];
    expect(findMerchantAliasIssues(pausedFirst, 1, 4)).toEqual([]);
  });

  it("does not let a too-short alias shadow anything", () => {
    const short: SubscriptionDiscountCategory[] = [
      { key: "streaming", label: "Streaming", merchants: ["Max"] },
      { key: "health", label: "Health", merchants: ["Dr. Max"] },
    ];

    expect(findMerchantAliasIssues(short, 1, 4)).toEqual([]);
  });
});

describe("describeMerchantAliasIssue", () => {
  it("names the minimum and the winning category", () => {
    expect(
      describeMerchantAliasIssue({ kind: "too-short", alias: "Max" }, 4),
    ).toContain("at least 4");
    expect(
      describeMerchantAliasIssue({
        kind: "duplicate",
        alias: "amazon-prime",
        byCategoryLabel: "Streaming",
        byAlias: "Amazon Prime",
      }),
    ).toContain("Streaming");
  });
});
