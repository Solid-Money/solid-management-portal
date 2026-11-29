/** Mirrors `@app/common/interfaces/deposit-activity-repair.interface` in solid-backend. */
export type DepositActivityRepairKind =
  | "savings_amount"
  | "swap_output"
  | "direct_deposit_delivery";

export interface DepositActivityRepairEntry {
  id: string;
  userId: string;
  clientTxId: string;
  kind: DepositActivityRepairKind;
  titleBefore: string;
  titleAfter: string;
  amountBefore: string;
  amountAfter: string;
  symbol: string;
  linkedClientTxId?: string;
  createdAt: string | null;
}

export interface DepositActivityRepairPreview {
  userId: string | null;
  counts: Record<DepositActivityRepairKind, number>;
  skipped: {
    clientTxId: string;
    kind: DepositActivityRepairKind;
    reason: string;
  }[];
  accounts: number;
  batchLimit: number;
  hasMore: boolean;
  canApply: boolean;
  previewToken: string;
  entries: DepositActivityRepairEntry[];
}

export interface DepositActivityRepairResult {
  repaired: number;
  accounts: number;
  preview: DepositActivityRepairPreview | null;
}
