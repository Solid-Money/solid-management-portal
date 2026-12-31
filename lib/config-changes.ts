import { fractionToPercent } from "@/lib/points-program";
import { settingChanges, type SettingChange } from "@/lib/setting-changes";
import type { FullRewardsConfig } from "@/types";

/** Names the config pages use that a field's own name does not give. */
const LABELS: Record<string, string> = {
  tier1: "Tier 1 (Core)",
  tier2: "Tier 2 (Prime)",
  tier3: "Tier 3 (Ultra)",
  bridgeFeeCoverPct: "Bridge fee cover (%)",
  offRamp: "Bank withdrawal",
  transfi: "Buy crypto (TransFi)",
};

/** Fields stored as a fraction and typed as a percentage. */
const FRACTIONS = new Set([
  "apy",
  "boostPercentage",
  "carryOverShare",
  "percentage",
  "recurringPercentage",
  "spendShareRate",
]);

/** A tier's own number is a rate here: a product's fee, a category's cashback. */
const RATE_BY_TIER: ReadonlySet<keyof FullRewardsConfig> = new Set([
  "productFees",
  "subscriptionDiscount",
] as const);

/**
 * The draft as the save sends it: a number box left empty goes out as 0, so
 * that is what the review has to show.
 */
function asSent(saved: unknown, next: unknown): unknown {
  if (typeof saved === "number" && next === "") return 0;
  if (
    typeof saved !== "object" ||
    saved === null ||
    typeof next !== "object" ||
    next === null ||
    Array.isArray(next)
  ) {
    return next;
  }
  const before = saved as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(next).map(([field, value]) => [
      field,
      asSent(before[field], value),
    ]),
  );
}

/**
 * What saving a section of the rewards and fees config changes, for the review
 * before it is saved. `field` narrows it to the one field being published.
 */
export function configSectionChanges(
  section: keyof FullRewardsConfig,
  saved: unknown,
  next: unknown,
  field?: string,
): SettingChange[] {
  const only = (value: unknown): object => {
    const all = (value ?? {}) as Record<string, unknown>;
    return field ? { [field]: all[field] } : all;
  };
  return settingChanges(only(saved), only(asSent(saved, next)), {
    labels: LABELS,
    format: (path, value) => {
      const leaf = path[path.length - 1];
      const isRate =
        FRACTIONS.has(leaf) ||
        (RATE_BY_TIER.has(section) && /^tier\d$/.test(leaf));
      return isRate && typeof value === "number"
        ? `${fractionToPercent(value)}%`
        : undefined;
    },
  });
}
