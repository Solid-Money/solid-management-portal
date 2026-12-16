"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeftRight, ArrowRightLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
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
import { formatDateTime } from "@/lib/utils";
import {
  bridgeVaultFunds,
  chainName,
  chainSymbol,
  checkBridge,
  formatPlainUnits,
  formatUnits,
  nativeGasSymbol,
  parseUnits,
  pickBridgeRoute,
  runningBridge,
  toBigInt,
} from "@/lib/withdraw-queues";
import type { VaultFundsChain, VaultFundsView } from "@/types/withdraw-queues";

import { WITHDRAW_QUEUES_KEY } from "./query-keys";
import SentRequestNote from "./sent-request-note";
import { useConfirmedAction } from "./use-confirmed-action";

/**
 * Bridges a vault's idle funds from one of its chains to another with the
 * strategist key. With `lockedToChain` it only fills that chain (a queue's
 * shortfall, pre-filled as the amount); without, the admin picks both ends.
 * A bridge waits while one for the token runs or while funds are already on
 * their way to the destination: the vault-manager could not tell them apart.
 */
export default function BridgeForm({
  funds,
  canAct,
  idPrefix,
  lockedToChain,
  suggested,
  title,
}: {
  funds: VaultFundsView;
  canAct: boolean;
  /** Makes the inputs' ids unique on the page. */
  idPrefix: string;
  lockedToChain?: number;
  /** Pre-filled amount, capped at the source's idle; in the token's smallest unit. */
  suggested?: bigint;
  title?: string;
}) {
  const queryClient = useQueryClient();
  const free = lockedToChain === undefined;
  const [picked, setPicked] = useState<{
    fromChain: number | null;
    toChain: number | null;
  }>({ fromChain: null, toChain: null });
  // A refresh can take a picked chain off the list: the route falls back.
  const { fromChain, toChain, sources, destinations } = pickBridgeRoute(
    funds,
    picked,
    lockedToChain
  );
  const source = sources.find((c) => c.chainId === fromChain) ?? null;
  const destination = destinations.find((c) => c.chainId === toChain) ?? null;
  const sourceIdle = toBigInt(source?.idle);

  const prefill =
    source === null || suggested === undefined
      ? BigInt(0)
      : sourceIdle < suggested
        ? sourceIdle
        : suggested;
  const [amountText, setAmountText] = useState<string | null>(null);
  const shownText =
    amountText ??
    (prefill > BigInt(0) ? formatPlainUnits(prefill, funds.decimals) : "");
  const amount = parseUnits(shownText, funds.decimals);
  const check = checkBridge(funds, fromChain, toChain, amount);
  const running = runningBridge(funds);
  const destinationInTransit = toBigInt(destination?.inboundInTransit);

  const confirm = useConfirmedAction<{
    tokenId: string;
    fromChain: number;
    toChain: number;
    amount: string;
  }>();
  // The request the confirmation was opened for. A refresh that moves the
  // route or the amount hides the dialog rather than sending another one.
  const [opened, setOpened] = useState<{
    fromChain: number;
    toChain: number;
    amount: bigint;
  } | null>(null);
  const openedStillShown =
    opened !== null &&
    opened.fromChain === fromChain &&
    opened.toChain === toChain &&
    opened.amount === amount;
  const openConfirm = () => {
    if (!check.ok || fromChain === null || toChain === null || amount === null)
      return;
    // Pin the route, so a refresh only drops it when a chain stops qualifying.
    setPicked({ fromChain, toChain });
    setOpened({ fromChain, toChain, amount });
    confirm.open();
  };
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

  const bridgeableCount = funds.chains.filter((c) => c.bridgeSupported).length;
  const lockedChain =
    lockedToChain === undefined
      ? null
      : (funds.chains.find((c) => c.chainId === lockedToChain) ?? null);
  const fromSymbol = source ? chainSymbol(funds, source.chainId) : funds.symbol;
  const toSymbol = destination
    ? chainSymbol(funds, destination.chainId)
    : funds.symbol;

  // Typing an amount pins the route shown, so a refresh that moves the
  // default source cannot swap the chain under it.
  const typeAmount = (text: string) => {
    setPicked({ fromChain, toChain });
    setAmountText(text);
  };

  const pickFrom = (chainId: number) => {
    // Picking the destination as the source turns the route around.
    setPicked({
      fromChain: chainId,
      toChain: chainId === toChain ? fromChain : toChain,
    });
    setAmountText(null);
  };

  return (
    <section className="space-y-3">
      {title ? (
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="size-4 text-amber-700" />
          <h4 className="text-sm font-medium text-gray-900">{title}</h4>
        </div>
      ) : null}
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {funds.chains.map((chain) => (
          <ChainTile
            key={chain.chainId}
            chain={chain}
            funds={funds}
            note={
              chain.chainId === lockedToChain
                ? "pays this queue"
                : free && !chain.bridgeSupported
                  ? "no bridge"
                  : undefined
            }
            showTransit={free}
          />
        ))}
      </ul>

      {running ? (
        <p className="text-sm text-amber-800">
          A bridge for this vault is still running (started{" "}
          {formatDateTime(running.startedAt)} by {running.adminEmail}). A new
          bridge is refused until it ends.
        </p>
      ) : null}
      {destination && destinationInTransit > BigInt(0) ? (
        <p className="text-sm text-amber-800">
          {formatUnits(destinationInTransit, funds.decimals)} {toSymbol} is already
          bridging to {chainName(destination.chainId)}. A new bridge there is
          refused until it lands.
        </p>
      ) : null}

      {lockedToChain !== undefined && !lockedChain?.bridgeSupported ? (
        <p className="text-sm text-gray-600">
          {funds.symbol} cannot be bridged to {chainName(lockedToChain)} by the
          vault-manager.
        </p>
      ) : free && bridgeableCount < 2 ? (
        <p className="text-sm text-gray-600">
          The vault-manager cannot bridge {funds.symbol} between these chains.
        </p>
      ) : sources.length === 0 ? (
        <p className="text-sm text-gray-600">
          No idle {funds.symbol} on another chain to bridge. Withdraw from
          protocols below first.
        </p>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-end gap-3">
            <ChainSelect
              id={`${idPrefix}-from`}
              label="From"
              value={fromChain}
              chains={sources}
              onChange={pickFrom}
            />
            {free ? (
              <>
                <Button
                  variant="outline"
                  size="icon"
                  className="bg-white"
                  disabled={fromChain === null || toChain === null}
                  onClick={() => {
                    setPicked({ fromChain: toChain, toChain: fromChain });
                    setAmountText(null);
                  }}
                  aria-label="Swap From and To"
                  title="Swap From and To"
                >
                  <ArrowLeftRight />
                </Button>
                <ChainSelect
                  id={`${idPrefix}-to`}
                  label="To"
                  value={toChain}
                  chains={destinations}
                  onChange={(chainId) =>
                    setPicked({ fromChain, toChain: chainId })
                  }
                />
              </>
            ) : null}
            <div>
              <Label
                htmlFor={`${idPrefix}-amount`}
                className="mb-1 block text-xs text-gray-500"
              >
                Amount ({fromSymbol}
                {source ? ` on ${chainName(source.chainId)}` : ""})
              </Label>
              <div className="flex gap-2">
                <Input
                  id={`${idPrefix}-amount`}
                  className="w-44 bg-white"
                  inputMode="decimal"
                  value={shownText}
                  onChange={(event) => typeAmount(event.target.value)}
                  aria-invalid={
                    shownText !== "" &&
                    !check.ok &&
                    (check.reason === "no-amount" ||
                      check.reason === "over-idle")
                  }
                />
                <Button
                  variant="outline"
                  className="bg-white"
                  disabled={source === null || sourceIdle <= BigInt(0)}
                  onClick={() =>
                    typeAmount(formatPlainUnits(sourceIdle, funds.decimals))
                  }
                >
                  Max
                </Button>
              </div>
            </div>
            <Button
              disabled={!canAct || !check.ok || bridge.isPending}
              onClick={openConfirm}
            >
              {bridge.isPending ? <Loader2 className="animate-spin" /> : null}
              Bridge
            </Button>
            {!check.ok && check.reason === "over-idle" && source ? (
              <span className="text-xs text-red-600">
                More than the {formatUnits(check.idle, funds.decimals)} idle on{" "}
                {chainName(source.chainId)}
              </span>
            ) : null}
          </div>
          {free && destination && destination.inboundInTransit == null ? (
            <p className="text-xs text-gray-500">
              The backend does not report what is on its way to{" "}
              {chainName(destination.chainId)}: check Recent withdraws and
              bridges before sending.
            </p>
          ) : null}
        </div>
      )}

      <ConfirmationModal
        isOpen={
          confirm.isOpen &&
          (confirm.sent !== null ||
            (check.ok &&
              source !== null &&
              destination !== null &&
              openedStillShown))
        }
        title={
          opened
            ? `Bridge from ${chainName(opened.fromChain)} to ${chainName(opened.toChain)}?`
            : "Bridge?"
        }
        message={
          confirm.sent ? (
            <SentRequestNote summary={confirm.sent.summary} />
          ) : source && destination && amount !== null ? (
            <div className="space-y-2 text-sm text-gray-700">
              <p>
                Sends {formatUnits(amount, funds.decimals, 6)} {fromSymbol} from
                the {chainName(source.chainId)} vault to the{" "}
                {chainName(destination.chainId)} vault, now, with the strategist
                key.
                {toSymbol !== fromSymbol
                  ? ` It arrives there as ${toSymbol}.`
                  : ""}
              </p>
              <p>
                The {chainName(source.chainId)} vault pays the bridge fee in{" "}
                {nativeGasSymbol(source.chainId)} from its own balance, so it
                needs some {nativeGasSymbol(source.chainId)} on{" "}
                {chainName(source.chainId)}.
              </p>
              <p>
                It runs in the background and takes minutes to land; its
                outcome shows under Recent withdraws and bridges and in Slack.
              </p>
              {destination.inboundInTransit == null ? (
                <p className="text-amber-800">
                  What is already on its way to{" "}
                  {chainName(destination.chainId)} is not reported here.
                </p>
              ) : null}
            </div>
          ) : null
        }
        confirmText="Bridge"
        confirmDisabled={bridge.isPending}
        onConfirm={() => {
          if (!confirm.sent && (!check.ok || !openedStillShown)) return;
          const body = confirm.submit(() => {
            // Only reached with `opened` set: built from it, not the live route.
            const request = opened!;
            return {
              payload: {
                tokenId: funds.tokenId,
                fromChain: request.fromChain,
                toChain: request.toChain,
                amount: request.amount.toString(),
              },
              summary: [
                `Bridge ${formatUnits(request.amount, funds.decimals, 6)} ${chainSymbol(funds, request.fromChain)} from the ${chainName(request.fromChain)} vault to the ${chainName(request.toChain)} vault`,
              ],
            };
          });
          if (body) bridge.mutate(body);
        }}
        onCancel={confirm.close}
      />
    </section>
  );
}

