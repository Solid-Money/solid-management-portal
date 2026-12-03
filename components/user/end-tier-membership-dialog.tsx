"use client";

import { useState } from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ExternalLink,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";

import { useDebounce } from "@/hooks/use-debounce";
import { describeApiError } from "@/lib/api";
import {
  confirmTierMembershipEnd,
  previewTierMembershipEnd,
} from "@/lib/tier-refund-api";
import {
  TIER_REFUND_MODES,
  TIER_REFUND_MODE_HELP,
  TIER_REFUND_MODE_LABEL,
  formatRefundUsd,
  isUsdAmount,
} from "@/lib/tier-refund";
import { cn, formatDateTime, getExplorerTxUrl } from "@/lib/utils";
import type {
  TierRefundEndPreview,
  TierRefundEndResult,
  TierRefundMode,
} from "@/types/tier-refunds";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const PAYMENT_SOURCE_LABEL: Record<string, string> = {
  charge: "renewal charge",
  direct_payment: "direct payment",
  none: "no payment found",
};

function Notes({
  items,
  tone,
}: {
  items: string[];
  tone: "warning" | "blocker";
}) {
  if (items.length === 0) return null;
  const blocker = tone === "blocker";
  return (
    <ul
      className={cn(
        "space-y-1 rounded-md border p-3 text-xs",
        blocker
          ? "border-red-200 bg-red-50 text-red-800"
          : "border-amber-200 bg-amber-50 text-amber-900",
      )}
    >
      {items.map((item) => (
        <li key={item} className="flex gap-2">
          {blocker ? (
            <Ban className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          )}
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function EndDetails({ data }: { data: TierRefundEndPreview }) {
  return (
    <div className="space-y-3 text-sm">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-md border border-gray-200 p-3 text-xs">
        <dt className="text-gray-500">Membership</dt>
        <dd className="text-gray-900">
          {data.tier ?? "—"}
          {data.alreadyEnded ? " (already ended — refund still to record)" : ""}
        </dd>
        <dt className="text-gray-500">Current period</dt>
        <dd className="text-gray-900">
          {data.period
            ? `${formatDateTime(data.period.start)} → ${formatDateTime(data.period.end)}`
            : "—"}
        </dd>
        <dt className="text-gray-500">Paid for this period</dt>
        <dd className="text-gray-900">
          {formatRefundUsd(data.payment.paidUsd)} (
          {PAYMENT_SOURCE_LABEL[data.payment.source] ?? data.payment.source}
          {data.payment.paidAt ? `, ${formatDateTime(data.payment.paidAt)}` : ""})
          {data.payment.transactionHash && (
            <a
              href={getExplorerTxUrl(data.payment.transactionHash, data.chainId)}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-1 inline-flex items-center gap-0.5 text-blue-600 hover:underline"
            >
              tx <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </dd>
        <dt className="text-gray-500">Days used</dt>
        <dd className="text-gray-900">
          {data.usage
            ? `${data.usage.usedDays} of ${data.usage.totalDays} (${data.usage.unusedDays} left)`
            : "—"}
        </dd>
        <dt className="text-gray-500">Refund goes to</dt>
        <dd className="min-w-0 text-gray-900">
          {data.safeAddress ? (
            <CopyableValue value={data.safeAddress} label="Wallet" />
          ) : (
            "—"
          )}
        </dd>
      </dl>

      {data.push ? (
        <div className="rounded-md border border-gray-200 p-3 text-xs">
          <div className="mb-1 font-medium uppercase text-gray-500">
            Push the member gets
          </div>
          <div className="font-semibold text-gray-900">{data.push.title}</div>
          <div className="text-gray-700">{data.push.body}</div>
        </div>
      ) : (
        <p className="text-xs text-gray-500">
          No push is sent (switched off in the refund policy).
        </p>
      )}
      {data.slackNote && (
        <p className="text-xs text-gray-500">
          The refund owed is posted to the support Slack channel for whoever
          pays it.
        </p>
      )}
    </div>
  );
}

/**
 * Support's answer to "cancel my membership and give me my money back".
 *
 * Ends a paid membership now — not at the period end, which the member can do
 * themselves — and records the refund it owes: the unused days, everything,
 * nothing, or a typed amount. The backend never sends money: the refund is
 * recorded as owed, the team pays it from the revenue wallet, and Record
 * payout marks it paid once the transfer is checked on-chain.
 *
 * Preview first, from the server; Confirm needs a reason and is refused if
 * anything the preview showed has changed since (a renewal charged, the
 * policy edited).
 */
export default function EndTierMembershipDialog({
  userId,
  label = "End & refund",
}: {
  userId: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  /** Null until the admin picks: the server opens on the policy's default. */
  const [mode, setMode] = useState<TierRefundMode | null>(null);
  const [customUsd, setCustomUsd] = useState("");
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<TierRefundEndResult | null>(null);
  const queryClient = useQueryClient();

  // Read the preview once typing pauses, not on every keystroke.
  const debouncedCustomUsd = useDebounce(customUsd.trim(), 400);
  const customReady =
    mode !== "custom" ||
    (isUsdAmount(customUsd) && debouncedCustomUsd === customUsd.trim());
  const request = {
    mode: mode ?? undefined,
    customUsd: mode === "custom" ? debouncedCustomUsd : undefined,
  };

  const preview = useQuery({
    queryKey: ["tier-membership-end-preview", userId, request],
    queryFn: () => previewTierMembershipEnd(userId, request),
    enabled: open && !result && customReady,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    // Keep the last preview on screen while a new mode is read, so the
    // amounts do not flash away on every click.
    placeholderData: keepPreviousData,
  });

  const mutation = useMutation({
    mutationFn: () => {
      const data = preview.data;
      if (!data?.fingerprint) throw new Error("Preview first.");
      return confirmTierMembershipEnd(userId, {
        mode: data.mode,
        customUsd: data.mode === "custom" ? request.customUsd : undefined,
        fingerprint: data.fingerprint,
        reason: reason.trim(),
      });
    },
    onSuccess: (data) => {
      toast.success(
        data.refund.status === "owed"
          ? `Membership ended — ${formatRefundUsd(data.refund.amountUsd)} refund recorded as owed`
          : "Membership ended — no refund owed",
      );
      setResult(data);
      setReason("");
      for (const key of [
        ["user-tier-membership", userId],
        ["user-tier-refunds", userId],
        ["user-audit-log", userId],
        ["tier-refunds"],
      ]) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
    onError: () => void preview.refetch(),
  });

  const close = () => {
    if (mutation.isPending) return;
    setOpen(false);
    setResult(null);
    setMode(null);
    setCustomUsd("");
    setReason("");
  };

  const shownMode: TierRefundMode | undefined = mode ?? preview.data?.mode;
  const previewLoading =
    customReady && (preview.isPending || preview.isFetching || preview.isPaused);
  const previewCurrent =
    preview.isSuccess &&
    !preview.isPlaceholderData &&
    !previewLoading &&
    customReady;
  const canConfirm =
    !mutation.isPending &&
    previewCurrent &&
    Boolean(preview.data?.canConfirm) &&
    reason.trim().length >= 3;

  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onClick={() => setOpen(true)}
        className="cursor-pointer"
      >
        <Ban className="h-3.5 w-3.5" />
        {label}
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
                  Membership ended
                </DialogTitle>
                <DialogDescription>
                  {result.refund.status === "owed"
                    ? `A refund of ${formatRefundUsd(result.refund.amountUsd)} is recorded as owed. Pay it, then use Record payout on the refund.`
                    : "No refund is owed."}{" "}
                  {result.pushed ? "The member was notified." : ""}
                  {result.slackNoted ? " Posted to the support Slack channel." : ""}
                </DialogDescription>
              </DialogHeader>
              {result.refund.status === "owed" && (
                <div className="space-y-1 rounded-md border border-gray-200 p-3 text-xs">
                  <div className="font-medium uppercase text-gray-500">
                    Pay to
                  </div>
                  <CopyableValue value={result.refund.safeAddress} label="Wallet" />
                  <div className="text-gray-700">
                    {formatRefundUsd(result.refund.amountUsd)} in USDC.e on Fuse
                  </div>
                </div>
              )}
              <DialogFooter>
                <Button variant="outline" onClick={close} className="cursor-pointer">
                  Done
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>End the membership now and refund it</DialogTitle>
                <DialogDescription>
                  The tier stops immediately and nothing renews. The refund is
                  recorded as owed — it is not sent from here. Nothing changes
                  until you confirm.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2">
                <Label>Refund</Label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {TIER_REFUND_MODES.map((option) => {
                    const amount =
                      option === "custom"
                        ? null
                        : preview.data?.amounts[option];
                    return (
                      <button
                        key={option}
                        type="button"
                        onClick={() => setMode(option)}
                        disabled={mutation.isPending}
                        className={cn(
                          "cursor-pointer rounded-md border p-2 text-left text-xs transition-colors disabled:opacity-50",
                          shownMode === option
                            ? "border-indigo-500 bg-indigo-50"
                            : "border-gray-200 hover:bg-gray-50",
                        )}
                        title={TIER_REFUND_MODE_HELP[option]}
                      >
                        <div className="font-medium text-gray-900">
                          {TIER_REFUND_MODE_LABEL[option]}
                        </div>
                        <div className="text-gray-500">
                          {amount ? formatRefundUsd(amount) : "Type below"}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {shownMode && (
                  <p className="text-xs text-gray-500">
                    {TIER_REFUND_MODE_HELP[shownMode]}
                    {preview.data && shownMode === preview.data.defaultMode
                      ? " This is the policy's default."
                      : ""}
                  </p>
                )}
                {mode === "custom" && (
                  <div className="space-y-1">
                    <Label htmlFor="end-tier-custom-usd">Amount (USD)</Label>
                    <Input
                      id="end-tier-custom-usd"
                      inputMode="decimal"
                      value={customUsd}
                      onChange={(event) => setCustomUsd(event.target.value)}
                      placeholder="e.g. 120.50"
                      disabled={mutation.isPending}
                    />
                    {customUsd && !isUsdAmount(customUsd) && (
                      <p className="text-xs text-red-700">
                        Dollars and cents, e.g. 120.50.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {previewLoading && !preview.data ? (
                <p className="flex items-center gap-2 text-xs text-gray-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Reading the membership and its payments…
                </p>
              ) : preview.isError ? (
                <p className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  The preview could not be read, so nothing can be confirmed:{" "}
                  {describeApiError(preview.error)}
                </p>
              ) : preview.data ? (
                <div
                  className={cn(
                    "space-y-3",
                    !previewCurrent && "opacity-60 transition-opacity",
                  )}
                >
                  <div className="rounded-md border border-indigo-200 bg-indigo-50 p-3 text-sm">
                    Refund owed:{" "}
                    <span className="font-semibold">
                      {preview.data.amountUsd
                        ? formatRefundUsd(preview.data.amountUsd)
                        : "—"}
                    </span>
                    {preview.data.amountError && (
                      <span className="ml-2 text-xs text-red-700">
                        {preview.data.amountError}
                      </span>
                    )}
                  </div>
                  <EndDetails data={preview.data} />
                  <Notes items={preview.data.warnings} tone="warning" />
                  <Notes items={preview.data.blockers} tone="blocker" />
                </div>
              ) : null}

              <div className="space-y-2">
                <Label htmlFor="end-tier-reason">Reason</Label>
                <Textarea
                  id="end-tier-reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  maxLength={500}
                  placeholder="e.g. Asked to cancel and be refunded — support chat"
                  disabled={mutation.isPending}
                />
                <p className="text-muted-foreground text-xs">
                  Required. Recorded on the refund and the user&apos;s audit
                  trail with your name.
                </p>
              </div>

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
                  variant="destructive"
                  onClick={() => mutation.mutate()}
                  disabled={!canConfirm}
                  className="cursor-pointer"
                >
                  {mutation.isPending && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  {preview.data?.alreadyEnded
                    ? "Record the refund"
                    : "End membership"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
