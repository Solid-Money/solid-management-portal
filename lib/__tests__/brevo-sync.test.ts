import { describe, expect, it } from "vitest";
import {
  brevoMappingErrors,
  brevoRunState,
  brevoSyncPatch,
  describeBrevoSyncValue,
  totalExcluded,
} from "@/lib/brevo-sync";
import type {
  BrevoListSyncConfig,
  BrevoListSyncRunStatus,
} from "@/types/brevo-sync";

const SAVED: BrevoListSyncConfig = {
  syncEnabled: true,
  excludeClosedAccounts: true,
  requireMarketingConsent: true,
  includeUsersWithoutConsentRecord: false,
  removeFromListsOnOptOut: true,
  lists: [
    {
      cohortId: "cohort_1_no_deposit",
      listId: 17,
      purpose: "marketing",
      enabled: true,
    },
  ],
};

const KNOWN = new Set(["cohort_1_no_deposit", "cohort_2a_deposited_no_card"]);

describe("brevoSyncPatch", () => {
  it("is empty when nothing changed", () => {
    expect(
      brevoSyncPatch(SAVED, { ...SAVED, lists: [{ ...SAVED.lists[0] }] }),
    ).toEqual({});
  });

  it("carries only the changed switches, and the whole list when it changed", () => {
    const draft: BrevoListSyncConfig = {
      ...SAVED,
      syncEnabled: false,
      lists: [{ ...SAVED.lists[0], purpose: "service" }],
    };
    expect(brevoSyncPatch(SAVED, draft)).toEqual({
      syncEnabled: false,
      lists: [
        {
          cohortId: "cohort_1_no_deposit",
          listId: 17,
          purpose: "service",
          enabled: true,
        },
      ],
    });
  });
});

describe("brevoMappingErrors", () => {
  it("flags a missing cohort, a bad list id, and a list fed twice", () => {
    const errors = brevoMappingErrors(
      [
        { cohortId: "", listId: 1, purpose: "marketing", enabled: true },
        { cohortId: "cohort_1_no_deposit", listId: 0, purpose: "marketing", enabled: true },
        { cohortId: "cohort_1_no_deposit", listId: 17, purpose: "marketing", enabled: true },
        { cohortId: "cohort_2a_deposited_no_card", listId: 17, purpose: "service", enabled: true },
        { cohortId: "gone", listId: 30, purpose: "marketing", enabled: true },
      ],
      KNOWN,
    );
    expect(errors.get(0)).toBe("Choose the cohort that feeds this list");
    expect(errors.get(1)).toMatch(/list id/);
    expect(errors.has(2)).toBe(false);
    expect(errors.get(3)).toMatch(/already fed by row 3/);
    expect(errors.get(4)).toMatch(/no longer exists/);
  });

  it("accepts a valid set", () => {
    expect(brevoMappingErrors(SAVED.lists, KNOWN).size).toBe(0);
  });
});

describe("describeBrevoSyncValue", () => {
  it("reads switches as On/Off and lists in plain words", () => {
    const name = (id: string) => (id === "cohort_1_no_deposit" ? "Not Using the App" : id);
    expect(describeBrevoSyncValue("syncEnabled", true, name)).toBe("On");
    expect(describeBrevoSyncValue("syncEnabled", false, name)).toBe("Off");
    expect(describeBrevoSyncValue("lists", [], name)).toBe("No lists");
    expect(
      describeBrevoSyncValue(
        "lists",
        [{ ...SAVED.lists[0], enabled: false }],
        name,
      ),
    ).toBe("Not Using the App → list 17 (marketing, paused)");
  });
});

describe("brevoRunState", () => {
  const run = (state: BrevoListSyncRunStatus["state"]): BrevoListSyncRunStatus => ({
    state,
    trigger: "cron",
    startedAt: "2026-12-02T00:00:00Z",
    finishedAt: null,
    revision: "r",
    lists: [],
  });

  it("calls a run still marked running with no lease interrupted", () => {
    expect(brevoRunState(run("running"), false).label).toBe("Interrupted");
    expect(brevoRunState(run("running"), true).label).toBe("Running");
    expect(brevoRunState(null, false).label).toBe("Never run");
    expect(brevoRunState(run("partial"), false).tone).toBe("warning");
  });
});

describe("totalExcluded", () => {
  it("adds up every reason", () => {
    expect(
      totalExcluded({ closed: 1, noConsent: 2, noConsentRecord: 3, noEmail: 4 }),
    ).toBe(10);
  });
});
