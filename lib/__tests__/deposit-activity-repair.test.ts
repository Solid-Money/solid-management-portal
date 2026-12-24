import { describe, expect, it } from "vitest";
import {
  isDepositActivityRepairPreview,
  parseDepositActivityRepairResult,
} from "@/lib/deposit-activity-repair";

const preview = (overrides: Record<string, unknown> = {}) => ({
  userId: null,
  counts: { savings_amount: 1, swap_output: 0, direct_deposit_delivery: 0 },
  skipped: [
    {
      clientTxId: "mwzdyj3l-z3y6upcl_savings",
      kind: "savings_amount",
      reason: "transaction 0x9c09 reverted",
    },
  ],
  accounts: 1,
  batchLimit: 500,
  hasMore: false,
  scanTruncated: false,
  canApply: true,
  previewToken: "a".repeat(64),
  entries: [],
  ...overrides,
});

describe("isDepositActivityRepairPreview", () => {
  it("accepts a preview, and one from a server without scanTruncated", () => {
    expect(isDepositActivityRepairPreview(preview())).toBe(true);
    expect(
      isDepositActivityRepairPreview(preview({ scanTruncated: undefined })),
    ).toBe(true);
  });

  it("accepts a cursor the server wrote, and refuses anything else", () => {
    expect(
      isDepositActivityRepairPreview(
        preview({ after: null, nextCursor: "eyJzIjpudWxsfQ" }),
      ),
    ).toBe(true);
    expect(
      isDepositActivityRepairPreview(preview({ nextCursor: "not a cursor" })),
    ).toBe(false);
    expect(isDepositActivityRepairPreview(preview({ after: 42 }))).toBe(false);
  });

  it("refuses a skipped entry it could not render", () => {
    expect(isDepositActivityRepairPreview(preview({ skipped: [null] }))).toBe(
      false,
    );
    expect(
      isDepositActivityRepairPreview(
        preview({
          skipped: [{ clientTxId: "x", kind: "unknown_kind", reason: "r" }],
        }),
      ),
    ).toBe(false);
  });
});

describe("parseDepositActivityRepairResult", () => {
  it("reads a result, with what failed", () => {
    expect(
      parseDepositActivityRepairResult({
        repaired: 2,
        accounts: 1,
        failed: [{ clientTxId: "row_1", userId: "687e21b78b578d8b299c5485" }],
        auditFailedUserIds: ["687e21b78b578d8b299c5485"],
        preview: preview(),
      }),
    ).toEqual({
      repaired: 2,
      accounts: 1,
      failed: [{ clientTxId: "row_1", userId: "687e21b78b578d8b299c5485" }],
      auditFailedUserIds: ["687e21b78b578d8b299c5485"],
      preview: preview(),
    });
  });

  it("reads a server's answer from before failures were reported as none", () => {
    expect(
      parseDepositActivityRepairResult({
        repaired: 1,
        accounts: 1,
        preview: null,
      }),
    ).toEqual({
      repaired: 1,
      accounts: 1,
      failed: [],
      auditFailedUserIds: [],
      preview: null,
    });
  });

  it("refuses an answer whose counts it could not show", () => {
    expect(
      parseDepositActivityRepairResult({ repaired: 1, accounts: {} }),
    ).toBeNull();
    expect(parseDepositActivityRepairResult({ repaired: 1 })).toBeNull();
    expect(
      parseDepositActivityRepairResult({
        repaired: 1,
        accounts: 1,
        failed: [null],
      }),
    ).toBeNull();
  });
});
