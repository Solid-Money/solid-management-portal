"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Bell, Info, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { WIREX_RECHECK_QUERY_KEY } from "@/hooks/use-general-config";
import {
  describeApiError,
  previewWirexRecheck,
  recheckWirexStatus,
} from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import type { WirexRecheckPreview } from "@/types";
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

type BadgeVariant = "success" | "danger" | "warning" | "info" | "muted";

/** How Wirex's own verification status reads. */
const WIREX_STATUS: Record<string, { label: string; variant: BadgeVariant }> = {
  Approved: { label: "Approved by Wirex", variant: "success" },
  Rejected: { label: "Rejected by Wirex", variant: "danger" },
  Applied: { label: "Applied at Wirex", variant: "info" },
  Pending: { label: "Pending at Wirex", variant: "info" },
  InReview: { label: "In review at Wirex", variant: "info" },
  None: { label: "Not started at Wirex", variant: "warning" },
  Canceled: { label: "Canceled at Wirex", variant: "danger" },
};

/** What confirming deliberately leaves alone. */
const DOES_NOT = [
  "Ask Wirex to review the user, or change Wirex's decision",
  "Start a new Sumsub check",
  "Issue a card — the app does that once Wirex approves",
];

/** "under_review" -> "Under review". */
function humanize(value: string | null | undefined): string {
  if (!value) return "—";
  const spaced = value.replace(/_/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase text-gray-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-gray-900">{value}</dd>
    </div>
  );
}

function confirmLabel(data: WirexRecheckPreview): string {
  if (!data.changes) return "Record the check";
  return data.notifiesUser ? "Update and notify the user" : "Update status";
}

interface RecheckWirexDialogProps {
  userId: string;
  /** Shown in the dialog; falls back to what the preview returns. */
  username?: string | null;
  /** The button's text. */
  label?: string;
  size?: "sm" | "default";
  variant?: "default" | "outline";
}

/**
 * Re-check a user's Wirex status, after a preview.
 *
 * Wirex can post a new user's first update before our registration is saved,
 * and does not resend it. A user that happened to leaves our record behind
 * Wirex's: still "not started", so the app sends them back to verify a check
 * that already passed, or still "under review" after Wirex decided. This reads
 * Wirex live, says what confirming would change, and records it on
 * confirmation. The confirm is refused if anything changed since the preview,
 * and is audited with the reason.
 */
