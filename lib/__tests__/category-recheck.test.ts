import { describe, expect, it } from "vitest";

import {
  defaultRecheckForm,
  formatRate,
  recheckFiltersFromForm,
} from "@/lib/category-recheck";

const NOW = new Date("2026-12-02T12:00:00.000Z");

describe("defaultRecheckForm", () => {
  it("starts on the last 30 days, every category, held rows only", () => {
    expect(defaultRecheckForm(NOW)).toEqual({
      fromDay: "2026-11-02",
      toDay: "2026-12-02",
      categoryKeys: [],
      includePaid: false,
      userId: "",
      merchantContains: "",
    });
  });
});

describe("recheckFiltersFromForm", () => {
  it("includes the end day and leaves blank fields out", () => {
    expect(recheckFiltersFromForm(defaultRecheckForm(NOW))).toEqual({
      filters: {
        from: "2026-11-02T00:00:00.000Z",
        to: "2026-12-03T00:00:00.000Z",
        includePaid: false,
      },
    });
  });

  it("passes the narrowing fields through, trimmed", () => {
    expect(
      recheckFiltersFromForm({
        ...defaultRecheckForm(NOW),
        categoryKeys: ["streaming"],
        includePaid: true,
        userId: " 6a7da1a4feb2085df2448e1d ",
        merchantContains: " Amazon Prime ",
      }),
    ).toEqual({
      filters: {
        from: "2026-11-02T00:00:00.000Z",
        to: "2026-12-03T00:00:00.000Z",
        categoryKeys: ["streaming"],
        includePaid: true,
        userId: "6a7da1a4feb2085df2448e1d",
        merchantContains: "Amazon Prime",
      },
    });
  });

  it("allows a single day", () => {
    const result = recheckFiltersFromForm({
      ...defaultRecheckForm(NOW),
      fromDay: "2026-11-29",
      toDay: "2026-11-29",
    });

    expect(result).toEqual({
      filters: expect.objectContaining({
        from: "2026-11-29T00:00:00.000Z",
        to: "2026-11-30T00:00:00.000Z",
      }),
    });
  });

  it.each([
    [{ fromDay: "" }, "Pick a start day"],
    [{ toDay: "02/12/2026" }, "Pick an end day"],
    [
      { fromDay: "2026-12-02", toDay: "2026-12-01" },
      "The end day must not be before the start day",
    ],
  ])("refuses %j", (patch, error) => {
    expect(
      recheckFiltersFromForm({ ...defaultRecheckForm(NOW), ...patch }),
    ).toEqual({ error });
  });
});

describe("formatRate", () => {
  it("shows a fraction as a percentage", () => {
    expect(formatRate(0.1)).toBe("10%");
    expect(formatRate(0.04)).toBe("4%");
    expect(formatRate(0.085)).toBe("8.5%");
    expect(formatRate(undefined)).toBe("—");
  });
});
