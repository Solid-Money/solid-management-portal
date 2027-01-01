import { describe, expect, it } from "vitest";
import {
  canRetryErasure,
  checksReleasedBefore,
  describeDue,
  describePrivacyValue,
  effectivePrivacyAction,
  isErasureRunning,
  parsePrivacyList,
  privacyFieldLabel,
  privacySettingsErrors,
  privacySettingsPatch,
} from "@/lib/privacy-requests";
import type {
  PrivacyCatalogEntry,
  PrivacyRequestView,
  PrivacyRequestsConfig,
} from "@/types/privacy-requests";

const CATALOG: PrivacyCatalogEntry[] = [
  {
    id: "app_opens",
    label: "App opens",
    group: "devices",
    erasable: true,
    defaultAction: "erase",
  },
  {
    id: "user.country",
    label: "Country",
    group: "profile",
    erasable: true,
    defaultAction: "keep",
  },
  {
    id: "activities",
    label: "Activity history",
    group: "financial",
    erasable: false,
    defaultAction: "keep",
    keepReason: "Kept by law",
  },
];

const CONFIG: PrivacyRequestsConfig = {
  appRequestsEnabled: true,
  responseDays: 30,
  maxExtensionDays: 60,
  dueSoonDays: 7,
  requireSecondApproval: true,
  operators: ["a@fuse.io", "b@fuse.io"],
  holdRejectLabels: ["FORGERY"],
  holdMinBalanceUsd: 1,
  holdWhenBalanceUnknown: true,
  holdOnActiveCard: true,
  holdRecentActivityDays: 14,
  stopMarketingOnRequest: true,
  completionEmailTemplateId: null,
  locations: {},
  exportIncludeVendorData: true,
  exportMaxRecordsPerLocation: 5000,
};

describe("privacySettingsPatch", () => {
  it("is empty when nothing changed", () => {
    expect(privacySettingsPatch(CONFIG, { ...CONFIG }, CATALOG)).toEqual({});
  });

  it("sends only the fields that changed", () => {
    expect(
      privacySettingsPatch(
        CONFIG,
        { ...CONFIG, responseDays: 20, operators: ["a@fuse.io"] },
        CATALOG,
      ),
    ).toEqual({ responseDays: 20, operators: ["a@fuse.io"] });
  });

  it("sends only locations whose action in force moved", () => {
    const draft = {
      ...CONFIG,
      locations: {
        app_opens: "erase" as const, // its default: no change
        "user.country": "erase" as const,
      },
    };
    expect(privacySettingsPatch(CONFIG, draft, CATALOG)).toEqual({
      locations: { "user.country": "erase" },
    });
  });

  it("never sends a location that cannot be erased", () => {
    const draft = {
      ...CONFIG,
      locations: { activities: "erase" as const },
    };
    expect(privacySettingsPatch(CONFIG, draft, CATALOG)).toEqual({});
  });
});

describe("effectivePrivacyAction", () => {
  it("uses the stored choice, else the default, and always keeps the unerasable", () => {
    expect(effectivePrivacyAction(CATALOG[0], {})).toBe("erase");
    expect(effectivePrivacyAction(CATALOG[0], { app_opens: "keep" })).toBe(
      "keep",
    );
    expect(effectivePrivacyAction(CATALOG[2], { activities: "erase" })).toBe(
      "keep",
    );
  });
});

describe("parsePrivacyList", () => {
  it("splits on commas and lines, trims, drops blanks and repeats", () => {
    expect(parsePrivacyList(" A@fuse.io,\n\nb@fuse.io , a@fuse.io", true)).toEqual(
      ["a@fuse.io", "b@fuse.io"],
    );
    expect(parsePrivacyList("FORGERY, SANCTIONS")).toEqual([
      "FORGERY",
      "SANCTIONS",
    ]);
  });
});

describe("privacySettingsErrors", () => {
  it("accepts the defaults", () => {
    expect(privacySettingsErrors(CONFIG)).toEqual([]);
  });

  it("names each bad value", () => {
    const errors = privacySettingsErrors({
      ...CONFIG,
      responseDays: 0,
      completionEmailTemplateId: 1.5,
      operators: ["not-an-email"],
    });
    expect(errors).toHaveLength(3);
    expect(errors.join(" ")).toMatch(/not-an-email/);
  });
});

