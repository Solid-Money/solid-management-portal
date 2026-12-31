import { describe, expect, it } from "vitest";
import {
  describeRoutingValue,
  draftFrom,
  matchesStatusFilter,
  mergeRoutingDraft,
  parseRoutingDraft,
  parseRoutingField,
  perMillion,
  savedSinceEditing,
  timeAgo,
  timeUntil,
} from "@/lib/ai-api-routing";
import type {
  AiApiRoutingFieldSpec,
  AiApiRoutingSettings,
} from "@/types/ai-api";

const spec = (
  field: AiApiRoutingFieldSpec["field"],
  kind: AiApiRoutingFieldSpec["kind"],
  min?: number,
  max?: number,
): AiApiRoutingFieldSpec => ({
  field,
  label: field,
  group: "sellers",
  kind,
  min,
  max,
  hint: "",
  stored: null,
  unreadable: false,
});

const FIELDS: AiApiRoutingFieldSpec[] = [
  spec("freeRequestsPerDay", "integer", 0, 100_000),
  spec("graceMinutes", "integer", 0, 1440),
  spec("minReputation", "number", 0, 100),
  spec("minSuccessRate", "number", 0, 1),
  spec("discoverNewModels", "boolean"),
];

const SETTINGS: AiApiRoutingSettings = {
  freeRequestsPerDay: 50,
  maxConcurrentRequestsPerKey: 12,
  requestTimeoutSeconds: 600,
  discoverNewModels: true,
  minReputation: 60,
  healthMaxAgeMinutes: 15,
  minSuccessRate: 0.95,
  minRequestsForSuccessRate: 10,
  graceMinutes: 30,
  failureCooldownSeconds: 60,
  catalogCacheSeconds: 30,
  maxFallbackSellers: 5,
};

describe("routing editor drafts", () => {
  it("edits the success rate as a percentage", () => {
    const draft = draftFrom(SETTINGS, FIELDS);
    expect(draft.minSuccessRate).toBe("95");
    expect(draft.discoverNewModels).toBe(true);
    expect(draft.graceMinutes).toBe("30");
  });

  it("is not dirty when nothing changed", () => {
    const parsed = parseRoutingDraft(
      draftFrom(SETTINGS, FIELDS),
      FIELDS,
      SETTINGS,
    );
    expect(parsed).toEqual({ settings: SETTINGS, errors: {}, dirty: false });
  });

  it("turns a typed percentage back into a fraction", () => {
    const draft = { ...draftFrom(SETTINGS, FIELDS), minSuccessRate: "90.5" };
    const parsed = parseRoutingDraft(draft, FIELDS, SETTINGS);
    expect(parsed.settings.minSuccessRate).toBe(0.905);
    expect(parsed.dirty).toBe(true);
  });

  it("refuses values out of range, not whole, or not numbers", () => {
    expect(parseRoutingField(FIELDS[1], "1441")).toEqual({
      error: "From 0 to 1,440",
    });
    expect(parseRoutingField(FIELDS[1], "2.5")).toEqual({
      error: "From 0 to 1,440, a whole number",
    });
    expect(parseRoutingField(FIELDS[1], "")).toEqual({
      error: "From 0 to 1,440",
    });
    expect(parseRoutingField(FIELDS[1], "1e3")).toEqual({
      error: "From 0 to 1,440",
    });
    expect(parseRoutingField(FIELDS[3], "101")).toEqual({
      error: "From 0 to 100%",
    });
    expect(parseRoutingField(FIELDS[2], " 72.5 ")).toEqual({ value: 72.5 });
  });

  it("takes a percentage to 2 decimals and refuses more instead of rounding it", () => {
    expect(parseRoutingField(FIELDS[3], "95.25")).toEqual({ value: 0.9525 });
    expect(parseRoutingField(FIELDS[3], "95.0")).toEqual({ value: 0.95 });
    expect(parseRoutingField(FIELDS[3], "95.125")).toEqual({
      error: "From 0 to 100%, at most 2 decimals",
    });
    // Out of range says the range alone.
    expect(parseRoutingField(FIELDS[3], "100.001")).toEqual({
      error: "From 0 to 100%",
    });
  });

  it("keeps the admin's edits and follows a save made elsewhere for the rest", () => {
    const base = draftFrom(SETTINGS, FIELDS);
    const edits = { graceMinutes: "10", minReputation: "70" };
    // Another admin saves a new cap and reputation while this one edits.
    const saved = draftFrom(
      { ...SETTINGS, freeRequestsPerDay: 20, minReputation: 50 },
      FIELDS,
    );
    expect(mergeRoutingDraft(saved, edits)).toEqual({
      ...saved,
      graceMinutes: "10",
      minReputation: "70",
    });
    expect(savedSinceEditing(saved, edits, base)).toEqual({
      changed: ["freeRequestsPerDay", "minReputation"],
      overridden: ["minReputation"],
    });
    // No edits: what is saved, nothing to say.
    expect(mergeRoutingDraft(saved, null)).toBe(saved);
    expect(savedSinceEditing(saved, null, null)).toEqual({
      changed: [],
      overridden: [],
    });
    // Saved elsewhere with the value this admin typed: no conflict.
    const same = draftFrom({ ...SETTINGS, graceMinutes: 10 }, FIELDS);
    expect(savedSinceEditing(same, edits, base)).toEqual({
      changed: ["graceMinutes"],
      overridden: [],
    });
  });

  it("keeps a value typed back to what was saved when editing began", () => {
    const base = draftFrom(SETTINGS, FIELDS);
    // The cap was 50; another admin saved 20; this one types 50 again.
    const saved = draftFrom({ ...SETTINGS, freeRequestsPerDay: 20 }, FIELDS);
    const edits = { graceMinutes: "10", freeRequestsPerDay: "50" };
    expect(mergeRoutingDraft(saved, edits).freeRequestsPerDay).toBe("50");
    expect(
      parseRoutingDraft(mergeRoutingDraft(saved, edits), FIELDS, {
        ...SETTINGS,
        freeRequestsPerDay: 20,
      }).settings.freeRequestsPerDay,
    ).toBe(50);
    expect(savedSinceEditing(saved, edits, base).overridden).toEqual([
      "freeRequestsPerDay",
    ]);
  });

  it("keeps the current value for a refused input, so nothing half-typed is sent", () => {
    const draft = { ...draftFrom(SETTINGS, FIELDS), graceMinutes: "abc" };
    const parsed = parseRoutingDraft(draft, FIELDS, SETTINGS);
    expect(parsed.errors.graceMinutes).toBeDefined();
    expect(parsed.settings.graceMinutes).toBe(30);
    expect(parsed.dirty).toBe(false);
  });

  it("reads a switch as on or off", () => {
    const draft = { ...draftFrom(SETTINGS, FIELDS), discoverNewModels: false };
    const parsed = parseRoutingDraft(draft, FIELDS, SETTINGS);
    expect(parsed.settings.discoverNewModels).toBe(false);
    expect(parsed.dirty).toBe(true);
  });
});