function ChainTile({
  chain,
  funds,
  note,
  showTransit,
}: {
  chain: VaultFundsChain;
  funds: VaultFundsView;
  note?: string;
  /** Also say when nothing is on its way, or that it is not reported. */
  showTransit: boolean;
}) {
  const symbol = chainSymbol(funds, chain.chainId);
  const known = chain.inboundInTransit != null;
  const inTransit = toBigInt(chain.inboundInTransit);
  return (
    <li className="rounded-md border border-gray-200 bg-white px-3 py-2 text-sm">
      <div className="text-xs text-gray-500">
        Idle in the {chainName(chain.chainId)} vault
        {note ? ` (${note})` : ""}
      </div>
      <div className="font-medium text-gray-900">
        {formatUnits(chain.idle, funds.decimals)} {symbol}
      </div>
      {inTransit > BigInt(0) ? (
        <div className="text-xs text-amber-800">
          + {formatUnits(inTransit, funds.decimals)} {symbol} on its way here
        </div>
      ) : showTransit && chain.bridgeSupported ? (
        <div className="text-xs text-gray-500">
          {known ? "Nothing on its way here" : "In transit here: not reported"}
        </div>
      ) : null}
    </li>
  );
}

function ChainSelect({
  id,
  label,
  value,
  chains,
  onChange,
}: {
  id: string;
  label: string;
  value: number | null;
  chains: VaultFundsChain[];
  onChange: (chainId: number) => void;
}) {
  return (
    <div>
      <Label htmlFor={id} className="mb-1 block text-xs text-gray-500">
        {label}
      </Label>
      <Select
        value={value === null ? undefined : String(value)}
        onValueChange={(next: string) => onChange(Number(next))}
      >
        <SelectTrigger id={id} className="w-44 bg-white">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {chains.map((chain) => (
            <SelectItem key={chain.chainId} value={String(chain.chainId)}>
              {chainName(chain.chainId)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
