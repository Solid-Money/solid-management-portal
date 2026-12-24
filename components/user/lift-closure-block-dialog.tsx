"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { getClosureBlockPreview, liftClosureBlock } from "@/lib/api";
import {
  DECLINE_WINDOW_OPTIONS,
  DEFAULT_DECLINE_WINDOW_DAYS,
} from "@/lib/card-spend-blocks";
import { formatDateTime } from "@/lib/utils";
import type {
  ClosureBlockLiftPreview,
  LiftClosureBlockResult,
} from "@/types/card-spend-blocks";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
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

interface LiftClosureBlockDialogProps {
  userId: string;
  username: string;
  open: boolean;
  /** Called when support closes the dialog, whether or not it lifted. */
  onClose: () => void;
}

/**
 * Lift the card-spend block a closure left on an account that is open again.
 *
 * Two steps. Opening the dialog previews the lift: the server checks that the
 * account is open, was not closed for security, that the block is closure's
 * own and that the Safe owes nothing, and says how often the card has been
 * declined. Confirm only enables on a preview that loaded and passed every
 * check, with a reason given, and the server runs the checks again before it
 * writes — the preview can be minutes old by then.
 *
 * Controlled, and owned by a parent that outlives the block: a successful lift
 * refetches the card and the list, which removes the button that opened this,
 * and the outcome has to stay up until support presses Done. The same reason
 * `RecoverAccountDialog` is mounted whether or not the account is closed.
 */
