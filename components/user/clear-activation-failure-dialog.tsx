"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Eraser, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { CARD_NAME_RETRY_QUERY_KEY } from "@/hooks/use-general-config";
import {
  clearUserCardActivationFailure,
  previewClearUserCardActivationFailure,
} from "@/lib/api";
import {
  CLEAR_VERDICTS,
  describeFailureSource,
  NAME_RETRY_STATES,
} from "@/lib/card-name-retry";
import { formatDateTime } from "@/lib/utils";
import type {
  CardActivationFailure,
  ClearActivationFailurePreview,
} from "@/types";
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
 *
 * Opening it previews the clear: the error with who raised it, and for a
 * Wirex name error whether Wirex's profile holds the name now (presence only,
 * never the name). Confirming sends that preview's token, and is refused if
 * the error changed since; the dialog then previews again.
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

  const preview = useQuery<ClearActivationFailurePreview>({
    queryKey: ["clear-activation-failure-preview", userId],
    queryFn: async () =>
      (await previewClearUserCardActivationFailure(userId)).data.data,
    enabled: open,
    // Always the live state: the clear is checked against this preview.
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const mutation = useMutation({
    mutationFn: async () => {
      const token = preview.data?.previewToken;
      if (!token) throw new Error("Preview first.");
      return (await clearUserCardActivationFailure(userId, trimmedReason, token))
        .data.data;
    },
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
      void queryClient.invalidateQueries({
        queryKey: CARD_NAME_RETRY_QUERY_KEY,
      });
    },
    onError: () => {
      // The API layer already surfaces the server's message as a toast. The
      // usual refusal is "changed since the preview": take a fresh one and
      // keep the dialog, and the typed reason, open.
      void preview.refetch();
    },
  });

  const busy = mutation.isPending;
  const data = preview.data;
  const shownFailure = data?.failure ?? failure;
  const verdict = data ? CLEAR_VERDICTS[data.verdict] : null;
  // A failed "Check again" keeps the last preview's data, but its token is no
  // longer the live state: Clear waits for a check that succeeded.
  const canClear =
    preview.isSuccess &&
    !!data?.previewToken &&
    !data.blocked &&
    !!trimmedReason &&
    !busy &&
    !preview.isFetching;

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
              <p className="font-medium text-gray-900">
                {shownFailure.reason}
              </p>
              <p className="font-mono text-[11px] text-gray-500">
                {shownFailure.code}
                {shownFailure.occurredAt
                  ? ` · ${formatDateTime(shownFailure.occurredAt)}`
                  : ""}
              </p>
              {data ? (
                <dl className="mt-2 grid grid-cols-1 gap-1 text-[11px] text-gray-600 sm:grid-cols-2">
                  <div>
                    <dt className="inline font-medium">Raised by: </dt>
                    <dd className="inline">
                      {describeFailureSource(shownFailure.source)}
                    </dd>
                  </div>
                  {shownFailure.autoRetry ? (
                    <div>
                      <dt className="inline font-medium">Automatic retry: </dt>
                      <dd className="inline">
                        {NAME_RETRY_STATES[shownFailure.autoRetry.state]
                          ?.label ?? shownFailure.autoRetry.state}
                        {shownFailure.autoRetry.retryAt
                          ? ` · ${formatDateTime(shownFailure.autoRetry.retryAt)}`
                          : ""}
                        {` (${shownFailure.autoRetriesUsed ?? 0} of ${shownFailure.autoRetry.maxAttempts} used)`}
                      </dd>
                    </div>
                  ) : null}
                  {shownFailure.issuerMessage ? (
                    <div className="sm:col-span-2">
                      <dt className="inline font-medium">Wirex said: </dt>
                      <dd className="inline font-mono">
                        {shownFailure.issuerMessage}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              ) : null}
            </div>

            {preview.isLoading || (preview.isFetching && !data) ? (
              <div className="flex items-center gap-2 text-xs text-gray-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Checking with the issuer…
              </div>
            ) : null}

            {preview.isError && !preview.isFetching ? (
              <div className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                {data
                  ? "Could not check again. What is shown below is from the last check, and Clear stays off until a check succeeds: use Check again, or reload the page if the error may have been cleared already."
                  : "Could not preview clearing this error. Reload the page; it may have been cleared already."}
              </div>
            ) : null}

            {data ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  {verdict ? (
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        {
                          success: "bg-green-100 text-green-800",
                          warning: "bg-amber-100 text-amber-800",
                          danger: "bg-red-100 text-red-800",
                          muted: "bg-gray-100 text-gray-700",
                        }[verdict.tone]
                      }`}
                    >
                      {verdict.label}
                    </span>
                  ) : null}
                  <Button
                    size="sm"
                    variant="outline"
                    className="ml-auto cursor-pointer"
                    disabled={preview.isFetching || busy}
                    onClick={() => void preview.refetch()}
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${preview.isFetching ? "animate-spin" : ""}`}
                    />
                    Check again
                  </Button>
                </div>
                <div
                  className={`flex gap-2 rounded-md border p-3 text-xs ${
                    data.blocked || data.verdict === "issuer_profile_incomplete"
                      ? "border-red-200 bg-red-50 text-red-800"
                      : "border-amber-200 bg-amber-50 text-amber-800"
                  }`}
                >
                  {data.blocked ? (
                    <Ban className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  ) : null}
                  <span>{data.advice}</span>
                </div>
                {data.issuerProfile?.state ? (
                  <p
                    className="font-mono text-[11px] break-all text-gray-500"
                    title="What Wirex holds now: shapes, never values."
                  >
                    Wirex now: {data.issuerProfile.state}
                  </p>
                ) : null}
              </div>
            ) : null}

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
              disabled={!canClear}
              title={
                data?.blocked
                  ? "A separate block holds activation; clearing does not lift it."
                  : preview.isError
                    ? "Check again first: the last check failed."
                  : trimmedReason
                    ? undefined
                    : "A reason is required."
              }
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
