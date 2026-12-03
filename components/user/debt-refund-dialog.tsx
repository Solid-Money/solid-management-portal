"use client";

import { useState } from "react";
import { Banknote, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { useDebtRefundPreview, useRefundDebts } from "@/hooks/use-referral-review";
import { formatUsd } from "@/lib/utils";
import type {
  DebtRefundLine,
  DebtRefundResult,
  DebtRefundState,
} from "@/types/referral-review";
import UserLink from "@/components/user-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const STATE: Record<
  DebtRefundState,
  { label: string; variant: "success" | "warning" | "danger" | "info" | "muted" }
> = {
  ready: { label: "Will be paid back", variant: "info" },
  // Failed, or never reported back — the line's note says which.
  retry: { label: "Will be sent again", variant: "warning" },
  paid: { label: "Paid back", variant: "success" },
  pending: { label: "Send in progress", variant: "warning" },
  waiting: { label: "Waiting on a payout", variant: "warning" },
  not_refundable: { label: "Not owed back", variant: "muted" },
};

/**
 * Pay back what was netted under referral debts that turned out not to be
 * owed — the reward they were booked for was reinstated.
 *
 * Opens on a fresh preview from the debt ledger: who gets what, and why any
 * debt is left alone. Nothing is sent until the admin gives a reason and
 * confirms; each debt is then paid once, to the user it was taken from, and
 * filed on their audit trail. A failed send stays listed so it can be retried.
 */
export default function DebtRefundDialog({
  debtIds,
  label,
  size = "sm",
  variant = "outline",
  showTrigger = true,
}: {
  debtIds: string[];
  label: string;
  size?: "sm" | "default";
  variant?: "outline" | "default";
  /**
   * Whether the button that opens it shows. An open dialog stays open
   * either way: paying a debt back refreshes the debt list, and the debt is
   * then no longer one to pay back — the result must stay up until the admin
   * closes it.
   */
  showTrigger?: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {showTrigger && (
        <Button
          size={size}
          variant={variant}
          onClick={() => setOpen(true)}
          disabled={debtIds.length === 0}
          className="cursor-pointer"
        >
          <Banknote className="h-4 w-4" />
          {label}
        </Button>
      )}
      {/* Mounted only while open: each opening reads a fresh preview and
          starts with an empty reason. */}
      {open && (
        <RefundDialogBody debtIds={debtIds} onClose={() => setOpen(false)} />
      )}
    </>
  );
}

function RefundDialogBody({
  debtIds,
  onClose,
}: {
  debtIds: string[];
  onClose: () => void;
}) {
  const preview = useDebtRefundPreview(debtIds, true);
  const refund = useRefundDebts();
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<DebtRefundResult | null>(null);

  const lines = result?.lines ?? preview.data?.lines ?? [];
  const toSend = preview.data?.toSend;
  // Only against a preview that is current: a refetch that failed, or is
  // still running, leaves the last data in place, and that is not what the
  // admin should confirm against.
  const previewCurrent = preview.isSuccess && !preview.isFetching;
  const canSend =
    !result &&
    previewCurrent &&
    !!toSend &&
    toSend.count > 0 &&
    !!reason.trim() &&
    !refund.isPending;

  const confirm = () =>
    refund.mutate(
      { debtIds, reason: reason.trim() },
      {
        onSuccess: (outcome) => {
          setResult(outcome);
          if (outcome.failed > 0) {
            toast.error(
              `${outcome.failed} refund${outcome.failed === 1 ? "" : "s"} failed — see the list`,
            );
          } else {
            toast.success(
              `Paid back ${formatUsd(outcome.sent.amountUsd)} to ${outcome.sent.count} user${outcome.sent.count === 1 ? "" : "s"}`,
            );
          }
        },
        onError: (error) => toast.error(error.message),
      },
    );

  return (
    <Dialog
      open
      onOpenChange={(next) => (!next && !refund.isPending ? onClose() : null)}
    >
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Pay back what was taken</DialogTitle>
          <DialogDescription>
            These amounts were netted from the users&apos; referral payouts to
            repay debts that turned out not to be owed. Each is sent once, to
            the user it was taken from, in the referral payout asset.
          </DialogDescription>
        </DialogHeader>

        {/* A stored result is shown whatever the preview's refetch after the
            send does: it is what the admin needs to read, tx hashes and any
            failures included. */}
        {!result && preview.isLoading ? (
          <div className="flex h-24 items-center justify-center">
            <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
          </div>
        ) : !result && preview.isError ? (
          <div className="flex items-center justify-between rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <span>{preview.error.message || "Could not load the preview."}</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void preview.refetch()}
              className="cursor-pointer"
            >
              Retry
            </Button>
          </div>
        ) : (
          <>
            <RefundLines lines={lines} />
            {result ? (
              <p
                className={`rounded-md p-3 text-sm ${
                  result.failed > 0
                    ? "bg-amber-50 text-amber-900"
                    : "bg-emerald-50 text-emerald-900"
                }`}
              >
                Sent {formatUsd(result.sent.amountUsd)} to{" "}
                {result.sent.count} user{result.sent.count === 1 ? "" : "s"}
                {result.failed > 0 &&
                  ` · ${result.failed} failed — open this again to retry them`}
                .
              </p>
            ) : toSend && toSend.count > 0 ? (
              <p className="rounded-md bg-gray-50 p-3 text-sm text-gray-800">
                Confirming sends <strong>{formatUsd(toSend.amountUsd)}</strong>{" "}
                across <strong>{toSend.count}</strong> refund
                {toSend.count === 1 ? "" : "s"}.
              </p>
            ) : (
              <p className="rounded-md bg-gray-50 p-3 text-sm text-gray-600">
                No refunds can be sent now — see each line for why.
              </p>
            )}
            {(preview.data?.unknownIds.length ?? 0) > 0 && (
              <p className="text-xs text-amber-800">
                {preview.data?.unknownIds.length} debt id(s) were not found.
              </p>
            )}
            {!result && toSend && toSend.count > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor="debt-refund-reason">Reason</Label>
                <Textarea
                  id="debt-refund-reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  maxLength={500}
                  rows={2}
                  placeholder="e.g. T-437: reward reinstated — reversed by mistake after the card switch"
                />
              </div>
            )}
          </>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={refund.isPending}
            className="cursor-pointer"
          >
            {result ? "Close" : "Cancel"}
          </Button>
          {!result && (
            <Button
              onClick={confirm}
              disabled={!canSend}
              className="cursor-pointer"
            >
              {refund.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Pay back {toSend ? formatUsd(toSend.amountUsd) : ""}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RefundLines({ lines }: { lines: DebtRefundLine[] }) {
  if (lines.length === 0) return null;
  return (
    <div className="max-h-72 overflow-auto rounded-md border border-gray-100">
      <table className="min-w-full text-xs">
        <thead className="sticky top-0 bg-gray-50 text-gray-500">
          <tr>
            <th className="px-3 py-2 text-left font-medium">Paid back to</th>
            <th className="px-3 py-2 text-left font-medium">Side</th>
            <th className="px-3 py-2 text-right font-medium">Amount</th>
            <th className="px-3 py-2 text-left font-medium">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {lines.map((line) => {
            // A state this build does not know yet reads as itself, muted.
            const state = STATE[line.state] ?? {
              label: line.state,
              variant: "muted" as const,
            };
            return (
              <tr key={line.debtId} className="align-top">
                <td className="px-3 py-2">
                  <UserLink userId={line.userId} username={line.username} />
                </td>
                <td className="px-3 py-2 text-gray-600">{line.side}</td>
                <td className="px-3 py-2 text-right whitespace-nowrap font-medium text-gray-900">
                  {formatUsd(line.amountUsd)}
                  <span className="ml-1 text-[10px] text-gray-500">
                    in {line.token}
                  </span>
                </td>
                <td className="px-3 py-2">
                  <Badge variant={state.variant}>{state.label}</Badge>
                  {line.note && (
                    <p className="mt-1 max-w-xs text-[11px] text-gray-500">
                      {line.note}
                    </p>
                  )}
                  {line.txHash && (
                    <p
                      className="mt-1 max-w-xs truncate font-mono text-[10px] text-gray-400"
                      title={line.txHash}
                    >
                      {line.txHash}
                    </p>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
