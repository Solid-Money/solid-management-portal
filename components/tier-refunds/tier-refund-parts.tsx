"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ExternalLink,
  HandCoins,
  Loader2,
  Send,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/components/auth-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
  approveTierRefund,
  rejectTierRefund,
  retryTierRefund,
  settleTierRefundPaid,
} from "@/lib/api";
import {
  canApproveTierRefund,
  canRejectTierRefund,
  canRetryTierRefund,
  canSettleTierRefund,
  canSubmitTierRefundSettlement,
  FUSE_EXPLORER,
  retryNeedsNotPaidCheck,
  sameAdmin,
  shortAddress,
  TIER_REFUND_APPROVAL_REASON_LABEL,
  TIER_REFUND_SETTLE_OUTCOMES,
  TIER_REFUND_STATUS_LABEL,
  TIER_REFUND_STATUS_VARIANT,
  tierRefundNotPaidCheckKey,
  tierRefundSettlePeriodMoved,
  tierRefundTxHashes,
  usd,
} from "@/lib/tier-refunds";
import { formatDateTime } from "@/lib/utils";
import type {
  TierRefundActionResult,
  TierRefundEffects,
  TierRefundSettleOutcome,
  TierRefundView,
} from "@/types/tier-refunds";

export function TierRefundStatusBadge({ refund }: { refund: TierRefundView }) {
  return (
    <Badge variant={TIER_REFUND_STATUS_VARIANT[refund.status] ?? "muted"}>
      {TIER_REFUND_STATUS_LABEL[refund.status] ?? refund.status}
    </Badge>
  );
}

export function TxLink({ hash }: { hash: string | null }) {
  if (!hash) return <span className="text-gray-400">—</span>;
  return (
    <a
      href={`${FUSE_EXPLORER}/tx/${hash}`}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-mono text-xs text-blue-600 hover:underline"
    >
      {shortAddress(hash)}
      <ExternalLink className="h-3 w-3" />
    </a>
  );
}

export function AddressLink({ address }: { address: string | null }) {
  if (!address) return <span className="text-gray-400">—</span>;
  return (
    <a
      href={`${FUSE_EXPLORER}/address/${address}`}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-mono text-xs text-blue-600 hover:underline"
    >
      {shortAddress(address)}
      <ExternalLink className="h-3 w-3" />
    </a>
  );
}

/** What a confirmed refund also undid, one line each. */
export function TierRefundEffectsList({
  effects,
}: {
  effects: TierRefundEffects | null;
}) {
  const rows = [
    ["Membership", effects?.membership],
    ["Activity", effects?.activity],
    ["Held cashback", effects?.cashback],
    ["Referrer bonus", effects?.referralBonus],
    ["User told", effects?.notification],
  ] as const;
  if (!effects || rows.every(([, effect]) => !effect)) return null;
  return (
    <ul className="space-y-1 text-xs">
      {rows.map(([label, effect]) =>
        effect ? (
          <li key={label} className="flex items-start gap-1.5">
            {effect.ok ? (
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
            )}
            <span>
              <span className="font-medium text-gray-700">{label}:</span>{" "}
              <span className="text-gray-600">{effect.summary}</span>
            </span>
          </li>
        ) : null,
      )}
    </ul>
  );
}

