import { describe, expect, it } from "vitest";

import {
  confirmPhrase,
  describeCriteria,
  dormantCardEdit,
  dormantItemsToCsv,
  dormantRunProgress,
  draftInactiveDays,
  fillDays,
  isDormantRunActive,
  isDormantRunWorking,
  isPreviewExpired,
  itemFilters,
  itemResultLabel,
  keptTotal,
  phraseMatches,
} from "@/lib/dormant-card-cancel";
import type {
  DormantCardCancelItem,
  DormantCardCancelRun,
  DormantCardCancelSetting,
  DormantCardCancelSettings,
} from "@/types";

const resolved: DormantCardCancelSettings = {
  inactiveDays: 60,
  minCardAgeDays: 30,
  recentAppOpenDays: 30,
  keepWithBalance: true,
  keepMinBalanceUsd: 1,
  keepWithCredit: true,
  includeFrozen: false,
  maxCardsPerRun: 500,
  previewMaxAgeHours: 24,
  concurrency: 3,
  batchPauseMs: 500,
  notifyUser: true,
  notifyTitle: "Your Solid card was closed",
  notifyBody: "Unused for {days} days.",
  appMessage: "Closed after {days} days without use.",
};

const setting = (
  overrides: Partial<DormantCardCancelSetting>,
): DormantCardCancelSetting => ({
  name: "DORMANT_CARD_CANCEL_INACTIVE_DAYS",
  configKey: "dormant_card_cancel.inactive_days",
  field: "inactiveDays",
  label: "Days without a purchase",
  description: "",
  kind: "number",
  group: "selection",
  min: 7,
  max: 730,
  stored: null,
  environment: null,
  publishedDefault: "60",
  effective: "60",
  source: "default",
  ...overrides,
});

const settings: DormantCardCancelSetting[] = [
  setting({}),
  setting({
    field: "includeFrozen",
    kind: "boolean",
    min: undefined,
    max: undefined,
    effective: "false",
  }),
  setting({
    field: "notifyTitle",
    kind: "text",
    group: "message",
    min: undefined,
    max: undefined,
    maxLength: 80,
  }),
  setting({ field: "concurrency", group: "pace", min: 1, max: 10, source: "database", stored: "5" }),
];

const run = (overrides: Partial<DormantCardCancelRun> = {}): DormantCardCancelRun => ({
  id: "6b3373bfd47c9bb05caec291",
  status: "ready",
  criteria: {
    inactiveDays: 60,
    minCardAgeDays: 30,
    recentAppOpenDays: 30,
    keepWithBalance: true,
    keepMinBalanceUsd: 1,
    keepWithCredit: true,
    includeFrozen: false,
    maxCardsPerRun: 500,
    previewMaxAgeHours: 24,
    notifyUser: true,
    notifyTitle: "t",
    notifyBody: "b",
  },
  cutoffs: {
    asOf: "2026-12-29T08:00:00.000Z",
    inactiveSince: "2026-10-30T08:00:00.000Z",
    issuedBefore: "2026-11-29T08:00:00.000Z",
    appOpenSince: "2026-11-29T08:00:00.000Z",
  },
  createdBy: "ops@example.com",
  createdAt: "2026-12-29T08:00:00.000Z",
  previewFinishedAt: "2026-12-29T08:03:00.000Z",
  previewExpiresAt: "2026-12-30T08:03:00.000Z",
  confirmedBy: null,
  confirmedAt: null,
  stoppedBy: null,
  stoppedAt: null,
  finishedAt: null,
  preview: {
    scanned: 3200,
    tooNew: 400,
    toClose: 120,
    users: 120,
    kept: {
      recent_purchase: 2500,
      recent_app_open: 300,
      balance: 200,
      credit: 30,
      run_limit: 50,
    },
  },
  execution: null,
  ...overrides,
});

const item = (overrides: Partial<DormantCardCancelItem> = {}): DormantCardCancelItem => ({
  id: "i1",
  cardId: "card-1",
  userId: "u1",
  username: "sam",
  email: "sam@example.com",
  accountDeleted: false,
  cardStatus: "active",
  cardCreatedAt: "2026-01-01T00:00:00.000Z",
  lastPurchaseAt: null,
  lastAppOpenAt: null,
  balanceUsd: null,
  creditUsd: null,
  decision: "close",
  keepReason: null,
  outcome: null,
  outcomeError: null,
  recheckReason: null,
  attempts: 0,
  processedAt: null,
  notifiedAt: null,
  ...overrides,
});

describe("dormantCardEdit", () => {
  it("turns a draft into the server's edit, skipping values already in force", () => {
    expect(
      dormantCardEdit(
        { inactiveDays: "90", includeFrozen: true, notifyTitle: "Your Solid card was closed" },
        settings,
        resolved,
      ),
    ).toEqual({ changes: { inactiveDays: 90, includeFrozen: true }, errors: {} });
  });

  it("clears only what the dashboard holds", () => {
    expect(
      dormantCardEdit({ concurrency: null, inactiveDays: null }, settings, resolved)
        .changes,
    ).toEqual({ concurrency: null });
  });

  it.each([
    ["below the range", { inactiveDays: "3" }, "inactiveDays"],
    ["above the range", { concurrency: "11" }, "concurrency"],
    ["a fraction", { inactiveDays: "60.5" }, "inactiveDays"],
    ["blank", { inactiveDays: " " }, "inactiveDays"],
    ["empty copy", { notifyTitle: "  " }, "notifyTitle"],
    ["copy too long", { notifyTitle: "x".repeat(81) }, "notifyTitle"],
    ["copy on two lines", { notifyTitle: "a\nb" }, "notifyTitle"],
  ] as const)("flags %s", (_label, draft, field) => {
    const edit = dormantCardEdit(draft, settings, resolved);
    expect(edit.errors[field]).toBeTruthy();
    expect(edit.changes).toEqual({});
  });
});

