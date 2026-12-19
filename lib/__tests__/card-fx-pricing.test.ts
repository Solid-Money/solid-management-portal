import { describe, expect, it } from "vitest";
import {
  describeFxFrom,
  describeFxValue,
  fractionToPercent,
  isTrackFromDay,
  percentToFraction,
  todayUtc,
  proposedTrackFrom,
  trackFromDay,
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

describe("describeFxFrom", () => {
  it("shows a change's start as a value", () => {
    expect(describeFxFrom({ field: "tier2_rate", from: 0.015 })).toBe("1.5%");
    expect(describeFxFrom({ field: "mode", from: "shadow" })).toBe("SHADOW");
  });

  it("shows a repair's start as the unreadable string itself", () => {
    expect(
      describeFxFrom({ field: "tier1_rate", from: "1,5%", repair: true }),
    ).toBe('"1,5%" (unreadable)');
    // Not upper-cased as a mode would be: it is not a mode.
    expect(describeFxFrom({ field: "mode", from: "onn", repair: true })).toBe(
      '"onn" (unreadable)',
    );
  });
});

describe("trackFromDay", () => {
  it("keeps a day", () => {
    expect(trackFromDay("2026-10-09")).toBe("2026-10-09");
    expect(isTrackFromDay("2026-10-09")).toBe(true);
  });

  it("cuts an exact instant to its UTC day", () => {
    expect(trackFromDay("2026-10-09T12:00:00.000Z")).toBe("2026-10-09");
    expect(trackFromDay("2026-10-09T23:30:00-05:00")).toBe("2026-10-10");
    expect(isTrackFromDay("2026-10-09T12:00:00.000Z")).toBe(false);
  });

  it("leaves text it cannot read for the validation to flag", () => {
    expect(trackFromDay("soon")).toBe("soon");
  });
});

describe("todayUtc", () => {
  it("is the UTC day", () => {
    expect(todayUtc(new Date("2026-12-16T23:30:00-05:00"))).toBe("2026-12-17");
  });
});

describe("proposedTrackFrom", () => {
  it("keeps a cutoff stored at an exact instant while its day is left as it is", () => {
    expect(proposedTrackFrom("2026-10-09", "2026-10-09T12:00:00.000Z")).toBe(
      "2026-10-09T12:00:00.000Z",
    );
    expect(proposedTrackFrom("2026-10-09", "2026-10-09")).toBe("2026-10-09");
  });

  it("sends a different day as that day", () => {
    expect(proposedTrackFrom("2026-10-10", "2026-10-09T12:00:00.000Z")).toBe(
      "2026-10-10",
    );
  });
});
