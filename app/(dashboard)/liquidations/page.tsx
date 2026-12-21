"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronRight,
  Gavel,
  Loader2,
  RefreshCw,
} from "lucide-react";

import ActionsTable from "@/components/liquidations/actions-table";
import PositionDetail from "@/components/liquidations/position-detail";
import ProposeDialog from "@/components/liquidations/propose-dialog";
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
  floatUnitsNeeded,
  formatHealth,
  getLiquidations,
  units,
  usd,
  waitingProposals,
} from "@/lib/liquidations";
import { chainName } from "@/lib/withdraw-queues";
import { CopyableValue } from "@/components/ui/copy-button";
import { formatDateTime, formatUsd, getExplorerAddressUrl } from "@/lib/utils";
import type {
  LiquidationPositionView,
  LiquidationState,
} from "@/types/liquidations";

/** The solver reads every two minutes; refresh a little faster than that. */
const REFRESH_MS = 60_000;
/** While a proposal waits for signatures, follow it more closely. */
const WAITING_REFRESH_MS = 15_000;

type Tab = LiquidationState | "history";

/**
 * Card credit loans on the cash cores (Fuse v2, Base v2, Base v3): their
 * health, the 24-hour grace clock, and the liquidation each would take.
 *
 * The solver service stamps the grace clock with `pokeHealth` when its keeper
 * is on and prices a plan for every loan under 1.0. An operator proposes a
 * liquidatable loan's plan to the Liquidation Safe on its chain; two owners
 * sign and execute it in the Safe app, and the page follows it from there.
 */
