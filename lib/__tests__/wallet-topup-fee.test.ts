import { describe, expect, it } from "vitest";
import {
  describeTopupFeeFrom,
  describeTopupFeeValue,
} from "@/lib/wallet-topup-fee";

describe("describeTopupFeeValue", () => {
  it("shows the switch as On/Off and rates as percents", () => {
    expect(describeTopupFeeValue(true)).toBe("On");
    expect(describeTopupFeeValue(false)).toBe("Off");
    expect(describeTopupFeeValue(0.005)).toBe("0.5%");
    expect(describeTopupFeeValue(0)).toBe("0%");
  });
});

describe("describeTopupFeeFrom", () => {
  it("shows a repair as the unreadable string it rewrites", () => {
    expect(describeTopupFeeFrom({ from: "abc", repair: true })).toBe(
      '"abc" (unreadable)'
    );
    expect(describeTopupFeeFrom({ from: 0.0025 })).toBe("0.25%");
  });
});
