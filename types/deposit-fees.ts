/** Mirrors DepositFeeRoute in solid-backend (libs/common deposit-fee.constants). */
export type DepositFeeRoute =
  | "rain_card"
  | "wirex_card"
  | "savings_deposit_address"
  | "savings_safe_move";

export interface DepositFeeCell {
  chainId: number;
  locked: boolean;
  lockedReason?: "home_chain" | "same_chain";
  /** Parts per million: 0.03% = 300. */
  ratePpm: number;
  source: "custom" | "default" | "locked";
  updatedByEmail?: string;
  updatedAt?: string;
}

export interface DepositFeeMatrix {
  version: number;
  defaultRatePpm: number;
  maxRatePpm: number;
  warnRatePpm: number;
  chains: number[];
  routes: {
    route: DepositFeeRoute;
    label: string;
    description: string;
    cells: DepositFeeCell[];
  }[];
  switches: { program: boolean; cardLine: boolean; savingsLine: boolean };
  effectiveAt: string | null;
  /** Flat fee per tier and whether each tier pays the route rate. */
  tierPricing: DepositFeeTierPricingView;
  /** Whether the signed-in admin may save rates (DEPOSIT_FEE_ADMIN_EMAILS). */
  canEdit: boolean;
  /** Only on a save's answer: it was saved, but its history entry was not. */
  historyWarning?: string;
}

/** Mirrors DepositFeeTierKey in solid-backend: Core, Prime, Ultra. */
export type DepositFeeTierKey = "tier1" | "tier2" | "tier3";

export const DEPOSIT_FEE_TIER_KEYS: DepositFeeTierKey[] = [
  "tier1",
  "tier2",
  "tier3",
];

export interface DepositFeeTierPricing {
  /** US cents per deposit ($1 = 100); 0 for none. */
  flatFeeCents: number;
  /** Whether the tier also pays the route and chain rate. */
  chargesRouteRate: boolean;
}

export interface DepositFeeTierPricingSettings {
  tiers: Record<DepositFeeTierKey, DepositFeeTierPricing>;
  /** The most the flat fee may take from one deposit, in ppm (10% = 100,000). */
  maxFlatSharePpm: number;
}

export interface DepositFeeTierPricingView
  extends DepositFeeTierPricingSettings {
  /** `default` until an admin first saves it. */
  source: "custom" | "default";
  updatedByEmail?: string;
  updatedAt?: string;
  maxFlatFeeCents: number;
  warnFlatFeeCents: number;
  /** The range the cap (`maxFlatSharePpm`) may be saved in, in ppm. */
  flatSharePpmBounds: { min: number; max: number };
  tierLabels: Record<DepositFeeTierKey, string>;
}

export type DepositFeeChangeField =
  | "rate"
  | "flat_fee"
  | "charges_route_rate"
  | "max_flat_share";

export interface DepositFeeTierPricingDiff {
  field: Exclude<DepositFeeChangeField, "rate">;
  tier?: DepositFeeTierKey;
  label: string;
  from: number | boolean;
  to: number | boolean;
}

export interface DepositFeeTierPricingPreview {
  version: number;
  current: DepositFeeTierPricingSettings;
  proposed: DepositFeeTierPricingSettings;
  changes: DepositFeeTierPricingDiff[];
  /** The route rate the examples use (the default). */
  exampleRatePpm: number;
  examples: {
    tier: DepositFeeTierKey;
    depositUsd: number;
    currentFeeUsd: number;
    proposedFeeUsd: number;
  }[];
  impact: {
    days: number;
    truncated: boolean;
    rows: {
      tier: DepositFeeTierKey;
      deposits: number;
      volumeUsd: number;
      currentFeeUsd: number;
      proposedFeeUsd: number;
    }[];
    totalCurrentFeeUsd: number;
    totalProposedFeeUsd: number;
  };
  warnings: string[];
  previewHash: string;
}

export interface DepositFeeChange {
  route: DepositFeeRoute;
  chainId: number;
  /** null resets the cell to the default. */
  ratePpm: number | null;
}

export interface DepositFeeHistoryRow {
  _id: string;
  /** Absent on rows saved before tier pricing existed: those are rates. */
  field?: DepositFeeChangeField;
  /** Rate rows only. */
  route?: DepositFeeRoute;
  chainId?: number;
  previousRatePpm?: number | null;
  newRatePpm?: number | null;
  /** Tier pricing rows. */
  tier?: DepositFeeTierKey;
  previousValue?: number | boolean;
  newValue?: number | boolean;
  adminEmail: string;
  note?: string;
  createdAt: string;
}

export const CHAIN_NAMES: Record<number, string> = {
  1: "Ethereum",
  137: "Polygon",
  8453: "Base",
  42161: "Arbitrum",
  56: "BNB Chain",
  122: "Fuse",
};
