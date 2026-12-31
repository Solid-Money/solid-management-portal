import api, { describeApiError } from "@/lib/api";
import { formatNumber, formatUsd, tokenFractionDigits } from "@/lib/utils";
import type {
  VaultStrategyHistory,
  VaultStrategyPerformancePoint,
  VaultStrategyPositions,
  VaultStrategyTab,
} from "@/types/vault-strategy";

/**
 * Treasury → Vaults: each vault's strategy, the page that replaced the
 * Metabase dashboard "Solid - Strategy (All Vaults)". Positions come from the
 * vault-manager, history (TVL, flows, share price, APY) from analytics, fees
 * from the accountants on-chain (the revenue page's read).
 *
 * The tab, stock and range live in the URL (`/vaults?vault=soeth&range=1y`), so
 * a link pasted into Slack opens exactly that view.
 */

// ---------- Tabs ----------

export interface VaultTabMeta {
  id: VaultStrategyTab;
  label: string;
  /** What the tab's amounts are counted in, for the page's one-line intro. */
  asset: string;
}

export const VAULT_TABS: VaultTabMeta[] = [
  { id: "sousd", label: "soUSD", asset: "USDC" },
  { id: "soeth", label: "soETH", asset: "ETH" },
  { id: "sofuse", label: "soFUSE", asset: "FUSE" },
  { id: "soeur", label: "soEUR", asset: "EURC" },
  { id: "sobtc", label: "soBTC", asset: "WBTC" },
  { id: "stocks", label: "Stocks", asset: "each vault's stock" },
];

/** The tab a request resolves to; an unknown one lands on soUSD, not a blank page. */
export function resolveVaultTab(value: string | null): VaultTabMeta {
  return VAULT_TABS.find((tab) => tab.id === value) ?? VAULT_TABS[0];
}

// ---------- Range ----------

export type VaultRange = "30d" | "90d" | "1y" | "all";

export const VAULT_RANGES: { id: VaultRange; label: string; days: number | null }[] = [
  { id: "30d", label: "30D", days: 30 },
  { id: "90d", label: "90D", days: 90 },
  { id: "1y", label: "1Y", days: 365 },
  { id: "all", label: "All", days: null },
];

export const DEFAULT_VAULT_RANGE: VaultRange = "90d";

export function resolveVaultRange(value: string | null): VaultRange {
  return VAULT_RANGES.find((range) => range.id === value)?.id ?? DEFAULT_VAULT_RANGE;
}

/**
 * First UTC day (`YYYY-MM-DD`) the range shows, or null for all history.
 * Days, not timestamps: the series are bucketed by UTC day in BigQuery.
 */
export function rangeStartDay(range: VaultRange, now: Date = new Date()): string | null {
  const days = VAULT_RANGES.find((r) => r.id === range)?.days ?? null;
  if (days === null) return null;
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1))
  );
  return start.toISOString().slice(0, 10);
}

export function onOrAfter(day: string, start: string | null): boolean {
  return start === null || day.slice(0, 10) >= start;
}

// ---------- API ----------

const BASE = "/admin/v1/vault-strategy";

/** The server's message, not axios's "Request failed with status code 504". */
async function read<T>(path: string): Promise<T> {
  try {
    const response = await api.get<T>(path, { quietErrors: true });
    return response.data;
  } catch (error) {
    throw new Error(describeApiError(error));
  }
}

export const getVaultPositions = (tab: VaultStrategyTab) =>
  read<VaultStrategyPositions>(`${BASE}/${tab}/positions`);

export const getVaultHistory = (tab: VaultStrategyTab) =>
  read<VaultStrategyHistory>(`${BASE}/${tab}/history`);

export const VAULT_STRATEGY_KEYS = {
  positions: (tab: VaultStrategyTab) => ["vault-strategy", tab, "positions"] as const,
  history: (tab: VaultStrategyTab) => ["vault-strategy", tab, "history"] as const,
};

// ---------- Formatting ----------

const CHAIN_NAMES: Record<number, string> = {
  1: "Ethereum",
  122: "Fuse",
  8453: "Base",
};

export function chainLabel(chainId: number | null): string {
  if (chainId === null) return "—";
  return CHAIN_NAMES[chainId] ?? `Chain ${chainId}`;
}

/** An amount in its unit: `$1,234.56` for USD, `1.2345 ETH` otherwise. */
export function formatAmount(value: number | null | undefined, unit: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  if (unit === "USD") return formatUsd(value);
  const digits = tokenFractionDigits(unit);
  return `${formatNumber(value, digits, Math.min(2, digits))} ${unit}`;
}