describe("labels", () => {
  it("names location changes by their label", () => {
    expect(privacyFieldLabel("locations.app_opens", CATALOG)).toBe(
      "Erase or keep: App opens",
    );
    expect(privacyFieldLabel("responseDays")).toBe("Days to answer");
  });

  it("reads values plainly", () => {
    expect(describePrivacyValue(true)).toBe("on");
    expect(describePrivacyValue([])).toBe("none");
    expect(describePrivacyValue(null)).toBe("none");
    expect(describePrivacyValue(["a", "b"])).toBe("a, b");
  });
});

function view(overrides: Partial<PrivacyRequestView>): PrivacyRequestView {
  return {
    id: "r1",
    userId: "u1",
    username: "person",
    type: "erasure",
    source: "support_chat",
    status: "open",
    receivedAt: "2026-12-01T00:00:00.000Z",
    dueAt: "2026-12-31T00:00:00.000Z",
    createdBy: "a@fuse.io",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    effectiveDueAt: "2026-12-31T00:00:00.000Z",
    daysLeft: 5,
    dueState: "due_soon",
    ...overrides,
  };
}

describe("deadlines and retries", () => {
  it("describes the deadline", () => {
    expect(describeDue(view({ daysLeft: 5 }))).toBe("5 days left");
    expect(describeDue(view({ daysLeft: 0 }))).toBe("Due today");
    expect(describeDue(view({ daysLeft: -1, dueState: "overdue" }))).toBe(
      "1 day overdue",
    );
    expect(describeDue(view({ dueState: "closed" }))).toBe("Closed");
  });

  it("offers a retry only for an approved erasure that stopped part way", () => {
    const approval = {
      requestedBy: "a@fuse.io",
      requestedAt: "2026-12-02T00:00:00.000Z",
      planFingerprint: "f",
      approvedBy: "b@fuse.io",
      approvedAt: "2026-12-02T00:00:00.000Z",
    };
    const step = {
      locationId: "vendor.brevo",
      label: "Brevo",
      outcome: "failed" as const,
      at: "2026-12-02T00:00:00.000Z",
    };
    expect(canRetryErasure(view({ approval, steps: [step] }))).toBe(true);
    expect(canRetryErasure(view({ approval, steps: [] }))).toBe(false);
    expect(
      canRetryErasure(view({ approval: { ...approval, approvedAt: undefined }, steps: [step] })),
    ).toBe(false);
    expect(
      canRetryErasure(view({ approval, steps: [step], status: "completed" })),
    ).toBe(false);
  });

  it("offers a retry for a run that stopped, and follows only a live one", () => {
    const approval = {
      requestedBy: "a@fuse.io",
      requestedAt: "2026-12-02T00:00:00.000Z",
      planFingerprint: "f",
      approvedBy: "b@fuse.io",
      approvedAt: "2026-12-02T00:00:00.000Z",
    };
    const stopped = view({ approval, status: "in_progress", runStale: true });
    const live = view({ approval, status: "in_progress", runStale: false });
    expect(canRetryErasure(stopped)).toBe(true);
    expect(isErasureRunning(stopped)).toBe(false);
    expect(canRetryErasure(live)).toBe(false);
    expect(isErasureRunning(live)).toBe(true);
  });

  it("shows a check as gone past only when the server still counts its release", () => {
    const check = (id: "balance" | "kyc_labels", ok: boolean) => ({
      id,
      ok,
      title: id,
      detail: "",
      releasable: true,
    });
    const preview = {
      checks: [check("balance", false), check("kyc_labels", false)],
      // The balance release no longer counts (withdrawn, or the balance grew).
      blockingChecks: ["balance"],
    };
    expect([...checksReleasedBefore(preview, [])]).toEqual(["kyc_labels"]);
    // Being released now is not "already gone past".
    expect([...checksReleasedBefore(preview, ["kyc_labels"])]).toEqual([]);
  });
});
