import { describe, expect, it } from "vitest";
import {
  formatRate,
  parseSwapFilters,
  rateChange,
  swapErrorRef,
  swapFiltersQuery,
} from "@/lib/swaps";

describe("swap page filters", () => {
  it("opens on failed swaps over the last week", () => {
    expect(parseSwapFilters(new URLSearchParams())).toEqual({
      range: "7d",
      status: "failed",
      page: 1,
    });
  });

  it("reads a pasted link and ignores what it can't use", () => {
    expect(
      parseSwapFilters(new URLSearchParams("range=30d&status=pending&page=3"))
    ).toEqual({ range: "30d", status: "pending", page: 3 });
    expect(
      parseSwapFilters(new URLSearchParams("range=2y&status=lost&page=-4"))
    ).toEqual({ range: "7d", status: "failed", page: 1 });
  });

  it("writes only what differs from the defaults", () => {
    expect(swapFiltersQuery({ range: "7d", status: "failed", page: 1 })).toBe(
      ""
    );
    expect(swapFiltersQuery({ range: "24h", status: "all", page: 2 })).toBe(
      "range=24h&status=all&page=2"
    );
  });
});

describe("swap page numbers", () => {
  it("shows a rate as a percentage, or a dash with nothing to divide", () => {
    expect(formatRate(0.9234)).toBe("92.3%");
    expect(formatRate(null)).toBe("—");
  });

  it("moves the success rate in points, not percent", () => {
    expect(rateChange(0.9, 0.95)).toEqual({ label: "−5.0 pts", trend: "down" });
    expect(rateChange(0.97, 0.95)).toEqual({ label: "+2.0 pts", trend: "up" });
    expect(rateChange(0.95, 0.95)).toEqual({ label: "0 pts", trend: "flat" });
    expect(rateChange(0.95, null)).toBeNull();
  });

  it("finds the Ref the app showed on a failed swap", () => {
    expect(swapErrorRef({ errorRef: "14DA-B3C7" })).toBe("14DA-B3C7");
    expect(swapErrorRef({ errorRef: "" })).toBeNull();
    expect(swapErrorRef(undefined)).toBeNull();
  });
});