/** A signed amount, `+12.30 USDC` / `−4.00 USDC`. */
export function formatSignedAmount(value: number | null | undefined, unit: string): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${formatAmount(Math.abs(value), unit)}`;
}

const COMPACT = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

/** Axis ticks: `287K`, `1.2M`, `0.004`. */
export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return "";
  if (value !== 0 && Math.abs(value) < 1) {
    return new Intl.NumberFormat("en-US", { maximumSignificantDigits: 2 }).format(value);
  }
  return COMPACT.format(value);
}

/** A value already in percent (5.66 → `5.66%`), or a dash. */
export function formatPct(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${value.toFixed(digits)}%`;
}

export function formatSignedPct(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${Math.abs(value).toFixed(digits)}%`;
}

/** A share price: enough digits to see the rate move day to day. */
export function formatPrice(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return value.toFixed(6);
}

// ---------- Colour ----------

/**
 * Categorical slots, in the validated order (dataviz reference palette, light
 * surface): adjacent pairs clear the colour-blind and normal-vision floors.
 * Slots 2–5 sit below 3:1 on white, so every chart using them also lists its
 * series with their values in text.
 */
export const SERIES_COLORS = [
  "#257de0",
  "#f47230",
  "#00b894",
  "#f2a600",
  "#ee7fac",
  "#008a17",
  "#6a4ce2",
] as const;

/** The folded remainder: neutral, never a categorical hue. */
export const OTHER_COLOR = "#9ca3af";

/** Money in and money out: the diverging pair's two poles. */
export const FLOW_COLORS = { deposits: "#257de0", withdrawals: "#ec4647" } as const;

// ---------- Performance ----------

/** Lines past this fold into "Other": the palette has seven validated slots. */
export const MAX_PERFORMANCE_SERIES = 7;

export interface PerformanceSeries {
  key: string;
  label: string;
  color: string;
  /** The last day's figures, for the legend table. */
  latest: { date: string; amount: number; value: number; gain: number; gainPct: number | null };
}

export interface PerformanceChart {
  series: PerformanceSeries[];
  /** One row per day: `gain:<key>` and `pct:<key>` per series. */
  rows: Array<Record<string, number | string | null>>;
}

/**
 * Each position's daily gain as chart rows. Positions are ranked by their
 * latest value; the largest keep their own line and colour, the rest are
 * summed into "Other" (gain as a sum, gain % over their summed deposits).
 * Colour follows that ranking, which is fixed for the window shown.
 */
export function buildPerformanceChart(
  points: VaultStrategyPerformancePoint[]
): PerformanceChart {
  const byProtocol = new Map<string, VaultStrategyPerformancePoint[]>();
  for (const point of points) {
    const list = byProtocol.get(point.protocol) ?? [];
    list.push(point);
    byProtocol.set(point.protocol, list);
  }

  const ranked = [...byProtocol.entries()]
    .map(([protocol, list]) => ({ protocol, list, last: list[list.length - 1] }))
    .sort((a, b) => b.last.value - a.last.value || a.protocol.localeCompare(b.protocol));

  const overflow = ranked.length > MAX_PERFORMANCE_SERIES;
  const kept = overflow ? ranked.slice(0, MAX_PERFORMANCE_SERIES - 1) : ranked;
  const folded = overflow ? ranked.slice(MAX_PERFORMANCE_SERIES - 1) : [];

  const keyOf = new Map<string, string>();
  const series: PerformanceSeries[] = kept.map((entry, index) => {
    const key = `s${index}`;
    keyOf.set(entry.protocol, key);
    return {
      key,
      label: entry.protocol,
      color: SERIES_COLORS[index],
      latest: {
        date: entry.last.date,
        amount: entry.last.amount,
        value: entry.last.value,
        gain: entry.last.gain,
        gainPct: entry.last.gainPct,
      },
    };
  });

  const days = [...new Set(points.map((p) => p.date))].sort();
  const rows = days.map((date) => {
    const row: Record<string, number | string | null> = { date };
    let otherAmount = 0;
    let otherGain = 0;
    let otherSeen = false;
    for (const point of points) {
      if (point.date !== date) continue;
      const key = keyOf.get(point.protocol);
      if (key) {
        row[`gain:${key}`] = point.gain;
        row[`pct:${key}`] = point.gainPct;
      } else {
        otherAmount += point.amount;
        otherGain += point.gain;
        otherSeen = true;
      }
    }
    if (folded.length > 0 && otherSeen) {
      row["gain:other"] = otherGain;
      row["pct:other"] = otherAmount === 0 ? null : (otherGain / otherAmount) * 100;
    }
    return row;
  });

  if (folded.length > 0) {
    const amount = folded.reduce((sum, entry) => sum + entry.last.amount, 0);
    const value = folded.reduce((sum, entry) => sum + entry.last.value, 0);
    series.push({
      key: "other",
      label: `Other (${folded.length})`,
      color: OTHER_COLOR,
      latest: {
        date: days[days.length - 1] ?? "",
        amount,
        value,
        gain: value - amount,
        gainPct: amount === 0 ? null : ((value - amount) / amount) * 100,
      },
    });
  }

  return { series, rows };
}
