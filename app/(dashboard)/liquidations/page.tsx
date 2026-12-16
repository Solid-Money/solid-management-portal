"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Gavel, Loader2, RefreshCw } from "lucide-react";

import PositionDetail from "@/components/liquidations/position-detail";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  STATE_HELP,
  STATE_LABEL,
  STATE_TABS,
  STATE_VARIANT,
  formatCountdown,
  formatHealth,
  getLiquidations,
  usd,
} from "@/lib/liquidations";
import { chainName } from "@/lib/withdraw-queues";
import { formatDateTime, formatUsd } from "@/lib/utils";
import type { LiquidationState } from "@/types/liquidations";

/** The solver reads every two minutes; refresh a little faster than that. */
const REFRESH_MS = 60_000;

/**
 * Card credit loans on the cash cores (Fuse v2, Base v2, Base v3): their
 * health, the 24-hour grace clock, and the liquidation each would take.
 *
 * Phase 1 only watches. The solver service stamps the grace clock with
 * `pokeHealth` when its keeper is on, and prices a plan for every loan under
 * 1.0; proposing that plan to the Liquidation Safe comes next.
 */
export default function LiquidationsPage() {
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["liquidations"],
    queryFn: getLiquidations,
    refetchInterval: REFRESH_MS,
  });
  const [tab, setTab] = useState<LiquidationState | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const now = useNow();

  const counts = useMemo(() => {
    const result = {} as Record<LiquidationState, number>;
    for (const state of STATE_TABS) result[state] = 0;
    for (const position of data?.positions ?? []) result[position.state] += 1;
    return result;
  }, [data]);

  // Open on the most urgent tab that has anything in it.
  const activeTab: LiquidationState =
    tab ?? STATE_TABS.find((state) => counts[state] > 0) ?? "healthy";
  const rows = (data?.positions ?? []).filter((p) => p.state === activeTab);
  const coreLabel = (key: string) =>
    data?.cores.find((core) => core.key === key)?.label ?? key;

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-16">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Gavel className="mt-1 h-6 w-6 text-indigo-600" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-gray-900">Liquidations</h1>
              <Badge variant="muted">Read-only</Badge>
              {data && !data.keeperEnabled ? (
                <Badge variant="warning">Keeper off: grace clocks not stamped</Badge>
              ) : null}
            </div>
            <p className="mt-1 max-w-3xl text-sm text-gray-500">
              Every card credit loan and where it stands against its sell line.
              A loan under 1.0 waits 24 hours from its grace stamp before part
              of it can be sold; the plan shows what a liquidation would take,
              lowest (1 + bonus) × threshold first, aiming for health 1.10.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs text-gray-500">
          {data ? <span>Read {formatDateTime(data.checkedAt)}</span> : null}
          <Button
            variant="outline"
            size="sm"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            <RefreshCw className={isFetching ? "animate-spin" : undefined} />
            Refresh
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-24 text-sm text-gray-500">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-600" /> Reading
          the cash cores…
        </div>
      ) : !data ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          Could not load liquidations
          {error instanceof Error ? `: ${error.message}` : ""}.
        </p>
      ) : (
        <>
          {error ? (
            <p className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              The latest refresh failed
              {error instanceof Error ? ` (${error.message})` : ""}: showing the
              read from {formatDateTime(data.checkedAt)}.
            </p>
          ) : null}

          <div className="grid gap-3 md:grid-cols-3">
            {data.cores.map((core) => (
              <div key={core.key} className="rounded-lg border bg-white p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-gray-900">{core.label}</span>
                  {core.liquidationsPaused ? (
                    <Badge variant="warning">Liquidations paused</Badge>
                  ) : null}
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-y-1 text-sm">
                  <dt className="text-gray-500">Debt</dt>
                  <dd className="text-right font-medium">
                    {core.totalDebtUsd ? formatUsd(usd(core.totalDebtUsd)) : "—"}
                  </dd>
                  <dt className="text-gray-500">Open loans</dt>
                  <dd className="text-right font-medium">{core.openLoanCount}</dd>
                  <dt className="text-gray-500">Ever borrowed</dt>
                  <dd className="text-right">{core.borrowerCount}</dd>
                </dl>
                <p className="mt-2 text-xs text-gray-500">
                  {core.readAt
                    ? `Read ${formatDateTime(core.readAt)}`
                    : "Not read yet"}
                  {core.lastIndexedBlock
                    ? ` · indexed to block ${core.lastIndexedBlock.toLocaleString()}`
                    : ""}
                </p>
                {core.error ? (
                  <p className="mt-2 text-xs text-red-700">
                    Last read failed: {core.error}
                  </p>
                ) : null}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {STATE_TABS.map((state) => (
              <button
                key={state}
                type="button"
                onClick={() => {
                  setTab(state);
                  setOpen(null);
                }}
                className={`rounded-full border px-3 py-1 text-sm ${
                  state === activeTab
                    ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                    : "bg-white text-gray-600 hover:bg-gray-50"
                }`}
              >
                {STATE_LABEL[state]}{" "}
                <span className="text-gray-400">{counts[state]}</span>
              </button>
            ))}
          </div>
          <p className="text-sm text-gray-500">{STATE_HELP[activeTab]}</p>

          {rows.length === 0 ? (
            <p className="rounded-md border bg-white py-12 text-center text-sm text-gray-500">
              No loans in this state.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border bg-white">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8" />
                    <TableHead>Safe</TableHead>
                    <TableHead>Core</TableHead>
                    <TableHead className="text-right">Debt</TableHead>
                    <TableHead className="text-right">Locked</TableHead>
                    <TableHead className="text-right">Health</TableHead>
                    <TableHead>Grace</TableHead>
                    <TableHead>Plan</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((position) => {
                    const key = `${position.coreKey}:${position.safe}`;
                    const expanded = open === key;
                    const first = position.plan?.calls[0];
                    return (
                      <Fragment key={key}>
                        <TableRow
                          className="cursor-pointer"
                          onClick={() => setOpen(expanded ? null : key)}
                        >
                          <TableCell>
                            {expanded ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {position.safe.slice(0, 6)}…{position.safe.slice(-4)}
                          </TableCell>
                          <TableCell className="text-sm">
                            {coreLabel(position.coreKey)}
                            <span className="ml-1 text-xs text-gray-400">
                              {chainName(position.chainId)}
                            </span>
                          </TableCell>
                          <TableCell className="text-right">
                            {formatUsd(usd(position.debtUsd))}
                          </TableCell>
                          <TableCell className="text-right">
                            {formatUsd(usd(position.lockedValueUsd))}
                          </TableCell>
                          <TableCell className="text-right">
                            <Badge variant={STATE_VARIANT[position.state]}>
                              {formatHealth(position.healthWad)}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm">
                            {position.graceEndsAt
                              ? position.graceEndsAt > now
                                ? `Ends in ${formatCountdown(position.graceEndsAt - now)}`
                                : "Over"
                              : position.staleStamp
                                ? "Stale stamp"
                                : "—"}
                          </TableCell>
                          <TableCell className="text-sm text-gray-700">
                            {first
                              ? `Repay ${formatUsd(usd(position.plan!.totalRepayUsd))} from ${first.symbol}${
                                  position.plan!.calls.length > 1
                                    ? ` (+${position.plan!.calls.length - 1} calls)`
                                    : ""
                                }, health → ${formatHealth(position.plan!.healthAfterWad)}`
                              : position.blockers[0] ?? "—"}
                          </TableCell>
                        </TableRow>
                        {expanded ? (
                          <TableRow>
                            <TableCell colSpan={8} className="p-0">
                              <PositionDetail position={position} now={now} />
                            </TableCell>
                          </TableRow>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Unix seconds, ticking every 30 s for the grace countdowns. */
function useNow(): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}