export default function LiquidationsPage() {
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["liquidations"],
    queryFn: getLiquidations,
    refetchInterval: (query) =>
      query.state.data?.actions.some((action) => action.status === "proposed")
        ? WAITING_REFRESH_MS
        : REFRESH_MS,
  });
  const [tab, setTab] = useState<Tab | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  // The loan whose proposal is being confirmed, held here rather than in its
  // row: a refresh can move the loan to another tab mid-request.
  const [proposing, setProposing] = useState<LiquidationPositionView | null>(
    null,
  );
  const [proposalBusy, setProposalBusy] = useState(false);
  const endProposal = useCallback(() => setProposing(null), []);
  const now = useNow();

  const counts = useMemo(() => {
    const result = {} as Record<LiquidationState, number>;
    for (const state of STATE_TABS) result[state] = 0;
    for (const position of data?.positions ?? []) result[position.state] += 1;
    return result;
  }, [data]);

  // Open on the most urgent tab that has anything in it, then stay there:
  // a refresh that brings a loan into a more urgent state must not move the
  // view (and close the row an operator is reading).
  const firstTab: LiquidationState =
    STATE_TABS.find((state) => counts[state] > 0) ?? "healthy";
  if (data && tab === null) setTab(firstTab);
  const activeTab: Tab = tab ?? firstTab;
  const rows =
    activeTab === "history"
      ? []
      : (data?.positions ?? []).filter((p) => p.state === activeTab);
  const coreLabel = (key: string) =>
    data?.cores.find((core) => core.key === key)?.label ?? key;
  const waiting = waitingProposals(data?.actions ?? []);
  const settled = (data?.actions ?? []).filter(
    (action) => action.status !== "proposed",
  );
  // The largest float a liquidatable loan on each chain would need, in
  // micro-dollars.
  const largestPlan = (chainId: number): string | null =>
    (data?.positions ?? [])
      .filter((p) => p.chainId === chainId && p.state === "liquidatable")
      .map((p) => p.plan?.floatUsd ?? null)
      .reduce<string | null>(
        (max, value) =>
          value !== null && (max === null || BigInt(value) > BigInt(max))
            ? value
            : max,
        null,
      );

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-16">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Gavel className="mt-1 h-6 w-6 text-indigo-600" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-gray-900">Liquidations</h1>
              {data && !data.proposalsEnabled ? (
                <Badge variant="muted">
                  Read-only: {data.proposalsDisabledReason ?? "proposals off"}
                </Badge>
              ) : null}
              {data && !data.canAct ? (
                <Badge variant="muted">View only</Badge>
              ) : null}
              {data && !data.keeperEnabled ? (
                <Badge variant="warning">
                  Keeper off: grace clocks not stamped
                </Badge>
              ) : null}
            </div>
            <p className="mt-1 max-w-3xl text-sm text-gray-500">
              Every card credit loan and where it stands against its sell line.
              A loan under 1.0 waits 24 hours from its grace stamp before part
              of it can be sold; the plan shows what a liquidation would take,
              lowest (1 + bonus) × threshold first, aiming for health 1.10. A
              proposal goes to the Liquidation Safe, where two owners sign it.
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
                  <span className="font-semibold text-gray-900">
                    {core.label}
                  </span>
                  {core.liquidationsPaused ? (
                    <Badge variant="warning">Liquidations paused</Badge>
                  ) : null}
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-y-1 text-sm">
                  <dt className="text-gray-500">Debt</dt>
                  <dd className="text-right font-medium">
                    {core.totalDebtUsd
                      ? formatUsd(usd(core.totalDebtUsd))
                      : "—"}
                  </dd>
                  <dt className="text-gray-500">Open loans</dt>
                  <dd className="text-right font-medium">
                    {core.openLoanCount}
                  </dd>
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
                {core.liquidator.ready ? (
                  <p className="mt-2 text-xs text-emerald-700">
                    Liquidator ready
                  </p>
                ) : (
                  <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-gray-500">
                    {core.liquidator.problems.map((problem) => (
                      <li key={problem}>{problem}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          {data.safes.length > 0 ? (
            <div className="grid gap-3 md:grid-cols-2">
              {data.safes.map((safe) => {
                const needed = largestPlan(safe.chainId);
                const short =
                  needed !== null &&
                  safe.floatBalance !== null &&
                  safe.repayTokenDecimals !== null &&
                  BigInt(safe.floatBalance) <
                    floatUnitsNeeded(needed, safe.repayTokenDecimals);
                return (
                  <div
                    key={safe.chainId}
                    className="rounded-lg border bg-white p-4 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-gray-900">
                        Liquidation Safe, {chainName(safe.chainId)}
                      </span>
                      {safe.address ? (
                        <CopyableValue
                          value={safe.address}
                          href={getExplorerAddressUrl(
                            safe.address,
                            safe.chainId,
                          )}
                        />
                      ) : (
                        <Badge variant="warning">Not set</Badge>
                      )}
                    </div>
                    {safe.address ? (
                      <dl className="mt-2 grid grid-cols-2 gap-y-1">
                        <dt className="text-gray-500">Float</dt>
                        <dd className="text-right font-medium">
                          {units(safe.floatBalance, safe.repayTokenDecimals)}{" "}
                          {safe.repayTokenSymbol ?? ""}
                        </dd>
                        <dt className="text-gray-500">Largest plan waiting</dt>
                        <dd className="text-right">
                          {needed !== null ? formatUsd(usd(needed)) : "—"}
                        </dd>
                        <dt className="text-gray-500">Safe nonce</dt>
                        <dd className="text-right">{safe.nonce ?? "—"}</dd>
                      </dl>
                    ) : null}
                    {short ? (
                      <p className="mt-2 text-xs text-red-700">
                        The float is smaller than the largest liquidatable plan:
                        top it up from the treasury before proposing.
                      </p>
                    ) : null}
                    {safe.error ? (
                      <p className="mt-2 text-xs text-red-700">{safe.error}</p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : null}

          {waiting.length > 0 ? (
            <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-4">
              <h2 className="text-sm font-semibold text-amber-900">
                Waiting in the Safe ({waiting.length})
              </h2>
              <p className="text-xs text-amber-900">
                Signed and executed in the Safe app. A stale one would revert
                now and holds its nonce: propose that loan again to replace it
                at its nonce, or, if no new proposal is wanted, reject it in the
                Safe (an on-chain rejection uses up the nonce).
              </p>
              <ActionsTable actions={waiting} coreLabel={coreLabel} now={now} />
            </div>
          ) : null}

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
            <button
              type="button"
              onClick={() => {
                setTab("history");
                setOpen(null);
              }}
              className={`rounded-full border px-3 py-1 text-sm ${
                activeTab === "history"
                  ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                  : "bg-white text-gray-600 hover:bg-gray-50"
              }`}
            >
              History <span className="text-gray-400">{settled.length}</span>
            </button>
          </div>
          <p className="text-sm text-gray-500">
            {activeTab === "history"
              ? "Every proposal that executed, was replaced or was dropped, most recent first."
              : STATE_HELP[activeTab]}
          </p>

          {activeTab === "history" ? (
            settled.length === 0 ? (
              <p className="rounded-md border bg-white py-12 text-center text-sm text-gray-500">
                No liquidation has been proposed yet.
              </p>
            ) : (
              <ActionsTable actions={settled} coreLabel={coreLabel} now={now} />
            )
          ) : rows.length === 0 ? (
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
                            <button
                              type="button"
                              aria-expanded={expanded}
                              aria-controls={`loan-${key}`}
                              aria-label={`${expanded ? "Hide" : "Show"} the loan of Safe ${position.safe} on ${coreLabel(position.coreKey)}`}
                              className="rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                              onClick={(event) => {
                                // The row's own click would toggle it back.
                                event.stopPropagation();
                                setOpen(expanded ? null : key);
                              }}
                            >
                              {expanded ? (
                                <ChevronDown className="h-4 w-4" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </button>
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {position.safe.slice(0, 6)}…
                            {position.safe.slice(-4)}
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
                              : (position.blockers[0] ?? "—")}
                          </TableCell>
                        </TableRow>
                        {expanded ? (
                          <TableRow id={`loan-${key}`}>
                            <TableCell colSpan={8} className="p-0">
                              <PositionDetail
                                position={position}
                                now={now}
                                core={data.cores.find(
                                  (core) => core.key === position.coreKey,
                                )}
                                safe={data.safes.find(
                                  (safe) => safe.chainId === position.chainId,
                                )}
                                actions={data.actions.filter(
                                  (action) =>
                                    action.coreKey === position.coreKey &&
                                    action.safe.toLowerCase() ===
                                      position.safe.toLowerCase(),
                                )}
                                canAct={data.canAct}
                                proposalsEnabled={data.proposalsEnabled}
                                proposalsDisabledReason={
                                  data.proposalsDisabledReason
                                }
                                coreLabel={coreLabel}
                                proposalBusy={proposalBusy}
                                onPropose={setProposing}
                              />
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

          <ProposeDialog
            target={proposing}
            data={data}
            onDone={endProposal}
            onBusyChange={setProposalBusy}
          />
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
