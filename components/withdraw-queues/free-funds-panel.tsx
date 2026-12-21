"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, PiggyBank } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import ConfirmationModal from "@/components/ui/confirmation-modal";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  bpsToPercentText,
  chainName,
  formatPlainUnits,
  formatUnits,
  parseUnits,
  percentTextToBps,
  protocolWithdrawAmount,
  sharedWithdrawBps,
  toBigInt,
  withdrawFromProtocols,
} from "@/lib/withdraw-queues";
import type { VaultFundsView } from "@/types/withdraw-queues";

import BridgeForm from "./bridge-form";
import { WITHDRAW_QUEUES_KEY } from "./query-keys";
import SentRequestNote from "./sent-request-note";
import { useConfirmedAction } from "./use-confirmed-action";

/**
 * Ways to raise a queue's chain balance when its vault cannot pay: bridge
 * funds the vault already holds idle on another chain, or withdraw from
 * protocols. A protocol on another chain pays into the vault there, so its
 * funds need a bridge afterwards too.
 */
export default function FreeFundsPanel({
  funds,
  queueChainId,
  shortfall,
  canAct,
}: {
  funds: VaultFundsView;
  queueChainId: number;
  /** In the vault token's smallest unit. */
  shortfall: bigint;
  canAct: boolean;
}) {
  return (
    <div className="space-y-6 rounded-md border border-amber-200 bg-amber-50/40 p-4">
      <BridgeForm
        funds={funds}
        lockedToChain={queueChainId}
        suggested={shortfall}
        canAct={canAct}
        idPrefix={`bridge-${funds.tokenId}-${queueChainId}`}
        title={`Bridge idle funds to ${chainName(queueChainId)}`}
      />
      <ProtocolPicker
        funds={funds}
        queueChainId={queueChainId}
        shortfall={shortfall}
        canAct={canAct}
      />
    </div>
  );
}

