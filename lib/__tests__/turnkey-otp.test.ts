import { describe, expect, it } from "vitest";

import {
  buildEdit,
  criticalWarnings,
  displayValue,
  formatDuration,
  formatShare,
  olderBuildShare,
  switchShown,
  textShown,
  usageMeasured,
} from "@/lib/turnkey-otp";
import type { TurnkeyOtpSetting, TurnkeyOtpUsage } from "@/types";

const setting = (overrides: Partial<TurnkeyOtpSetting>): TurnkeyOtpSetting => ({
  name: "TURNKEY_OTP_CODE_SECONDS",
  configKey: "turnkey_otp.code_seconds",
  field: "codeSeconds",
  kind: "seconds",
  label: "Code lifetime",
  description: "",
  stored: null,
  environment: null,
  publishedDefault: "300",
  effective: "300",
  source: "default",
  min: 120,
  max: 600,
  ...overrides,
});

const bridge = (overrides: Partial<TurnkeyOtpSetting> = {}) =>
  setting({
    name: "TURNKEY_OTP_PLAINTEXT_BRIDGE_ENABLED",
    field: "plaintextBridgeEnabled",
    kind: "switch",
    label: "Accept codes from older app builds",
    publishedDefault: "true",
    effective: "true",
    min: undefined,
    max: undefined,
    ...overrides,
  });

const logo = (overrides: Partial<TurnkeyOtpSetting> = {}) =>
  setting({
    name: "TURNKEY_LOGO_URL",
    field: "logoUrl",
    kind: "url",
    label: "Email logo",
    publishedDefault: "https://app.solid.xyz/logo.png",
    effective: "https://app.solid.xyz/logo.png",
    min: undefined,
    max: undefined,
    ...overrides,
  });

const usage = (
  totals: TurnkeyOtpUsage["totals"],
): TurnkeyOtpUsage => ({
  days: 7,
  totals,
  byFlow: {
    signup: { encrypted: 0, bridged: 0, refused: 0 },
    recovery: { encrypted: 0, bridged: 0, refused: 0 },
    generic: { encrypted: 0, bridged: 0, refused: 0 },
  },
  byDay: [],
});

describe("buildEdit", () => {
  it("sends only what differs from the value in force", () => {
    const { edit, problems } = buildEdit([setting({}), bridge()], {
      codeSeconds: "300",
      plaintextBridgeEnabled: true,
    });

    expect(edit).toEqual({});
    expect(problems).toEqual([]);
  });

  it("turns typed seconds into a number", () => {
    expect(buildEdit([setting({})], { codeSeconds: " 600 " }).edit).toEqual({
      codeSeconds: 600,
    });
  });

  it("turns the older-builds switch off", () => {
    expect(
      buildEdit([bridge()], { plaintextBridgeEnabled: false }).edit,
    ).toEqual({ plaintextBridgeEnabled: false });
  });

  it.each([
    ["601", "between 2 min and 10 min"],
    ["119", "between 2 min and 10 min"],
    ["12.5", "whole number of seconds"],
    ["soon", "whole number of seconds"],
  ])("refuses %s seconds before asking the backend", (typed, reason) => {
    const { edit, problems } = buildEdit([setting({})], { codeSeconds: typed });

    expect(edit).toEqual({});
    expect(problems).toEqual([expect.stringContaining(reason)]);
  });

  it("refuses a logo that is not served over https", () => {
    const { problems } = buildEdit([logo()], {
      logoUrl: "http://example.com/logo.png",
    });

    expect(problems).toEqual(["Email logo must be an https URL."]);
  });

  it("clears a dashboard value, handing it back to the environment", () => {
    const stored = setting({
      stored: "600",
      environment: "300",
      effective: "600",
      source: "database",
    });

    expect(buildEdit([stored], { codeSeconds: null }).edit).toEqual({
      codeSeconds: null,
    });
    // An emptied field reads the same way.
    expect(buildEdit([stored], { codeSeconds: "" }).edit).toEqual({
      codeSeconds: null,
    });
  });

  it("has nothing to clear when the value is not the dashboard's", () => {
    expect(
      buildEdit([setting({ environment: "300", source: "environment" })], {
        codeSeconds: null,
      }).edit,
    ).toEqual({});
  });
});

describe("what the controls show", () => {
  const stored = bridge({
    stored: "false",
    environment: "true",
    effective: "false",
    source: "database",
  });

  it("shows the value in force until edited", () => {
    expect(switchShown(stored, {})).toBe(false);
    expect(textShown(setting({ effective: "450" }), {})).toBe("450");
  });

  it("shows what a pending clear falls back to", () => {
    expect(switchShown(stored, { plaintextBridgeEnabled: null })).toBe(true);
    expect(
      textShown(setting({ environment: "240" }), { codeSeconds: null }),
    ).toBe("240");
  });
});

describe("formatting", () => {
  it.each([
    [45, "45 s"],
    [90, "1 min 30 s"],
    [300, "5 min"],
    [3600, "1 h"],
    [5400, "1 h 30 min"],
  ])("formats %i seconds as %s", (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text);
  });

  it("reads stored values the way a person would", () => {
    expect(displayValue("switch", "false")).toBe("Off");
    expect(displayValue("seconds", "1800")).toBe("30 min");
    expect(displayValue("text", "")).toBe("none");
    expect(displayValue("text", null)).toBe("none");
  });
});

describe("older app builds", () => {
  it("counts accepted and turned-away codes against all codes", () => {
    const share = olderBuildShare(usage({ encrypted: 90, bridged: 8, refused: 2 }));

    expect(share).toBeCloseTo(0.1);
    expect(formatShare(share)).toBe("10%");
  });

  it("says when there is nothing to count yet", () => {
    expect(olderBuildShare(usage({ encrypted: 0, bridged: 0, refused: 0 }))).toBeNull();
    expect(formatShare(null)).toBe("—");
  });

  it("shows unreadable counts as unknown, not as none", () => {
    const unread = { ...usage({ encrypted: 0, bridged: 0, refused: 0 }), available: false };

    expect(usageMeasured(unread)).toBe(false);
    expect(formatShare(olderBuildShare(unread))).toBe("—");
    // A server that predates the flag still counts as measured.
    expect(usageMeasured(usage({ encrypted: 1, bridged: 0, refused: 0 }))).toBe(true);
  });

  it("never rounds a few older-build codes down to none", () => {
    expect(formatShare(olderBuildShare(usage({ encrypted: 999, bridged: 1, refused: 0 })))).toBe(
      "<1%",
    );
  });
});

describe("criticalWarnings", () => {
  it("keeps only the ones that ask for a second look", () => {
    expect(
      criticalWarnings([
        { field: "templateId", level: "warning", message: "a" },
        { field: "plaintextBridgeEnabled", level: "critical", message: "b" },
        { field: "logoUrl", level: "info", message: "c" },
      ]),
    ).toEqual([
      { field: "plaintextBridgeEnabled", level: "critical", message: "b" },
    ]);
  });
});
