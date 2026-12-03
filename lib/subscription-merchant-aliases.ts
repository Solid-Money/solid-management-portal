import type { SubscriptionDiscountCategory } from "@/types";

/**
 * Why a merchant alias in the category editor will never pay anything.
 *
 * - `too-short` — shorter than the matcher's minimum once case and
 *   punctuation are stripped, so the matcher skips it ("Max", "KLM").
 * - `duplicate` — the same alias in an earlier live category, which wins.
 * - `shadowed` — an earlier live category has an alias contained in this one
 *   ("YouTube" before "YouTube Premium"), so every merchant this would match
 *   is matched there first.
 */
export type MerchantAliasIssueKind = "too-short" | "duplicate" | "shadowed";

export interface MerchantAliasIssue {
  kind: MerchantAliasIssueKind;
  alias: string;
  /** For a duplicate or a shadow: the category that wins, and its alias. */
  byCategoryLabel?: string;
  byAlias?: string;
}

/**
 * Case- and punctuation-insensitive form of a merchant name or alias, exactly
 * as the backend matcher (`normalizeMerchantAlias`) reads it.
 */
export function normalizeMerchantAlias(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * The issues on one category's aliases, given every category in the order the
 * matcher walks them. A paused category is skipped by the matcher, so it
 * neither shadows nor is shadowed; its aliases still report `too-short`, so a
 * category is clean before it is switched on.
 *
 * `minLength` comes from the backend (`merchantAliasMinLength`); without it
 * only duplicates and shadows are reported.
 */
export function findMerchantAliasIssues(
  categories: SubscriptionDiscountCategory[],
  index: number,
  minLength?: number,
): MerchantAliasIssue[] {
  const category = categories[index];
  if (!category) return [];

  const live = (entry: SubscriptionDiscountCategory) => entry.enabled !== false;
  const usable = (normalized: string) =>
    normalized.length > 0 &&
    (minLength === undefined || normalized.length >= minLength);
  const issues: MerchantAliasIssue[] = [];

  for (const alias of category.merchants) {
    const normalized = normalizeMerchantAlias(alias);

    if (!usable(normalized)) {
      issues.push({ kind: "too-short", alias });
      continue;
    }
    if (!live(category)) continue;

    const winner = findEarlierMatch(categories, index, normalized, usable);
    if (winner) {
      issues.push({
        kind:
          normalizeMerchantAlias(winner.alias) === normalized
            ? "duplicate"
            : "shadowed",
        alias,
        byCategoryLabel: winner.category.label,
        byAlias: winner.alias,
      });
    }
  }

  return issues;
}

/** One line per issue, for the editor. */
export function describeMerchantAliasIssue(
  issue: MerchantAliasIssue,
  minLength?: number,
): string {
  switch (issue.kind) {
    case "too-short":
      return `"${issue.alias}" never matches: aliases need at least ${
        minLength ?? "a few"
      } letters or digits. Use a longer form from the card descriptor.`;
    case "duplicate":
      return `"${issue.alias}" is also in ${issue.byCategoryLabel}, which is checked first, so it never matches here.`;
    case "shadowed":
      return `"${issue.alias}" never matches here: ${issue.byCategoryLabel}'s "${issue.byAlias}" is checked first and matches every merchant this does.`;
  }
}

function findEarlierMatch(
  categories: SubscriptionDiscountCategory[],
  index: number,
  normalized: string,
  usable: (normalized: string) => boolean,
): { category: SubscriptionDiscountCategory; alias: string } | null {
  for (let i = 0; i < index; i += 1) {
    const earlier = categories[i];
    if (earlier.enabled === false) continue;

    for (const alias of earlier.merchants) {
      const other = normalizeMerchantAlias(alias);
      if (usable(other) && normalized.includes(other)) {
        return { category: earlier, alias };
      }
    }
  }
  return null;
}
