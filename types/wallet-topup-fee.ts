/** Mirrors the admin top-up fee editor in solid-backend (wallet-topup-fee-admin.interface). */
export type WalletTopupFeeTierKey = "tier1" | "tier2" | "tier3";

export const WALLET_TOPUP_FEE_TIER_KEYS: WalletTopupFeeTierKey[] = [
  "tier1",
  "tier2",
  "tier3",
];

/** `card_fees.wallet_topup.*`. Rates are fractions (0.5% = 0.005). */
export interface WalletTopupFeeSettings {
  enabled: boolean;
  rates: Record<WalletTopupFeeTierKey, number>;
}

export type WalletTopupFeeField =
  | "enabled"
  | "tier1_rate"
  | "tier2_rate"
  | "tier3_rate";

export interface WalletTopupFeeView {
  settings: WalletTopupFeeSettings;
  fields: {
    field: WalletTopupFeeField;
    key: string;
    label: string;
    stored: string | null;
    updatedAt: string | null;
    /** The stored string is unreadable, so the engine uses a fallback. */
    fallback: boolean;
  }[];
  /** The fee program around this line: while it is off, no product fee is charged. */
  program: { enabled: boolean; minChargeUsd: number };
  bounds: { maxRateExclusive: number; warnRate: number };
  tierLabels: Record<WalletTopupFeeTierKey, string>;
  propagationMinutes: number;
  /** DEPOSIT_FEE_ADMIN_EMAILS, the fee admins. */
  canEdit: boolean;
}

export interface WalletTopupFeeDiff {
  field: WalletTopupFeeField;
  key: string;
  label: string;
  /** For a repair, the unreadable stored string. */
  from: string | number | boolean;
  to: string | number | boolean;
  /** The value does not change, but its unreadable stored string is rewritten. */
  repair?: boolean;
}

export interface WalletTopupFeePreview {
  current: WalletTopupFeeSettings;
  proposed: WalletTopupFeeSettings;
  changes: WalletTopupFeeDiff[];
  impact: {
    days: number;
    rows: {
      tier: WalletTopupFeeTierKey;
      topups: number;
      volumeUsd: number;
      currentFeeUsd: number;
      proposedFeeUsd: number;
    }[];
    totalCurrentFeeUsd: number;
    totalProposedFeeUsd: number;
    /** EUR top-ups left out, because no EUR rate could be read. */
    eurLeftOut: number;
  };
  warnings: string[];
  previewHash: string;
}

export interface WalletTopupFeeHistoryRow {
  _id: string;
  revision?: number;
  changes: WalletTopupFeeDiff[];
  adminEmail: string;
  note?: string;
  createdAt: string;
}
