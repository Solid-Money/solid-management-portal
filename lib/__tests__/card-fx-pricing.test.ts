import { describe, expect, it } from "vitest";
import {
  describeFxValue,
  fractionToPercent,
  percentToFraction,
  todayUtc,
} from "@/lib/card-fx-pricing";

describe("percentToFraction", () => {
  it("is exact where float division is not", () => {
    expect(percentToFraction("1.1")).toBe(0.011);
    expect(percentToFraction("2")).toBe(0.02);
    expect(percentToFraction("0.75")).toBe(0.0075);
    expect(percentToFraction("0")).toBe(0);
  });

  it("refuses text that is not a percent", () => {
    expect(percentToFraction("")).toBeNull();
    expect(percentToFraction("2%")).toBeNull();
    expect(percentToFraction("-1")).toBeNull();
    expect(percentToFraction("0.00001")).toBeNull();
  });
});

describe("fractionToPercent", () => {
  it("round-trips the stored rates", () => {
    expect(fractionToPercent(0.015)).toBe("1.5");
    expect(fractionToPercent(0.0075)).toBe("0.75");
    expect(fractionToPercent(0.1)).toBe("10");
  });
});

describe("describeFxValue", () => {
  it("shows rates as percents and the mode in capitals", () => {
    expect(describeFxValue("tier1_rate", 0.02)).toBe("2%");
    expect(describeFxValue("mode", "on")).toBe("ON");
    expect(describeFxValue("track_from", "2026-10-09")).toBe("2026-10-09");
  });
});

describe("todayUtc", () => {
  it("is the UTC day", () => {
    expect(todayUtc(new Date("2026-12-16T23:30:00-05:00"))).toBe("2026-12-17");
  });
});