/** Who asked, who approved, and why a refund is waiting or stopped. */
export function TierRefundTrail({ refund }: { refund: TierRefundView }) {
  return (
    <div className="space-y-1 text-xs text-gray-600">
      <p>
        Asked by <span className="font-medium">{refund.requestedBy}</span>{" "}
        {formatDateTime(refund.requestedAt)}: “{refund.reason}”
      </p>
      {refund.approvalRequired && refund.approvalReasons.length > 0 && (
        <p>
          Needs a second team member:{" "}
          {refund.approvalReasons
            .map((reason) => TIER_REFUND_APPROVAL_REASON_LABEL[reason])
            .join("; ")}
          {refund.status === "pending_approval" && refund.expiresAt
            ? ` — lapses ${formatDateTime(refund.expiresAt)}`
            : ""}
          {refund.status === "pending_approval" && refund.approvalRound > 0
            ? ` — back for approval (round ${refund.approvalRound + 1}): check it as it is now`
            : ""}
        </p>
      )}
      {refund.heldTransfer && (
        <div className="space-y-0.5 rounded-md border border-amber-200 bg-amber-50 p-2 text-amber-900">
          <p className="font-medium">
            Came back for approval {formatDateTime(refund.heldTransfer.heldAt)}:
            nonce {refund.heldTransfer.nonce} of payout wallet{" "}
            <AddressLink address={refund.heldTransfer.payoutWallet} /> was used
            by a transaction the backend did not send.
          </p>
          <p>
            Not its transfer <TxLink hash={refund.heldTransfer.txHash} />, nor
            the one cancelling it{" "}
            <TxLink hash={refund.heldTransfer.voidTxHash} />. Find that
            transaction on the wallet&apos;s explorer page at this nonce; approve
            only if it did not pay the user.
          </p>
        </div>
      )}
      {refund.approvedBy && (
        <p>
          Approved by <span className="font-medium">{refund.approvedBy}</span>
          {refund.approvedAt ? ` ${formatDateTime(refund.approvedAt)}` : ""}
        </p>
      )}
      {refund.rejectedBy && (
        <p>
          Rejected by <span className="font-medium">{refund.rejectedBy}</span>
          {refund.rejectReason ? `: “${refund.rejectReason}”` : ""}
        </p>
      )}
      {refund.status === "expired" && refund.rejectReason && (
        <p>{refund.rejectReason}</p>
      )}
      {refund.lastSendError &&
        (refund.status === "approved" ||
          refund.status === "pending_approval") && (
          <p className="text-amber-700">
            Not sent yet: {refund.lastSendError}
          </p>
        )}
      {refund.failureReason && refund.status === "failed" && (
        <p className="text-red-700">{refund.failureReason}</p>
      )}
      {refund.awaitingSettlement && (
        <p className="text-amber-700">
          Its transfer paid the user, but the membership changed before it
          could be ended for it, so new refunds wait. Settle it as paid: end
          the membership for it, or keep it and recover the amount by hand.
        </p>
      )}
      {refund.settlement && (
        <p>
          Settled as paid by{" "}
          <span className="font-medium">{refund.settlement.by}</span>{" "}
          {formatDateTime(refund.settlement.at)},{" "}
          {refund.settlement.outcome === "ended_membership"
            ? "ending the membership for it"
            : "keeping the membership (amount to recover by hand)"}
          : “{refund.settlement.note}”
        </p>
      )}
      {refund.confirmedAt && (
        <p>Confirmed {formatDateTime(refund.confirmedAt)}</p>
      )}
    </div>
  );
}

type Action = "approve" | "reject" | "retry" | "settle";

/**
 * Approve, Reject, Send now and Settle as paid for one refund, each
 * confirmed in a dialog. The server enforces every rule; buttons it would
 * refuse are not shown.
 */
