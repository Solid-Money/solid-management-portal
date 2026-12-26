/**
 * Config → Address poisoning and Scripts → Poisoned activity. Mirrors
 * `libs/common/src/address-poisoning/*` in solid-backend.
 */

export interface AddressPoisoningSettings {
  filterUnlistedSends: boolean;
  filterZeroValueTransfers: boolean;
  requireSafeExecution: boolean;
  lookalikeFilter: boolean;
  lookalikePrefixLength: number;
  lookalikeSuffixLength: number;
  knownRecipientsLimit: number;
  scheduledCleanupEnabled: boolean;
  cleanupBatchLimit: number;
  appRecentFromAppSendsOnly: boolean;
  appLookalikeWarning: boolean;
  appLookalikeRequiresConfirmation: boolean;
  appNewRecipientWarning: boolean;
  appAddressStartChars: number;
  appAddressEndChars: number;
}

export type AddressPoisoningField = keyof AddressPoisoningSettings;

export type AddressPoisoningLimits = Partial<
  Record<AddressPoisoningField, { min: number; max: number }>
>;

export interface AddressPoisoningConfig {
  settings: AddressPoisoningSettings;
  defaults: AddressPoisoningSettings;
  limits: AddressPoisoningLimits;
  lastUpdate: { at: string; by: string | null } | null;
}

export type UpdateAddressPoisoningConfig = Partial<AddressPoisoningSettings>;

export type PoisonedActivityReason =
  | "token_not_listed"
  | "zero_value"
  | "lookalike";

export type PoisonedActivityCleanupMode = "hide" | "restore";

export interface PoisonedActivityCleanupEntry {
  id: string;
  userId: string;
  type: string;
  amount: string;
  symbol: string;
  chainId: number | null;
  hash: string | null;
  counterparty: string | null;
  createdAt: string | null;
  reason: PoisonedActivityReason;
  imitates: string | null;
}

export interface PoisonedActivityCleanupPreview {
  mode: PoisonedActivityCleanupMode;
  userId: string | null;
  scanned: number;
  eligible: number;
  byReason: Record<PoisonedActivityReason, number>;
  stillFlagged: number;
  duplicates: number;
  accounts: number;
  batchLimit: number;
  hasMore: boolean;
  /**
   * The scan stopped at the most rows it reads at once, so older rows were not
   * checked yet. Absent from servers older than the field: read as false.
   */
  scanTruncated?: boolean;
  /** The cursor this preview was read from (null: from the newest rows). Sent back on apply. */
  after?: string | null;
  /** When the scan stopped early: the cursor to preview the older rows from. */
  nextCursor?: string | null;
  canApply: boolean;
  previewToken: string;
  rules: Record<PoisonedActivityReason, boolean>;
  entries: PoisonedActivityCleanupEntry[];
}

export interface PoisonedActivityCleanupResult {
  mode: PoisonedActivityCleanupMode;
  changed: number;
  accounts: number;
  /** What is left, or null when the change committed but the follow-up read failed. */
  preview: PoisonedActivityCleanupPreview | null;
}
