"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";

import { describeApiError } from "@/lib/api";
import {
  previewTierRefundPayout,
  recordTierRefundPayout,
} from "@/lib/tier-refund-api";
import { formatRefundUsd, isTxHash } from "@/lib/tier-refund";
import { cn, formatDateTime, getExplorerTxUrl } from "@/lib/utils";
import type {
  TierRefundPayoutPreview,
  TierRefundPayoutResult,
  TierRefundView,
} from "@/types/tier-refunds";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyableValue } from "@/components/ui/copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const STATUS_VARIANT: Record<
  TierRefundPayoutPreview["status"],
  "success" | "warning" | "danger"
> = {
  verified: "success",
  pending: "warning",
  invalid: "danger",
};

function PayoutDetails({
  data,
  chainId,
}: {
  data: TierRefundPayoutPreview;
  chainId: number;
}) {
  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={STATUS_VARIANT[data.status]}>{data.status}</Badge>
        {data.transactionHash && (
          <a
            href={getExplorerTxUrl(data.transactionHash, chainId)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-blue-600 hover:underline"
          >
            View on explorer <ExternalLink className="h-3 w-3" />
          </a>
        )}
        {data.sentAt && (
          <span className="text-gray-500">sent {formatDateTime(data.sentAt)}</span>
        )}
      </div>
      {data.reason && (
        <p className="rounded-md border border-red-200 bg-red-50 p-3 text-red-800">
          {data.reason}
        </p>
      )}
      {data.transfers.length > 0 && (
        <ul className="divide-y divide-gray-100 rounded-md border border-gray-200">
          {data.transfers.map((transfer, index) => (
            <li
              key={`${transfer.from}-${index}`}
              className={cn(
                "flex items-center justify-between gap-2 px-3 py-2",
                !transfer.counted && "text-gray-400",
              )}
            >
              <span className="min-w-0 truncate">from {transfer.from}</span>
              <span>
                {formatRefundUsd(transfer.amountUsd)}
                {!transfer.counted && " (sender not accepted)"}
              </span>
            </li>
          ))}
        </ul>
      )}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1">
        <dt className="text-gray-500">Received by the member</dt>
        <dd className="text-gray-900">{formatRefundUsd(data.receivedUsd)}</dd>
        {data.shortfallUsd && (
          <>
            <dt className="text-gray-500">Short by</dt>
            <dd className="text-red-700">{formatRefundUsd(data.shortfallUsd)}</dd>
          </>
        )}
        {data.overpaidUsd && (
          <>
            <dt className="text-gray-500">Over by</dt>
            <dd className="text-amber-700">{formatRefundUsd(data.overpaidUsd)}</dd>
          </>
        )}
      </dl>
      {data.warnings.length > 0 && (
        <ul className="space-y-1 rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
          {data.warnings.map((warning) => (
            <li key={warning} className="flex gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{warning}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Mark a membership refund paid, by the transaction that paid it.
 *
 * The team sends the refund from the revenue wallet; this reads that
 * transaction from the chain and checks it moved at least the amount owed, in
 * the billing token, to the member's wallet (and, when the refund policy
 * names payout wallets, from one of them). Check first; Record is refused if
 * the transaction is reused or no longer reads the same.
 */
export default function RecordTierRefundPayoutDialog({
  userId,
  refund,
  payoutInstructions,
}: {
  userId: string;
  refund: TierRefundView;
  payoutInstructions?: string;
}) {
  const [open, setOpen] = useState(false);
  const [hash, setHash] = useState("");
  /** The hash the admin pressed Check on; the preview reads only that. */
  const [checked, setChecked] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [result, setResult] = useState<TierRefundPayoutResult | null>(null);
  const queryClient = useQueryClient();

  const preview = useQuery({
    queryKey: ["tier-refund-payout-preview", userId, refund.id, checked],
    queryFn: () => previewTierRefundPayout(userId, refund.id, checked ?? ""),
    enabled: open && !result && Boolean(checked),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const mutation = useMutation({
    mutationFn: () => {
      const fingerprint = preview.data?.fingerprint;
      if (!checked || !fingerprint) throw new Error("Check the transaction first.");
      return recordTierRefundPayout(userId, refund.id, {
        transactionHash: checked,
        fingerprint,
        note: note.trim() || undefined,
      });
    },
    onSuccess: (data) => {
      toast.success(
        `Refund marked paid${data.pushed ? " — the member was notified" : ""}`,
      );
      setResult(data);
      for (const key of [
        ["user-tier-refunds", userId],
        ["user-audit-log", userId],
        ["tier-refunds"],
      ]) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
    onError: () => void preview.refetch(),
  });

  const close = () => {
    if (mutation.isPending) return;
    setOpen(false);
    setResult(null);
    setHash("");
    setChecked(null);
    setNote("");
  };

  const trimmed = hash.trim();
  const previewLoading =
    Boolean(checked) && (preview.isPending || preview.isFetching || preview.isPaused);
  const canRecord =
    !mutation.isPending &&
    !previewLoading &&
    preview.isSuccess &&
    preview.data.canRecord &&
    checked === trimmed;

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => setOpen(true)}
        className="cursor-pointer"
      >
        <Wallet className="h-3.5 w-3.5" />
        Record payout
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => (next ? setOpen(true) : close())}
      >
        <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-xl">
          {result ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  Refund paid
                </DialogTitle>
                <DialogDescription>
                  {formatRefundUsd(result.refund.paidAmountUsd)} recorded against
                  this refund. Recorded on the user&apos;s audit trail with your
                  name.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={close} className="cursor-pointer">
                  Done
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Record the refund payout</DialogTitle>
                <DialogDescription>
                  {formatRefundUsd(refund.amountUsd)} owed for the {refund.tier}{" "}
                  membership ended {formatDateTime(refund.endedAt)}.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-1 rounded-md border border-gray-200 p-3 text-xs">
                <div className="font-medium uppercase text-gray-500">Pay to</div>
                <CopyableValue value={refund.safeAddress} label="Wallet" />
                {payoutInstructions && (
                  <p className="whitespace-pre-line pt-1 text-gray-600">
                    {payoutInstructions}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="tier-refund-payout-hash">Transaction hash</Label>
                <div className="flex gap-2">
                  <Input
                    id="tier-refund-payout-hash"
                    value={hash}
                    onChange={(event) => setHash(event.target.value)}
                    placeholder="0x…"
                    disabled={mutation.isPending}
                    className="font-mono text-xs"
                  />
                  <Button
                    variant="outline"
                    onClick={() => setChecked(trimmed)}
                    disabled={!isTxHash(trimmed) || mutation.isPending}
                    className="cursor-pointer"
                  >
                    Check
                  </Button>
                </div>
                {trimmed && !isTxHash(trimmed) && (
                  <p className="text-xs text-red-700">
                    0x followed by 64 hex characters.
                  </p>
                )}
              </div>

              {previewLoading ? (
                <p className="flex items-center gap-2 text-xs text-gray-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Reading the transaction from the chain…
                </p>
              ) : preview.isError ? (
                <p className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  The transaction could not be checked:{" "}
                  {describeApiError(preview.error)}
                </p>
              ) : preview.data && checked ? (
                <PayoutDetails data={preview.data} chainId={refund.chainId} />
              ) : null}

              {preview.data?.status === "pending" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void preview.refetch()}
                  className="cursor-pointer"
                >
                  Check again
                </Button>
              )}

              <div className="space-y-2">
                <Label htmlFor="tier-refund-payout-note">Note (optional)</Label>
                <Textarea
                  id="tier-refund-payout-note"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  maxLength={500}
                  disabled={mutation.isPending}
                />
              </div>

              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={close}
                  disabled={mutation.isPending}
                  className="cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => mutation.mutate()}
                  disabled={!canRecord}
                  className="cursor-pointer"
                >
                  {mutation.isPending && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Mark paid
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
