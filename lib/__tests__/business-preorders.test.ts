import { describe, expect, it } from "vitest";
import {
  formatPreorderUsd,
  sameSettings,
  settingInputValue,
  settingsFromDraft,
} from "@/lib/business-preorders";
import type { BusinessPreorderSettings } from "@/types/business-preorders";

const current: BusinessPreorderSettings = {
  enabled: false,
  priceUsd: 50,
  priceChangeGraceMinutes: 60,
  regularPriceUsd: 100,
  launchLabel: "Q1 2027",
  refundDeadline: "2027-06-30",
  monthlyVolumeOptions: ["Under $10,000", "Over $10,000"],
  confirmationTemplateId: 0,
  testerUsernames: [],
};

describe("business pre-order settings drafts", () => {
  it("leaves the settings as they are with an empty draft", () => {
    const { settings, errors } = settingsFromDraft(current, {});
    expect(sameSettings(settings, current)).toBe(true);
    expect(errors).toEqual({});
  });

  it("reads what an admin typed", () => {
    const { settings, errors } = settingsFromDraft(current, {
      enabled: true,
      priceUsd: " 75 ",
      launchLabel: " Q2 2027 ",
      monthlyVolumeOptions: "A\n\n B \n",
      testerUsernames: "alice, bob\ncarol",
      confirmationTemplateId: "412",
    });
    expect(errors).toEqual({});
    expect(settings).toMatchObject({
      enabled: true,
      priceUsd: 75,
      launchLabel: "Q2 2027",
      monthlyVolumeOptions: ["A", "B"],
      testerUsernames: ["alice", "bob", "carol"],
      confirmationTemplateId: 412,
    });
  });

  it("reads the minutes the old price is accepted for as a whole number", () => {
    expect(
      settingsFromDraft(current, { priceChangeGraceMinutes: " 15 " }).settings
        .priceChangeGraceMinutes,
    ).toBe(15);
    expect(
      settingsFromDraft(current, { priceChangeGraceMinutes: "7.5" }).errors,
    ).toEqual({ priceChangeGraceMinutes: "Whole numbers only" });
  });

  it("keeps commas inside a volume choice", () => {
    const { settings } = settingsFromDraft(current, {
      monthlyVolumeOptions: "$10,000 – $50,000",
    });
    expect(settings.monthlyVolumeOptions).toEqual(["$10,000 – $50,000"]);
  });

  it("flags what is not a number, and keeps the saved value", () => {
    const { settings, errors } = settingsFromDraft(current, {
      priceUsd: "",
      confirmationTemplateId: "1.5",
    });
    expect(errors).toEqual({
      priceUsd: "Enter a number",
      confirmationTemplateId: "Whole numbers only",
    });
    expect(settings.priceUsd).toBe(50);
  });

  it("does not change the settings it started from", () => {
    settingsFromDraft(current, { monthlyVolumeOptions: "X" });
    expect(current.monthlyVolumeOptions).toHaveLength(2);
  });

  it("shows lists one per line", () => {
    expect(settingInputValue(current, "monthlyVolumeOptions")).toBe(
      "Under $10,000\nOver $10,000",
    );
    expect(settingInputValue(current, "enabled")).toBe(false);
  });

  it("formats amounts as dollars", () => {
    expect(formatPreorderUsd("50.00")).toBe("$50.00");
    expect(formatPreorderUsd("abc")).toBe("—");
  });
});