export default function LiftClosureBlockDialog({
  userId,
  username,
  open,
  onClose,
}: LiftClosureBlockDialogProps) {
  const [windowDays, setWindowDays] = useState(DEFAULT_DECLINE_WINDOW_DAYS);
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<LiftClosureBlockResult | null>(null);
  const queryClient = useQueryClient();

  const preview = useQuery({
    queryKey: ["closure-block-preview", userId, windowDays],
    queryFn: async () =>
      (await getClosureBlockPreview(userId, windowDays)).data.data,
    enabled: open && !result,
    // Always the current state when the dialog opens: it decides a write.
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const trimmedReason = reason.trim();

  const mutation = useMutation({
    mutationFn: async () =>
      (await liftClosureBlock(userId, trimmedReason)).data.data,
    onSuccess: (data) => {
      toast.success(`Card spending unblocked for ${username}`);
      setResult(data);
      setReason("");
      void queryClient.invalidateQueries({ queryKey: ["user-card", userId] });
      void queryClient.invalidateQueries({
        queryKey: ["user-audit-log", userId],
      });
      // The card panel's own admin-action list shows the lift too.
      void queryClient.invalidateQueries({
        queryKey: ["user-card-audit-history", userId],
      });
      void queryClient.invalidateQueries({ queryKey: ["card-spend-blocks"] });
    },
    onError: () => {
      // The API layer already surfaces the server's refusal as a toast. Re-run
      // the preview so the dialog shows what changed.
      void preview.refetch();
    },
  });

  const close = () => {
    if (mutation.isPending) return;
    setResult(null);
    setReason("");
    onClose();
  };

  const data = preview.data;
  const reasonMaxLength = data?.limits.reasonMaxLength;
  // Only on a preview that loaded: after a failed refresh Query keeps the last
  // data, which must not re-enable a confirm support can no longer check.
  const previewOk = preview.isSuccess && data?.eligible === true;
  const canConfirm =
    previewOk &&
    trimmedReason.length > 0 &&
    !preview.isFetching &&
    !mutation.isPending;

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => (next ? undefined : close())}>
        <DialogContent className="sm:max-w-lg">
          {result ? (
            <LiftOutcome result={result} username={username} onDone={close} />
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Lift leftover closure block</DialogTitle>
                <DialogDescription>
                  <span className="font-medium text-gray-900">{username}</span>
                  &apos;s account is open, but their card still carries the
                  block that closing it placed, so every payment is declined.
                  Lifting it lets the card authorize again from the next tap.
                </DialogDescription>
              </DialogHeader>

              {preview.isLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                </div>
              ) : preview.isError || !data ? (
                // Never a guessed "OK to lift" on a failed read.
                <div className="flex items-center justify-between gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  <span>Could not load the preview.</span>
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
                <PreviewDetails
                  preview={data}
                  windowDays={windowDays}
                  onWindowChange={setWindowDays}
                  refreshing={preview.isFetching}
                  onRefresh={() => void preview.refetch()}
                />
              )}

              {previewOk && (
                <div className="space-y-2">
                  <Label htmlFor="lift-closure-block-reason">Reason</Label>
                  <Textarea
                    id="lift-closure-block-reason"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    maxLength={reasonMaxLength}
                    placeholder="e.g. T-176: account reopened by hand on 18 Sep, closure block left behind. Customer confirmed in chat."
                    disabled={mutation.isPending}
                  />
                  <p className="text-muted-foreground text-xs">
                    Required. Recorded in the audit trail and posted to Slack
                    with your name and the user&apos;s.
                    {reasonMaxLength
                      ? ` ${trimmedReason.length}/${reasonMaxLength}.`
                      : ""}
                  </p>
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
                  onClick={() => mutation.mutate()}
                  disabled={!canConfirm}
                  className="cursor-pointer"
                >
                  {mutation.isPending && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Confirm lift
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

/** The server's checks and the facts behind them. */
function PreviewDetails({
  preview,
  windowDays,
  onWindowChange,
  refreshing,
  onRefresh,
}: {
  preview: ClosureBlockLiftPreview;
  windowDays: number;
  onWindowChange: (days: number) => void;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const uncollected = preview.uncollected.count;
  const checks = [
    {
      ok: !preview.account.closed,
      label: preview.account.closed
        ? `Account is closed${preview.account.closedAt ? ` (since ${formatDateTime(preview.account.closedAt)})` : ""}`
        : "Account is open",
    },
    {
      ok: !preview.account.securityHold,
      label: preview.account.securityHold
        ? "Closed for security"
        : "Not closed for security",
    },
    {
      ok: preview.block.kind === "closure_leftover",
      label: !preview.block.blocked
        ? "Card spending is not blocked"
        : preview.block.kind === "closure_leftover" ||
            preview.block.kind === "account_closure"
          ? "Block was placed by closing the account"
          : "Block was not placed by closing the account",
    },
    {
      ok: uncollected === 0,
      label:
        uncollected === 0
          ? "No uncollected card payments"
          : `${uncollected} uncollected card payment${uncollected === 1 ? "" : "s"}`,
    },
  ];

  return (
    <div className="space-y-3 text-xs">
      <ul className="space-y-1">
        {checks.map((check) => (
          <li key={check.label} className="flex items-center gap-1.5">
            {check.ok ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
            ) : (
              <XCircle className="h-3.5 w-3.5 shrink-0 text-red-600" />
            )}
            <span className={check.ok ? "text-gray-700" : "text-red-800"}>
              {check.label}
            </span>
          </li>
        ))}
      </ul>

      {preview.refusal && (
        <div className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{preview.refusal.message}</span>
        </div>
      )}

      <dl className="grid gap-2 rounded-md border border-gray-200 bg-gray-50 p-3">
        {preview.block.reason && (
          <div>
            <dt className="text-gray-500">Blocked because</dt>
            <dd className="mt-0.5 break-words font-mono text-gray-900">
              {preview.block.reason}
            </dd>
          </div>
        )}
        {preview.safeAddress && (
          <div>
            <dt className="text-gray-500">Safe</dt>
            <dd className="mt-0.5 flex items-center gap-1 font-mono text-gray-900">
              <span className="break-all">{preview.safeAddress}</span>
              <CopyButton value={preview.safeAddress} label="Safe address" />
            </dd>
          </div>
        )}
        <div>
          <dt className="flex items-center justify-between gap-2 text-gray-500">
            <span>Declined by the block</span>
            <Select
              value={String(windowDays)}
              onValueChange={(value) => onWindowChange(Number(value))}
            >
              <SelectTrigger size="sm" className="h-7 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DECLINE_WINDOW_OPTIONS.map((days) => (
                  <SelectItem key={days} value={String(days)}>
                    Last {days} days
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </dt>
          <dd className="mt-0.5 text-gray-900">
            {preview.declines.count === 0
              ? `No declines in the last ${preview.declines.windowDays} days`
              : `${preview.declines.count} decline${preview.declines.count === 1 ? "" : "s"} in the last ${preview.declines.windowDays} days`}
            {preview.declines.lastAt
              ? ` · last ${formatDateTime(preview.declines.lastAt)}`
              : ""}
          </dd>
        </div>
      </dl>

      <div className="flex justify-end">
        <Button
          size="sm"
          variant="outline"
          onClick={onRefresh}
          disabled={refreshing}
          className="cursor-pointer"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
          />
          Refresh preview
        </Button>
      </div>
    </div>
  );
}

/** What the lift did, in words support can pass on to the user. */
function LiftOutcome({
  result,
  username,
  onDone,
}: {
  result: LiftClosureBlockResult;
  username: string;
  onDone: () => void;
}) {
  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          Card spending unblocked
        </DialogTitle>
        <DialogDescription>
          <span className="font-medium text-gray-900">{username}</span>&apos;s
          card authorizes again from the next payment. They can retry any
          declined payment or subscription now. Nothing else needs clearing.
        </DialogDescription>
      </DialogHeader>

      {result.auditRecorded === false && (
        <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            The block is lifted, but the audit trail could not be written.
            Note who lifted it, when and why on the support task.
          </span>
        </div>
      )}

      <p className="text-xs text-gray-500">
        Lifted “{result.previousReason}” · by {result.adminUsername} ·{" "}
        {formatDateTime(result.liftedAt)}
      </p>

      <DialogFooter>
        <Button variant="outline" onClick={onDone} className="cursor-pointer">
          Done
        </Button>
      </DialogFooter>
    </>
  );
}
