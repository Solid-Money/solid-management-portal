import { describe, expect, it } from "vitest";

import { formatWaitMinutes, settingsSaveWarning } from "@/lib/wirex-recheck";

describe("formatWaitMinutes", () => {
  it("reads minutes under an hour as minutes", () => {
    expect(formatWaitMinutes(0)).toBe("0 min");
    expect(formatWaitMinutes(45)).toBe("45 min");
    expect(formatWaitMinutes(59)).toBe("59 min");
  });

  it("reads hours, with leftover minutes when there are any", () => {
    expect(formatWaitMinutes(60)).toBe("1 h");
    expect(formatWaitMinutes(95)).toBe("1 h 35 min");
    expect(formatWaitMinutes(23 * 60 + 59)).toBe("23 h 59 min");
  });

  it("reads days, with leftover hours and no minutes", () => {
    expect(formatWaitMinutes(24 * 60)).toBe("1 d");
    expect(formatWaitMinutes(3000)).toBe("2 d 2 h");
    // The waiting threshold's ceiling: 30 days.
    expect(formatWaitMinutes(43_200)).toBe("30 d");
  });

  it("shows a dash when there is no usable value", () => {
    expect(formatWaitMinutes(null)).toBe("—");
    expect(formatWaitMinutes(-5)).toBe("—");
    expect(formatWaitMinutes(Number.NaN)).toBe("—");
  });

  it("drops a fraction rather than printing it", () => {
    expect(formatWaitMinutes(90.7)).toBe("1 h 30 min");
  });
});

describe("settingsSaveWarning", () => {
  it("has nothing to say about a save that was audited", () => {
    expect(
      settingsSaveWarning({ auditRecorded: true, warning: null }),
    ).toBeNull();
  });

  it("has nothing to say to a server that predates the audit outcome", () => {
    expect(settingsSaveWarning({})).toBeNull();
  });

  it("passes on the server's warning for a save with no audit entry", () => {
    expect(
      settingsSaveWarning({
        auditRecorded: false,
        warning: "Saved, but not audited.",
      }),
    ).toBe("Saved, but not audited.");
  });

  it("still warns when a save was not audited but the server gave no wording", () => {
    expect(settingsSaveWarning({ auditRecorded: false })).toBe(
      "The settings were saved, but the audit entry could not be written; note this change on the ticket.",
    );
  });
});
