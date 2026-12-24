import type { SpendBlockKind } from "@/types/card-spend-blocks";

type BadgeVariant = "danger" | "warning" | "info" | "muted";

/** How each kind of block reads in the portal, and what support does about it. */
export const SPEND_BLOCK_KINDS: Record<
  SpendBlockKind,
  { label: string; variant: BadgeVariant; action: string }
> = {
  closure_leftover: {
    label: "Leftover from closure",
    variant: "danger",
    action:
      "The account is open but still carries the block its closure placed. Review and lift it.",
  },
  arrears: {
    label: "Arrears",
    variant: "warning",
    action:
      "A sweep failed. Collect the payment from the user's card panel, then unblock.",
  },
  other: {
    label: "Other",
    variant: "info",
    action: "Placed for another reason. Check the reason before lifting it.",
  },
  account_closure: {
    label: "Closed account",
    variant: "muted",
    action: "Expected: the account is closed. Recover account lifts it.",
  },
};

/** The order kinds are listed and filtered in: what needs support first. */
export const SPEND_BLOCK_KIND_ORDER: SpendBlockKind[] = [
  "closure_leftover",
  "arrears",
  "other",
  "account_closure",
];

/**
 * The decline windows the portal offers, in days. The backend accepts any
 * whole number from 1 to 365 and falls back to 30.
 */
export const DECLINE_WINDOW_OPTIONS = [7, 30, 90, 365] as const;
export const DEFAULT_DECLINE_WINDOW_DAYS = 30;
