"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, ShieldQuestion } from "lucide-react";
import { toast } from "sonner";

import { describeApiError } from "@/lib/api";
import {
  applyIssuerRecheck,
  getIssuerRecheckPreview,
} from "@/lib/card-issuer-api";
import { describeIssuerState, issuerFieldLabel } from "@/lib/card-issuer";
import { formatDateTime } from "@/lib/utils";
import type {
  IssuerClosureFieldChange,
  IssuerRecheckPreview,
  IssuerRecheckResult,
} from "@/types/card-issuer";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const STATE_VARIANT: Record<string, "success" | "warning" | "danger" | "muted"> =
  {
    open: "success",
    restricted: "warning",
    closed: "danger",
  };

/** A change list: field, what it says now, what it would say. */
export function IssuerChangeList({
  changes,
}: {
  changes: IssuerClosureFieldChange[];
}) {
  if (changes.length === 0) {
    return <p className="text-xs text-gray-500">Nothing would change.</p>;
  }
  return (
    <ul className="divide-y divide-gray-100 rounded-md border border-gray-200 text-xs">
      {changes.map((change) => (
        <li key={change.field} className="space-y-0.5 px-3 py-2">
          <div className="font-medium text-gray-900">
            {issuerFieldLabel(change.field)}
          </div>
          <div className="break-words text-gray-500 line-through">
            {change.before}
          </div>
          <div className="break-words text-gray-900">{change.after}</div>
        </li>
      ))}
    </ul>
  );
}

function RecheckDetails({ data }: { data: IssuerRecheckPreview }) {
  const state = data.live.state;
  return (
    <div className="space-y-3 text-sm">
      <div className="rounded-md border border-gray-200 p-3">
        <div className="mb-1 flex items-center gap-2 text-xs font-medium uppercase text-gray-500">
          Wirex now
          {data.live.readable && state ? (
            <Badge variant={STATE_VARIANT[state] ?? "muted"}>
              {data.live.accountStatus ?? state}
            </Badge>
          ) : (
            <Badge variant="muted">unreadable</Badge>
          )}
        </div>
        <p className="text-gray-900">
          {data.live.readable
            ? describeIssuerState(state)
            : `Wirex could not be read: ${data.live.error ?? "no answer"}`}
        </p>
        {data.live.trace && (
          <div className="mt-2">
            <p className="text-xs text-gray-500">
              Trace to share with Wirex if they ask:
            </p>
            <CopyableValue value={data.live.trace} label="Trace" />
          </div>
        )}
      </div>

      <div className="rounded-md border border-gray-200 p-3">
        <div className="mb-1 text-xs font-medium uppercase text-gray-500">
          Our record
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
          <dt className="text-gray-500">Wirex status on record</dt>
          <dd className="text-gray-900">
            {data.current.wirexUserStatus ?? "—"}
          </dd>
          <dt className="text-gray-500">Closed by issuer</dt>
          <dd className="text-gray-900">
            {data.current.issuerClosedAt
              ? `${formatDateTime(data.current.issuerClosedAt)} (${
                  data.current.issuerClosureSource ?? "unknown source"
                })`
              : "No"}
          </dd>
          <dt className="text-gray-500">Activation failure</dt>
          <dd className="break-words text-gray-900">
            {data.current.activationFailureCode
              ? `${data.current.activationFailureCode}: ${
                  data.current.activationFailureReason ?? ""
                }`
              : "None"}
          </dd>
        </dl>
      </div>

      <div>
        <div className="mb-1 text-xs font-medium uppercase text-gray-500">
          What applying would change
        </div>
        <IssuerChangeList changes={data.changes} />
      </div>
    </div>
  );
}

/**
 * Support's answer to "the app says cards are not available in my country,
 * but I already had one".
 *
 * Reads the cardholder's account at Wirex live and shows what our record
 * would change to — a closure recorded (Wirex deleted the account), a
 * restriction reworded, or a stale refusal cleared so they can try again.
 * Preview first, from the server; nothing changes until Confirm, which needs
 * a reason and is refused if Wirex or our record moved since the preview.
 */
export default function CardIssuerRecheckDialog({
  userId,
}: {
  userId: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<IssuerRecheckResult | null>(null);
  const queryClient = useQueryClient();

  const preview = useQuery({
    queryKey: ["card-issuer-recheck-preview", userId],
    queryFn: () => getIssuerRecheckPreview(userId),
    enabled: open && !result,
    // A live read of Wirex: never answer from a cached one.
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

  const mutation = useMutation({
    mutationFn: () => {
      const fingerprint = preview.data?.fingerprint;
      if (!fingerprint) throw new Error("Preview first.");
      return applyIssuerRecheck(userId, {
        fingerprint,
        reason: reason.trim(),
      });
    },
    onSuccess: (data) => {
      toast.success(
        data.applied.length
          ? `Recorded ${data.applied.length} change${data.applied.length === 1 ? "" : "s"}`
          : "Nothing needed changing",
      );
      setResult(data);
      setReason("");
      for (const key of [
        ["user-card", userId],
        ["user-audit-log", userId],
        ["user-card-audit-history", userId],
      ]) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
    onError: () => {
      // A 409 means the preview is stale: read it again so the next confirm
      // is made against what is true now.
      void preview.refetch();
    },
  });

  const close = () => {
    if (mutation.isPending) return;
    setOpen(false);
    setResult(null);
    setReason("");
  };

  const previewLoading =
    preview.isPending || preview.isFetching || preview.isPaused;
  const canConfirm =
    !mutation.isPending &&
    !previewLoading &&
    preview.isSuccess &&
    preview.data.canApply &&
    reason.trim().length >= 3;

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => setOpen(true)}
        className="cursor-pointer"
      >
        <ShieldQuestion className="h-3.5 w-3.5" />
        Re-check with Wirex
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => (next ? setOpen(true) : close())}
      >
        <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl">
          {result ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  Re-checked
                </DialogTitle>
                <DialogDescription>
                  Recorded on the user&apos;s audit trail. The app shows the new
                  state the next time it loads the card.
                </DialogDescription>
              </DialogHeader>
              <div>
                <div className="mb-1 text-xs font-medium uppercase text-gray-500">
                  Applied
                </div>
                <IssuerChangeList changes={result.applied} />
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={close}
                  className="cursor-pointer"
                >
                  Done
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>Re-check the card partner account</DialogTitle>
                <DialogDescription>
                  Reads this cardholder&apos;s account at Wirex now and shows
                  what our record would change to. Nothing changes until you
                  confirm.
                </DialogDescription>
              </DialogHeader>

              {previewLoading ? (
                <p className="flex items-center gap-2 text-xs text-gray-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Reading the account from Wirex…
                </p>
              ) : preview.isError ? (
                <p className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  The preview could not be read, so nothing can be confirmed:{" "}
                  {describeApiError(preview.error)}
                </p>
              ) : preview.data ? (
                <>
                  <RecheckDetails data={preview.data} />
                  {!preview.data.canApply && (
                    <p className="rounded-md border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
                      {preview.data.blockedReason ?? "Nothing to apply."}
                    </p>
                  )}
                </>
              ) : null}

              {preview.data?.canApply && (
                <div className="space-y-2">
                  <Label htmlFor="card-issuer-recheck-reason">Reason</Label>
                  <Textarea
                    id="card-issuer-recheck-reason"
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    maxLength={500}
                    placeholder="e.g. Told cards are unavailable in their country — support chat"
                    disabled={mutation.isPending}
                  />
                  <p className="text-muted-foreground text-xs">
                    Required. Recorded on the user&apos;s audit trail with your
                    name.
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
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Confirm
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
