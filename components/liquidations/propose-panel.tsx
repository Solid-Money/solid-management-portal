"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Gavel, Loader2 } from "lucide-react";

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
  proposeLiquidation,
  tokenAmount,
  usd,
} from "@/lib/liquidations";
import { chainName } from "@/lib/withdraw-queues";
import { formatUsd } from "@/lib/utils";
import type {
  LiquidationActionView,
  LiquidationCoreView,
  LiquidationPositionView,
  LiquidationSafeView,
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
 * Propose this loan's liquidation to its chain's Liquidation Safe. The
 * backend reads the loan again, checks the Safe's float and queue, runs the
 * batch from the Safe and only then proposes it; two owners sign it in the
 * Safe app.
 */
export default function ProposePanel({
  position,
  core,
  safe,
  waiting,
  canAct,
  proposalsEnabled,
  proposalsDisabledReason,
}: {
  position: LiquidationPositionView;
  core: LiquidationCoreView | undefined;
  safe: LiquidationSafeView | undefined;
  /** Proposals for this loan still waiting in the Safe. */
  waiting: LiquidationActionView[];
  canAct: boolean;
  proposalsEnabled: boolean;
  proposalsDisabledReason: string | null;
}) {
  const queryClient = useQueryClient();
  const confirm = useConfirmedAction<ProposeRequest>();
  const [asset, setAsset] = useState<string>(POLICY);
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<LiquidationActionView | null>(null);

  const propose = useMutation({
    mutationFn: proposeLiquidation,
    onSuccess: ({ action }) => {
      confirm.close();
      setResult(action);
      void queryClient.invalidateQueries({ queryKey: ["liquidations"] });
    },
    onError: confirm.settleError,
  });

  const plan = position.plan;
  if (position.state !== "liquidatable" || !plan) return null;

  // What would stop the backend, said up front; it re-checks all of it live.
  const floatHeld =
    safe?.floatBalance != null && safe.repayTokenDecimals != null
      ? Number(BigInt(safe.floatBalance)) / 10 ** safe.repayTokenDecimals
      : null;
  const floatNeeded = usd(plan.floatUsd);
  const blockers: string[] = [];
  if (!canAct) {
    blockers.push("View only: not in WITHDRAW_QUEUE_ADMIN_EMAILS");
  }
  if (!proposalsEnabled) {
    blockers.push(proposalsDisabledReason ?? "Proposals are off");
  }
  if (core && !core.liquidator.ready) {
    blockers.push(...core.liquidator.problems);
  }
  if (core?.liquidationsPaused) {
    blockers.push("Liquidations are paused on this core");
  }
  if (floatHeld !== null && floatHeld < floatNeeded) {
    blockers.push(
      `The Liquidation Safe holds ${floatHeld.toLocaleString("en-US")} ${safe?.repayTokenSymbol ?? ""}; this plan needs ${floatNeeded.toLocaleString("en-US")}`,
    );
  }
  const signedWaiting = waiting.filter(
    (action) =>
      action.confirmations !== null &&
      action.confirmationsRequired !== null &&
      action.confirmations >= action.confirmationsRequired,
  );
  if (signedWaiting.length) {
    blockers.push(
      `A fully signed proposal waits at Safe nonce ${signedWaiting.map((a) => a.nonce).join(", ")}: execute or reject it first`,
    );
  }

  const seizable = position.tokens.filter(
    (token) => token.usable && token.inBand && BigInt(token.amount) > BigInt(0),
  );
  const chosen = asset === POLICY ? null : asset;
  const chosenSymbol = seizable.find((t) => t.address === chosen)?.symbol;
  const reasonOk = !chosen || reason.trim().length >= REASON_MIN;
  const tokenOf = (address: string) =>
    position.tokens.find((t) => t.address === address);

  return (
    <div className="space-y-2 rounded-md border border-indigo-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm text-gray-700">
          <span className="font-semibold text-gray-900">
            Liquidate this loan
          </span>{" "}
          · repay {formatUsd(usd(plan.totalRepayUsd))}, health{" "}
          {formatHealth(position.healthWad)} →{" "}
          {formatHealth(plan.healthAfterWad)} expected
        </div>
        <Button
          disabled={blockers.length > 0 || propose.isPending}
          onClick={() => {
            setAsset(POLICY);
            setReason("");
            confirm.open();
          }}
        >
          {propose.isPending ? <Loader2 className="animate-spin" /> : <Gavel />}
          Propose to Safe
        </Button>
      </div>
      {blockers.length > 0 ? (
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-red-700">
          {blockers.map((blocker) => (
            <li key={blocker}>{blocker}</li>
          ))}
        </ul>
      ) : null}
      {waiting.length > signedWaiting.length ? (
        <p className="text-xs text-amber-800">
          An unsigned proposal for this loan waits at Safe nonce{" "}
          {waiting.map((a) => a.nonce).join(", ")}. A new proposal takes that
          nonce, so only one of them can ever execute.
        </p>
      ) : null}

      <ConfirmationModal
        isOpen={confirm.isOpen}
        title={`Propose this liquidation on ${chainName(position.chainId)}?`}
        confirmText="Propose"
        isDestructive
        confirmDisabled={propose.isPending || !reasonOk}
        message={
          <div className="space-y-3 text-sm text-gray-700">
            <p>
              The loan is read again now, the Safe&apos;s float and queue are
              checked, and the batch is run from the Liquidation Safe. Only then
              is it proposed for two owners to sign.
            </p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>
                Send {formatUsd(floatNeeded)} of{" "}
                {safe?.repayTokenSymbol ?? "the repay token"} to the liquidator.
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
              Health {formatHealth(position.healthWad)} →{" "}
              {formatHealth(plan.healthAfterWad)} expected; the core sizes each
              call at the price when it executes.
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
                    .filter((t) => t.address !== plan.calls[0]?.collateralToken)
                    .map((token) => (
                      <SelectItem key={token.address} value={token.address}>
                        {token.symbol} ({formatUsd(usd(token.valueUsd))} locked)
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
                      A reason of at least {REASON_MIN} characters is required.
                    </p>
                  ) : null}
                </>
              ) : null}
            </div>

            {confirm.sent ? (
              <p className="text-amber-800">
                The first attempt got no answer, so it may have been proposed.
                Confirm resends exactly the same request: it is proposed once at
                most.
              </p>
            ) : null}
            <p className="font-medium">
              Sign it soon: prices move, and a loan back above 1.0 makes it
              revert.
            </p>
          </div>
        }
        onConfirm={() => {
          const body = confirm.submit(() => ({
            payload: {
              coreKey: position.coreKey,
              safe: position.safe,
              ...(chosen
                ? { collateralToken: chosen, reason: reason.trim() }
                : {}),
            },
            summary: [],
          }));
          if (body) propose.mutate(body);
        }}
        onCancel={confirm.close}
      />

      {propose.error && !confirm.isOpen ? (
        <p className="text-xs text-red-700">
          Not proposed
          {propose.error instanceof Error ? `: ${propose.error.message}` : ""}
        </p>
      ) : null}

      <Dialog open={!!result} onOpenChange={(open) => !open && setResult(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Liquidation proposed: sign it in the Safe</DialogTitle>
            <DialogDescription>
              {result
                ? `Safe nonce ${result.nonce} on ${chainName(result.chainId)}: repay ${formatUsd(usd(result.plan.totalRepayUsd))}, health → ${formatHealth(result.plan.healthAfterWad)} expected.`
                : null}
            </DialogDescription>
          </DialogHeader>
          {result ? (
            <div className="space-y-2 text-sm text-gray-700">
              {result.replacedNonce !== null ? (
                <p className="text-amber-800">
                  Replaces the unsigned proposal at nonce {result.replacedNonce}
                  : reject that one in the Safe, or simply execute this one.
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
                Find nonce {result?.nonce} in the Liquidation Safe&apos;s queue.
              </span>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
