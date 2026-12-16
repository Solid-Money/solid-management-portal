"use client";

import { useCallback, useId, useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  keepPreviousData,
  useIsFetching,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  RefreshCw,
} from "lucide-react";

import { AnalyticsKpiCard } from "@/components/analytics/kpi-card";
import { SwapsChart } from "@/components/swaps/swaps-chart";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import UserLink from "@/components/user-link";
import { chainName } from "@/lib/app-performance";
import { percentChange, RANGE_PRESETS, rangeLabel } from "@/lib/errors";
import {
  BUCKET_LABELS,
  errorLookupHref,
  formatRate,
  getSwaps,
  getSwapStats,
  parseSwapFilters,
  rateChange,
  SWAP_KEYS,
  SWAP_LIST_PAGE_SIZE,
  SWAP_LIST_STATUSES,
  swapErrorRef,
  swapFiltersQuery,
  type SwapBreakdownRow,
  type SwapFilters,
  type SwapStats,
} from "@/lib/swaps";
import {
  cn,
  formatDateTime,
  formatNumber,
  getExplorerTxUrl,
  tokenFractionDigits,
} from "@/lib/utils";
import type { AdminActivity } from "@/types";

const SELECT_CLASS =
  "block h-9 rounded-md border border-gray-300 bg-white px-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500";

const count = (value?: number) =>
  value === undefined ? undefined : formatNumber(value, 0, 0);

/** Filters live in the URL, so a view of "failed swaps, last 30 days" can be pasted. */
function useSwapFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const filters = useMemo(() => parseSwapFilters(searchParams), [searchParams]);

  const update = useCallback(
    (next: Partial<SwapFilters>) => {
      const query = swapFiltersQuery({ ...filters, ...next });
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [filters, pathname, router]
  );

  return { filters, update };
}

export default function SwapsPage() {
  const { filters, update } = useSwapFilters();
  const rangeId = useId();
  const queryClient = useQueryClient();

  // No placeholder data: another period's numbers would sit under this
  // period's label until the request lands. Same-period refetches keep theirs.
  const stats = useQuery({
    queryKey: SWAP_KEYS.stats(filters.range),
    queryFn: () => getSwapStats(filters.range),
    refetchInterval: 60_000,
  });
  const refreshing = useIsFetching({ queryKey: SWAP_KEYS.all }) > 0;

  const scope = rangeLabel(filters.range);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <label
            htmlFor={rangeId}
            className="mb-1 block text-xs font-medium text-gray-500"
          >
            Period
          </label>
          <select
            id={rangeId}
            value={filters.range}
            onChange={(event) =>
              update({
                range:
                  RANGE_PRESETS.find((preset) => preset.id === event.target.value)
                    ?.id ?? filters.range,
                page: 1,
              })
            }
            className={SELECT_CLASS}
          >
            {RANGE_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          // The stats and the list together, so a swap that has since
          // succeeded leaves the Failed tab when the tiles say it did.
          onClick={() =>
            queryClient.invalidateQueries({ queryKey: SWAP_KEYS.all })
          }
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 text-sm text-gray-700 hover:bg-gray-50"
        >
          <RefreshCw
            className={cn("h-4 w-4", refreshing && "animate-spin")}
            aria-hidden
          />
          Refresh
        </button>
      </div>

      {stats.isError && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Couldn&apos;t load swap stats. The admin API may not have the
          swap stats endpoint yet.
        </div>
      )}

      <SwapKpis stats={stats.data} scope={scope} />

      <Card>
        <CardHeader>
          <CardTitle>Swaps over time</CardTitle>
          <CardDescription>
            {scope}, {stats.data ? BUCKET_LABELS[stats.data.bucket] : "…"}, by
            outcome.{" "}
            {stats.data?.bucket === "1d"
              ? "Days are UTC."
              : "Times are your local time."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {stats.data ? (
            <SwapsChart series={stats.data.series} bucket={stats.data.bucket} />
          ) : (
            <div className="flex h-[280px] items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            </div>
          )}
        </CardContent>
      </Card>

      <FailureReasons stats={stats.data} scope={scope} />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Breakdown
          title="By pair"
          description={`${scope}: the pairs that fail most, then the busiest`}
          keyLabel="Pair"
          rows={stats.data?.pairs}
        />
        <Breakdown
          title="By chain"
          description={`${scope}: where the swap was sent from`}
          keyLabel="Chain"
          rows={stats.data?.chains}
          formatKey={(key) =>
            /^\d+$/.test(key) ? chainName(Number(key)) : key
          }
        />
      </div>

      <SwapList filters={filters} update={update} />
    </div>
  );
}

