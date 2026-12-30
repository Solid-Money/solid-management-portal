import { formatBandUsd, formatCashbackRate } from "@/lib/cashback-percentage";
import { utcInputToIso } from "@/lib/referral-v4";
import type {
  PostponementKind,
  PostponementRoute,
  TermsPostponementInput,
} from "@/types";

/** The tiers a rule can cover, by number (1 Core, 2 Prime, 3 Ultra). */
export const POSTPONEMENT_TIERS = [1, 2, 3] as const;

/**
 * The postponed terms overview's query key: shared with the cashback bands
 * section, whose saves change today's terms it compares against.
 */
export const TERMS_POSTPONEMENT_OVERVIEW_KEY = ["terms-postponements"] as const;

/** How a member may have held their tier before the date. */
export const POSTPONEMENT_ROUTE_LABELS: Record<PostponementRoute, string> = {
  subscription: "Subscription",
  lock: "FUSE lock",
  balance: "Hold in Earn",
};

/** The add-rule form as typed: dates are `datetime-local` values in UTC. */
export interface PostponementForm {
  kind: PostponementKind;
  identifiers: string;
  referrer: string;
  includeReferrer: boolean;
  tiers: Array<1 | 2 | 3>;
  hadTierEnabled: boolean;
  hadTierBefore: string;
  hadTierRoutes: PostponementRoute[];
  until: string;
  note: string;
}

/**
 * What is wrong with the form before it is sent, by field. The server checks
 * again and is the authority.
 */
export function postponementInputErrors(
  form: PostponementForm,
  now: number = Date.now(),
): Partial<Record<keyof PostponementForm, string>> {
  const errors: Partial<Record<keyof PostponementForm, string>> = {};
  if (form.kind === "users" && !form.identifiers.trim()) {
    errors.identifiers = "List at least one username, email or user id.";
  }
  if (form.kind === "referrals" && !form.referrer.trim()) {
    errors.referrer = "Name the referrer.";
  }
  if (form.tiers.length === 0) errors.tiers = "Pick at least one tier.";
  const until = utcInputToIso(form.until);
  if (!until) errors.until = "Pick a date.";
  else if (new Date(until).getTime() <= now) {
    errors.until = "Pick a date in the future.";
  }
  if (form.hadTierEnabled) {
    const before = utcInputToIso(form.hadTierBefore);
    if (!before) errors.hadTierBefore = "Pick a date.";
    else if (until && new Date(before).getTime() >= new Date(until).getTime()) {
      errors.hadTierBefore = "Must be earlier than “Until”.";
    }
    if (form.hadTierRoutes.length === 0) {
      errors.hadTierRoutes = "Pick at least one.";
    }
  }
  if (form.note.length > 500) errors.note = "Keep it under 500 characters.";
  return errors;
}

/** The rule as the server takes it: only the fields its kind uses. */
export function postponementRequest(
  form: PostponementForm,
): TermsPostponementInput {
  return {
    kind: form.kind,
    ...(form.kind === "users"
      ? { identifiers: form.identifiers }
      : {
          referrer: form.referrer.trim(),
          includeReferrer: form.includeReferrer,
        }),
    tiers: [...form.tiers].sort(),
    hadTierBefore: form.hadTierEnabled
      ? utcInputToIso(form.hadTierBefore)
      : null,
    ...(form.hadTierEnabled && { hadTierRoutes: form.hadTierRoutes }),
    until: utcInputToIso(form.until) ?? "",
    ...(form.note.trim() && { note: form.note.trim() }),
  };
}

const FIELD_LABELS: Record<string, string> = {
  tier1Rate: "Core rate",
  tier2Rate: "Prime rate",
  tier3Rate: "Ultra rate",
  baseRate: "Rate after the band",
  tier1LimitUsd: "Core band",
  tier2LimitUsd: "Prime band",
  tier3LimitUsd: "Ultra band",
  "cardPaymentFee.enabled": "Card payment fee",
  "cardPaymentFee.tier1": "Core card payment fee",
  "cardPaymentFee.tier2": "Prime card payment fee",
  "cardPaymentFee.tier3": "Ultra card payment fee",
};

/** Whether two rule requests are the same rule, field for field. */
export function sameRequest(
  a: TermsPostponementInput,
  b: TermsPostponementInput,
): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** A terms field as people read it. */
export function describeTermsField(field: string): string {
  return FIELD_LABELS[field] ?? field;
}

/** A terms value as people read it: rates in %, bands in $, the switch on/off. */
export function formatTermsValue(
  field: string,
  value: number | boolean,
): string {
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (field.endsWith("LimitUsd")) return formatBandUsd(value);
  return formatCashbackRate(value);
}
