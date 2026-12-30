import { describe, expect, it } from "vitest";

import {
  formatTermsValue,
  postponementInputErrors,
  postponementRequest,
  sameRequest,
  type PostponementForm,
} from "@/lib/terms-postponement";

const NOW = Date.parse("2026-12-30T12:00:00Z");

const KOL: PostponementForm = {
  kind: "referrals",
  identifiers: "ignored",
  referrer: " INUZB ",
  includeReferrer: true,
  tiers: [2],
  hadTierEnabled: true,
  hadTierBefore: "2027-01-04T00:00",
  hadTierRoutes: ["subscription", "lock"],
  until: "2027-06-30T23:59",
  note: " KOL promise ",
};

describe("postponementRequest", () => {
  it("sends a referral rule with its date condition, in UTC", () => {
    expect(postponementRequest(KOL)).toEqual({
      kind: "referrals",
      referrer: "INUZB",
      includeReferrer: true,
      tiers: [2],
      hadTierBefore: "2027-01-04T00:00:00.000Z",
      hadTierRoutes: ["subscription", "lock"],
      until: "2027-06-30T23:59:00.000Z",
      note: "KOL promise",
    });
  });

  it("sends only the list for a members rule, and no date condition when off", () => {
    expect(
      postponementRequest({
        ...KOL,
        kind: "users",
        identifiers: "danfon\nrosa",
        hadTierEnabled: false,
        tiers: [3, 1, 2],
        note: "",
      }),
    ).toEqual({
      kind: "users",
      identifiers: "danfon\nrosa",
      tiers: [1, 2, 3],
      hadTierBefore: null,
      until: "2027-06-30T23:59:00.000Z",
    });
  });
});

describe("postponementInputErrors", () => {
  it("accepts a complete rule", () => {
    expect(postponementInputErrors(KOL, NOW)).toEqual({});
  });

  it("flags what is missing or out of order", () => {
    expect(
      postponementInputErrors(
        {
          ...KOL,
          referrer: "",
          tiers: [],
          hadTierBefore: "2027-07-01T00:00",
          hadTierRoutes: [],
          until: "2026-01-01T00:00",
        },
        NOW,
      ),
    ).toEqual({
      referrer: "Name the referrer.",
      tiers: "Pick at least one tier.",
      until: "Pick a date in the future.",
      hadTierBefore: "Must be earlier than “Until”.",
      hadTierRoutes: "Pick at least one.",
    });
  });
});

describe("formatTermsValue", () => {
  it("reads rates, bands and the fee switch", () => {
    expect(formatTermsValue("tier2Rate", 0.04)).toBe("4%");
    expect(formatTermsValue("tier2LimitUsd", 2000)).toBe("$2,000");
    expect(formatTermsValue("cardPaymentFee.enabled", false)).toBe("Off");
  });
});

describe("sameRequest", () => {
  it("is the same rule when only fields the server ignores differ", () => {
    expect(
      sameRequest(
        postponementRequest(KOL),
        postponementRequest({ ...KOL, identifiers: "changed", tiers: [2] }),
      ),
    ).toBe(true);
  });

  it("is another rule once a field sent changes", () => {
    const before = postponementRequest(KOL);
    expect(
      sameRequest(before, postponementRequest({ ...KOL, tiers: [1, 2] })),
    ).toBe(false);
    expect(
      sameRequest(
        before,
        postponementRequest({ ...KOL, until: "2027-07-01T00:00" }),
      ),
    ).toBe(false);
  });
});
