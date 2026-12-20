import { describe, expect, it } from "vitest";
import { sameDraft } from "@/lib/editor-draft";

const saved = {
  mode: "shadow",
  rates: { tier1: "1.5", tier2: "1", tier3: "0" },
  guard: "5",
  chargeGuard: "2",
  trackFrom: "2026-10-09",
};

describe("sameDraft", () => {
  it("matches a draft left as it was loaded", () => {
    expect(sameDraft(saved, { ...saved, rates: { ...saved.rates } })).toBe(
      true,
    );
  });

  it("tells an emptied field from the saved value it falls back to", () => {
    // Parsed, an empty guard falls back to the saved 5%, so only the text shows the edit.
    expect(sameDraft({ ...saved, guard: "" }, saved)).toBe(false);
  });

  it("tells unreadable tier text from a saved zero", () => {
    expect(
      sameDraft({ ...saved, rates: { ...saved.rates, tier3: "abc" } }, saved),
    ).toBe(false);
  });

  it("compares text as typed, so a reformatted number is an edit", () => {
    expect(sameDraft({ ...saved, guard: "5.0" }, saved)).toBe(false);
  });

  it("compares choices", () => {
    const pays = { tier1: true, tier2: true, tier3: false };
    expect(sameDraft({ pays }, { pays: { ...pays } })).toBe(true);
    expect(sameDraft({ pays }, { pays: { ...pays, tier3: true } })).toBe(false);
  });

  it("treats a missing key as a difference", () => {
    expect(sameDraft({ a: "1" }, { a: "1", b: "" })).toBe(false);
    expect(sameDraft({ a: "1", b: "" }, { a: "1", c: "" })).toBe(false);
  });
});
