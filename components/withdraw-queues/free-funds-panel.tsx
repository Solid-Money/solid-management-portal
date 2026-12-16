"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRightLeft, Loader2, PiggyBank } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import ConfirmationModal from "@/components/ui/confirmation-modal";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  bridgeVaultFunds,
  chainName,
  formatUnits,
  parseUnits,
  percentTextToBps,
  protocolWithdrawAmount,
  sharedWithdrawBps,
  toBigInt,
  withdrawFromProtocols,
} from "@/lib/withdraw-queues";
import type { VaultFundsView } from "@/types/withdraw-queues";

import { WITHDRAW_QUEUES_KEY } from "./query-keys";
import { useConfirmedAction } from "@/components/use-confirmed-action";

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
        queueChainId={queueChainId}
        shortfall={shortfall}
        canAct={canAct}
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

function BridgeForm({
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
  const queueChain = funds.chains.find((c) => c.chainId === queueChainId);
  const sources = funds.chains.filter(
    (c) =>
      c.chainId !== queueChainId &&
      c.bridgeSupported &&
      toBigInt(c.idle) > BigInt(0)
  );
  const [fromChain, setFromChain] = useState<number | null>(
    sources[0]?.chainId ?? null
  );
  const source = sources.find((c) => c.chainId === fromChain) ?? null;
  const suggested =
    source === null
      ? BigInt(0)
      : toBigInt(source.idle) < shortfall
        ? toBigInt(source.idle)
        : shortfall;
  const [amountText, setAmountText] = useState<string | null>(null);
  const shownText =
    amountText ?? (suggested > BigInt(0) ? formatPlain(suggested, funds.decimals) : "");
  const amount = parseUnits(shownText, funds.decimals);
  const confirm = useConfirmedAction<{
    tokenId: string;
    fromChain: number;
    toChain: number;
    amount: string;
  }>();

  const bridge = useMutation({
    mutationFn: bridgeVaultFunds,
    onSuccess: ({ run }) => {
      confirm.close();
      toast.success("Bridge started", { description: run.summary });
      setAmountText(null);
      void queryClient.invalidateQueries({ queryKey: WITHDRAW_QUEUES_KEY });
    },
    onError: confirm.settleError,
  });

  const inTransit = toBigInt(queueChain?.inboundInTransit);
  const queueChainSupported = queueChain?.bridgeSupported ?? false;
  // A refresh can take the picked chain off the list: no source, no bridge.
  const invalid =
    source === null ||
    amount === null ||
    amount <= BigInt(0) ||
    amount > toBigInt(source.idle);

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <ArrowRightLeft className="size-4 text-amber-700" />
        <h4 className="text-sm font-medium text-gray-900">
          Bridge idle funds to {chainName(queueChainId)}
        </h4>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {funds.chains.map((chain) => (
          <li
            key={chain.chainId}
            className="rounded-md border border-gray-200 bg-white px-3 py-2 text-sm"
          >
            <div className="text-xs text-gray-500">
              Idle in the {chainName(chain.chainId)} vault
              {chain.chainId === queueChainId ? " (pays this queue)" : ""}
            </div>
            <div className="font-medium text-gray-900">
              {formatUnits(chain.idle, funds.decimals)} {funds.symbol}
            </div>
          </li>
        ))}
      </ul>
      {inTransit > BigInt(0) ? (
        <p className="text-sm text-amber-800">
          {formatUnits(inTransit, funds.decimals)} {funds.symbol} is already
          bridging to {chainName(queueChainId)}. A new bridge there is refused
          until it lands.
        </p>
      ) : null}
      {!queueChainSupported ? (
        <p className="text-sm text-gray-600">
          {funds.symbol} cannot be bridged to {chainName(queueChainId)} by the
          vault-manager.
        </p>
      ) : sources.length === 0 ? (
        <p className="text-sm text-gray-600">
          No idle {funds.symbol} on another chain to bridge. Withdraw from
          protocols below first.
        </p>
      ) : (
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Label className="mb-1 block text-xs text-gray-500">From</Label>
            <Select
              value={fromChain === null ? undefined : String(fromChain)}
              onValueChange={(value: string) => {
                setFromChain(Number(value));
                setAmountText(null);
              }}
            >
              <SelectTrigger className="w-44 bg-white">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sources.map((chain) => (
                  <SelectItem key={chain.chainId} value={String(chain.chainId)}>
                    {chainName(chain.chainId)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label
              htmlFor={`bridge-amount-${funds.tokenId}`}
              className="mb-1 block text-xs text-gray-500"
            >
              Amount ({funds.symbol})
            </Label>
            <Input
              id={`bridge-amount-${funds.tokenId}`}
              className="w-44 bg-white"
              inputMode="decimal"
              value={shownText}
              onChange={(event) => setAmountText(event.target.value)}
              aria-invalid={shownText !== "" && invalid}
            />
          </div>
          <Button
            disabled={!canAct || invalid || bridge.isPending || inTransit > BigInt(0)}
            onClick={confirm.open}
          >
            {bridge.isPending ? <Loader2 className="animate-spin" /> : null}
            Bridge
          </Button>
          {source && amount !== null && amount > toBigInt(source.idle) ? (
            <span className="text-xs text-red-600">
              More than the {formatUnits(source.idle, funds.decimals)} idle on{" "}
              {chainName(source.chainId)}
            </span>
          ) : null}
        </div>
      )}

      <ConfirmationModal
        isOpen={
          confirm.isOpen &&
          (confirm.sent !== null || (source !== null && amount !== null))
        }
        title={`Bridge to ${chainName(queueChainId)}?`}
        message={
          confirm.sent ? (
            <SentRequestNote summary={confirm.sent.summary} />
          ) : source && amount !== null ? (
            <div className="space-y-2 text-sm text-gray-700">
              <p>
                Sends {formatUnits(amount, funds.decimals, 6)} {funds.symbol} from
                the {chainName(source.chainId)} vault to the{" "}
                {chainName(queueChainId)} vault, now, with the strategist key.
              </p>
              <p>
                It runs in the background and can take several minutes to land;
                its outcome shows under Recent withdraws and bridges and in
                Slack.
              </p>
            </div>
          ) : null
        }
        confirmText="Bridge"
        confirmDisabled={bridge.isPending}
        onConfirm={() => {
          if (!confirm.sent && (!source || amount === null)) return;
          const body = confirm.submit(() => ({
            payload: {
              tokenId: funds.tokenId,
              fromChain: source!.chainId,
              toChain: queueChainId,
              amount: amount!.toString(),
            },
            summary: [
              `Bridge ${formatUnits(amount, funds.decimals, 6)} ${funds.symbol} from the ${chainName(source!.chainId)} vault to the ${chainName(queueChainId)} vault`,
            ],
          }));
          if (body) bridge.mutate(body);
        }}
        onCancel={confirm.close}
      />
    </section>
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
    targetText ?? (shortfall > BigInt(0) ? formatPlain(shortfall, funds.decimals) : "");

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

/**
 * What a confirmation shows once its answer was lost: the request exactly as
 * sent, which Confirm resends unchanged under the same action id.
 */
function SentRequestNote({ summary }: { summary: string[] }) {
  return (
    <div className="space-y-2 text-sm text-gray-700">
      <p className="text-amber-800">
        The answer to this request was lost, so it may already have gone
        through. Confirm resends exactly this request, which the backend runs
        at most once; the page&apos;s current figures are not used.
      </p>
      <ul className="list-disc pl-5">
        {summary.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

/** An amount as plain decimal text for an input: no grouping, full precision. */
function formatPlain(raw: bigint, decimals: number): string {
  const base = BigInt(10) ** BigInt(decimals);
  const whole = raw / base;
  const fraction = (raw % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole.toString();
}
