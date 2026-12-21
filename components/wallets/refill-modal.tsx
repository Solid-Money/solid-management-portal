"use client";

import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import {
  acknowledgeRefill,
  forecastOf,
  formatAmount,
  hoursText,
  RefillItem,
  refillKey,
  truncateAddress,
} from "@/lib/wallets";

/**
 * Refill by hand: every red token, one at a time, emptiest first.
 *
 * Each screen is one transfer — the address, the chain, the token and what
 * brings it back to full. This is how Fuse tokens are refilled, and anything
 * auto-refill cannot reach.
 *
 * `items` is the queue as it stood when the dialog opened, so a balance poll
 * cannot move the operator onto another token between sending and confirming.
 * The fallback flags are as they stood then too: the amounts shown were
 * worked out under them, so their warnings stay for the whole session.
 */
export default function RefillModal({
  items,
  open,
  onClose,
  overridesUnavailable = false,
  settingsUnavailable = false,
}: {
  items: RefillItem[];
  open: boolean;
  onClose: () => void;
  overridesUnavailable?: boolean;
  settingsUnavailable?: boolean;
}) {
  const [index, setIndex] = useState(0);
  /** Refills recorded in this opening of the dialog, by token. */
  const [recorded, setRecorded] = useState<ReadonlySet<string>>(new Set());
  /**
   * Which opening of the dialog this is. A confirmation still in flight when
   * the dialog closed must not move or close the next opening's dialog.
   */
  const session = useRef(0);
  const queryClient = useQueryClient();

  const close = () => {
    session.current += 1;
    setIndex(0);
    setRecorded(new Set());
    onClose();
  };
  const position = Math.min(index, Math.max(items.length - 1, 0));
  const current = items[position];

  const acknowledge = useMutation({
    mutationFn: ({ item }: { item: RefillItem; session: number }) =>
      acknowledgeRefill(item.wallet.name, {
        chainId: item.chain.chainId,
        asset: item.reading.asset,
        amount: Number(item.amount),
      }),
    onSuccess: (_, { item, session: startedIn }) => {
      void queryClient.invalidateQueries({ queryKey: ["wallet-audit"] });
      void queryClient.invalidateQueries({ queryKey: ["wallets"] });
      if (startedIn !== session.current) return;
      setRecorded((done) => new Set(done).add(refillKey(item)));
      const next = items.findIndex(
        (candidate, at) => at > position && !recorded.has(refillKey(candidate)),
      );
      if (next !== -1) {
        setIndex(next);
        return;
      }
      toast.success("Refills recorded. Balances update as they arrive.");
      close();
    },
    // Failures are toasted by the API client with the backend's reason.
  });

  if (!current) return null;
  const { wallet, chain, reading } = current;
  const alreadyRecorded = recorded.has(refillKey(current));
  const forecast = forecastOf(chain, reading.asset);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            Refill {position + 1} of {items.length}
          </DialogTitle>
          <DialogDescription>
            {wallet.name} · {reading.label} on {chain.chainName}
          </DialogDescription>
        </DialogHeader>

        {overridesUnavailable && (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            When this opened, the saved full amounts couldn&apos;t be read, so
            the full amount and what to send are from the configured defaults.
            Check them before sending.
          </p>
        )}
        {settingsUnavailable && (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            When this opened, the Treasury settings couldn&apos;t be read, so
            which tokens are red was judged against the default red line.
          </p>
        )}

        <div className="flex flex-col items-center gap-3">
          <QRCodeSVG value={wallet.address} size={180} />
          <div className="flex items-center gap-1 font-mono text-sm">
            {truncateAddress(wallet.address)}
            <CopyButton value={wallet.address} label="Address" />
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-muted-foreground">When opened</dt>
          <dd className="text-right">
            {formatAmount(reading.balance)} {reading.label}{" "}
            <Badge variant="danger">{current.percent}%</Badge>
          </dd>
          <dt className="text-muted-foreground">Full amount</dt>
          <dd className="text-right">
            {formatAmount(reading.threshold)} {reading.label}
          </dd>
          <dt className="font-medium">Send</dt>
          <dd className="flex items-center justify-end gap-1 font-medium">
            {current.amount} {reading.label}
            <CopyButton value={current.amount} label="Amount" />
          </dd>
          <dt className="text-muted-foreground">Chain</dt>
          <dd className="text-right">{chain.chainName}</dd>
          {reading.tokenAddress && (
            <>
              <dt className="text-muted-foreground">Token contract</dt>
              <dd className="flex items-center justify-end gap-1 font-mono">
                {truncateAddress(reading.tokenAddress)}
                <CopyButton value={reading.tokenAddress} label="Contract" />
              </dd>
            </>
          )}
        </dl>

        {forecast?.available && (
          <p className="text-muted-foreground text-xs">
            Enough for what users are expected to claim over the next{" "}
            {hoursText(forecast.hours)}, rounded up to a whole {reading.label}.
          </p>
        )}
        {wallet.topUpHint && (
          <p className="text-muted-foreground text-xs">{wallet.topUpHint}</p>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            disabled={position === 0}
            onClick={() => setIndex(position - 1)}
          >
            Back
          </Button>
          {alreadyRecorded ? (
            <Button
              variant="outline"
              onClick={() =>
                position + 1 < items.length ? setIndex(position + 1) : close()
              }
            >
              <Check />
              Recorded · {position + 1 < items.length ? "Next" : "Done"}
            </Button>
          ) : (
            <Button
              onClick={() =>
                acknowledge.mutate({ item: current, session: session.current })
              }
              disabled={acknowledge.isPending}
            >
              {acknowledge.isPending && <Loader2 className="animate-spin" />}
              Confirm paid
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
