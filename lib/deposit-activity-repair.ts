import type {
  DepositActivityRepairEntry,
  DepositActivityRepairKind,
  DepositActivityRepairPreview,
} from "@/types/deposit-activity-repair";

/** What each repair does, as the Scripts page says it. */
export const DEPOSIT_REPAIR_KIND_LABELS: Record<DepositActivityRepairKind, string> =
  {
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
    (entry.linkedClientTxId === undefined || isString(entry.linkedClientTxId)) &&
    (entry.createdAt === null || isString(entry.createdAt))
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
    typeof preview.accounts === "number" &&
    typeof preview.batchLimit === "number" &&
    typeof preview.hasMore === "boolean" &&
    typeof preview.canApply === "boolean" &&
    isString(preview.previewToken) &&
    Array.isArray(preview.entries) &&
    preview.entries.every(isDepositActivityRepairEntry)
  );
}

/** Rows in the batch, all kinds. */
export function repairTotal(counts: Record<DepositActivityRepairKind, number>) {
  return Object.values(counts).reduce((sum, count) => sum + count, 0);
}
