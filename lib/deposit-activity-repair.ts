import type {
  DepositActivityRepairEntry,
  DepositActivityRepairFailure,
  DepositActivityRepairKind,
  DepositActivityRepairPreview,
  DepositActivityRepairResult,
} from "@/types/deposit-activity-repair";

/** What each repair does, as the Scripts page says it. */
export const DEPOSIT_REPAIR_KIND_LABELS: Record<
  DepositActivityRepairKind,
  string
> = {
  savings_amount: "Savings amount confirmed",
  swap_output: "Swap output no longer a savings deposit",
  direct_deposit_delivery: "Second deposit row folded into its deposit",
};

const KINDS = new Set<string>(Object.keys(DEPOSIT_REPAIR_KIND_LABELS));

const isString = (value: unknown): value is string => typeof value === "string";

export function isDepositActivityRepairEntry(
  value: unknown,
): value is DepositActivityRepairEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Record<string, unknown>;
  return (
    isString(entry.id) &&
    isString(entry.userId) &&
    isString(entry.clientTxId) &&
    isString(entry.kind) &&
    KINDS.has(entry.kind) &&
    isString(entry.titleBefore) &&
    isString(entry.titleAfter) &&
    isString(entry.amountBefore) &&
    isString(entry.amountAfter) &&
    isString(entry.symbol) &&
    (entry.linkedClientTxId === undefined ||
      isString(entry.linkedClientTxId)) &&
    (entry.createdAt === null || isString(entry.createdAt))
  );
}

function isSkippedEntry(
  value: unknown,
): value is DepositActivityRepairPreview["skipped"][number] {
  if (!value || typeof value !== "object") return false;
  const skipped = value as Record<string, unknown>;
  return (
    isString(skipped.clientTxId) &&
    isString(skipped.reason) &&
    isString(skipped.kind) &&
    KINDS.has(skipped.kind)
  );
}

function isRepairFailure(
  value: unknown,
): value is DepositActivityRepairFailure {
  if (!value || typeof value !== "object") return false;
  const failure = value as Record<string, unknown>;
  return isString(failure.clientTxId) && isString(failure.userId);
}

/** A continuation cursor as the server writes it (base64url), or none. */
const CURSOR = /^[A-Za-z0-9_-]{1,512}$/;

function isOptionalCursor(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (isString(value) && CURSOR.test(value))
  );
}

/** A preview the page can render, checked field by field rather than trusted. */
export function isDepositActivityRepairPreview(
  value: unknown,
): value is DepositActivityRepairPreview {
  if (!value || typeof value !== "object") return false;
  const preview = value as Record<string, unknown>;
  const counts = preview.counts as Record<string, unknown> | undefined;
  return (
    (preview.userId === null || isString(preview.userId)) &&
    !!counts &&
    typeof counts === "object" &&
    [...KINDS].every((kind) => typeof counts[kind] === "number") &&
    Array.isArray(preview.skipped) &&
    preview.skipped.every(isSkippedEntry) &&
    typeof preview.accounts === "number" &&
    typeof preview.batchLimit === "number" &&
    typeof preview.hasMore === "boolean" &&
    (preview.scanTruncated === undefined ||
      typeof preview.scanTruncated === "boolean") &&
    isOptionalCursor(preview.after) &&
    isOptionalCursor(preview.nextCursor) &&
    typeof preview.canApply === "boolean" &&
    isString(preview.previewToken) &&
    Array.isArray(preview.entries) &&
    preview.entries.every(isDepositActivityRepairEntry)
  );
}

/**
 * An apply's answer the page can render, or null when it is not one: then the repair may or may
 * not have been written, and the page asks for a new preview. A `preview` that does not check out
 * reads as null (preview again). `failed` and `auditFailedUserIds` are absent from servers older
 * than them, and read as none.
 */
export function parseDepositActivityRepairResult(
  value: unknown,
): DepositActivityRepairResult | null {
  if (!value || typeof value !== "object") return null;
  const result = value as Record<string, unknown>;
  const count = (field: unknown) =>
    typeof field === "number" && Number.isInteger(field) && field >= 0;
  if (!count(result.repaired) || !count(result.accounts)) return null;
  if (
    result.failed !== undefined &&
    !(Array.isArray(result.failed) && result.failed.every(isRepairFailure))
  ) {
    return null;
  }
  if (
    result.auditFailedUserIds !== undefined &&
    !(
      Array.isArray(result.auditFailedUserIds) &&
      result.auditFailedUserIds.every(isString)
    )
  ) {
    return null;
  }
  return {
    repaired: result.repaired as number,
    accounts: result.accounts as number,
    failed: (result.failed as DepositActivityRepairFailure[] | undefined) ?? [],
    auditFailedUserIds:
      (result.auditFailedUserIds as string[] | undefined) ?? [],
    preview: isDepositActivityRepairPreview(result.preview)
      ? result.preview
      : null,
  };
}

/** Rows in the batch, all kinds. */
export function repairTotal(counts: Record<DepositActivityRepairKind, number>) {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}
