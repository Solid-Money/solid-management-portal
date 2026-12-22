"use client";

import { useCallback } from "react";
import { AlertTriangle } from "lucide-react";
import { useAnalyticsFilters } from "@/components/analytics/analytics-filters";
import { formatNumber } from "@/lib/utils";
import {
  CREDIT_CORE_LABELS,
  type CreditCoreKey,
  type CreditSourceStatus,
} from "@/types/credit-analytics";

/** A subgraph more than this far behind is called out as stale. */
const STALE_AFTER_SECONDS = 30 * 60;

/**
 * The header's window as the credit endpoints take it: dates only.
 *
 * Built here rather than with the shared `queryString()` so the rail, country
 * and tier filters, which mean nothing to the credit book, do not split the
 * query cache.
 */
export function useCreditRange() {
  const { filters } = useAnalyticsFilters();
  const queryString = useCallback(
    () =>
      new URLSearchParams({
        startDate: filters.startDate,
        endDate: filters.endDate,
      }).toString(),
    [filters.startDate, filters.endDate]
  );
  return {
    queryString,
    scope: `${filters.startDate} to ${filters.endDate}`,
  };
}

/** Higher is worse: a core left out beats one with errors beats one behind. */
function severity(source: CreditSourceStatus): number {
  if (!source.ok) return 3;
  if (source.hasIndexingErrors) return 2;
  return source.lagSeconds != null && source.lagSeconds > STALE_AFTER_SECONDS ? 1 : 0;
}

function problemLine(source: CreditSourceStatus): string | null {
  const label = CREDIT_CORE_LABELS[source.core];
  switch (severity(source)) {
    case 3:
      return `${label}: not included (${source.error ?? "unavailable"})`;
    case 2:
      return `${label}: the subgraph has indexing errors`;
    case 1:
      return `${label}: indexed up to ${Math.round((source.lagSeconds ?? 0) / 60)} min ago`;
    default:
      return null;
  }
}

/**
 * Which cores' figures are missing or stale.
 *
 * Every figure on the tab is summed across cores, so a chain whose subgraph is
 * down would silently shrink the totals. This says which cores are left out,
 * and renders nothing when all are current.
 *
 * Takes the sources of every request the view renders: they refresh on their
 * own schedules, so one can have reached a core the other could not. Each core
 * is reported once, at its worst status across them.
 */
export function SourcesNotice({
  sources,
}: {
  sources: Array<CreditSourceStatus[] | undefined>;
}) {
  const worst = new Map<CreditCoreKey, CreditSourceStatus>();
  for (const source of sources.flatMap((list) => list ?? [])) {
    const seen = worst.get(source.core);
    if (
      !seen ||
      severity(source) > severity(seen) ||
      (severity(source) === severity(seen) && (source.lagSeconds ?? 0) > (seen.lagSeconds ?? 0))
    ) {
      worst.set(source.core, source);
    }
  }
  const problems = [...worst.values()]
    .map(problemLine)
    .filter((line): line is string => line !== null);
  if (problems.length === 0) return null;

  return (
    <div className="flex gap-3 rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div>
        <p className="font-medium">Some cores are missing or behind, so totals may be low.</p>
        <ul className="mt-1 list-disc pl-5">
          {problems.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/**
 * Why a request has nothing to show, when it failed before any data arrived.
 * Null while loading or once data is in (a failed refetch keeps the last data).
 */
export function loadFailure(query: { data?: unknown; error: unknown }): string | null {
  if (query.data !== undefined || !query.error) return null;
  return query.error instanceof Error ? query.error.message : "The analytics service may be unavailable.";
}

export function CoreLabel({ core }: { core: CreditCoreKey }) {
  return <span className="whitespace-nowrap">{CREDIT_CORE_LABELS[core]}</span>;
}

/** Whole tokens, with enough decimals for a BTC-sized unit and no more for a dollar one. */
export function formatTokens(amount: number): string {
  const abs = Math.abs(amount);
  const digits = abs >= 1000 ? 0 : abs >= 1 ? 2 : abs >= 0.0001 ? 6 : 8;
  return formatNumber(amount, digits, 0);
}

/** `0x1234…abcd`. */
export function shortAddress(address: string): string {
  return address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address;
}
