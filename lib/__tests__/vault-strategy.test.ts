import { describe, expect, it } from "vitest";
import {
  MAX_PERFORMANCE_SERIES,
  OTHER_COLOR,
  SERIES_COLORS,
  buildPerformanceChart,
  formatAmount,
  formatSignedPct,
  rangeStartDay,
  resolveVaultRange,
  resolveVaultTab,
} from "@/lib/vault-strategy";
import { flowsFor, latestTvlBySeries } from "@/components/vault-strategy/vault-data";
import type {
  VaultStrategyFlowPoint,
  VaultStrategyPerformancePoint,
} from "@/types/vault-strategy";

const point = (
  date: string,
  protocol: string,
  amount: number,
  value: number
): VaultStrategyPerformancePoint => ({
  date,
  vault: "soUSD",
  protocol,
  amount,
  value,
  gain: value - amount,
  gainPct: amount === 0 ? null : ((value - amount) / amount) * 100,
});

describe("buildPerformanceChart", () => {
  it("gives each position a line in palette order, largest first", () => {
    const chart = buildPerformanceChart([
      point("2026-12-13", "Maple", 100, 101),
      point("2026-12-13", "Morpho", 500, 510),
      point("2026-12-14", "Maple", 100, 102),
      point("2026-12-14", "Morpho", 500, 512),
    ]);

    expect(chart.series.map((s) => [s.label, s.color])).toEqual([
      ["Morpho", SERIES_COLORS[0]],
      ["Maple", SERIES_COLORS[1]],
    ]);
    expect(chart.series[0].latest.gain).toBe(12);
    expect(chart.rows.map((row) => row.date)).toEqual(["2026-12-13", "2026-12-14"]);
    expect(chart.rows[1]["gain:s0"]).toBe(12);
    expect(chart.rows[1]["pct:s0"]).toBeCloseTo(2.4);
    expect(chart.rows[1]["gain:s1"]).toBe(2);
    expect(chart.rows[0]["pct:s1"]).toBeCloseTo(1);
    expect(chart.rows[0]["gain:other"]).toBeUndefined();
  });

  it("folds positions past the palette into a grey Other", () => {
    const names = Array.from({ length: MAX_PERFORMANCE_SERIES + 2 }, (_, i) => `P${i}`);
    // P0 is the largest, P8 the smallest.
    const points = names.map((name, i) => point("2026-12-14", name, 1000 - i * 100, 1010 - i * 100));

    const chart = buildPerformanceChart(points);

    expect(chart.series).toHaveLength(MAX_PERFORMANCE_SERIES);
    const other = chart.series[chart.series.length - 1];
    expect(other.key).toBe("other");
    expect(other.color).toBe(OTHER_COLOR);
    expect(other.label).toBe("Other (3)");
    // P6, P7 and P8: 400 + 300 + 200 deposited, 10 gained on each.
    expect(other.latest.amount).toBe(900);
    expect(other.latest.gain).toBe(30);
    expect(chart.rows[0]["gain:other"]).toBe(30);
    expect(chart.rows[0]["pct:other"]).toBeCloseTo((30 / 900) * 100);
  });
});

describe("flowsFor", () => {
  const flow = (
    date: string,
    series: string,
    deposits: number,
    withdrawals: number,
    tvl: number
  ): VaultStrategyFlowPoint => ({
    date,
    series,
    deposits,
    withdrawals,
    netFlow: deposits + withdrawals,
    tvl,
  });

  const flows = [
    flow("2026-12-03", "soAAPL", 10, 0, 10),
    flow("2026-12-04", "soAAPL", 10, 0, 20),
    flow("2026-12-04", "soNVDA", 5, -1, 4),
    flow("2026-12-04", "soMSFT", 7, 0, 7),
  ];

  it("sums the series in view day by day", () => {
    const days = flowsFor(flows, new Set(["soAAPL", "soNVDA"]), null);
    expect(days).toEqual([
      { date: "2026-12-03", deposits: 10, withdrawals: 0, netFlow: 10, tvl: 10 },
      { date: "2026-12-04", deposits: 15, withdrawals: -1, netFlow: 14, tvl: 24 },
    ]);
  });

  it("drops days before the range without touching the running TVL", () => {
    const days = flowsFor(flows, new Set(["soAAPL"]), "2026-12-04");
    expect(days).toEqual([
      { date: "2026-12-04", deposits: 10, withdrawals: 0, netFlow: 10, tvl: 20 },
    ]);
  });

  it("finds each series' latest TVL", () => {
    expect(latestTvlBySeries(flows).get("soAAPL")).toBe(20);
  });
});

describe("range and tabs", () => {
  const now = new Date("2026-12-14T03:00:00Z");

  it("counts the range in UTC days, today included", () => {
    expect(rangeStartDay("30d", now)).toBe("2026-11-15");
    expect(rangeStartDay("all", now)).toBeNull();
  });

  it("lands an unknown link on a default instead of a blank page", () => {
    expect(resolveVaultTab("nope").id).toBe("sousd");
    expect(resolveVaultTab("stocks").id).toBe("stocks");
    expect(resolveVaultRange(null)).toBe("90d");
  });
});

describe("formatting", () => {
  it("writes asset amounts with their unit and USD as money", () => {
    expect(formatAmount(1234.5, "USDC")).toBe("1,234.50 USDC");
    expect(formatAmount(0.0028139, "WETH")).toBe("0.002814 WETH");
    expect(formatAmount(29.4868, "USD")).toBe("$29.49");
    expect(formatAmount(null, "USDC")).toBe("—");
  });

  it("signs percentages with a true minus", () => {
    expect(formatSignedPct(4)).toBe("+4.00%");
    expect(formatSignedPct(-0.5)).toBe("−0.50%");
    expect(formatSignedPct(null)).toBe("—");
  });
});
