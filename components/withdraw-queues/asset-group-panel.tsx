"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, ExternalLink, Loader2, Send, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CopyableValue } from "@/components/ui/copy-button";
import ConfirmationModal from "@/components/ui/confirmation-modal";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDateTime } from "@/lib/utils";
import {
  chainName,
  formatUnits,
  proposeSolve,
  rescale,
  toBigInt,
} from "@/lib/withdraw-queues";
import type {
  ProposeSolveResult,
  WithdrawQueue,
  WithdrawQueueAssetGroup,
} from "@/types/withdraw-queues";

import FreeFundsPanel from "./free-funds-panel";
import { useConfirmedAction } from "@/components/use-confirmed-action";
import { WITHDRAW_QUEUES_KEY } from "./query-keys";

/**
 * One queue's requests in one withdraw asset (a solve batch holds one asset):
 * what is owed, whether the vault can pay it now, and the button that
 * proposes the solve to the Safe. The button stays off until every matured
 * request can be paid; the funds panel below shows how to get there.
 */
export default function AssetGroupPanel({
  queue,
  group,
  canAct,
}: {
  queue: WithdrawQueue;
  group: WithdrawQueueAssetGroup;
  canAct: boolean;
}) {
  const queryClient = useQueryClient();
  const confirm = useConfirmedAction<{ solverId: string; assetOut: string }>();
  const [result, setResult] = useState<ProposeSolveResult | null>(null);
  const { asset } = group;

  const propose = useMutation({
    mutationFn: proposeSolve,
    onSuccess: (proposed) => {
      confirm.close();
      setResult(proposed);
      void queryClient.invalidateQueries({ queryKey: WITHDRAW_QUEUES_KEY });
    },
    onError: confirm.settleError,
  });

  const shortfall = toBigInt(group.shortfall);
  const funds = queue.funds;
  // The vault-manager counts the vault's own token; the queue pays `asset`.
  const fundsPayAsset =
    !!funds &&
    funds.chains.some(
      (c) =>
        c.chainId === queue.chainId &&
        c.tokenAddress?.toLowerCase() === asset.address.toLowerCase()
    );
  // What the backend does with the solves waiting in the Safe: one in this
  // asset still short of signatures is replaced at its nonce; one it cannot
  // judge (asset or signature count unreadable) or one fully signed blocks
  // the proposal until it is executed or rejected. Other assets are left be.
  const sameAsset = queue.pendingSolves.filter(
    (p) => !p.assetOut || p.assetOut.toLowerCase() === asset.address.toLowerCase()
  );
  const blocking = sameAsset.filter(
    (p) =>
      !p.assetOut ||
      p.confirmations === null ||
      p.confirmationsRequired === null ||
      p.confirmations >= p.confirmationsRequired
  );
  const replaceable = sameAsset.filter((p) => !blocking.includes(p));
  const replacedNonce = replaceable.length
    ? Math.min(...replaceable.map((p) => p.nonce))
    : null;

  return (
    <div className="space-y-4 rounded-md border border-gray-200 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-gray-900">
            Paid in {asset.symbol}
          </h3>
          <p className="text-xs text-gray-500">
            <CopyableValue value={asset.address} />
          </p>
        </div>
        <div className="flex items-center gap-2">
          {group.covered ? (
            <span className="flex items-center gap-1 text-sm text-emerald-700">
              <CheckCircle2 className="size-4" /> Vault can pay every matured
              request
            </span>
          ) : (
            <span className="flex items-center gap-1 text-sm text-red-700">
              <XCircle className="size-4" /> Cannot propose yet
            </span>
          )}
          <Button
            disabled={!canAct || !group.covered || propose.isPending}
            onClick={confirm.open}
          >
            {propose.isPending ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Send />
            )}
            Propose solve to Safe
          </Button>
        </div>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Matured requests"
          value={String(group.matured.count)}
          note={
            group.matured.oldestMaturedAt
              ? `oldest ready since ${formatDateTime(group.matured.oldestMaturedAt)}`
              : undefined
          }
        />
        <Stat
          label="Owed to users"
          value={`${formatUnits(group.matured.owed, asset.decimals)} ${asset.symbol}`}
          note={
            group.matured.vaultPays !== null
              ? `vault releases ${formatUnits(group.matured.vaultPays, asset.decimals)} at today's rate`
              : "rate unreadable"
          }
        />
        <Stat
          label={`Idle in the ${chainName(queue.chainId)} vault`}
          value={`${formatUnits(group.vaultIdle, asset.decimals)} ${asset.symbol}`}
        />
        <Stat
          label="Shortfall"
          value={
            group.shortfall === null
              ? "—"
              : `${formatUnits(group.shortfall, asset.decimals)} ${asset.symbol}`
          }
          tone={shortfall > BigInt(0) ? "bad" : "good"}
        />
      </dl>

      {group.maturing.count > 0 ? (
        <p className="text-sm text-gray-600">
          {group.maturing.count} more request
          {group.maturing.count === 1 ? "" : "s"} (
          {formatUnits(group.maturing.owed, asset.decimals)} {asset.symbol})
          still maturing
          {group.maturing.nextMaturesAt
            ? `; the next is ready ${formatDateTime(group.maturing.nextMaturesAt)}`
            : ""}
          . They join the next solve.
        </p>
      ) : null}

      {group.safeCover ? (
        <p className="text-sm text-gray-600">
          The vault releases less than the users are owed at today&apos;s rate:
          the Safe covers{" "}
          {formatUnits(group.safeCover.needed, asset.decimals, 6)} {asset.symbol}{" "}
          (holds {formatUnits(group.safeCover.balance, asset.decimals)}, allows
          the solver {formatUnits(group.safeCover.allowance, asset.decimals)}).
        </p>
      ) : null}

      {group.blockers.length > 0 ? (
        <ul className="list-disc space-y-1 pl-5 text-sm text-red-700">
          {group.blockers.map((blocker) => (
            <li key={blocker}>{blocker}</li>
          ))}
        </ul>
      ) : null}

      {shortfall > BigInt(0) ? (
        funds ? (
          <>
            {!fundsPayAsset ? (
              <p className="text-sm text-amber-800">
                The vault-manager tracks this vault in {funds.symbol}, but this
                queue pays out in {asset.symbol}: check amounts by hand before
                bridging or withdrawing.
              </p>
            ) : null}
            <FreeFundsPanel
              funds={funds}
              queueChainId={queue.chainId}
              shortfall={rescale(shortfall, asset.decimals, funds.decimals)}
              canAct={canAct}
            />
          </>
        ) : (
          <p className="text-sm text-gray-600">
            The vault-manager has no token for this vault, so there are no
            protocols or bridges to offer here.
          </p>
        )
      ) : null}

      <ConfirmationModal
        isOpen={confirm.isOpen}
        title={`Propose a solve of ${group.matured.count} request${group.matured.count === 1 ? "" : "s"}?`}
        message={
          <div className="space-y-2 text-sm text-gray-700">
            <p>
              The queue is read again now, the solve is run against the chain
              from the Safe, and only then proposed to {queue.name}&apos;s Safe
              on {chainName(queue.chainId)} for signatures. Owed:{" "}
              {formatUnits(group.matured.owed, asset.decimals)} {asset.symbol}.
            </p>
            {blocking.length > 0 ? (
              <p className="text-red-700">
                A solve at Safe nonce {blocking.map((p) => p.nonce).join(", ")}{" "}
                is fully signed, or cannot be read: the proposal will be
                refused until it is executed or rejected in the Safe.
              </p>
            ) : replacedNonce !== null ? (
              <p className="text-amber-800">
                An unsigned solve is waiting at Safe nonce {replacedNonce}. The
                new proposal takes that nonce, so once either executes the
                other cannot.
              </p>
            ) : null}
            <p>Sign it soon: a user can still cancel a request meanwhile.</p>
          </div>
        }
        confirmText="Propose"
        confirmDisabled={propose.isPending}
        onConfirm={() => {
          const body = confirm.submit(() => ({
            payload: { solverId: queue.solverId, assetOut: asset.address },
            summary: [],
          }));
          if (body) propose.mutate(body);
        }}
        onCancel={confirm.close}
      />

      <Dialog open={!!result} onOpenChange={(open) => !open && setResult(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Solve proposed — sign it in the Safe</DialogTitle>
            <DialogDescription>
              {result
                ? `${result.requestCount} request${result.requestCount === 1 ? "" : "s"}, ${formatUnits(result.owed, result.asset.decimals)} ${result.asset.symbol}, at Safe nonce ${result.nonce} on ${chainName(result.chainId)}.`
                : null}
            </DialogDescription>
          </DialogHeader>
          {result ? (
            <div className="space-y-2 text-sm text-gray-700">
              {result.replaces.length > 0 ? (
                <p className="text-amber-800">
                  Replaces the unsigned proposal at nonce {result.nonce}: reject
                  that one in the Safe, or simply execute this one.
                </p>
              ) : null}
              <div className="text-xs text-gray-500">
                Safe tx hash <CopyableValue value={result.safeTxHash} />
              </div>
            </div>
          ) : null}
          <DialogFooter>
            {result?.proposalUrl ? (
              <Button asChild>
                <a href={result.proposalUrl} target="_blank" rel="noreferrer">
                  Open in Safe to sign <ExternalLink />
                </a>
              </Button>
            ) : (
              <span className="text-sm text-gray-500">
                This chain&apos;s Safe has no web link; find nonce{" "}
                {result?.nonce} in its queue.
              </span>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: string;
  note?: string;
  tone?: "good" | "bad";
}) {
  return (
    <div className="rounded-md border border-gray-200 bg-white px-3 py-2">
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd
        className={`text-base font-semibold tabular-nums ${
          tone === "bad"
            ? "text-red-700"
            : tone === "good"
              ? "text-emerald-700"
              : "text-gray-900"
        }`}
      >
        {value}
      </dd>
      {note ? <dd className="text-xs text-gray-500">{note}</dd> : null}
    </div>
  );
}