describe("routing values in words", () => {
  it("describes each kind of value", () => {
    expect(describeRoutingValue("minSuccessRate", 0.95)).toBe("95%");
    expect(describeRoutingValue("discoverNewModels", false)).toBe("Off");
    expect(describeRoutingValue("freeRequestsPerDay", 0, "requests")).toBe(
      "No daily cap",
    );
    expect(describeRoutingValue("graceMinutes", 30, "minutes")).toBe(
      "30 minutes",
    );
    expect(describeRoutingValue("minReputation", 60)).toBe("60");
  });
});

describe("live model status", () => {
  it("filters by state, grace and source", () => {
    const served = { state: "served", inGrace: true, source: "table" } as const;
    const hidden = {
      state: "hidden",
      inGrace: false,
      source: "discovered",
    } as const;
    expect(matchesStatusFilter(served, "all")).toBe(true);
    expect(matchesStatusFilter(served, "served")).toBe(true);
    expect(matchesStatusFilter(served, "grace")).toBe(true);
    expect(matchesStatusFilter(hidden, "grace")).toBe(false);
    expect(matchesStatusFilter(hidden, "hidden")).toBe(true);
    expect(matchesStatusFilter(hidden, "discovered")).toBe(true);
    expect(matchesStatusFilter(served, "off")).toBe(false);
  });

  it("prices per million tokens", () => {
    expect(perMillion(null)).toBe("—");
    expect(perMillion(0)).toBe("Free");
    expect(perMillion(0.075)).toBe("$0.075");
    expect(perMillion(3)).toBe("$3");
  });

  it("says how long ago and how long until", () => {
    const now = Date.parse("2026-12-21T12:00:00Z");
    expect(timeAgo("2026-12-21T11:59:58Z", now)).toBe("just now");
    expect(timeAgo("2026-12-21T11:59:20Z", now)).toBe("40s ago");
    expect(timeAgo("2026-12-21T11:48:00Z", now)).toBe("12m ago");
    expect(timeAgo("2026-12-21T09:00:00Z", now)).toBe("3h ago");
    expect(timeUntil("2026-12-21T12:00:40Z", now)).toBe("in 40s");
    expect(timeUntil("2026-12-21T12:11:30Z", now)).toBe("in 12m");
    expect(timeUntil("2026-12-21T11:59:00Z", now)).toBe("now");
  });
});
