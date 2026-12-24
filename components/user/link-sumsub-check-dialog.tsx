"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Ban,
  Info,
  Link2,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

import {
  describeApiError,
  linkSumsubCheck,
  previewSumsubLink,
} from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import type { SumsubLinkOutcome, SumsubLinkPreview } from "@/types";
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

const OUTCOME_LABEL: Record<
  SumsubLinkOutcome,
  { label: string; variant: BadgeVariant }
> = {
  approved: { label: "Approved by Sumsub", variant: "success" },
  approved_other_level: {
    label: "Approved at another level",
    variant: "warning",
  },
  declined: { label: "Declined (final)", variant: "danger" },
  resubmission: { label: "Resubmission requested", variant: "warning" },
  in_review: { label: "In review at Sumsub", variant: "info" },
  awaiting_user: { label: "Waiting for the user", variant: "warning" },
  not_submitted: { label: "Nothing submitted", variant: "muted" },
};

/** What confirming deliberately leaves alone — the half that causes wrong expectations. */
const DOES_NOT = [
  "Start a new Sumsub check or change Sumsub's decision",
  "Approve the Wirex card — Wirex decides after the hand-off",
  "Touch the Rain card; it closes only when the Wirex card is issued",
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

interface LinkSumsubCheckDialogProps {
  userId: string;
  /** Shown in the dialog; falls back to what the preview returns. */
  username?: string | null;
  /** The button's text. */
  label?: string;
  size?: "sm" | "default";
  variant?: "default" | "outline";
}

/**
 * Link a Rain user's existing Sumsub check to their move to Wirex, after a
 * preview.
 *
 * Sumsub keeps one check per user. A Rain user who already passed it (for buy
 * crypto, say) gets that same check back when they start the move, so nothing
 * is reviewed, no update ever reaches the move, and the app loops on "your
 * identity is being finalised". This reads the check live, says what
 * confirming does — and anything worth a second look, like risk labels or an
 * old proof of address — and links it on confirmation. The confirm is refused
 * if anything changed since the preview, and is audited with the reason.
 */
export default function LinkSumsubCheckDialog({
  userId,
  username,
  label = "Link existing Sumsub check",
  size = "sm",
  variant = "outline",
}: LinkSumsubCheckDialogProps) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const queryClient = useQueryClient();
  const trimmedReason = reason.trim();

  const preview = useQuery<SumsubLinkPreview>({
    queryKey: ["sumsub-link-preview", userId],
    queryFn: async () => (await previewSumsubLink(userId)).data.data,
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
      return (await linkSumsubCheck(userId, token, trimmedReason)).data.data;
    },
    onSuccess: (result) => {
      if (result.auditRecorded === false) {
        // Linked, but the audit entry was not settled: that stays on screen
        // until the admin closes it, so it gets noted on the ticket.
        toast.warning(result.message, {
          duration: Number.POSITIVE_INFINITY,
          closeButton: true,
        });
      } else if (
        result.wirexForward === "failed" ||
        result.wirexForward === "missing_identity"
      ) {
        toast.warning(result.message);
      } else {
        toast.success(result.message);
      }
      setReason("");
      setOpen(false);
      // The Rain sunset card, the list on Config → General, the card panel
      // and the audit trail all change with it.
      void queryClient.invalidateQueries({
        queryKey: ["user-rain-sunset", userId],
      });
      void queryClient.invalidateQueries({
        queryKey: ["general-config", "sumsub-link"],
      });
      void queryClient.invalidateQueries({
        queryKey: ["user-audit-log", userId],
      });
      void queryClient.invalidateQueries({ queryKey: ["user-card", userId] });
    },
    onError: (error) => {
      // The API layer already shows the server's message as a toast. The
      // usual refusal is "changed since the preview", so take a fresh one and
      // keep the dialog — and the typed reason — open.
      // A refusal is audited too. When that entry could not be written the
      // server says so in the message; that part stays on screen until the
      // admin closes it, since the error toast goes on its own.
      if (/audit entry could not be written/i.test(describeApiError(error))) {
        toast.warning(
          "This refused link could not be written to the audit log. Note it on the ticket.",
          {
            id: "sumsub-link-refusal-audit",
            duration: Number.POSITIVE_INFINITY,
            closeButton: true,
          },
        );
      }
      void preview.refetch();
    },
  });

  const data = preview.data;
  const outcome = data?.outcome ? OUTCOME_LABEL[data.outcome] : null;
  const applicant = data?.applicant;
  const riskEntries = Object.entries(applicant?.riskLabels ?? {});
  const canConfirm =
    !!data?.previewToken &&
    !data.blocker &&
    !!trimmedReason &&
    !mutation.isPending &&
    !preview.isFetching;
  const shownName = username ?? data?.username ?? userId;

  return (
    <>
      <Button
        size={size}
        variant={variant}
        onClick={() => setOpen(true)}
        className="cursor-pointer"
      >
        <Link2 className="h-4 w-4" />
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
            <DialogTitle>Link existing Sumsub check</DialogTitle>
            <DialogDescription>
              For <span className="font-medium text-gray-900">{shownName}</span>
              &apos;s move to Wirex. Read live from Sumsub; nothing changes
              until you confirm.
            </DialogDescription>
          </DialogHeader>

          {preview.isLoading || (preview.isFetching && !data) ? (
            <div className="flex items-center gap-2 py-6 text-sm text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Reading the check from Sumsub…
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
                {outcome ? (
                  <Badge variant={outcome.variant}>{outcome.label}</Badge>
                ) : null}
                {data.move?.holdReasons.length ? (
                  <Badge variant="warning">Held for review</Badge>
                ) : null}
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

              {applicant ? (
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-md border border-gray-200 p-3 sm:grid-cols-3">
                  <Fact
                    label="Sumsub check"
                    value={
                      <span className="font-mono text-xs">
                        {applicant.applicantId}
                      </span>
                    }
                  />
                  <Fact
                    label="Level"
                    value={
                      <>
                        {applicant.levelName ?? "—"}
                        {data.levelAccepted === false ? (
                          <span className="ml-1 text-xs text-amber-700">
                            (card takes {data.acceptedLevels.join(", ")})
                          </span>
                        ) : null}
                      </>
                    }
                  />
                  <Fact
                    label="Decided"
                    value={
                      applicant.reviewedAt
                        ? formatDateTime(applicant.reviewedAt)
                        : humanize(applicant.reviewStatus)
                    }
                  />
                  <Fact
                    label="Move now"
                    value={humanize(data.move?.kycStatus)}
                  />
                  <Fact
                    label="Move after"
                    value={humanize(data.kycStatusAfter)}
                  />
                  <Fact
                    label="Proof of address"
                    value={
                      applicant.proofOfAddress
                        ? applicant.proofOfAddress.ageDays !== null
                          ? `${applicant.proofOfAddress.ageDays} days old`
                          : "No issue date"
                        : "None on the check"
                    }
                  />
                  {applicant.rejectLabels.length ? (
                    <Fact
                      label="Reject labels"
                      value={
                        <span className="font-mono text-xs">
                          {applicant.rejectLabels.join(", ")}
                        </span>
                      }
                    />
                  ) : null}
                  {riskEntries.length ? (
                    <Fact
                      label="Risk labels"
                      value={
                        <span className="text-xs">
                          {riskEntries
                            .map(
                              ([category, labels]) =>
                                `${category}: ${labels.join(", ")}`,
                            )
                            .join("; ")}
                        </span>
                      }
                    />
                  ) : null}
                </dl>
              ) : null}

              {data.holds.length ? (
                <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-medium">
                      An automatic send would wait on these. Confirming sends it
                      anyway:
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                      {data.holds.map((hold) => (
                        <li key={hold}>{hold}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : null}

              {data.notes.length ? (
                <ul className="list-disc space-y-1 pl-5 text-xs text-gray-600">
                  {data.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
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
                  <Label htmlFor={`link-sumsub-reason-${userId}`}>
                    Reason <span className="text-red-500">*</span>
                  </Label>
                  <Textarea
                    id={`link-sumsub-reason-${userId}`}
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    placeholder="Ticket link, and why this check should be linked"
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
                {data.action === "link_and_send_to_wirex"
                  ? "Link and send to Wirex"
                  : "Link check"}
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
