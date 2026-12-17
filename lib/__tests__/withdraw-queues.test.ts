import { describe, expect, it } from "vitest";
import {
  formatUnits,
  parseUnits,
  percentTextToBps,
  protocolWithdrawAmount,
  rescale,
  sharedWithdrawBps,
} from "@/lib/withdraw-queues";

const usdc = (whole: number) => BigInt(Math.round(whole * 1_000_000));

describe("sharedWithdrawBps", () => {
  it("takes the same share of every picked protocol to cover the target", () => {
    const deposits = [usdc(30_000), usdc(10_000)];
    const bps = sharedWithdrawBps(deposits, usdc(1_000));

    // 1,000 of 40,000 is 2.5%.
    expect(bps).toBe(250);
    const freed = deposits.reduce(
      (sum, d) => sum + protocolWithdrawAmount(d, bps!),
      BigInt(0)
    );
    expect(freed >= usdc(1_000)).toBe(true);
  });

  it("rounds up so rounding each protocol down never leaves it short", () => {
    const deposits = [BigInt(333), BigInt(333), BigInt(334)];
    const target = BigInt(7);
    const bps = sharedWithdrawBps(deposits, target)!;

    const freed = deposits.reduce(
      (sum, d) => sum + protocolWithdrawAmount(d, bps),
      BigInt(0)
    );
    expect(freed >= target).toBe(true);
  });

  it("caps at 100% when the picked protocols hold less than the target", () => {
    expect(sharedWithdrawBps([usdc(500)], usdc(1_000))).toBe(10_000);
  });

  it("has nothing to compute with no protocols or no target", () => {
    expect(sharedWithdrawBps([], usdc(1))).toBeNull();
    expect(sharedWithdrawBps([usdc(1)], BigInt(0))).toBeNull();
  });
});

describe("token amounts", () => {
  it("formats the smallest unit as whole tokens", () => {
    expect(formatUnits("6499510955", 6)).toBe("6,499.51");
    expect(formatUnits("3992190000", 6, 6)).toBe("3,992.19");
    expect(formatUnits("0", 6)).toBe("0");
    expect(formatUnits(null, 6)).toBe("—");
  });

  it("never shows a dust amount as zero", () => {
    expect(formatUnits("1", 6)).toBe("<0.01");
  });

  it("parses what an admin types, refusing more decimals than the token has", () => {
    expect(parseUnits("1,250.5", 6)).toBe(BigInt(1_250_500_000));
    expect(parseUnits("0.0000001", 6)).toBeNull();
    expect(parseUnits("abc", 6)).toBeNull();
  });

  it("rescales between decimals, rounding up so a shortfall is never understated", () => {
    expect(rescale(BigInt(1), 18, 6)).toBe(BigInt(1));
    expect(rescale(BigInt(1_500_000), 6, 18)).toBe(BigInt("1500000000000000000"));
  });

  it("reads a typed percentage as basis points", () => {
    expect(percentTextToBps("2.5")).toBe(250);
    expect(percentTextToBps("100")).toBe(10_000);
    expect(percentTextToBps("0")).toBeNull();
    expect(percentTextToBps("101")).toBeNull();
  });
});