export default function RecheckWirexDialog({
  userId,
  username,
  label = "Re-check Wirex status",
  size = "sm",
  variant = "outline",
}: RecheckWirexDialogProps) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const queryClient = useQueryClient();
  const trimmedReason = reason.trim();

  const preview = useQuery<WirexRecheckPreview>({
    queryKey: ["wirex-recheck-preview", userId],
    queryFn: async () => (await previewWirexRecheck(userId)).data.data,
    enabled: open,
    // Always the live state: the confirm is checked against this preview.
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const mutation = useMutation({
    mutationFn: async () => {
      const token = preview.data?.previewToken;
      if (!token) throw new Error("Preview first.");
      return (await recheckWirexStatus(userId, token, trimmedReason)).data.data;
    },
    onSuccess: (result) => {
      // Something is left for the admin to do: note the re-check on the ticket
      // when the audit entry was not written, tell the user a decision they
      // were not sent, or ask Wirex about a decision it no longer reports.
      const needsFollowUp =
        result.auditRecorded === false ||
        (result.changed &&
          preview.data?.notifiesUser === true &&
          !result.notifiedUser) ||
        (!result.changed && preview.data?.keepsRecordedDecision === true);
      if (needsFollowUp) {
        // Stays until the admin closes it: the dialog closes now, and this is
        // the only place the follow-up is said.
        toast.warning(result.message, {
          duration: Number.POSITIVE_INFINITY,
          closeButton: true,
        });
      } else if (result.changed) {
        toast.success(result.message);
      } else {
        toast.info(result.message);
      }
      setReason("");
      setOpen(false);
      // The verification card, the list on Config → General, the card panel
      // and the audit trail all change with it.
      void queryClient.invalidateQueries({
        queryKey: ["user-kyc-reset-eligibility", userId],
      });
      void queryClient.invalidateQueries({ queryKey: WIREX_RECHECK_QUERY_KEY });
      void queryClient.invalidateQueries({
        queryKey: ["user-audit-log", userId],
      });
      void queryClient.invalidateQueries({ queryKey: ["user-card", userId] });
      void queryClient.invalidateQueries({
        queryKey: ["user-rain-sunset", userId],
      });
    },
    onError: (error) => {
      // The API layer already shows the server's message as a toast. The
      // usual refusal is "changed since the preview", so take a fresh one and
      // keep the dialog — and the typed reason — open.
      //
      // A refusal is audited too. When that entry could not be written the
      // server says so in the message; that part stays on screen until the
      // admin closes it, since the error toast goes on its own.
      if (/audit entry could not be written/i.test(describeApiError(error))) {
        toast.warning(
          "This refused re-check could not be written to the audit log. Note it on the ticket.",
          {
            id: "wirex-recheck-refusal-audit",
            duration: Number.POSITIVE_INFINITY,
            closeButton: true,
          },
        );
      }
      void preview.refetch();
    },
  });

  const data = preview.data;
  const wirexStatus = data?.wirex?.verificationStatus
    ? (WIREX_STATUS[data.wirex.verificationStatus] ?? {
        label: `Wirex: ${data.wirex.verificationStatus}`,
        variant: "muted" as const,
      })
    : null;
  const canConfirm =
    !!data?.previewToken &&
    !data.blocker &&
    !!trimmedReason &&
    !mutation.isPending &&
    !preview.isFetching;
  const shownName = username ?? data?.username ?? userId;
  const row = data?.row;

  return (
    <>
      <Button
        size={size}
        variant={variant}
        onClick={() => setOpen(true)}
        className="cursor-pointer"
      >
        <RefreshCw className="h-4 w-4" />
        {label}
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (mutation.isPending) return;
          setOpen(next);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Re-check Wirex status</DialogTitle>
            <DialogDescription>
              For <span className="font-medium text-gray-900">{shownName}</span>
              . Read live from Wirex; nothing changes until you confirm.
            </DialogDescription>
          </DialogHeader>

          {preview.isLoading || (preview.isFetching && !data) ? (
            <div className="flex items-center gap-2 py-6 text-sm text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Asking Wirex…
            </div>
          ) : null}

          {preview.isError && !data ? (
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              Could not preview this user. Try again in a moment.
            </div>
          ) : null}

          {data ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {wirexStatus ? (
                  <Badge variant={wirexStatus.variant}>
                    {wirexStatus.label}
                  </Badge>
                ) : null}
                {data.changes ? (
                  <Badge variant="warning">Our record is behind</Badge>
                ) : data.blocker ? null : (
                  <Badge variant="muted">Already up to date</Badge>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="ml-auto cursor-pointer"
                  disabled={preview.isFetching || mutation.isPending}
                  onClick={() => void preview.refetch()}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${preview.isFetching ? "animate-spin" : ""}`}
                  />
                  Preview again
                </Button>
              </div>

              {data.blocker ? (
                <div className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                  <Ban className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{data.blocker}</span>
                </div>
              ) : (
                <div className="flex gap-2 rounded-md border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-900">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{data.summary}</span>
                </div>
              )}

              {row ? (
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-md border border-gray-200 p-3 sm:grid-cols-3">
                  <Fact
                    label="Wirex user"
                    value={
                      <span className="font-mono text-xs">
                        {row.wirexUserId}
                      </span>
                    }
                  />
                  <Fact
                    label="Registered"
                    value={
                      row.registeredAt ? (
                        <>
                          {formatDateTime(row.registeredAt)}
                          {row.registeredAtEstimated ? (
                            <span className="ml-1 text-xs text-gray-500">
                              (or later)
                            </span>
                          ) : null}
                        </>
                      ) : (
                        "—"
                      )
                    }
                  />
                  <Fact
                    label="Wirex account"
                    value={humanize(data.wirex?.userStatus)}
                  />
                  <Fact label="Status now" value={humanize(row.kycStatus)} />
                  <Fact
                    label="Status after"
                    value={humanize(data.kycStatusAfter)}
                  />
                  <Fact
                    label="Wirex status recorded"
                    value={
                      row.wirexVerificationStatus ===
                      data.wirexVerificationStatusAfter
                        ? (row.wirexVerificationStatus ?? "—")
                        : `${row.wirexVerificationStatus ?? "—"} → ${
                            data.wirexVerificationStatusAfter ?? "—"
                          }`
                    }
                  />
                  {data.wirex?.levels.length ? (
                    <Fact
                      label="Wirex levels"
                      value={
                        <span className="text-xs">
                          {data.wirex.levels.join("; ")}
                        </span>
                      }
                    />
                  ) : null}
                </dl>
              ) : null}

              {row?.heldUpdate ? (
                <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  An update from Wirex (&ldquo;
                  {row.heldUpdate.verificationStatus}
                  &rdquo;
                  {row.heldUpdate.receivedAt
                    ? `, ${formatDateTime(row.heldUpdate.receivedAt)}`
                    : ""}
                  ) arrived before the registration was saved and is still held.
                  {data.changes
                    ? " Confirming records Wirex’s current answer and clears it."
                    : null}
                </p>
              ) : null}

              {data.notifiesUser && !data.blocker ? (
                <div className="flex gap-2 rounded-md border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
                  <Bell className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" />
                  <span>
                    Confirming tries to tell the user Wirex&apos;s decision: the
                    push they would have had from Wirex&apos;s update, and an
                    email when we have their address.
                  </span>
                </div>
              ) : null}

              {!data.blocker ? (
                <div className="rounded-md border border-gray-200 p-3 text-xs">
                  <p className="font-medium text-gray-900">
                    What confirming does not do
                  </p>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-gray-600">
                    {DOES_NOT.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {!data.blocker ? (
                <div className="grid gap-2">
                  <Label htmlFor={`wirex-recheck-reason-${userId}`}>
                    Reason <span className="text-red-500">*</span>
                  </Label>
                  <Textarea
                    id={`wirex-recheck-reason-${userId}`}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Ticket link, and why this user is being re-checked"
                    maxLength={500}
                    rows={3}
                    disabled={mutation.isPending}
                  />
                  <p className="text-xs text-gray-500">
                    Saved to the audit trail with your name. Required.
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={mutation.isPending}
              className="cursor-pointer"
            >
              {data?.blocker ? "Close" : "Cancel"}
            </Button>
            {data && !data.blocker ? (
              <Button
                onClick={() => mutation.mutate()}
                disabled={!canConfirm}
                className="cursor-pointer"
              >
                {mutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : null}
                {confirmLabel(data)}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
