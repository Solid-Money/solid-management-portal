import type {
  CategoryRecheckApplySkipReason,
  CategoryRecheckFilters,
  CategoryRecheckSkipReason,
} from "@/types";

/** What the operator typed into the re-check form. Days are `YYYY-MM-DD`, UTC. */
export interface CategoryRecheckForm {
  fromDay: string;
  toDay: string;
  categoryKeys: string[];
  includePaid: boolean;
  userId: string;
  merchantContains: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** `YYYY-MM-DD` for a UTC instant. */
export function utcDay(at: Date): string {
  return at.toISOString().slice(0, 10);
}

/**
 * The form's starting window: the last 30 days, up to and including today.
 * Cashback is held for 14 days, so this covers every row still held plus the
 * fortnight before it.
 */
export function defaultRecheckForm(now: Date): CategoryRecheckForm {
  return {
    fromDay: utcDay(new Date(now.getTime() - 30 * DAY_MS)),
    toDay: utcDay(now),
    categoryKeys: [],
    includePaid: false,
    userId: "",
    merchantContains: "",
  };
}

/**
 * The form as the API takes it. The end day is included: the window runs to
 * the start of the day after it. Blank optional fields are left out, and no
 * categories ticked means every live one.
 *
 * Returns an error to show instead when the days do not make a window.
 */
export function recheckFiltersFromForm(
  form: CategoryRecheckForm,
): { filters: CategoryRecheckFilters } | { error: string } {
  const from = parseDay(form.fromDay);
  const to = parseDay(form.toDay);

  if (!from) return { error: "Pick a start day" };
  if (!to) return { error: "Pick an end day" };
  if (to.getTime() < from.getTime()) {
    return { error: "The end day must not be before the start day" };
  }

  const userId = form.userId.trim();
  const merchantContains = form.merchantContains.trim();

  return {
    filters: {
      from: from.toISOString(),
      to: new Date(to.getTime() + DAY_MS).toISOString(),
      ...(form.categoryKeys.length > 0 && { categoryKeys: form.categoryKeys }),
      includePaid: form.includePaid,
      ...(userId && { userId }),
      ...(merchantContains && { merchantContains }),
    },
  };
}

function parseDay(day: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const at = new Date(`${day}T00:00:00.000Z`);
  return Number.isNaN(at.getTime()) ? null : at;
}

/** Why a matched purchase is not in the list, in support's words. */
export const RECHECK_SKIP_REASONS: Record<CategoryRecheckSkipReason, string> = {
  rate_pinned: "An admin pinned this purchase's or this user's rate",
  cashback_band: "Priced by a cashback band",
  terms_pending: "Its cashback terms are still being written",
  payout_due:
    "Pays out within the next couple of hours — re-run with “include paid” once it has",
  retrying: "Failed and waiting on the retry run",
  tier_locked: "The tier held that day earns nothing on this category",
  category_used: "Another purchase that month already used this category",
  category_limit: "The tier's categories for that month were used up",
  cap_reached: "That month's subscription cashback cap was used up",
  no_gain: "The category rate pays no more than it already does",
  euro_paid: "Already paid in euros — top up by hand",
  already_corrected: "Already corrected by an earlier re-check",
  no_payout_address: "The user has no wallet to pay a top-up to",
};

/** Why an approved row was not written, in support's words. */
export const RECHECK_APPLY_SKIP_REASONS: Record<
  CategoryRecheckApplySkipReason,
  string
> = {
  changed: "Paid, corrected or changed since the preview",
  category_used: "Another purchase took the category since the preview",
  already_topped_up: "An earlier apply already wrote this top-up",
};

/** A rate as the table shows it: 0.1 → "10%". */
export function formatRate(rate: number | undefined): string {
  if (rate === undefined || !Number.isFinite(rate)) return "—";
  return `${Number((rate * 100).toFixed(2))}%`;
}
