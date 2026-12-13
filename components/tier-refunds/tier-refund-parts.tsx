"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Send,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { useAuth } from "@/components/auth-provider";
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
import {
  approveTierRefund,
  rejectTierRefund,
  retryTierRefund,
} from "@/lib/api";
import {
  canApproveTierRefund,
  canRejectTierRefund,
  canRetryTierRefund,
  FUSE_EXPLORER,
  sameAdmin,
  shortAddress,
  TIER_REFUND_APPROVAL_REASON_LABEL,
  TIER_REFUND_STATUS_LABEL,
  TIER_REFUND_STATUS_VARIANT,
  usd,
} from "@/lib/tier-refunds";
import { formatDateTime } from "@/lib/utils";
import type {
  TierRefundActionResult,
  TierRefundEffects,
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
        </p>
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
      {refund.confirmedAt && (
        <p>Confirmed {formatDateTime(refund.confirmedAt)}</p>
      )}
    </div>
  );
}

type Action = "approve" | "reject" | "retry";

/**
 * Approve, Reject and Send now for one refund, each confirmed in a dialog.
 * The server enforces every rule; buttons it would refuse are not shown.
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

  const mutation = useMutation({
    mutationFn: async (which: Action) => {
      if (which === "approve") {
        return (await approveTierRefund(refund.id)).data.data;
      }
      if (which === "retry") {
        return (await retryTierRefund(refund.id)).data.data;
      }
      return (await rejectTierRefund(refund.id, reason.trim())).data.data;
    },
    onSuccess: (result) => {
      toast.success(TIER_REFUND_STATUS_LABEL[result.refund.status], {
        description: result.message,
      });
      setAction(null);
      setReason("");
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
  if (!approvable && !rejectable && !retryable && !ownRequest) return null;

  const close = () => {
    if (!mutation.isPending) {
      setAction(null);
      setReason("");
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {approvable && (
        <Button
          size="sm"
          onClick={() => setAction("approve")}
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
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {action === "approve"
                ? `Approve and send ${usd(refund.amountUsd)}?`
                : action === "retry"
                  ? `Send ${usd(refund.amountUsd)} now?`
                  : ownRequest
                    ? "Withdraw this refund request?"
                    : "Reject this refund?"}
            </DialogTitle>
            <DialogDescription>
              {action === "reject"
                ? "Nothing is sent and the membership is left as it is. The reason goes on the user's audit trail."
                : `${usd(refund.amountUsd)} USDC goes from the Tier Refund Payout Wallet to ${shortAddress(
                    refund.safeAddress,
                  )} on Fuse and the ${refund.tier} membership ends at once. This cannot be undone.`}
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-md border border-gray-200 p-3">
            <TierRefundTrail refund={refund} />
          </div>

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
                (action === "reject" && reason.trim().length < 3)
              }
              className="cursor-pointer"
            >
              {mutation.isPending && <Loader2 className="animate-spin" />}
              {action === "approve"
                ? "Approve and send"
                : action === "retry"
                  ? "Send now"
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
