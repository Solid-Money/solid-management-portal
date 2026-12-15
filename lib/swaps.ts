import api from "@/lib/api";
import {
  isRangePreset,
  resolveRange,
  type RangePreset,
  type TimeWindow,
} from "@/lib/errors";
import { formatDateTime, formatNumber } from "@/lib/utils";
import type { AdminActivitiesResponse } from "@/types";

/**
 * The Activity → Swaps page: how swaps went over a window.
 *
 * Every swap is an activity of type `swap`. Statuses fold into three outcomes
 * the same way accounts-service folds them (`swap-stats.ts` there): success,
 * failed (failed, cancelled, expired, refunded) and pending (still in flight,
 * or never settled).
 */

// --- Stats (mirrors SwapStats in solid-backend) -----------------------------

export interface SwapOutcomeCounts {
  total: number;
  success: number;
  failed: number;
  pending: number;
}

export type SwapStatsBucket = "5m" | "1h" | "6h" | "1d";

export interface SwapStatsPoint extends SwapOutcomeCounts {
  start: string;
}

export interface SwapFailureReason {
  reason: string;
  count: number;
  users: number;
  lastSeen: string;
  sampleErrorRef: string | null;
}

export interface SwapBreakdownRow extends SwapOutcomeCounts {
  key: string;
}

export interface SwapStats {
  from: string;
  to: string;
  bucket: SwapStatsBucket;
  totals: SwapOutcomeCounts & {
    successRate: number | null;
    users: number;
    usersWithFailure: number;
    stuckPending: number;
  };
  previous: SwapOutcomeCounts & { successRate: number | null };
  series: SwapStatsPoint[];
  failureReasons: SwapFailureReason[];
  pairs: SwapBreakdownRow[];
  chains: SwapBreakdownRow[];
}

// --- Filters ----------------------------------------------------------------

/** Which swaps the list shows. Failed first: that is what the page is for. */
export const SWAP_LIST_STATUSES = [
  { id: "failed", label: "Failed" },
  { id: "pending", label: "Pending" },
  { id: "success", label: "Successful" },
  { id: "all", label: "All" },
] as const;

export type SwapListStatus = (typeof SWAP_LIST_STATUSES)[number]["id"];

export const DEFAULT_SWAP_LIST_STATUS: SwapListStatus = "failed";

/** Swaps run all day, every day: a week shows a trend without hiding today. */
export const DEFAULT_SWAP_RANGE: RangePreset = "7d";

export interface SwapFilters {
  range: RangePreset;
  status: SwapListStatus;
  page: number;
}

const isSwapListStatus = (value: unknown): value is SwapListStatus =>
  SWAP_LIST_STATUSES.some((status) => status.id === value);

export function parseSwapFilters(params: URLSearchParams): SwapFilters {
  const range = params.get("range");
  const status = params.get("status");
  const page = Math.floor(Number(params.get("page")));
  return {
    range: isRangePreset(range) ? range : DEFAULT_SWAP_RANGE,
    status: isSwapListStatus(status) ? status : DEFAULT_SWAP_LIST_STATUS,
    page: Number.isFinite(page) && page > 1 ? page : 1,
  };
}

/** The query string for `filters`, leaving out every default. */
export function swapFiltersQuery(filters: SwapFilters): string {
  const params = new URLSearchParams();
  if (filters.range !== DEFAULT_SWAP_RANGE) params.set("range", filters.range);
  if (filters.status !== DEFAULT_SWAP_LIST_STATUS) {
    params.set("status", filters.status);
  }
  if (filters.page > 1) params.set("page", String(filters.page));
  return params.toString();
}

// --- Queries ----------------------------------------------------------------

export const SWAP_LIST_PAGE_SIZE = 25;

export const SWAP_KEYS = {
  all: ["swaps"] as const,
  stats: (range: RangePreset) => ["swaps", "stats", range] as const,
  list: (range: RangePreset, status: SwapListStatus, page: number) =>
    ["swaps", "list", range, status, page] as const,
};

/** The window is resolved per request, so a refetch an hour later moves with it. */
export const getSwapStats = async (range: RangePreset): Promise<SwapStats> => {
  const window: TimeWindow = resolveRange(range);
  const res = await api.get<SwapStats>("/admin/v1/activities/swaps/stats", {
    params: window,
  });
  return res.data;
};

export const getSwaps = async (
  range: RangePreset,
  status: SwapListStatus,
  page: number
): Promise<AdminActivitiesResponse> => {
  const window = resolveRange(range);
  const res = await api.get<AdminActivitiesResponse>("/admin/v1/activities", {
    params: {
      type: "swap",
      ...(status !== "all" && { status }),
      from: window.from,
      to: window.to,
      page,
      limit: SWAP_LIST_PAGE_SIZE,
      sort: "createdAt",
      order: "desc",
    },
  });
  return res.data;
};

// --- Presentation -----------------------------------------------------------

export const SWAP_OUTCOME_COLORS = {
  success: "#10b981", // emerald-500
  failed: "#ef4444", // red-500
  pending: "#f59e0b", // amber-500
} as const;

export const SWAP_OUTCOME_LABELS = {
  success: "Successful",
  failed: "Failed",
  pending: "Pending",
} as const;

/** A share as a percentage; a dash when there is nothing to divide. */
export function formatRate(rate: number | null | undefined, digits = 1): string {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return "—";
  return `${formatNumber(rate * 100, digits, digits)}%`;
}

/**
 * The success rate's move against the previous window, in percentage points:
 * a rate going from 95% to 90% is "−5 pts", not "−5.3%".
 */
export function rateChange(
  current: number | null,
  previous: number | null
): { label: string; trend: "up" | "down" | "flat" } | null {
  if (current === null || previous === null) return null;
  const points = Math.round((current - previous) * 1000) / 10;
  if (points === 0) return { label: "0 pts", trend: "flat" };
  return {
    label: `${points > 0 ? "+" : "−"}${formatNumber(Math.abs(points), 1, 1)} pts`,
    trend: points > 0 ? "up" : "down",
  };
}

/** A bucket's start, as short as its width allows: "14:00", "Dec 6 18:00", "Dec 6". */
export function formatBucket(
  start: string,
  bucket: SwapStatsBucket,
  { long = false }: { long?: boolean } = {}
): string {
  if (bucket === "1d") {
    // Day buckets start at UTC midnight: read in local time west of UTC,
    // every bar would carry the day before's date.
    return formatDateTime(start, {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
      ...(long && { year: "numeric" }),
    });
  }
  if (bucket === "5m" && !long) {
    return formatDateTime(start, { hour: "2-digit", minute: "2-digit" });
  }
  return formatDateTime(start, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const BUCKET_LABELS: Record<SwapStatsBucket, string> = {
  "5m": "per 5 minutes",
  "1h": "per hour",
  "6h": "per 6 hours",
  "1d": "per day",
};

/** The Ref the app showed on a failed swap's error screen, when it recorded one. */
export function swapErrorRef(
  metadata: Record<string, unknown> | undefined
): string | null {
  const ref = metadata?.errorRef;
  return typeof ref === "string" && ref.trim() ? ref : null;
}

export const errorLookupHref = (ref: string) =>
  `/error-lookup?ref=${encodeURIComponent(ref)}`;
