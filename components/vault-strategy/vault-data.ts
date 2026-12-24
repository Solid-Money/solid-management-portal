import { onOrAfter } from "@/lib/vault-strategy";
import type {
  VaultStrategyApys,
  VaultStrategyDailyApyPoint,
  VaultStrategyFlowPoint,
  VaultStrategyPricePoint,
} from "@/types/vault-strategy";

/** One day of flows, summed over the series in view. */
export interface DayFlow {
  date: string;
  deposits: number;
  withdrawals: number;
  netFlow: number;
  tvl: number;
}

/**
 * Daily flows and TVL for `series`, from `start` on. Several series (every
 * stock vault) are summed day by day, which is only done where they share a
 * unit (USD). A series has no row before its first event, which is TVL 0.
 */
export function flowsFor(
  flows: VaultStrategyFlowPoint[],
  series: ReadonlySet<string>,
  start: string | null
): DayFlow[] {
  const byDay = new Map<string, DayFlow>();
  for (const point of flows) {
    if (!series.has(point.series) || !onOrAfter(point.date, start)) continue;
    const day = byDay.get(point.date) ?? {
      date: point.date,
      deposits: 0,
      withdrawals: 0,
      netFlow: 0,
      tvl: 0,
    };
    day.deposits += point.deposits;
    day.withdrawals += point.withdrawals;
    day.netFlow += point.netFlow;
    day.tvl += point.tvl;
    byDay.set(point.date, day);
  }
  return [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** TVL on the latest day held, per series. */
export function latestTvlBySeries(flows: VaultStrategyFlowPoint[]): Map<string, number> {
  const latest = new Map<string, VaultStrategyFlowPoint>();
  for (const point of flows) {
    const held = latest.get(point.series);
    if (!held || point.date > held.date) latest.set(point.series, point);
  }
  return new Map([...latest].map(([series, point]) => [series, point.tvl]));
}

export function pricesFor(
  points: VaultStrategyPricePoint[],
  series: string,
  start: string | null
): VaultStrategyPricePoint[] {
  return points.filter((p) => p.series === series && onOrAfter(p.at, start));
}

export function latestPriceBySeries(
  points: VaultStrategyPricePoint[]
): Map<string, VaultStrategyPricePoint> {
  const latest = new Map<string, VaultStrategyPricePoint>();
  for (const point of points) {
    const held = latest.get(point.series);
    if (!held || point.at > held.at) latest.set(point.series, point);
  }
  return latest;
}

export function dailyApyFor(
  points: VaultStrategyDailyApyPoint[],
  series: string,
  start: string | null
): VaultStrategyDailyApyPoint[] {
  return points.filter((p) => p.series === series && onOrAfter(p.date, start));
}

export function apysFor(
  apys: VaultStrategyApys[],
  series: string
): VaultStrategyApys | undefined {
  return apys.find((a) => a.series === series);
}
