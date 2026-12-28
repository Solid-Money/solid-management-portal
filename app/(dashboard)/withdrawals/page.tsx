"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowDownToLine, Loader2, RefreshCw } from "lucide-react";

import MoveFundsPanel from "@/components/withdraw-queues/move-funds-panel";
import QueueCard from "@/components/withdraw-queues/queue-card";
import { WITHDRAW_QUEUES_KEY } from "@/components/withdraw-queues/query-keys";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils";
import { getWithdrawQueues, vaultFundsByToken } from "@/lib/withdraw-queues";

/** While a withdraw or bridge runs, refresh often enough to see it end. */
const ACTIVE_REFRESH_MS = 15_000;
const IDLE_REFRESH_MS = 60_000;

/**
 * Earn withdrawals, paid on demand. Each queue shows what its users are owed
 * and whether the vault on that chain holds enough to pay them. When it does,
 * Propose reads the queue again, runs the solve against the chain from the
 * Safe, and proposes it for signatures. When it does not, the page offers the
 * protocols to withdraw from and the idle funds to bridge. Below the queues,
 * each vault spread over several chains can move idle funds between them at
 * any time.
 *
 * Solves are no longer proposed on a timer: a batch that waited hours for a
 * signer reverted whole when any user cancelled in the meantime.
 */
export default function WithdrawalsPage() {
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: WITHDRAW_QUEUES_KEY,
    queryFn: getWithdrawQueues,
    refetchInterval: (query) =>
      query.state.data?.queues.some((q) =>
        q.funds?.runs.some((run) => run.status === "running")
      )
        ? ACTIVE_REFRESH_MS
        : IDLE_REFRESH_MS,
  });
  // Once per token: soFUSE's Fuse and Base queues share one vault token.
  const movable = data
    ? vaultFundsByToken(data.queues).filter((funds) => funds.chains.length > 1)
    : [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-16">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <ArrowDownToLine className="mt-1 h-6 w-6 text-indigo-600" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-gray-900">Withdrawals</h1>
              {data && !data.canAct ? (
                <Badge variant="muted">
                  View only — not in WITHDRAW_QUEUE_ADMIN_EMAILS
                </Badge>
              ) : null}
            </div>
            <p className="mt-1 max-w-3xl text-sm text-gray-500">
              Earn withdrawal queues and the funds that pay them. A solve can
              be proposed once the vault on the queue&apos;s chain holds enough
              for every matured request; it goes to the Safe for signatures,
              so sign it straight after proposing.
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
          every queue on its chain…
        </div>
      ) : !data ? (
        <p className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          Could not load the withdrawal queues
          {error instanceof Error ? `: ${error.message}` : ""}.
        </p>
      ) : (
        <>
          {/* A failed background refresh keeps the cards (and any form or
              result open in them) on the last good read. */}
          {error ? (
            <p className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              The latest refresh failed
              {error instanceof Error ? ` (${error.message})` : ""}: showing
              the read from {formatDateTime(data.checkedAt)}. Propose re-reads
              the queue live, so it never acts on these figures.
            </p>
          ) : null}
          {data.fundsError ? (
            <p className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Could not read the vaults&apos; funds from the vault-manager (
              {data.fundsError}): protocols and bridges are not shown.
            </p>
          ) : null}
          {data.queues.length === 0 ? (
            <p className="rounded-md border bg-white py-12 text-center text-sm text-gray-500">
              No enabled solver queues.
            </p>
          ) : (
            data.queues.map((queue) => (
              <QueueCard key={queue.solverId} queue={queue} canAct={data.canAct} />
            ))
          )}
          {movable.map((funds) => (
            <MoveFundsPanel
              key={funds.tokenId}
              funds={funds}
              canAct={data.canAct}
            />
          ))}
        </>
      )}
    </div>
  );
}
