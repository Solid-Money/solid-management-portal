"use client";

import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Loader2, RefreshCw, XCircle } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CopyableValue } from "@/components/ui/copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  PAYOUT_KIND_LABELS,
  PAYOUT_STATUS_LABELS,
  alreadyPaidCandidates,
  confirmPayout,
  formatCountdown,
  payoutStatusTone,
  refreshPayout,
  secondsLeft,
} from "@/lib/stuck-transfers";
import { formatDateTime, formatUsd, getExplorerTxUrl } from "@/lib/utils";
import type { PayoutView } from "@/types/stuck-transfers";

/**
 * One payout, from preview to outcome.
 *
 * The backend computed the preview from the chain and lists anything that
 * blocks it; this dialog shows exactly what would move — from which wallet, to
 * which address, how much, on which network — and only offers Confirm when the
 * backend says it may be pressed, after the admin ticks that they checked it.
 * Confirm re-reads everything server-side and refuses if anything changed.
 *
 * Mount it with `key={payout.id}`: the tick and the reason belong to one
 * preview and must never carry over to the next.
 */
export default function PayoutDialog({
  payout,
  canOperate,
  onClose,
}: {
  payout: PayoutView | null;
  canOperate: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [shown, setShown] = useState<PayoutView | null>(payout);
  const [reviewed, setReviewed] = useState(false);
  const [reason, setReason] = useState("");
  const [now, setNow] = useState(() => Date.now());

  // The countdown to the preview's expiry.
  useEffect(() => {
    if (shown?.status !== "preview") return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [shown?.status]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["stuck-transfers"] });
  };

  const confirm = useMutation({
    mutationFn: () => confirmPayout(shown!.id, reason),
    onSuccess: (result) => {
      setShown(result);
      invalidate();
      if (result.status === "succeeded")
        toast.success(
          result.kind === "bank_deposit_record"
            ? "Recorded; the deposit is closed"
            : "Sent and confirmed on chain"
        );
      else if (result.status === "submitted")
        toast.message("Sent; waiting for the network to confirm it");
      else if (result.status === "failed") toast.error(result.error ?? "Nothing was sent");
    },
    // Refusals are toasted by the API client with the backend's reason.
  });

  const refresh = useMutation({
    mutationFn: () => refreshPayout(shown!.id),
    onSuccess: (result) => {
      setShown(result);
      invalidate();
    },
  });

  if (!shown) return null;

  const remaining = secondsLeft(shown.expiresAt, now);
  const expired = shown.status === "preview" && remaining === 0;
  const isRecord = shown.kind === "bank_deposit_record";
  const paidCandidates = alreadyPaidCandidates(shown);
  const confirmable =
    canOperate && shown.canConfirm && !expired && reviewed && !confirm.isPending;
  const txHash = shown.txHash ?? (shown.details?.txHash as string | undefined);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            {PAYOUT_KIND_LABELS[shown.kind]}
            <Badge variant={payoutStatusTone(shown.status)}>
              {PAYOUT_STATUS_LABELS[shown.status]}
            </Badge>
          </DialogTitle>
          <DialogDescription>
            {isRecord
              ? "Nothing is sent. The deposit is closed against the transfer below, which was verified on chain."
              : "Check every line. Confirm sends real funds from our wallet; it cannot be undone."}
          </DialogDescription>
        </DialogHeader>

        <dl className="grid grid-cols-[9rem_1fr] gap-x-3 gap-y-2 text-sm">
          <dt className="text-gray-500">User</dt>
          <dd>
            {shown.username ? `@${shown.username}` : "—"}
            {shown.userId && (
              <a
                className="ml-2 text-xs text-indigo-600 hover:underline"
                href={`/users/${shown.userId}`}
                target="_blank"
                rel="noreferrer"
              >
                open user
              </a>
            )}
          </dd>
          <dt className="text-gray-500">Network</dt>
          <dd>
            {shown.network} <span className="text-gray-400">({shown.chainId})</span>
          </dd>
          <dt className="text-gray-500">Amount</dt>
          <dd className="font-semibold">
            {shown.amountFormatted} {shown.tokenSymbol}
            {shown.amountUsd !== undefined && shown.amountUsd !== null && (
              <span className="ml-2 font-normal text-gray-500">
                ≈ {formatUsd(shown.amountUsd)}
              </span>
            )}
          </dd>
          <dt className="text-gray-500">From</dt>
          <dd>
            <CopyableValue value={shown.fromAddress} truncate />
          </dd>
          <dt className="text-gray-500">To (user&apos;s Safe)</dt>
          <dd>
            <CopyableValue value={shown.toAddress} truncate />
          </dd>
          <dt className="text-gray-500">Token</dt>
          <dd>
            <CopyableValue value={shown.tokenAddress} truncate />
          </dd>
          <dt className="text-gray-500">Previewed by</dt>
          <dd>
            {shown.previewedBy}
            {shown.status === "preview" && (
              <span className={expired ? "ml-2 text-red-600" : "ml-2 text-gray-500"}>
                {expired ? "expired — preview again" : `expires in ${formatCountdown(remaining)}`}
              </span>
            )}
          </dd>
          {shown.confirmedBy && (
            <>
              <dt className="text-gray-500">Confirmed by</dt>
              <dd>
                {shown.confirmedBy}
                {shown.confirmedAt && (
                  <span className="ml-2 text-gray-500">
                    {formatDateTime(shown.confirmedAt)}
                  </span>
                )}
              </dd>
            </>
          )}
          {txHash && (
            <>
              <dt className="text-gray-500">Transaction</dt>
              <dd>
                <CopyableValue
                  value={txHash}
                  truncate
                  href={getExplorerTxUrl(txHash, shown.chainId)}
                />
              </dd>
            </>
          )}
          {shown.reason && (
            <>
              <dt className="text-gray-500">Reason</dt>
              <dd>{shown.reason}</dd>
            </>
          )}
        </dl>

        {shown.blockers.length > 0 && (
          <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <p className="mb-1 flex items-center gap-1 font-medium">
              <XCircle className="size-4" /> Cannot be sent
            </p>
            <ul className="list-disc space-y-1 pl-5">
              {shown.blockers.map((blocker) => (
                <li key={blocker.code}>{blocker.message}</li>
              ))}
            </ul>
          </div>
        )}

        {paidCandidates.length > 0 && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="mb-1 font-medium">
              Our wallet already sent this user a matching amount:
            </p>
            <ul className="space-y-1">
              {paidCandidates.map((candidate) => (
                <li key={candidate.txHash} className="flex flex-wrap items-center gap-2">
                  <CopyableValue
                    value={candidate.txHash}
                    truncate
                    href={getExplorerTxUrl(candidate.txHash, candidate.chainId)}
                  />
                  <span>
                    {candidate.amount} USDC
                    {candidate.at ? ` · ${formatDateTime(candidate.at)}` : ""}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2">
              If that transfer was this deposit, close the dialog and use
              <strong> Record payout made by hand</strong> with its hash instead.
            </p>
          </div>
        )}

        {shown.warnings.length > 0 && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="mb-1 flex items-center gap-1 font-medium">
              <AlertTriangle className="size-4" /> Check before confirming
            </p>
            <ul className="list-disc space-y-1 pl-5">
              {shown.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        )}

        {shown.error && (
          // A submitted payout's note says what it is waiting on, not a failure.
          <p
            className={
              shown.status === "submitted"
                ? "rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
                : "rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            }
          >
            {shown.error}
          </p>
        )}

        {shown.status === "succeeded" && (
          <p className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
            <CheckCircle2 className="size-4" />
            {isRecord
              ? "Recorded. The deposit is closed and the user's activity updated."
              : "Paid. The deposit is closed and the user's balance refreshed."}
          </p>
        )}

        {shown.status === "preview" && canOperate && (
          <div className="space-y-3 border-t pt-3">
            <label className="block text-sm">
              <span className="text-gray-700">Reason (task, ticket, note — optional)</span>
              <Textarea
                className="mt-1"
                rows={2}
                maxLength={500}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="e.g. T-20: wire failed at card funding"
              />
            </label>
            <label className="flex items-start gap-2 text-sm text-gray-800">
              <Checkbox
                checked={reviewed}
                disabled={!shown.canConfirm || expired}
                onCheckedChange={(checked) => setReviewed(checked === true)}
              />
              <span>
                I checked the user, amount, network and destination above, and
                this {isRecord ? "transfer is the payout for this deposit" : "deposit has not been paid another way"}.
              </span>
            </label>
          </div>
        )}

        {shown.status === "preview" && !canOperate && (
          <p className="text-sm text-gray-500">
            You can view previews but not confirm them. Ask to be added to
            STUCK_TRANSFERS_ADMIN_EMAILS.
          </p>
        )}

        <DialogFooter>
          {shown.status === "submitted" && (
            <Button
              variant="outline"
              onClick={() => refresh.mutate()}
              disabled={refresh.isPending}
            >
              {refresh.isPending ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <RefreshCw className="size-4" />
              )}
              {/* Reading the chain can re-send the recorded transfer, so only
                  an operator does it; anyone else reloads the saved status. */}
              {canOperate ? "Check on chain" : "Reload status"}
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          {shown.status === "preview" && (
            <Button onClick={() => confirm.mutate()} disabled={!confirmable}>
              {confirm.isPending && <Loader2 className="size-4 animate-spin" />}
              {isRecord
                ? "Confirm and close deposit"
                : `Confirm — send ${shown.amountFormatted} ${shown.tokenSymbol}`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