// --- Tiles ------------------------------------------------------------------

function SwapKpis({ stats, scope }: { stats?: SwapStats; scope: string }) {
  const totalChange =
    stats && percentChange(stats.totals.total, stats.previous.total);
  const failedChange =
    stats && percentChange(stats.totals.failed, stats.previous.failed);
  const rate =
    stats && rateChange(stats.totals.successRate, stats.previous.successRate);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <AnalyticsKpiCard
        title="Swaps"
        value={count(stats?.totals.total)}
        scope={
          stats
            ? `${scope}, by ${formatNumber(stats.totals.users, 0, 0)} users`
            : scope
        }
        change={totalChange?.label}
        trend={totalChange?.trend}
      />
      <AnalyticsKpiCard
        title="Success rate"
        value={stats ? formatRate(stats.totals.successRate) : undefined}
        scope={`${scope}, of swaps that finished`}
        change={rate?.label}
        trend={rate?.trend}
      />
      <AnalyticsKpiCard
        title="Failed"
        value={count(stats?.totals.failed)}
        scope={
          stats
            ? `${scope}, ${formatNumber(stats.totals.usersWithFailure, 0, 0)} users affected`
            : scope
        }
        change={failedChange?.label}
        trend={failedChange?.trend}
        invertTrendColor
        className={stats?.totals.failed ? "border-red-200" : undefined}
      />
      <AnalyticsKpiCard
        title="Stuck pending"
        value={count(stats?.totals.stuckPending)}
        scope={
          stats
            ? `${scope}, pending over an hour (${formatNumber(stats.totals.pending, 0, 0)} pending in all)`
            : scope
        }
        className={stats?.totals.stuckPending ? "border-amber-200" : undefined}
      />
    </div>
  );
}

// --- Failure reasons --------------------------------------------------------

