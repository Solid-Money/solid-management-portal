"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eraser, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { clearUserCardActivationFailure } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { CardActivationFailure } from "@/types";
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

interface ClearActivationFailureDialogProps {
  userId: string;
  username: string;
  failure: CardActivationFailure;
}

/**
 * Clear the card error a failed issuance left on this user's account.
 *
 * ## Why this exists
 *
 * Some card errors — a name the issuer could not use, above all — hide the
 * Activate button in the app, and nothing brings it back on its own: not the
 * issuer fixing their record, not the cardholder reopening the app. Until this,
 * reopening activation took an engineer editing the database by hand, and
 * customers who had been told "it's fixed, try again" sat in front of a screen
 * that would not let them.
 *
 * ## What it does
 *
 * It removes the error and nothing else. The cardholder sees Activate again;
 * nothing is issued and the issuer is not contacted. If the cause has not
 * actually been fixed, their next attempt records the same error again — so
 * clear it once the issuer has confirmed the fix, not before.
 */
export default function ClearActivationFailureDialog({
  userId,
  username,
  failure,
}: ClearActivationFailureDialogProps) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");

  const trimmedReason = reason.trim();

  const mutation = useMutation({
    mutationFn: async () =>
      (await clearUserCardActivationFailure(userId, trimmedReason)).data.data,
    onSuccess: () => {
      toast.success(
        `Card error cleared for ${username}. They can tap Activate in the app again.`,
      );
      setOpen(false);
      setReason("");
      // The panel stops showing the error, and the history gains the clear.
      for (const key of [
        "user-card",
        "user-card-audit-history",
        "user-audit-log",
      ]) {
        void queryClient.invalidateQueries({ queryKey: [key, userId] });
      }
    },
    onError: () => {
      // The API layer already surfaces the server's message as a toast; this
      // only keeps the dialog open so the operator can correct and retry.
    },
  });

  const busy = mutation.isPending;

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="cursor-pointer"
      >
        <Eraser className="h-4 w-4" />
        Clear error
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (busy) return;
          setOpen(next);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Eraser className="h-4 w-4 text-gray-400" />
              Clear the card error for {username}
            </DialogTitle>
            <DialogDescription>
              Removes the error below so the app shows Activate again. Nothing
              is issued — the customer still has to open the app and tap
              Activate.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1 rounded-md border border-gray-200 bg-gray-50 p-3 text-xs">
              <p className="font-medium text-gray-900">{failure.reason}</p>
              <p className="font-mono text-[11px] text-gray-500">
                {failure.code}
                {failure.occurredAt
                  ? ` · ${formatDateTime(failure.occurredAt)}`
                  : ""}
              </p>
            </div>

            <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Only clear it once the cause is fixed — for a name error, once the
              card partner has confirmed they corrected the record. If nothing
              has changed, the customer&apos;s next attempt fails the same way
              and the error comes back.
            </div>

            <div className="space-y-2">
              <Label htmlFor="clear-activation-failure-reason">Reason</Label>
              <Textarea
                id="clear-activation-failure-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={500}
                placeholder="e.g. Wirex confirmed the name is fixed (ticket #1234, T-414)"
                disabled={busy}
              />
              <p className="text-muted-foreground text-xs">
                Required. Recorded in the audit trail and posted to Slack with
                your name and the user&apos;s.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={busy}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              onClick={() => mutation.mutate()}
              disabled={busy || !trimmedReason}
              title={trimmedReason ? undefined : "A reason is required."}
              className="cursor-pointer"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Clear error
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
