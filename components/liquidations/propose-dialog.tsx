"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";

import { useConfirmedAction } from "@/components/withdraw-queues/use-confirmed-action";
import { Button } from "@/components/ui/button";
import ConfirmationModal from "@/components/ui/confirmation-modal";
import { CopyableValue } from "@/components/ui/copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  formatHealth,
  proposalBlockers,
  proposeLiquidation,
  tokenAmount,
  usd,
} from "@/lib/liquidations";
import { chainName } from "@/lib/withdraw-queues";
import { formatUsd } from "@/lib/utils";
import type {
  LiquidationActionView,
  LiquidationPositionView,
  LiquidationsView,
} from "@/types/liquidations";

/** The policy order: the backend plans it when no asset is chosen. */
const POLICY = "policy";
const REASON_MIN = 10;

type ProposeRequest = {
  coreKey: string;
  safe: string;
  collateralToken?: string;
  reason?: string;
};

/**
 * The confirmation of one liquidation proposal and its result, owned by the
 * page rather than the loan's row: the request (and its id) must outlive a
 * refresh that moves the loan to another tab, so a lost answer can still be
 * retried as the same request.
 *
 * `target` is the loan as it was when the operator opened the confirmation;
 * the plan shown is that one. `data` is the page's latest read: while the
 * request is unsent, anything that would now stop the backend disables
 * Confirm. Once sent, Confirm only ever resends the same request.
 */