function FailureReasons({
  stats,
  scope,
}: {
  stats?: SwapStats;
  scope: string;
}) {
  const reasons = stats?.failureReasons;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Why swaps failed</CardTitle>
        <CardDescription>
          {scope}: the failure text the app recorded, with hashes folded so the
          same cause groups together. Open a Ref to see that failure in Error
          Lookup.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!reasons ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
          </div>
        ) : reasons.length === 0 ? (
          <p className="py-4 text-sm text-gray-500">No failed swaps. 🎉</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reason</TableHead>
                <TableHead className="text-right">Failures</TableHead>
                <TableHead className="text-right">Users</TableHead>
                <TableHead>Last seen</TableHead>
                <TableHead>Latest Ref</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reasons.map((row) => (
                <TableRow key={row.reason}>
                  <TableCell className="max-w-xl whitespace-normal break-words text-sm text-gray-900">
                    {row.reason}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatNumber(row.count, 0, 0)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatNumber(row.users, 0, 0)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-gray-500">
                    {formatDateTime(row.lastSeen)}
                  </TableCell>
                  <TableCell>
                    {row.sampleErrorRef ? (
                      <Link
                        href={errorLookupHref(row.sampleErrorRef)}
                        className="font-mono text-xs text-indigo-600 hover:underline"
                      >
                        {row.sampleErrorRef}
                      </Link>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

// --- Pair and chain breakdowns ---------------------------------------------

function Breakdown({
  title,
  description,
  keyLabel,
  rows,
  formatKey = (key) => key,
}: {
  title: string;
  description: string;
  keyLabel: string;
  rows?: SwapBreakdownRow[];
  formatKey?: (key: string) => string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {!rows ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
          </div>
        ) : rows.length === 0 ? (
          <p className="py-4 text-sm text-gray-500">No swaps in this period.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{keyLabel}</TableHead>
                <TableHead className="text-right">Swaps</TableHead>
                <TableHead className="text-right">Failed</TableHead>
                <TableHead className="text-right">Pending</TableHead>
                <TableHead className="text-right">Success rate</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const finished = row.success + row.failed;
                return (
                  <TableRow key={row.key}>
                    <TableCell className="text-sm text-gray-900">
                      {formatKey(row.key)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatNumber(row.total, 0, 0)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right tabular-nums",
                        row.failed > 0 && "font-medium text-red-600"
                      )}
                    >
                      {formatNumber(row.failed, 0, 0)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-gray-500">
                      {formatNumber(row.pending, 0, 0)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatRate(finished ? row.success / finished : null)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

// --- The swaps themselves ---------------------------------------------------

const STATUS_VARIANT: Record<string, "success" | "danger" | "warning" | "muted"> =
  {
    success: "success",
    failed: "danger",
    cancelled: "danger",
    expired: "danger",
    refunded: "danger",
    pending: "warning",
    processing: "warning",
  };

function SwapList({
  filters,
  update,
}: {
  filters: SwapFilters;
  update: (next: Partial<SwapFilters>) => void;
}) {
  // The last page stays up, dimmed, while the next loads; its total is not
  // shown under the new filters' label.
  const { data, isLoading, isError, isFetching, isPlaceholderData } =
    useQuery({
      queryKey: SWAP_KEYS.list(filters.range, filters.status, filters.page),
      queryFn: () => getSwaps(filters.range, filters.status, filters.page),
      placeholderData: keepPreviousData,
    });

  const totalPages = data?.meta.totalPages ?? 1;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>Swaps</CardTitle>
            <CardDescription>
              {rangeLabel(filters.range)}, newest first
              {data && !isPlaceholderData
                ? `: ${formatNumber(data.meta.total, 0, 0)} swaps`
                : ""}
            </CardDescription>
          </div>
          <div
            role="tablist"
            aria-label="Swap status"
            className="inline-flex rounded-md border border-gray-200 bg-gray-50 p-0.5"
          >
            {SWAP_LIST_STATUSES.map((status) => (
              <button
                key={status.id}
                type="button"
                role="tab"
                aria-selected={filters.status === status.id}
                onClick={() => update({ status: status.id, page: 1 })}
                className={cn(
                  "rounded px-3 py-1 text-sm",
                  filters.status === status.id
                    ? "bg-white font-medium text-gray-900 shadow-sm"
                    : "text-gray-600 hover:text-gray-900"
                )}
              >
                {status.label}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isError ? (
          <p className="py-4 text-sm text-red-600">Couldn&apos;t load swaps.</p>
        ) : isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
          </div>
        ) : !data?.data.length ? (
          <p className="py-4 text-sm text-gray-500">
            No swaps match this period and status.
          </p>
        ) : (
          <div className={cn(isFetching && "opacity-60 transition-opacity")}>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>User</TableHead>
                  <TableHead>Swap</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Chain</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.data.map((swap) => (
                  <SwapRow key={swap._id} swap={swap} />
                ))}
              </TableBody>
            </Table>
            <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
              <span>
                Page {filters.page} of {Math.max(1, totalPages)} ·{" "}
                {SWAP_LIST_PAGE_SIZE} per page
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={filters.page <= 1}
                  onClick={() => update({ page: filters.page - 1 })}
                  className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2 py-1 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden /> Newer
                </button>
                <button
                  type="button"
                  disabled={filters.page >= totalPages}
                  onClick={() => update({ page: filters.page + 1 })}
                  className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2 py-1 disabled:opacity-40"
                >
                  Older <ChevronRight className="h-4 w-4" aria-hidden />
                </button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function SwapRow({ swap }: { swap: AdminActivity }) {
  const errorRef = swapErrorRef(swap.metadata);
  const amount = Number(swap.amount);
  return (
    <TableRow>
      <TableCell className="whitespace-nowrap text-sm text-gray-500">
        {formatDateTime(swap.createdAt)}
      </TableCell>
      <TableCell className="text-sm">
        <UserLink userId={swap.user?._id} username={swap.user?.username} />
      </TableCell>
      <TableCell className="text-sm text-gray-900">
        {swap.shortTitle ?? swap.title ?? "Swap"}
        {swap.hash && (
          <a
            href={getExplorerTxUrl(swap.hash, swap.chainId)}
            target="_blank"
            rel="noopener noreferrer"
            className="ml-1.5 inline-flex align-middle text-gray-400 hover:text-indigo-600"
            title="Open the transaction"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        )}
      </TableCell>
      <TableCell className="whitespace-nowrap text-right tabular-nums text-sm">
        {Number.isFinite(amount)
          ? formatNumber(amount, tokenFractionDigits(swap.symbol))
          : swap.amount}{" "}
        <span className="text-gray-500">{swap.symbol}</span>
      </TableCell>
      <TableCell className="whitespace-nowrap text-sm text-gray-600">
        {swap.chainId ? chainName(swap.chainId) : "—"}
      </TableCell>
      <TableCell>
        <Badge variant={STATUS_VARIANT[swap.status] ?? "muted"}>
          {swap.status}
        </Badge>
      </TableCell>
      <TableCell className="max-w-md whitespace-normal break-words text-xs text-gray-600">
        {swap.failureReason ?? (swap.status === "success" ? "" : "—")}
        {errorRef && (
          <Link
            href={errorLookupHref(errorRef)}
            className="ml-1.5 font-mono text-indigo-600 hover:underline"
          >
            {errorRef}
          </Link>
        )}
      </TableCell>
    </TableRow>
  );
}