describe("draftInactiveDays", () => {
  it("is the day count in force while the draft leaves it alone", () => {
    expect(draftInactiveDays({}, settings, resolved)).toBe(60);
  });

  it("is the drafted count when it is valid", () => {
    expect(draftInactiveDays({ inactiveDays: " 90 " }, settings, resolved)).toBe(90);
  });

  it("stays on the count in force while the draft is out of range or not a number", () => {
    expect(draftInactiveDays({ inactiveDays: "3" }, settings, resolved)).toBe(60);
    expect(draftInactiveDays({ inactiveDays: "abc" }, settings, resolved)).toBe(60);
    expect(draftInactiveDays({ inactiveDays: "" }, settings, resolved)).toBe(60);
  });

  it("falls back as the server would when a stored count is reset", () => {
    const stored = (overrides: Partial<DormantCardCancelSetting>) => [
      setting({ source: "database", stored: "120", effective: "120", ...overrides }),
    ];
    const current = { ...resolved, inactiveDays: 120 };
    expect(
      draftInactiveDays({ inactiveDays: null }, stored({ environment: "45" }), current),
    ).toBe(45);
    expect(draftInactiveDays({ inactiveDays: null }, stored({}), current)).toBe(60);
    // Nothing stored: a reset changes nothing.
    expect(draftInactiveDays({ inactiveDays: null }, settings, current)).toBe(120);
  });
});

describe("runs", () => {
  it("knows which statuses still work and hold the slot", () => {
    expect(isDormantRunWorking("previewing")).toBe(true);
    expect(isDormantRunWorking("ready")).toBe(false);
    expect(isDormantRunActive("ready")).toBe(true);
    expect(isDormantRunActive("completed")).toBe(false);
  });

  it("has no progress while scanning, and counts processed cards while closing", () => {
    expect(dormantRunProgress(run({ status: "previewing" }))).toBeNull();
    expect(
      dormantRunProgress(
        run({
          status: "cancelling",
          execution: {
            closed: 50,
            alreadyClosed: 4,
            keptOnRecheck: 5,
            skippedChanged: 1,
            failed: 0,
            pending: 60,
            processed: 60,
          },
        }),
      ),
    ).toBe(50);
  });

  it("expires a ready preview at its time", () => {
    const ready = run();
    expect(isPreviewExpired(ready, new Date("2026-12-30T08:02:59.000Z"))).toBe(false);
    expect(isPreviewExpired(ready, new Date("2026-12-30T08:03:00.000Z"))).toBe(true);
    expect(isPreviewExpired(run({ status: "cancelling" }), new Date("2027-01-01"))).toBe(false);
  });

  it("adds up the kept cards", () => {
    expect(keptTotal(run())).toBe(3080);
  });

  it("asks for the count in the confirm phrase", () => {
    expect(confirmPhrase(120)).toBe("CLOSE 120");
    expect(phraseMatches(" close 120 ", 120)).toBe(true);
    expect(phraseMatches("CLOSE 12", 120)).toBe(false);
  });

  it("offers result filters only once confirmed", () => {
    expect(itemFilters(run()).map((f) => f.value)).toEqual(["all", "close", "kept"]);
    expect(
      itemFilters(run({ confirmedAt: "2026-12-29T09:00:00.000Z" })).map((f) => f.value),
    ).toContain("failed");
  });
});

describe("itemResultLabel", () => {
  const confirmed = run({ status: "cancelling", confirmedAt: "2026-12-29T09:00:00.000Z" });

  it.each([
    [item(), run(), "Will close"],
    [item(), confirmed, "Waiting"],
    [item(), { ...confirmed, status: "stopped" as const }, "Not reached"],
    [item({ decision: "keep", keepReason: "balance" }), run(), "Kept: holds money in solid"],
    [item({ outcome: "closed" }), confirmed, "Closed"],
    [
      item({ outcome: "kept_on_recheck", recheckReason: "recent_purchase" }),
      confirmed,
      "Kept: in use again (used recently)",
    ],
  ])("labels a card", (row, owner, label) => {
    expect(itemResultLabel(row, owner)).toBe(label);
  });
});

describe("copy", () => {
  it("fills every {days}", () => {
    expect(fillDays("{days} and {days}", 60)).toBe("60 and 60");
  });

  it("describes the selection in one sentence", () => {
    expect(describeCriteria(run().criteria)).toBe(
      "Closes active Wirex cards with no purchase in 60 days, issued at least 60 days ago. " +
        "Keeps the card of anyone who opened the app in the last 30 days, holds $1 or more in Solid or has card credit left. " +
        "At most 500 cards a run.",
    );
  });
});

describe("dormantItemsToCsv", () => {
  it("writes one row per card and defuses formulas", () => {
    const csv = dormantItemsToCsv(
      [item({ username: "=HYPERLINK(1)", outcome: "failed", outcomeError: "Wirex said, no" })],
      run({ status: "completed", confirmedAt: "2026-12-29T09:00:00.000Z" }),
    );
    const [header, row] = csv.split("\n");
    expect(header.split(",")).toHaveLength(18);
    expect(row).toContain("'=HYPERLINK(1)");
    expect(row).toContain('"Wirex said, no"');
    expect(row).toContain("Failed");
  });
});
