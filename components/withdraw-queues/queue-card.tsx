"use client";

import { AlertTriangle, ExternalLink } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { getExplorerAddressUrl, formatDateTime } from "@/lib/utils";
import { chainName } from "@/lib/withdraw-queues";
import type { WithdrawQueue } from "@/types/withdraw-queues";

import AssetGroupPanel from "./asset-group-panel";
import RunsList from "./runs-list";

/** One Earn withdrawal queue: its Safe, what waits to be signed, and each asset it pays out in. */
export default function QueueCard({
  queue,
  canAct,
}: {
  queue: WithdrawQueue;
  canAct: boolean;
}) {
  const matured = queue.assets.reduce((n, g) => n + g.matured.count, 0);
  const maturing = queue.assets.reduce((n, g) => n + g.maturing.count, 0);

  return (
    <section
      id={`queue-${queue.solverId}`}
      className="space-y-4 rounded-lg bg-white p-6 shadow-sm"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-gray-900">{queue.name}</h2>
            <Badge variant="info">{chainName(queue.chainId)}</Badge>
            {queue.share ? (
              <Badge variant="muted">{queue.share.symbol}</Badge>
            ) : null}
            {queue.queuePaused ? <Badge variant="danger">Queue paused</Badge> : null}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
            <AddressLink label="Queue" address={queue.queueAddress} chainId={queue.chainId} />
            <AddressLink label="Safe" address={queue.safeAddress} chainId={queue.chainId} />
            <AddressLink label="Solver" address={queue.solverAddress} chainId={queue.chainId} />
            {queue.vaultAddress ? (
              <AddressLink label="Vault" address={queue.vaultAddress} chainId={queue.chainId} />
            ) : null}
          </div>
        </div>
        {queue.error ? null : (
          <div className="text-right text-sm text-gray-600">
            <div>
              <span className="font-semibold text-gray-900">{matured}</span>{" "}
              ready to pay
            </div>
            <div>{maturing} maturing</div>
          </div>
        )}
      </header>

      {queue.error ? (
        <p className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          Could not read this queue: {queue.error}
        </p>
      ) : null}

      {queue.pendingSolves.length > 0 ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <div className="font-medium">Waiting in the Safe, not executed</div>
          <ul className="mt-1 space-y-1">
            {queue.pendingSolves.map((pending) => (
              <li key={pending.safeTxHash} className="flex flex-wrap items-center gap-2">
                <span>
                  Solve at nonce {pending.nonce}
                  {pending.confirmations !== null && pending.confirmationsRequired !== null
                    ? ` · ${pending.confirmations}/${pending.confirmationsRequired} signatures`
                    : ""}
                  {pending.submittedAt
                    ? ` · proposed ${formatDateTime(pending.submittedAt)}`
                    : ""}
                </span>
                {pending.url ? (
                  <a
                    href={pending.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-indigo-700 hover:underline"
                  >
                    Open <ExternalLink className="size-3" />
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs">
            A proposal that waited may be stale: a request cancelled since it
            was made reverts the whole batch. Proposing again from here replaces
            it.
          </p>
        </div>
      ) : null}
      {queue.pendingSolvesError ? (
        <p className="text-xs text-gray-500">
          Could not read the Safe&apos;s queue ({queue.pendingSolvesError}): an
          unsigned solve may be waiting there.
        </p>
      ) : null}

      {!queue.error && queue.assets.length === 0 ? (
        <p className="rounded-md border bg-gray-50 py-6 text-center text-sm text-gray-500">
          No withdrawal requests waiting.
        </p>
      ) : null}

      {queue.assets.map((group) => (
        <AssetGroupPanel
          key={group.asset.address}
          queue={queue}
          group={group}
          canAct={canAct}
        />
      ))}

      {queue.expiredCount > 0 || queue.untrackedCount > 0 ? (
        <p className="text-xs text-gray-500">
          {queue.expiredCount > 0
            ? `${queue.expiredCount} request${queue.expiredCount === 1 ? " is" : "s are"} past the deadline and cannot be solved: the cancel run (06:00 and 18:00 UTC) returns their shares. `
            : ""}
          {queue.untrackedCount > 0
            ? `${queue.untrackedCount} request${queue.untrackedCount === 1 ? " was" : "s were"} made while on-chain tracking was off; their details are unknown here.`
            : ""}
        </p>
      ) : null}

      {queue.funds ? <RunsList runs={queue.funds.runs} /> : null}
    </section>
  );
}

function AddressLink({
  label,
  address,
  chainId,
}: {
  label: string;
  address: string;
  chainId: number;
}) {
  return (
    <a
      href={getExplorerAddressUrl(address, chainId)}
      target="_blank"
      rel="noreferrer"
      className="hover:text-indigo-700 hover:underline"
      title={address}
    >
      {label} {address.slice(0, 6)}…{address.slice(-4)}
    </a>
  );
}