export function TierRefundActions({
  refund,
  onDone,
}: {
  refund: TierRefundView;
  onDone?: (result: TierRefundActionResult) => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [action, setAction] = useState<Action | null>(null);
  const [reason, setReason] = useState("");
  const [outcome, setOutcome] = useState<TierRefundSettleOutcome | "">("");
  // The approval round the admin checked: taken when the dialog opens, and
  // moved on only when they say they checked the refund again as it is now.
  const [reviewedRound, setReviewedRound] = useState(0);
  // The membership period the admin checked for ending it: taken when the
  // settle dialog opens, and moved on only when they check it again.
  const [reviewedPeriod, setReviewedPeriod] = useState<string | null>(null);
  // The failure and transfers "none of them paid the user" was ticked for.
  const [notPaidCheckedFor, setNotPaidCheckedFor] = useState<string | null>(
    null,
  );
  const needsNotPaidCheck = retryNeedsNotPaidCheck(refund);
  const currentRound = refund.approvalRound ?? 0;
  const roundChanged = action === "approve" && reviewedRound !== currentRound;
  const currentPeriod = refund.endBlockedPeriodStart ?? null;
  const periodMoved =
    action === "settle" &&
    tierRefundSettlePeriodMoved(refund, outcome, reviewedPeriod);
  const notPaidCheckKey = tierRefundNotPaidCheckKey(refund);
  const checkedNotPaid = notPaidCheckedFor === notPaidCheckKey;

  const mutation = useMutation({
    mutationFn: async (which: Action) => {
      if (which === "approve") {
        // The round the admin checked: one that came back for approval
        // since is refused, to be checked again as it is now.
        return (await approveTierRefund(refund.id, reviewedRound)).data.data;
      }
      if (which === "retry") {
        // The transfers listed when "none of them paid the user" was ticked:
        // the tick is cleared when a refresh lists others.
        return (
          await retryTierRefund(
            refund.id,
            needsNotPaidCheck && checkedNotPaid
              ? tierRefundTxHashes(refund)
              : undefined,
          )
        ).data.data;
      }
      if (which === "settle") {
        if (!outcome) throw new Error("Choose how to settle it");
        // Ending the membership: the period the admin checked, never one a
        // refresh brought in since (the server refuses any other).
        return (
          await settleTierRefundPaid(
            refund.id,
            outcome,
            reason.trim(),
            reviewedPeriod ?? undefined,
          )
        ).data.data;
      }
      return (await rejectTierRefund(refund.id, reason.trim())).data.data;
    },
    onSuccess: (result) => {
      toast.success(TIER_REFUND_STATUS_LABEL[result.refund.status], {
        description: result.message,
      });
      setAction(null);
      setReason("");
      setOutcome("");
      setReviewedPeriod(null);
      setNotPaidCheckedFor(null);
      void queryClient.invalidateQueries({ queryKey: ["tier-refunds"] });
      void queryClient.invalidateQueries({
        queryKey: ["user-tier-refunds", refund.userId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["user-tier-membership", refund.userId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["user-audit-log", refund.userId],
      });
      onDone?.(result);
    },
    // The API layer toasts the server's reason; the dialog stays open.
  });

  const approvable = canApproveTierRefund(refund, user?.email);
  const ownRequest = sameAdmin(refund.requestedBy, user?.email);
  const rejectable = canRejectTierRefund(refund);
  const retryable = canRetryTierRefund(refund);
  const settleable = canSettleTierRefund(refund);
  if (!approvable && !rejectable && !retryable && !settleable && !ownRequest) {
    return null;
  }
  const noteReady = reason.trim().length >= 3;

  const close = () => {
    if (!mutation.isPending) {
      setAction(null);
      setReason("");
      setOutcome("");
      setReviewedPeriod(null);
      setNotPaidCheckedFor(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {approvable && (
        <Button
          size="sm"
          onClick={() => {
            setReviewedRound(currentRound);
            setAction("approve");
          }}
          className="cursor-pointer"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Approve and send
        </Button>
      )}
      {refund.status === "pending_approval" && ownRequest && (
        <span className="text-xs text-gray-500">
          Another team member must approve your request.
        </span>
      )}
      {retryable && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => setAction("retry")}
          className="cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
          Send now
        </Button>
      )}
      {settleable && (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setReviewedPeriod(currentPeriod);
            setAction("settle");
          }}
          className="cursor-pointer"
        >
          <HandCoins className="h-3.5 w-3.5" />
          Settle as paid
        </Button>
      )}
      {rejectable && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => setAction("reject")}
          className="cursor-pointer text-red-700 hover:text-red-800"
        >
          <XCircle className="h-3.5 w-3.5" />
          {ownRequest ? "Withdraw" : "Reject"}
        </Button>
      )}

      <Dialog
        open={action !== null}
        onOpenChange={(open) => (open ? null : close())}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {action === "approve"
                ? `Approve and send ${usd(refund.amountUsd)}?`
                : action === "retry"
                  ? `Send ${usd(refund.amountUsd)} now?`
                  : action === "settle"
                    ? `Settle ${usd(refund.amountUsd)} as paid?`
                    : ownRequest
                      ? "Withdraw this refund request?"
                      : "Reject this refund?"}
            </DialogTitle>
            <DialogDescription>
              {action === "reject"
                ? "Nothing is sent and the membership is left as it is. The reason goes on the user's audit trail."
                : action === "settle"
                  ? `Its transfer of ${usd(refund.amountUsd)} to ${shortAddress(
                      refund.safeAddress,
                    )} was mined, but the membership changed before it could be ended for it. The chain is checked again before anything is saved, and nothing is sent either way. This cannot be undone.`
                  : `${usd(refund.amountUsd)} USDC goes from the Tier Refund Payout Wallet to ${shortAddress(
                      refund.safeAddress,
                    )} on Fuse and the ${refund.tier} membership ends at once. This cannot be undone.`}
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-md border border-gray-200 p-3">
            <TierRefundTrail refund={refund} />
          </div>

          {roundChanged && (
            <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <p>
                This refund came back for approval while this was open, with
                something new to check (above). Check it again as it is now
                before approving it.
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setReviewedRound(currentRound)}
                disabled={mutation.isPending}
                className="cursor-pointer"
              >
                I checked it again
              </Button>
            </div>
          )}

          {action === "retry" && needsNotPaidCheck && (
            <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <p>
                This refund failed because its nonce was used by another
                transaction and no receipt for its transfer was found. A node
                that lagged could also cause that, so check each transfer on
                the explorer first; sending again while one of them paid would
                pay the user twice.
              </p>
              <ul className="space-y-0.5">
                {tierRefundTxHashes(refund).map((hash) => (
                  <li key={hash}>
                    <TxLink hash={hash} />
                  </li>
                ))}
              </ul>
              <div className="flex items-start gap-2">
                <Checkbox
                  id={`not-paid-${refund.id}`}
                  checked={checkedNotPaid}
                  onCheckedChange={(value) =>
                    setNotPaidCheckedFor(value === true ? notPaidCheckKey : null)
                  }
                  disabled={mutation.isPending}
                  className="mt-0.5"
                />
                <Label
                  htmlFor={`not-paid-${refund.id}`}
                  className="text-xs leading-snug font-normal"
                >
                  I checked these on the explorer: none of them paid the user.
                </Label>
              </div>
            </div>
          )}

          {action === "settle" && (
            <div className="space-y-2">
              <Label htmlFor={`settle-outcome-${refund.id}`}>
                How to settle it
              </Label>
              <Select
                value={outcome}
                onValueChange={(value) =>
                  setOutcome(value as TierRefundSettleOutcome)
                }
                disabled={mutation.isPending}
              >
                <SelectTrigger
                  id={`settle-outcome-${refund.id}`}
                  className="w-full"
                >
                  <SelectValue placeholder="Choose what the team decided" />
                </SelectTrigger>
                <SelectContent>
                  {(
                    Object.keys(
                      TIER_REFUND_SETTLE_OUTCOMES,
                    ) as TierRefundSettleOutcome[]
                  ).map((key) => (
                    <SelectItem key={key} value={key}>
                      {TIER_REFUND_SETTLE_OUTCOMES[key].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {outcome && (
                <p className="rounded-md border border-gray-200 bg-gray-50 p-2 text-xs text-gray-700">
                  {TIER_REFUND_SETTLE_OUTCOMES[outcome].preview(refund)}
                </p>
              )}
              {periodMoved && currentPeriod && (
                <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <p>
                    The membership moved to another period while this was
                    open: the one it is in now started{" "}
                    {formatDateTime(currentPeriod)}. Check it again before
                    ending it.
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setReviewedPeriod(currentPeriod)}
                    disabled={mutation.isPending}
                    className="cursor-pointer"
                  >
                    I checked it again
                  </Button>
                </div>
              )}
              <Label htmlFor={`settle-note-${refund.id}`}>Note</Label>
              <Textarea
                id={`settle-note-${refund.id}`}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={500}
                placeholder="e.g. Renewed on 10 Oct; recovering the refund from the user by hand"
                disabled={mutation.isPending}
              />
            </div>
          )}

          {action === "reject" && (
            <div className="space-y-2">
              <Label htmlFor={`reject-${refund.id}`}>Reason</Label>
              <Textarea
                id={`reject-${refund.id}`}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={500}
                placeholder="e.g. Not eligible under the refund policy"
                disabled={mutation.isPending}
              />
            </div>
          )}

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
              variant={action === "reject" ? "destructive" : "default"}
              onClick={() => action && mutation.mutate(action)}
              disabled={
                mutation.isPending ||
                roundChanged ||
                periodMoved ||
                (action === "reject" && !noteReady) ||
                (action === "settle" &&
                  (!canSubmitTierRefundSettlement(refund, outcome) ||
                    !noteReady)) ||
                (action === "retry" && needsNotPaidCheck && !checkedNotPaid)
              }
              className="cursor-pointer"
            >
              {mutation.isPending && <Loader2 className="animate-spin" />}
              {action === "approve"
                ? "Approve and send"
                : action === "retry"
                  ? "Send now"
                  : action === "settle"
                    ? "Settle as paid"
                    : ownRequest
                      ? "Withdraw"
                      : "Reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
