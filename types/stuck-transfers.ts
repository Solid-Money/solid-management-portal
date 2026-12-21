/**
 * Admin → Stuck transfers. Mirrors
 * `apps/flash-accounts-service/src/stuck-transfers/interfaces/*` in
 * solid-backend; the admins-service passes these through unchanged.
 */

export type StuckTransferPayoutKind =
  | "bank_deposit"
  | "bank_deposit_record"
  | "stranded_token";

export type StuckTransferPayoutStatus =
  | "preview"
  | "confirmed"
  | "submitted"
  | "succeeded"
  | "failed"
  | "discarded";

export interface PayoutBlocker {
  code: string;
  message: string;
}

export interface AlreadyPaidCandidate {
  chainId: number;
  txHash: string;
  amount: string;
  at?: string;
  to: string;
}

export interface StuckTransfersSettings {
  payoutsEnabled: boolean;
  maxPayoutUsd: number;
  dailyLimitUsd: number;
  previewTtlMinutes: number;
  lookbackDays: number;
  alreadyPaidTolerancePct: number;
}

export type StuckTransfersSettingKey = keyof StuckTransfersSettings;

export interface StuckTransfersSettingField {
  key: StuckTransfersSettingKey;
  value: number | boolean;
  defaultValue: number | boolean;
  label: string;
  description: string;
  min?: number;
  max?: number;
  unit?: string;
}

export interface StuckTransfersSettingsResponse {
  settings: StuckTransfersSettings;
  fields: StuckTransfersSettingField[];
  spentTodayUsd: number;
}

export interface StuckTransfersAccess {
  email: string;
  canOperate: boolean;
}

export interface StuckFundsLocation {
  chainId: number;
  network: string;
  /**
   * `unknown`: the backend could not work out where the money is (`reason`
   * says why); `chainId` and `network` are placeholders then.
   */
  basis: "bridge_settled" | "bridge_pending" | "rain_delivery" | "unknown";
  reason?: string;
  amount?: string;
  amountFormatted?: string;
  bridge?: {
    id: string;
    protocol?: string;
    status?: string;
    txHash?: string;
    amountSent?: string;
    /** Where a settled bridge's amount came from. */
    amountBasis?: "delivered" | "guaranteed_minimum";
  };
  feeUsd?: string;
}

export interface PayoutSummary {
  id: string;
  kind: StuckTransferPayoutKind;
  status: StuckTransferPayoutStatus;
  chainId: number;
  txHash?: string;
  amountFormatted: string;
  confirmedBy?: string;
  updatedAt: string;
}

export interface StuckBankDepositRow {
  transferId: string;
  userId?: string;
  username?: string;
  safeAddress?: string;
  status: string;
  route?: string;
  sourceAmount?: string;
  sourceCurrency?: string;
  sourceRail?: string;
  createdAt: string;
  receivedAt?: string;
  failedAt?: string;
  failureReason?: string;
  location: StuckFundsLocation;
  payout?: PayoutSummary;
}

export interface StuckBankDepositList {
  deposits: StuckBankDepositRow[];
  wallet: { address: string };
  settings: StuckTransfersSettings;
  spentTodayUsd: number;
}

export interface PayoutView {
  id: string;
  kind: StuckTransferPayoutKind;
  status: StuckTransferPayoutStatus;
  targetId: string;
  userId?: string;
  username?: string;
  chainId: number;
  network: string;
  tokenAddress: string;
  tokenSymbol: string;
  decimals: number;
  fromAddress: string;
  toAddress: string;
  amount: string;
  amountFormatted: string;
  amountUsd?: number;
  blockers: PayoutBlocker[];
  warnings: string[];
  details?: Record<string, unknown>;
  previewedBy: string;
  expiresAt: string;
  confirmedBy?: string;
  confirmedAt?: string;
  reason?: string;
  txHash?: string;
  userOpHash?: string;
  error?: string;
  canConfirm: boolean;
  updatedAt: string;
}

export type StrandedTokenStatus = "open" | "recovered" | "dismissed";

export interface StrandedTokenRow {
  id: string;
  address: string;
  chainId: number;
  network: string;
  tokenAddress: string;
  tokenSymbol?: string;
  userId: string;
  username?: string;
  status: StrandedTokenStatus;
  source: "unsupported_transfer" | "admin_scan";
  suspectedSpam: boolean;
  lastAmount?: string;
  lastTxHash?: string;
  lastFromAddress?: string;
  transferCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  recoveredTxHash?: string;
  recoveredAmount?: string;
  recoveredBy?: string;
  recoveredAt?: string;
  dismissedBy?: string;
  dismissedReason?: string;
}

export interface StrandedTokenList {
  tokens: StrandedTokenRow[];
  settings: StuckTransfersSettings;
}

export interface StrandedScanBalance {
  chainId: number;
  network: string;
  tokenAddress: string;
  tokenSymbol?: string;
  amountFormatted: string;
  suspectedSpam: boolean;
  strandedId?: string;
}

export interface StrandedScanResult {
  userId: string;
  username?: string;
  addresses: Array<{
    address: string;
    destinationType?: string;
    balances: StrandedScanBalance[];
    unreadable: Array<{ chainId: number; network: string; error: string }>;
  }>;
}
