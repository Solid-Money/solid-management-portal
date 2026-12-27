import { describe, expect, it } from "vitest";

import {
  cardNameRetryEdit,
  describeCardNameRetry,
  describeFailureSource,
  describeRetryAt,
} from "@/lib/card-name-retry";
import type { CardNameRetryResolved, CardNameRetrySetting } from "@/types";

const resolved: CardNameRetryResolved = {
  enabled: true,
  afterHours: 24,
  maxAttempts: 1,
  listLimit: 100,
};

const setting = (
  name: string,
  overrides: Partial<CardNameRetrySetting> = {},
): CardNameRetrySetting => ({
  name,
  configKey: name.toLowerCase(),
  label: name,
  description: "",
  kind: "number",
  stored: null,
  environment: null,
  publishedDefault: null,
  effective: "",
  source: "default",
  ...overrides,
});

const settings: CardNameRetrySetting[] = [
  setting("CARD_NAME_RETRY_ENABLED", { kind: "boolean" }),
  setting("CARD_NAME_RETRY_AFTER_HOURS", {
    min: 0,
    max: 720,
    stored: "24",
    source: "database",
  }),
  setting("CARD_NAME_RETRY_MAX_ATTEMPTS", { min: 0, max: 10 }),
  setting("CARD_NAME_RETRY_LIST_LIMIT", { min: 1, max: 500 }),
];

describe("describeRetryAt", () => {
  const now = new Date("2026-12-21T12:00:00Z");

  it("reads the time left in minutes, hours or days", () => {
    expect(describeRetryAt("2026-12-21T12:25:00Z", now)).toBe("in 25 min");
    expect(describeRetryAt("2026-12-21T15:00:00Z", now)).toBe("in 3 h");
    expect(describeRetryAt("2026-12-23T16:00:00Z", now)).toBe("in 2 d 4 h");
    expect(describeRetryAt("2026-12-22T12:00:00Z", now)).toBe("in 1 d");
  });

  it("says due once it has passed", () => {
    expect(describeRetryAt("2026-12-21T11:00:00Z", now)).toBe("due now");
    expect(describeRetryAt("2026-12-21T12:00:00Z", now)).toBe("due now");
  });

  it("shows a dash for nothing or nonsense", () => {
    expect(describeRetryAt(null, now)).toBe("—");
    expect(describeRetryAt("not a date", now)).toBe("—");
  });
});

describe("describeCardNameRetry", () => {
  it("says when and how often", () => {
    expect(describeCardNameRetry(resolved)).toBe(
      "A name error Wirex's card system raised is reopened 24 h after it was recorded, once per application.",
    );
    expect(
      describeCardNameRetry({ ...resolved, afterHours: 0, maxAttempts: 3 }),
    ).toContain("on the cardholder's next visit, up to 3 times");
  });

  it("says off when switched off or limited to zero", () => {
    expect(describeCardNameRetry({ ...resolved, enabled: false })).toMatch(
      /^Off/,
    );
    expect(describeCardNameRetry({ ...resolved, maxAttempts: 0 })).toMatch(
      /^Off/,
    );
  });
});

describe("describeFailureSource", () => {
  it("names who raised it, and says when it was not recorded", () => {
    expect(describeFailureSource("preflight")).toBe(
      "Our check of Wirex's profile",
    );
    expect(describeFailureSource("issuance")).toBe(
      "Wirex's card system refused",
    );
    expect(describeFailureSource(null)).toBe("Not recorded (older error)");
  });
});

describe("cardNameRetryEdit", () => {
  it("sends a changed value", () => {
    expect(
      cardNameRetryEdit({ afterHours: "48" }, settings, resolved),
    ).toEqual({ changes: { afterHours: 48 }, errors: {} });
  });

  it("leaves out a value the dashboard already stores", () => {
    expect(
      cardNameRetryEdit({ afterHours: "24" }, settings, resolved).changes,
    ).toEqual({});
  });

  it("stores a typed value that matches the environment, so it stays put", () => {
    expect(
      cardNameRetryEdit(
        { enabled: true, maxAttempts: "1" },
        settings,
        resolved,
      ).changes,
    ).toEqual({ enabled: true, maxAttempts: 1 });
  });

  it("switches retries off", () => {
    expect(cardNameRetryEdit({ enabled: false }, settings, resolved).changes)
      .toEqual({ enabled: false });
  });

  it("clears a stored value, and ignores clearing one that is not stored", () => {
    expect(
      cardNameRetryEdit(
        { afterHours: null, maxAttempts: null },
        settings,
        resolved,
      ).changes,
    ).toEqual({ afterHours: null });
  });

  it("refuses what the server would, and leaves it out", () => {
    const { changes, errors } = cardNameRetryEdit(
      { afterHours: "1.5", maxAttempts: "11", listLimit: "0" },
      settings,
      resolved,
    );
    expect(changes).toEqual({});
    expect(errors).toEqual({
      afterHours: "Enter a whole number",
      maxAttempts: "Between 0 and 10",
      listLimit: "Between 1 and 500",
    });
  });
});