function ProtocolPicker({
  funds,
  queueChainId,
  shortfall,
  canAct,
}: {
  funds: VaultFundsView;
  queueChainId: number;
  shortfall: bigint;
  canAct: boolean;
}) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [targetText, setTargetText] = useState<string | null>(null);
  // Per-protocol percentages the admin typed over the computed one.
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const confirm = useConfirmedAction<{
    tokenId: string;
    withdrawals: Array<{ protocolId: string; share: number }>;
  }>();

  const target =
    targetText === null ? shortfall : parseUnits(targetText, funds.decimals);
  const shownTarget =
    targetText ?? (shortfall > BigInt(0) ? formatPlainUnits(shortfall, funds.decimals) : "");

  const usable = funds.protocols.filter(
    (p) => !p.isPaused && !p.isWithdrawPending && toBigInt(p.currentDepositAmount) > BigInt(0)
  );
  const pickedProtocols = usable.filter((p) => picked.has(p.protocolId));
  const sharedBps =
    target === null
      ? null
      : sharedWithdrawBps(
          pickedProtocols.map((p) => toBigInt(p.currentDepositAmount)),
          target
        );

  const plan = pickedProtocols.map((protocol) => {
    const override = overrides[protocol.protocolId];
    const bps =
      override !== undefined ? percentTextToBps(override) : sharedBps;
    const amount =
      bps === null
        ? null
        : protocolWithdrawAmount(toBigInt(protocol.currentDepositAmount), bps);
    return { protocol, bps, amount, overridden: override !== undefined };
  });
  const planned = plan.reduce(
    (sum, row) => sum + (row.amount ?? BigInt(0)),
    BigInt(0)
  );
  const invalid = plan.length === 0 || plan.some((row) => row.bps === null);
  const offChain = plan.filter((row) => row.protocol.chainId !== queueChainId);

  const withdraw = useMutation({
    mutationFn: withdrawFromProtocols,
    onSuccess: ({ run }) => {
      confirm.close();
      toast.success("Withdraw started", { description: run.summary });
      setPicked(new Set());
      setOverrides({});
      void queryClient.invalidateQueries({ queryKey: WITHDRAW_QUEUES_KEY });
    },
    onError: confirm.settleError,
  });

  const toggle = (protocolId: string, on: boolean) =>
    setPicked((current) => {
      const next = new Set(current);
      if (on) next.add(protocolId);
      else next.delete(protocolId);
      return next;
    });

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <PiggyBank className="size-4 text-amber-700" />
        <h4 className="text-sm font-medium text-gray-900">
          Withdraw from protocols
        </h4>
      </div>
      <p className="text-sm text-gray-600">
        Pick the protocols to pull from: the page works out the percentage of
        each that frees the amount below, taking the same share of every one.
        Change a row&apos;s percentage to set it yourself.
      </p>
      <div>
        <Label
          htmlFor={`target-${funds.tokenId}`}
          className="mb-1 block text-xs text-gray-500"
        >
          Amount to free ({funds.symbol}) — the shortfall unless changed
        </Label>
        <Input
          id={`target-${funds.tokenId}`}
          className="w-52 bg-white"
          inputMode="decimal"
          value={shownTarget}
          onChange={(event) => setTargetText(event.target.value)}
          aria-invalid={target === null}
        />
      </div>

      {funds.protocols.length === 0 ? (
        <p className="text-sm text-gray-600">
          The vault-manager lists no protocols for {funds.symbol}.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-md border bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10" />
                <TableHead>Protocol</TableHead>
                <TableHead>Chain</TableHead>
                <TableHead className="text-right">Deposited</TableHead>
                <TableHead className="text-right">Target</TableHead>
                <TableHead className="w-28 text-right">Withdraw %</TableHead>
                <TableHead className="text-right">Frees</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {funds.protocols.map((protocol) => {
                const isUsable = usable.includes(protocol);
                const row = plan.find(
                  (r) => r.protocol.protocolId === protocol.protocolId
                );
                return (
                  <TableRow
                    key={protocol.protocolId}
                    className={isUsable ? undefined : "opacity-60"}
                  >
                    <TableCell>
                      <Checkbox
                        checked={picked.has(protocol.protocolId)}
                        disabled={!isUsable || !canAct}
                        onCheckedChange={(on: boolean | "indeterminate") =>
                          toggle(protocol.protocolId, on === true)
                        }
                        aria-label={`Withdraw from ${protocol.title ?? protocol.name}`}
                      />
                    </TableCell>
                    <TableCell>
                      <div className="font-medium text-gray-900">
                        {protocol.title ?? protocol.name}
                      </div>
                      <div className="flex gap-1">
                        {protocol.isPaused ? (
                          <Badge variant="muted">Paused</Badge>
                        ) : null}
                        {protocol.isWithdrawPending ? (
                          <Badge variant="warning">Withdraw pending</Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      {chainName(protocol.chainId)}
                      {protocol.chainId !== queueChainId ? (
                        <div className="text-xs text-gray-500">needs a bridge</div>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatUnits(protocol.currentDepositAmount, funds.decimals)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-gray-500">
                      {protocol.allocation === null
                        ? "—"
                        : `${protocol.allocation}%`}
                    </TableCell>
                    <TableCell className="text-right">
                      {row ? (
                        <Input
                          className="ml-auto h-8 w-24 bg-white text-right"
                          inputMode="decimal"
                          value={
                            overrides[protocol.protocolId] ??
                            (row.bps === null ? "" : bpsToPercentText(row.bps))
                          }
                          onChange={(event) =>
                            setOverrides((current) => ({
                              ...current,
                              [protocol.protocolId]: event.target.value,
                            }))
                          }
                          aria-invalid={row.bps === null}
                        />
                      ) : null}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row?.amount !== undefined && row.amount !== null
                        ? formatUnits(row.amount, funds.decimals)
                        : ""}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {plan.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-gray-700">
            Frees {formatUnits(planned, funds.decimals)} {funds.symbol}
            {target !== null && target > BigInt(0)
              ? planned >= target
                ? " — covers the amount"
                : ` — ${formatUnits(target - planned, funds.decimals)} short of the amount`
              : ""}
          </span>
          {Object.keys(overrides).length > 0 ? (
            <Button variant="ghost" size="sm" onClick={() => setOverrides({})}>
              Reset percentages
            </Button>
          ) : null}
          <Button
            disabled={!canAct || invalid || withdraw.isPending}
            onClick={confirm.open}
          >
            {withdraw.isPending ? <Loader2 className="animate-spin" /> : null}
            Withdraw
          </Button>
        </div>
      ) : null}

      <ConfirmationModal
        isOpen={confirm.isOpen && (confirm.sent !== null || !invalid)}
        title="Withdraw from these protocols?"
        message={
          confirm.sent ? (
            <SentRequestNote summary={confirm.sent.summary} />
          ) : (
          <div className="space-y-2 text-sm text-gray-700">
            <ul className="list-disc pl-5">
              {plan.map((row) => (
                <li key={row.protocol.protocolId}>
                  {row.protocol.title ?? row.protocol.name} on{" "}
                  {chainName(row.protocol.chainId)}:{" "}
                  {row.bps === null ? "?" : bpsToPercentText(row.bps)}% ≈{" "}
                  {formatUnits(row.amount, funds.decimals)} {funds.symbol}
                </li>
              ))}
            </ul>
            <p>
              Runs now with the strategist key, in the background. Some
              protocols release funds only after their own queue; those show
              as Withdraw pending.
            </p>
            {offChain.length > 0 ? (
              <p className="text-amber-800">
                {offChain.length === plan.length ? "These pay" : "Some pay"} into
                the vault on another chain. Bridge those funds to{" "}
                {chainName(queueChainId)} once they arrive.
              </p>
            ) : null}
          </div>
          )
        }
        confirmText="Withdraw"
        confirmDisabled={withdraw.isPending}
        onConfirm={() => {
          if (!confirm.sent && invalid) return;
          const body = confirm.submit(() => ({
            payload: {
              tokenId: funds.tokenId,
              withdrawals: plan.map((row) => ({
                protocolId: row.protocol.protocolId,
                share: row.bps as number,
              })),
            },
            summary: plan.map(
              (row) =>
                `${row.protocol.title ?? row.protocol.name} on ${chainName(row.protocol.chainId)}: ${bpsToPercentText(row.bps as number)}% ≈ ${formatUnits(row.amount, funds.decimals)} ${funds.symbol}`
            ),
          }));
          if (body) withdraw.mutate(body);
        }}
        onCancel={confirm.close}
      />
    </section>
  );
}
