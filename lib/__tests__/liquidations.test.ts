import { describe, expect, it } from "vitest";

import {
  formatCountdown,
  formatHealth,
  tokenAmount,
  usd,
  wad,
} from "@/lib/liquidations";

describe("liquidation formatting", () => {
  it("reads micro-dollar strings as dollars", () => {
    expect(usd("7462488880")).toBeCloseTo(7462.48888);
    expect(usd(null)).toBe(0);
  });

  it("reads WAD strings to four places", () => {
    expect(wad("970000000000000000")).toBe(0.97);
    expect(wad(null)).toBeNull();
  });

  it("shows health to three places and a dash with no debt", () => {
    expect(formatHealth("1100000000000000000")).toBe("1.100");
    expect(formatHealth(null)).toBe("—");
  });

  it("scales token amounts by decimals", () => {
    expect(tokenAmount("3722943726", 9)).toBe("3.722944");
    expect(tokenAmount("500000000", 6)).toBe("500");
  });

  it("counts down grace in hours and minutes", () => {
    expect(formatCountdown(3 * 3600 + 12 * 60)).toBe("3 h 12 min");
    expect(formatCountdown(600)).toBe("10 min");
    expect(formatCountdown(-5)).toBe("now");
  });
});
