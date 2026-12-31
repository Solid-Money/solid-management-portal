import { describe, expect, it } from "vitest";

import {
  describeMinimumChange,
  isOlderVersion,
  parseMinimumInput,
  planMinimumChange,
  planStatus,
  reviewAfterRead,
} from "@/lib/app-version";

const none = { minimum: { ios: null, android: null } };

describe("parseMinimumInput", () => {
  it("reads a version, trimmed", () => {
    expect(parseMinimumInput(" 2.2.2 ")).toEqual({ ok: true, value: "2.2.2" });
  });

  it("reads empty as no minimum", () => {
    expect(parseMinimumInput("  ")).toEqual({ ok: true, value: null });
  });

  it.each(["2.2", "v2.2.2", "2.2.2-beta", "2.2.2.1", "latest"])("refuses %s", (text) => {
    expect(parseMinimumInput(text).ok).toBe(false);
  });
});

describe("isOlderVersion", () => {
  it("compares numerically, part by part", () => {
    expect(isOlderVersion("2.2.9", "2.2.10")).toBe(true);
    expect(isOlderVersion("2.2.10", "2.2.9")).toBe(false);
    expect(isOlderVersion("1.9.9", "2.0.0")).toBe(true);
    expect(isOlderVersion("2.2.2", "2.2.2")).toBe(false);
  });
});

describe("planMinimumChange", () => {
  it("sends only what changed, and leaves untouched platforms out", () => {
    const plan = planMinimumChange(
      { minimum: { ios: "2.2.1", android: "2.2.1" } },
      { ios: "2.2.2", android: "2.2.1" },
    );
    expect(plan).toEqual({
      ok: true,
      changes: [{ platform: "ios", from: "2.2.1", to: "2.2.2", blocksMore: true }],
      update: { minimumIos: "2.2.2" },
    });
  });

  it("clears a minimum with null", () => {
    const plan = planMinimumChange(
      { minimum: { ios: "2.2.2", android: null } },
      { ios: "" },
    );
    expect(plan).toMatchObject({
      ok: true,
      update: { minimumIos: null },
      changes: [{ blocksMore: false }],
    });
  });

  it("marks lowering a minimum as blocking no more builds", () => {
    const plan = planMinimumChange(
      { minimum: { ios: "2.3.0", android: null } },
      { ios: "2.2.2" },
    );
    expect(plan).toMatchObject({ ok: true, changes: [{ blocksMore: false }] });
  });

  it("refuses the whole edit when one platform is not a version", () => {
    expect(planMinimumChange(none, { ios: "2.2.2", android: "2.2" })).toMatchObject({
      ok: false,
      platform: "android",
    });
  });

  it("has nothing to send when nothing changed", () => {
    expect(planMinimumChange(none, { ios: "", android: " " })).toEqual({
      ok: true,
      changes: [],
      update: {},
    });
  });
});

describe("describeMinimumChange", () => {
  it("says which builds a new minimum blocks", () => {
    expect(
      describeMinimumChange({ platform: "android", from: null, to: "2.2.2", blocksMore: true }),
    ).toBe('Android: none → 2.2.2. Android builds below 2.2.2 show only "Update Solid".');
  });

  it("says a cleared minimum blocks nothing", () => {
    expect(
      describeMinimumChange({ platform: "ios", from: "2.2.2", to: null, blocksMore: false }),
    ).toBe("iOS: no minimum (was 2.2.2). No build is blocked.");
  });
});

describe("planStatus", () => {
  const lowering = [{ platform: "ios" as const, from: "2.3.0", to: "2.2.2", blocksMore: false }];

  it("holds while the minimums are what the plan was made against", () => {
    const stored = { minimum: { ios: "2.3.0", android: "2.1.0" } };
    expect(planStatus(stored, lowering)).toBe("holds");
  });

  it("is saved once every change is in place", () => {
    const stored = { minimum: { ios: "2.2.2", android: "2.1.0" } };
    expect(planStatus(stored, lowering)).toBe("saved");
  });

  it("has moved when another save changed a minimum it was planned against", () => {
    // Cleared meanwhile: saving 2.2.2 would now raise it, which needs the store check.
    expect(planStatus(none, lowering)).toBe("moved");
    expect(planStatus({ minimum: { ios: "2.4.0", android: null } }, lowering)).toBe("moved");
  });

  it("has moved when only one of two planned platforms still matches", () => {
    const both = [
      { platform: "ios" as const, from: null, to: "2.2.2", blocksMore: true },
      { platform: "android" as const, from: null, to: "2.2.2", blocksMore: true },
    ];
    expect(planStatus({ minimum: { ios: null, android: "2.2.0" } }, both)).toBe("moved");
    expect(planStatus({ minimum: { ios: "2.2.2", android: null } }, both)).toBe("moved");
  });
});

describe("reviewAfterRead", () => {
  const review = {
    changes: [{ platform: "ios" as const, from: "2.3.0", to: "2.2.2", blocksMore: false }],
    update: { minimumIos: "2.2.2" },
  };
  const original = { minimum: { ios: "2.3.0", android: null } };

  it("keeps the review while its plan holds", () => {
    expect(reviewAfterRead(review, original)).toBe(review);
  });

  it("drops it once the minimum moves, and a read restoring the old value can't bring it back", () => {
    const afterClear = reviewAfterRead(review, none);
    expect(afterClear).toBeNull();
    expect(reviewAfterRead(afterClear, original)).toBeNull();
  });

  it("drops it when another save already set its target, and a restore can't bring it back", () => {
    const afterSame = reviewAfterRead(review, { minimum: { ios: "2.2.2", android: null } });
    expect(afterSame).toBeNull();
    expect(reviewAfterRead(afterSame, original)).toBeNull();
  });
});
