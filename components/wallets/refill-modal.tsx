"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { Loader2 } from "lucide-react";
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
  formatAmount,
  RefillItem,
  truncateAddress,
} from "@/lib/wallets";

/**
 * Refill by hand: every red token, one at a time, emptiest first.
 *
 * Each screen is one transfer — the address, the chain, the token and what
 * brings it back to full. This is how Fuse tokens are refilled, and anything
 * auto-refill cannot reach.
 */
export default function RefillModal({
  items,
  open,
  onClose,
}: {
  items: RefillItem[];
  open: boolean;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const queryClient = useQueryClient();

  // Back to the first token on every close, so the next open starts there; and
  // never past the end of a list that shrank while the dialog was open.
  const close = () => {
    setIndex(0);
    onClose();
  };
  const position = Math.min(index, Math.max(items.length - 1, 0));
  const current = items[position];

  const acknowledge = useMutation({
    mutationFn: (item: RefillItem) =>
      acknowledgeRefill(item.wallet.name, {
        chainId: item.chain.chainId,
        asset: item.reading.asset,
        amount: item.amount,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["wallet-audit"] });
      if (position + 1 < items.length) {
        setIndex(position + 1);
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ["wallets"] });
      toast.success("Refills recorded. Balances update as they arrive.");
      close();
    },
    // Failures are toasted by the API client with the backend's reason.
  });

  if (!current) return null;
  const { wallet, chain, reading } = current;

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

        <div className="flex flex-col items-center gap-3">
          <QRCodeSVG value={wallet.address} size={180} />
          <div className="flex items-center gap-1 font-mono text-sm">
            {truncateAddress(wallet.address)}
            <CopyButton value={wallet.address} label="Address" />
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Now</dt>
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
            {formatAmount(current.amount)} {reading.label}
            <CopyButton value={String(current.amount)} label="Amount" />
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
          <Button
            onClick={() => acknowledge.mutate(current)}
            disabled={acknowledge.isPending}
          >
            {acknowledge.isPending && <Loader2 className="animate-spin" />}
            Confirm paid
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