export default function ProposeDialog({
  target,
  data,
  onDone,
  onBusyChange,
}: {
  target: LiquidationPositionView | null;
  data: LiquidationsView;
  /** The confirmation and any result were closed. */
  onDone: () => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const confirm = useConfirmedAction<ProposeRequest>();
  const [asset, setAsset] = useState<string>(POLICY);
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<{
    action: LiquidationActionView;
    auditWarning: string | null;
  } | null>(null);

  const propose = useMutation({
    mutationFn: proposeLiquidation,
    onSuccess: ({ action, auditWarning }) => {
      confirm.close();
      setResult({ action, auditWarning: auditWarning ?? null });
      void queryClient.invalidateQueries({ queryKey: ["liquidations"] });
    },
    onError: confirm.settleError,
  });

  // A new target opens a fresh confirmation, with a new action id.
  const targetKey = target ? `${target.coreKey}:${target.safe}` : null;
  useEffect(() => {
    if (!targetKey) return;
    setAsset(POLICY);
    setReason("");
    setResult(null);
    propose.reset();
    confirm.open();
    // Only a change of loan opens a new confirmation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetKey]);

  const busy = confirm.isOpen || propose.isPending;
  useEffect(() => onBusyChange(busy), [busy, onBusyChange]);

  const close = () => {
    confirm.close();
    if (!result) onDone();
  };

  const plan = target?.plan ?? null;
  const latest = target
    ? data.positions.find(
        (p) => p.coreKey === target.coreKey && p.safe === target.safe,
      )
    : undefined;
  const blockers = target
    ? proposalBlockers({
        position: latest,
        core: data.cores.find((core) => core.key === target.coreKey),
        safe: data.safes.find((safe) => safe.chainId === target.chainId),
        waiting: data.actions.filter(
          (action) =>
            action.status === "proposed" &&
            action.coreKey === target.coreKey &&
            action.safe.toLowerCase() === target.safe.toLowerCase(),
        ),
        canAct: data.canAct,
        proposalsEnabled: data.proposalsEnabled,
        proposalsDisabledReason: data.proposalsDisabledReason,
      })
    : [];
  // Blockers stop a first send only: a sent request may already have been
  // proposed, and resending it is how the operator learns the outcome.
  const blocked = !confirm.sent && blockers.length > 0;

  const seizable = (target?.tokens ?? []).filter(
    (token) => token.usable && token.inBand && BigInt(token.amount) > BigInt(0),
  );
  const chosen = asset === POLICY ? null : asset;
  const chosenSymbol = seizable.find((t) => t.address === chosen)?.symbol;
  const reasonOk = !chosen || reason.trim().length >= REASON_MIN;
  const tokenOf = (address: string) =>
    target?.tokens.find((t) => t.address === address);
  const safe = target
    ? data.safes.find((s) => s.chainId === target.chainId)
    : undefined;

  return (
    <>
      {target && plan ? (
        <ConfirmationModal
          isOpen={confirm.isOpen}
          title={`Propose this liquidation on ${chainName(target.chainId)}?`}
          confirmText="Propose"
          isDestructive
          confirmDisabled={propose.isPending || !reasonOk || blocked}
          message={
            <div className="space-y-3 text-sm text-gray-700">
              <p>
                The loan{" "}
                <span className="font-mono text-xs">
                  {target.safe.slice(0, 6)}…{target.safe.slice(-4)}
                </span>{" "}
                is read again now, the Safe&apos;s float and queue are checked,
                and the batch is run from the Liquidation Safe. Only then is it
                proposed. The service signs as one owner; two people sign after
                it.
              </p>
              <ol className="list-decimal space-y-1 pl-5">
                <li>
                  Send {formatUsd(usd(plan.floatUsd))} of{" "}
                  {safe?.repayTokenSymbol ?? "the repay token"} to the
                  liquidator.
                </li>
                {plan.calls.map((call, i) => {
                  const token = tokenOf(call.collateralToken);
                  return (
                    <li key={i}>
                      Repay {formatUsd(usd(call.repayUsd))}, seizing{" "}
                      {token
                        ? `${tokenAmount(call.seizedAmount, token.decimals)} ${call.symbol}`
                        : call.symbol}{" "}
                      ({formatUsd(usd(call.seizedValueUsd))}); health after{" "}
                      {formatHealth(call.healthAfterWad)}.
                    </li>
                  );
                })}
                <li>Sweep what is left of the float back to the Safe.</li>
              </ol>
              <p>
                The user pays {formatUsd(usd(plan.totalBonusUsd))} in bonus.
                Health {formatHealth(target.healthWad)} →{" "}
                {formatHealth(plan.healthAfterWad)} expected; the core sizes
                each call at the price when it executes.
              </p>
              {plan.shortfall ? (
                <p className="text-amber-800">{plan.shortfall}</p>
              ) : null}

              <div className="space-y-1">
                <Label>Asset to seize first</Label>
                <Select
                  value={asset}
                  onValueChange={setAsset}
                  disabled={!!confirm.sent}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={POLICY}>
                      Policy order ({plan.calls[0]?.symbol} first)
                    </SelectItem>
                    {seizable
                      .filter(
                        (t) => t.address !== plan.calls[0]?.collateralToken,
                      )
                      .map((token) => (
                        <SelectItem key={token.address} value={token.address}>
                          {token.symbol} ({formatUsd(usd(token.valueUsd))}{" "}
                          locked)
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                {chosen ? (
                  <>
                    <p className="text-xs text-amber-800">
                      The plan is made again with {chosenSymbol} first when
                      proposed: the figures above are the policy order&apos;s.
                    </p>
                    <Textarea
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      placeholder="Why this asset (kept with the proposal and on the user's audit trail)"
                      disabled={!!confirm.sent}
                      maxLength={500}
                    />
                    {!reasonOk ? (
                      <p className="text-xs text-red-700">
                        A reason of at least {REASON_MIN} characters is
                        required.
                      </p>
                    ) : null}
                  </>
                ) : null}
              </div>

              {blocked ? (
                <ul className="list-disc space-y-0.5 rounded-md border border-red-200 bg-red-50 py-2 pl-7 pr-3 text-xs text-red-700">
                  {blockers.map((blocker) => (
                    <li key={blocker}>{blocker}</li>
                  ))}
                </ul>
              ) : null}
              {confirm.sent ? (
                <p className="text-amber-800">
                  The first attempt got no answer, so it may have been proposed.
                  Confirm resends exactly the same request: it is proposed once
                  at most.
                </p>
              ) : null}
              {propose.error ? (
                <p className="text-red-700">
                  Not answered
                  {propose.error instanceof Error
                    ? `: ${propose.error.message}`
                    : ""}
                </p>
              ) : null}
              <p className="font-medium">
                Sign it soon: prices move, and a loan back above 1.0 makes it
                revert.
              </p>
            </div>
          }
          onConfirm={() => {
            if (blocked) return;
            const body = confirm.submit(() => ({
              payload: {
                coreKey: target.coreKey,
                safe: target.safe,
                ...(chosen
                  ? { collateralToken: chosen, reason: reason.trim() }
                  : {}),
              },
              summary: [],
            }));
            if (body) propose.mutate(body);
          }}
          onCancel={close}
        />
      ) : null}

      {target && propose.error && !confirm.isOpen && !result ? (
        <Dialog open onOpenChange={(open) => !open && onDone()}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Not proposed</DialogTitle>
              <DialogDescription>
                {propose.error instanceof Error
                  ? propose.error.message
                  : "The proposal failed."}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={onDone}>
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}

      <Dialog
        open={!!result}
        onOpenChange={(open) => {
          if (!open) {
            setResult(null);
            onDone();
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Liquidation proposed: sign it in the Safe</DialogTitle>
            <DialogDescription>
              {result
                ? `Safe nonce ${result.action.nonce} on ${chainName(result.action.chainId)}: repay ${formatUsd(usd(result.action.plan.totalRepayUsd))}, health → ${formatHealth(result.action.plan.healthAfterWad)} expected.`
                : null}
            </DialogDescription>
          </DialogHeader>
          {result ? (
            <div className="space-y-2 text-sm text-gray-700">
              {result.action.replacedNonce !== null ? (
                <p className="text-amber-800">
                  Replaces the proposal waiting at nonce{" "}
                  {result.action.replacedNonce}: sign and execute this one. Do
                  not reject the old one on-chain: a rejection uses up the
                  nonce, and this proposal shares it. Deleting the old one from
                  the queue (off-chain) is fine.
                </p>
              ) : null}
              {result.auditWarning ? (
                <p className="text-amber-800">{result.auditWarning}</p>
              ) : null}
              <div className="text-xs text-gray-500">
                Safe tx hash <CopyableValue value={result.action.safeTxHash} />
              </div>
            </div>
          ) : null}
          <DialogFooter>
            {result?.action.proposalUrl ? (
              <Button asChild>
                <a
                  href={result.action.proposalUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open in Safe to sign <ExternalLink />
                </a>
              </Button>
            ) : (
              <span className="text-sm text-gray-500">
                Find nonce {result?.action.nonce} in the Liquidation Safe&apos;s
                queue.
              </span>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
