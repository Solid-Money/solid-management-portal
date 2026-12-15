import { describe, expect, it } from "vitest";

import {
  describeCounts,
  describeStatuses,
  formErrors,
  parseUserIds,
  sameOptions,
  toRepairOptions,
  type LegacyCardProviderRepairForm,
} from "@/lib/legacy-card-provider-repair";
import type {
  LegacyCardProviderRepairBounds,
  LegacyCardProviderRepairOptions,
} from "@/types";

const USER_A = "6968b799a32b7e49feb870ee";
const USER_B = "696afc06eb3f983fa2991bb9";

const bounds: LegacyCardProviderRepairBounds = {
  limit: { min: 1, max: 5000, default: 500 },
  batchSize: { min: 1, max: 1000, default: 100 },
  userIds: { max: 2 },
  pageSize: { min: 1, max: 100, default: 25 },
};

const form = (
  overrides: Partial<LegacyCardProviderRepairForm> = {},
): LegacyCardProviderRepairForm => ({
  categories: ["bridge"],
  limit: "500",
  batchSize: "100",
  userIds: "",
  ...overrides,
});

describe("parseUserIds", () => {
  it("splits on spaces, commas and new lines, lower-casing and de-duplicating", () => {
    expect(
      parseUserIds(` ${USER_A.toUpperCase()},${USER_B}\n${USER_A} `),
    ).toEqual({ ids: [USER_A, USER_B], invalid: [] });
  });

  it("sets aside anything that is not a user id", () => {
    expect(parseUserIds(`${USER_A} mynameiscaa1`)).toEqual({
      ids: [USER_A],
      invalid: ["mynameiscaa1"],
    });
  });

  it("reads an empty box as everyone", () => {
    expect(parseUserIds("  \n ")).toEqual({ ids: [], invalid: [] });
  });
});

describe("formErrors", () => {
  it("accepts the defaults", () => {
    expect(formErrors(form(), bounds)).toEqual([]);
  });

  it("needs at least one kind of row", () => {
    expect(formErrors(form({ categories: [] }), bounds)).toEqual([
      "Choose at least one kind of row to repair.",
    ]);
  });

  it.each(["0", "5001", "2.5", "-1", "", "ten"])(
    "refuses %j rows per run, naming the server's bounds",
    (limit) => {
      expect(formErrors(form({ limit }), bounds)).toEqual([
        "Rows per run must be a whole number from 1 to 5000.",
      ]);
    },
  );

  it("checks the batch size against its own bounds", () => {
    expect(formErrors(form({ batchSize: "1001" }), bounds)).toEqual([
      "Batch size must be a whole number from 1 to 1000.",
    ]);
  });

  it("names the entries that are not user ids", () => {
    expect(formErrors(form({ userIds: "abc, def" }), bounds)).toEqual([
      "Not a user id: abc, def.",
    ]);
  });

  it("caps the number of user ids", () => {
    expect(
      formErrors(
        form({ userIds: `${USER_A} ${USER_B} ${"a".repeat(24)}` }),
        bounds,
      ),
    ).toEqual(["At most 2 user ids per run."]);
  });
});

describe("toRepairOptions", () => {
  it("builds the request in the server's category order", () => {
    expect(
      toRepairOptions(
        form({
          categories: ["rain", "bridge"],
          limit: " 20 ",
          batchSize: "5",
          userIds: USER_A,
        }),
      ),
    ).toEqual({
      categories: ["bridge", "rain"],
      limit: 20,
      batchSize: 5,
      userIds: [USER_A],
    });
  });
});

describe("sameOptions", () => {
  const base = toRepairOptions(form({ userIds: `${USER_A} ${USER_B}` }));

  it("ignores the order user ids were pasted in", () => {
    expect(
      sameOptions(base, { ...base, userIds: [USER_B, USER_A] }),
    ).toBe(true);
  });

  const changes: Array<[string, Partial<LegacyCardProviderRepairOptions>]> = [
    ["limit", { limit: 499 }],
    ["batch size", { batchSize: 50 }],
    ["categories", { categories: ["bridge", "rain"] }],
    ["users", { userIds: [USER_A] }],
  ];

  it.each(changes)("tells a changed %s apart", (_, patch) => {
    expect(sameOptions(base, { ...base, ...patch })).toBe(false);
  });
});

describe("describeStatuses", () => {
  it("lists the largest first", () => {
    expect(describeStatuses({ frozen: 80, active: 212, inactive: 0 })).toBe(
      "212 active · 80 frozen",
    );
  });

  it("says none when empty", () => {
    expect(describeStatuses({})).toBe("none");
  });
});

describe("describeCounts", () => {
  it("names each kind written", () => {
    expect(describeCounts({ bridge: 292, rain: 1208 })).toBe(
      "bridge 292, rain 1,208",
    );
  });

  it("says nothing for an empty run", () => {
    expect(describeCounts({})).toBe("nothing");
  });

  it("leaves out a kind the counts do not carry, rather than calling it 0", () => {
    expect(describeCounts({ bridge: 0 })).toBe("bridge 0");
  });
});
