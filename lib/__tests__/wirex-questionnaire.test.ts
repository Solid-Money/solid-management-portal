import { describe, expect, it } from "vitest";

import {
  applyEdit,
  applyReset,
  checkValue,
  describeCondition,
  draftValue,
  editErrors,
  editsToPayload,
  isRealDate,
  outcomeLabel,
  pendingChanges,
  SETTING_NAME,
  turnsOn,
} from "@/lib/wirex-questionnaire";
import type { WirexQuestionnaireSetting } from "@/types";

function setting(
  overrides: Partial<WirexQuestionnaireSetting> = {},
): WirexQuestionnaireSetting {
  return {
    name: SETTING_NAME.ENABLED,
    configKey: "wirex_questionnaire.enabled",
    group: "rollout",
    kind: "switch",
    label: "Questionnaire on",
    description: "",
    stored: null,
    environment: null,
    publishedDefault: "false",
    effective: "false",
    source: "default",
    ...overrides,
  };
}

const graceDays = setting({
  name: "WIREX_QUESTIONNAIRE_GRACE_DAYS",
  kind: "integer",
  label: "Grace days",
  effective: "70",
  publishedDefault: "70",
  min: 0,
  max: 365,
});

const statuses = setting({
  name: "WIREX_QUESTIONNAIRE_TARGET_STATUSES",
  kind: "statuses",
  label: "Wirex statuses covered",
  effective: "Approved,InReview",
  options: ["Applied", "Pending", "InReview", "Approved", "Rejected"],
});

const title = setting({
  name: "WIREX_QUESTIONNAIRE_PROMPT_TITLE",
  kind: "text",
  label: "Notice title",
  effective: "A few questions",
  maxLength: 20,
});

describe("edits", () => {
  it("shows the edit, the fallback for a reset, else the value in force", () => {
    const stored = setting({
      stored: "true",
      effective: "true",
      environment: "false",
      source: "database",
    });
    expect(draftValue(stored, {})).toBe("true");
    expect(draftValue(stored, applyReset({}, stored))).toBe("false");
    expect(draftValue(stored, { [stored.name]: "false" })).toBe("false");
  });

  it("drops an edit typed back to the value in force", () => {
    const edited = applyEdit({}, graceDays, "90");
    expect(edited).toEqual({ [graceDays.name]: "90" });
    expect(applyEdit(edited, graceDays, "70")).toEqual({});
  });

  it("sends an emptied field as a reset, and trims the rest", () => {
    expect(editsToPayload({ a: " 5 ", b: "  ", c: null })).toEqual({
      values: { a: "5", b: null, c: null },
    });
  });

  it("lists from → to, naming where a reset falls back to", () => {
    const stored = setting({
      stored: "true",
      effective: "true",
      environment: "false",
      source: "database",
    });
    expect(
      pendingChanges([stored, graceDays], {
        [stored.name]: null,
        [graceDays.name]: "90",
      }),
    ).toEqual([
      { field: "Questionnaire on", from: "true", to: "false (environment)" },
      { field: "Grace days", from: "70", to: "90" },
    ]);
  });

  it("knows when a save switches a setting on", () => {
    const settings = [setting()];
    expect(turnsOn(settings, {}, SETTING_NAME.ENABLED)).toBe(false);
    expect(
      turnsOn(
        settings,
        { [SETTING_NAME.ENABLED]: "true" },
        SETTING_NAME.ENABLED,
      ),
    ).toBe(true);
    const on = [setting({ effective: "true" })];
    expect(
      turnsOn(on, { [SETTING_NAME.ENABLED]: "true" }, SETTING_NAME.ENABLED),
    ).toBe(false);
  });
});

describe("checkValue", () => {
  it("accepts an empty value as a reset", () => {
    expect(checkValue(graceDays, "")).toBeNull();
  });

  it("holds integers to their bounds", () => {
    expect(checkValue(graceDays, "90")).toBeNull();
    expect(checkValue(graceDays, "1.5")).toBe("Must be a whole number.");
    expect(checkValue(graceDays, "400")).toBe("Must be from 0 to 365.");
  });

  it("wants real dates", () => {
    const date = setting({ kind: "date" });
    expect(checkValue(date, "2027-01-01")).toBeNull();
    expect(checkValue(date, "2027-02-30")).toBe("Must be a real date.");
    expect(isRealDate("2028-02-29")).toBe(true);
    expect(isRealDate("27-01-01")).toBe(false);
  });

  it("wants known statuses, at least one", () => {
    expect(checkValue(statuses, "Approved,Pending")).toBeNull();
    expect(checkValue(statuses, "Approved,Frozen")).toBe(
      "Pick at least one status.",
    );
  });

  it("holds copy to its length", () => {
    expect(checkValue(title, "Short")).toBeNull();
    expect(checkValue(title, "x".repeat(21))).toBe("At most 20 characters.");
  });

  it("collects errors by setting, ignoring resets", () => {
    expect(
      editErrors([graceDays, title], {
        [graceDays.name]: "-1",
        [title.name]: null,
      }),
    ).toEqual({ [graceDays.name]: "Must be from 0 to 365." });
  });
});

describe("labels", () => {
  it("names outcomes, falling back to the raw key", () => {
    expect(outcomeLabel("submitted")).toBe("Sent to Wirex");
    expect(outcomeLabel("check_not_saved")).toBe(
      "Check not saved (picked again sooner)",
    );
    expect(outcomeLabel("something_new")).toBe("something_new");
  });

  it("describes conditions", () => {
    expect(describeCondition(null)).toBeNull();
    expect(
      describeCondition({
        sectionId: "employmentStatus",
        itemId: "employmentStatus",
        operator: "notEquals",
        value: "Unemployed",
        raw: "",
      }),
    ).toBe('Only when employmentStatus.employmentStatus is not "Unemployed"');
  });
});
