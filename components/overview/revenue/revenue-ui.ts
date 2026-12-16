import { OVERVIEW_ACCENT } from "@/components/overview/overview-ui";

/**
 * The Revenue tab's colours. Memberships keep the Overview's indigo; everyday
 * fees get the calm second hue the Incentives tab uses.
 */
export const REVENUE_COLORS = {
  memberships: OVERVIEW_ACCENT,
  membershipsLight: "#9a9aec",
  everyday: "#1f9aa8",
} as const;

/** Parts of a split bar, strongest first. */
export const MEMBERSHIP_SHADES = [REVENUE_COLORS.memberships, REVENUE_COLORS.membershipsLight, "#c9c9f5"] as const;
export const EVERYDAY_SHADES = [REVENUE_COLORS.everyday, "#7cc8d0", "#9ca3af", "#d1d5db"] as const;
