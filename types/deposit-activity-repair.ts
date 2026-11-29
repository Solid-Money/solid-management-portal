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
  /**
   * The preview stopped reading candidates before the end, so rows past that point were not
   * judged yet. Absent from servers older than the field: read as false.
   */
  scanTruncated?: boolean;
  /** The cursor this preview was read from (null: from the oldest rows). Sent back on apply. */
  after?: string | null;
  /** When the scan stopped early: the cursor to preview the rows past those read. */
  nextCursor?: string | null;
  canApply: boolean;
  previewToken: string;
  entries: DepositActivityRepairEntry[];
}

export interface DepositActivityRepairFailure {
  clientTxId: string;
  userId: string;
}

export interface DepositActivityRepairResult {
  repaired: number;
  accounts: number;
  /** Rows the database did not take the write for; preview again to retry them. */
  failed: DepositActivityRepairFailure[];
  /** Accounts repaired without their audit entry (the record of the rows before). */
  auditFailedUserIds: string[];
  preview: DepositActivityRepairPreview | null;
}
