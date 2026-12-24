import { describe, expect, it } from "vitest";
import {
  accountStatusNote,
  accountStatusVariant,
  railLabel,
  refreshSummary,
  sortAccounts,
  watchReasonLabel,
  watchStateLabel,
  watchStateNote,
} from "@/lib/wirex-bank-accounts";
import type { WirexBankAccountAdminView } from "@/types";

const account = (
  overrides: Partial<WirexBankAccountAdminView>,
): WirexBankAccountAdminView => ({
  accountType: "Sepa",
  currency: "EUR",
  status: "Active",
  canReceive: true,
  wirexAccountId: "acc-1",
  ...overrides,
});

describe("railLabel", () => {
  it("names the rail and its currency", () => {
    expect(railLabel("Sepa", "eur")).toBe("SEPA (EUR)");
    expect(railLabel("Ach", "USD")).toBe("ACH (USD)");
    expect(railLabel("FasterPayment")).toBe("Faster Payments");
  });

  it("shows a rail it does not know as Wirex sent it", () => {
    expect(railLabel("Pix", "BRL")).toBe("Pix (BRL)");
  });
});

describe("accountStatusVariant", () => {
  it.each([
    ["Active", "success"],
    ["Pending", "warning"],
    ["Failed", "danger"],
    ["Blocked", "danger"],
    ["Closed", "muted"],
    ["Suspended", "info"],
  ])("%s reads as %s", (status, variant) => {
    expect(accountStatusVariant(status)).toBe(variant);
  });
});

describe("accountStatusNote", () => {
  it("says nothing about an active account that can receive", () => {
    expect(accountStatusNote(account({}))).toBeUndefined();
  });

  it("explains an active account still missing its details", () => {
    expect(accountStatusNote(account({ canReceive: false }))).toMatch(
      /bank details/,
    );
  });

  it("tells support not to have a failed account retried", () => {
    const note = accountStatusNote(account({ status: "Failed", canReceive: false }));
    expect(note).toMatch(/Do not ask the user to try again/);
    expect(note).toMatch(/contact Wirex/);
  });

  it("says a blocked account does not credit money", () => {
    expect(
      accountStatusNote(account({ status: "Blocked", canReceive: false })),
    ).toMatch(/not credited/);
  });

  it("says a closed account can be replaced from the app", () => {
    expect(
      accountStatusNote(account({ status: "Closed", canReceive: false })),
    ).toMatch(/open a new one/);
  });
});

describe("watch labels", () => {
  it("marks only polling and awaiting_provider as open", () => {
    expect(watchStateLabel("polling").open).toBe(true);
    expect(watchStateLabel("awaiting_provider").open).toBe(true);
    for (const state of [
      "done",
      "failed",
      "ended",
      "needs_user",
      "unavailable",
      "not_routed",
      "expired",
    ]) {
      expect(watchStateLabel(state).open).toBe(false);
    }
  });

  it("shows a state it does not know as sent", () => {
    expect(watchStateLabel("paused")).toEqual({
      label: "paused",
      variant: "muted",
      open: false,
    });
  });

  it("names why the rail was watched", () => {
    expect(watchReasonLabel("kyc_approved")).toBe("After KYC approval");
    expect(watchReasonLabel("activation")).toBe("After the user asked for it");
    expect(watchReasonLabel("other")).toBe("other");
  });

  it("says who acts next when a watch waits on the user", () => {
    expect(
      watchStateNote({ state: "needs_user", reason: "kyc_approved" }),
    ).toMatch(/bank screen/);
    expect(
      watchStateNote({ state: "needs_user", reason: "activation" }),
    ).toMatch(/wallet link/);
  });

  it("says nothing extra for a watch that finished well", () => {
    expect(watchStateNote({ state: "done", reason: "activation" })).toBeUndefined();
  });
});

describe("sortAccounts", () => {
  it("puts accounts that need action first", () => {
    const sorted = sortAccounts([
      account({ status: "Closed", wirexAccountId: "a" }),
      account({ status: "Active", wirexAccountId: "b" }),
      account({ status: "Failed", accountType: "Ach", wirexAccountId: "c" }),
      account({ status: "Pending", wirexAccountId: "d" }),
      account({ status: "Mystery", wirexAccountId: "e" }),
    ]);
    expect(sorted.map((a) => a.wirexAccountId)).toEqual(["c", "d", "b", "a", "e"]);
  });

  it("does not reorder the list it was given", () => {
    const list = [
      account({ status: "Active", wirexAccountId: "a" }),
      account({ status: "Failed", wirexAccountId: "b" }),
    ];
    sortAccounts(list);
    expect(list[0].wirexAccountId).toBe("a");
  });
});

describe("refreshSummary", () => {
  it("reports a failed read with its reason", () => {
    expect(refreshSummary({ ok: false, error: "timeout" })).toEqual({
      tone: "warning",
      message: "Could not read Wirex: timeout",
    });
  });

  it("says when Wirex does not serve the user", () => {
    expect(refreshSummary({ ok: true, routed: false, listed: 0 }).tone).toBe(
      "warning",
    );
  });

  it("counts the accounts read", () => {
    expect(refreshSummary({ ok: true, routed: true, listed: 1 }).message).toBe(
      "Read from Wirex: 1 account.",
    );
    expect(refreshSummary({ ok: true, routed: true, listed: 2 }).message).toBe(
      "Read from Wirex: 2 accounts.",
    );
    expect(refreshSummary({ ok: true, routed: true, listed: 0 }).message).toMatch(
      /no bank account/,
    );
  });

  it("still counts accounts of a user Wirex no longer serves", () => {
    expect(refreshSummary({ ok: true, routed: false, listed: 1 }).tone).toBe(
      "success",
    );
  });
});
