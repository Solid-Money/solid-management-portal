import { describe, expect, it } from "vitest";
import { ACTIVITY_TYPES, TransactionType } from "@/types";

describe("activity type filter", () => {
  it("offers every activity type, so none is invisible to a filter", () => {
    const missing = Object.values(TransactionType).filter(
      (type) => !ACTIVITY_TYPES.some((option) => option.value === type),
    );
    expect(missing).toEqual([]);
  });

  it("names reward claims as the app shows them", () => {
    expect(
      ACTIVITY_TYPES.find(
        (option) => option.value === TransactionType.REWARD_CLAIM,
      )?.label,
    ).toBe("Rewards Claimed");
  });
});
