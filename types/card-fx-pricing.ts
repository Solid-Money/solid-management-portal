/** Mirrors the admin FX pricing editor in solid-backend (card-fx-pricing-admin.interface). */
export type CardFxPricingMode = "off" | "shadow" | "on";

export type CardFxTierKey = "tier1" | "tier2" | "tier3";

export const CARD_FX_TIER_KEYS: CardFxTierKey[] = ["tier1", "tier2", "tier3"];

/** `card_fees.fx_pricing.*`. Rates and guards are fractions (1.5% = 0.015). */
export interface CardFxPricingSettings {
  mode: CardFxPricingMode;
  rates: Record<CardFxTierKey, number>;
  guardThreshold: number;
  chargeGuardThreshold: number;
  /**
   * YYYY-MM-DD. A cutoff stored at any instant other than a UTC midnight comes
   * back as that full ISO instant; a proposal is always a day.
   */
  trackFrom: string;
}

export type CardFxPricingField =
  | "mode"
  | "tier1_rate"
  | "tier2_rate"
  | "tier3_rate"
  | "guard_threshold"
  | "charge_guard_threshold"
  | "track_from";

export interface CardFxPricingView {
  settings: CardFxPricingSettings;
  fields: {
    field: CardFxPricingField;
    key: string;
    label: string;
    stored: string | null;
    updatedAt: string | null;
    /** The stored string is unreadable, so the engine uses a fallback. */
    fallback: boolean;
  }[];
  bounds: {
    maxFeeRateExclusive: number;
    warnFeeRate: number;
    maxGuardThreshold: number;
    maxChargeGuardThreshold: number;
    minTrackFrom: string;
  };
  tierLabels: Record<CardFxTierKey, string>;
  propagationMinutes: number;
  /** CARD_FX_PRICING_ADMIN_EMAILS, or DEPOSIT_FEE_ADMIN_EMAILS while that is unset. */
  canEdit: boolean;
}

export interface CardFxPricingDiff {
  field: CardFxPricingField;
  key: string;
  label: string;
  /** For a repair, the unreadable stored string. */
  from: string | number;
  to: string | number;
  /** The value does not change, but its unreadable stored string is rewritten. */
  repair?: boolean;
  /** History only: the write was sent, but whether it landed is not known. */
  unconfirmed?: boolean;
}

export interface CardFxPricingPreview {
  current: CardFxPricingSettings;
  proposed: CardFxPricingSettings;
  changes: CardFxPricingDiff[];
  impact: {
    days: number;
    rows: {
      tier: CardFxTierKey;
      purchases: number;
      baseUsd: number;
      currentFeeUsd: number;
      proposedFeeUsd: number;
    }[];
    totalCurrentFeeUsd: number;
    totalProposedFeeUsd: number;
  };
  warnings: string[];
  previewHash: string;
}

export interface CardFxPricingHistoryRow {
  _id: string;
  /** The save's number, as the app config change log names it ("save N"). */
  revision?: number;
  changes: CardFxPricingDiff[];
  adminEmail: string;
  note?: string;
  /**
   * The save stopped part-way: only these changes were written, plus any
   * flagged `unconfirmed`, whose write failed and may still have landed.
   */
  incomplete?: boolean;
  createdAt: string;
}
