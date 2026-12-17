"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  AddressLink,
  TierRefundStatusBadge,
  TierRefundTrail,
  TxLink,
} from "@/components/tier-refunds/tier-refund-parts";
import {
  describeApiError,
  getTierRefundPreview,
  requestTierRefund,
} from "@/lib/api";
import {
  eur,
  percent,
  TIER_REFUND_APPROVAL_REASON_LABEL,
  usd,
} from "@/lib/tier-refunds";
import { cn, formatDateTime } from "@/lib/utils";
import type {
  TierRefundActionResult,
  TierRefundApprovalReason,
  TierRefundPreview,
} from "@/types/tier-refunds";

type AmountChoice = "full" | "unused" | "net" | "custom";

const AMOUNT_PATTERN = /^\d+(\.\d{1,2})?$/;

function cents(amount: string): number {
  return Math.round(Number(amount) * 100);
}

/**
 * Refund a user's paid Prime or Ultra membership.
 *
 * Preview first, from the server: what was paid, what the tier has paid out
 * since, what the refund would undo, and whether a second team member must
 * approve. Then an amount (the full payment, the unused share, the payment
 * less the extra cashback, or any amount up to what paid for the period), a
 * required reason, and Confirm. The request names the preview's revision, so
 * a membership that moved meanwhile is refused and previewed again.
 */
export default function RefundTierMembershipDialog({
  userId,
  open,
  onOpenChange,
  returnFocusTo,
}: {
  userId: string;
  /**
   * Controlled by the membership card, which mounts this outside its
   * refundable-membership branch: once the refund ends the membership and the
   * card refreshes, the result view stays up until Done.
   */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Where keyboard focus goes when the dialog closes. It is opened from
   * state, with no trigger for Radix to return focus to, so without this
   * focus would fall to the page body.
   */
  returnFocusTo?: () => HTMLElement | null;
}) {
  const [choice, setChoice] = useState<AmountChoice>("full");
  const [custom, setCustom] = useState("");
  const [reason, setReason] = useState("");
  // What the admin acknowledged: an amount on one preview. Changing the
  // amount, or a fresh preview after a 409, asks for it again.
  const [acknowledgedFor, setAcknowledgedFor] = useState<string | null>(null);
  const [result, setResult] = useState<TierRefundActionResult | null>(null);
  const queryClient = useQueryClient();

  const preview = useQuery({
    queryKey: ["tier-refund-preview", userId],
    queryFn: async () => (await getTierRefundPreview(userId)).data.data,
    enabled: open && !result,
    // Fresh every time it opens: it answers "what would happen now".
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const data = preview.data;

  const amount = useMemo(() => {
    if (!data) return "";
    if (choice === "full") return data.suggestions.fullUsd;
    if (choice === "unused") return data.suggestions.unusedUsd;
    if (choice === "net") return data.suggestions.netOfExtraCashbackUsd ?? "";
    return custom.trim();
  }, [choice, custom, data]);

  const amountError = useMemo(() => {
    if (!data) return null;
    if (!AMOUNT_PATTERN.test(amount) || cents(amount) <= 0) {
      return "Enter an amount like 139.00";
    }
    if (cents(amount) > cents(data.refundableUsd)) {
      return `At most ${usd(data.refundableUsd)}, what paid for the current period`;
    }
    if (cents(amount) > data.policy.maxRefundUsd * 100) {
      return `At most ${usd(data.policy.maxRefundUsd)}, the refund ceiling`;
    }
    return null;
  }, [amount, data]);

  const approvalReasons: TierRefundApprovalReason[] = useMemo(() => {
    if (!data || amountError) return [];
    const reasons: TierRefundApprovalReason[] = [];
    if (Number(amount) > data.policy.approvalAboveUsd) {
      reasons.push("above_threshold");
    }
    if (data.policy.approvalWhenBenefitsPaid && data.benefits.paidAny) {
      reasons.push("benefits_paid");
    }
    return reasons;
  }, [amount, amountError, data]);
  const needsApproval = approvalReasons.length > 0;
  const acknowledgement = data ? `${data.revision}:${amount}` : null;
  const acknowledged =
    acknowledgement !== null && acknowledgedFor === acknowledgement;

  const mutation = useMutation({
    mutationFn: async () =>
      (
        await requestTierRefund(userId, {
          subscriptionId: data!.subscription!.id,
          amountUsd: Number(amount).toFixed(2),
          reason: reason.trim(),
          expectedRevision: data!.revision,
        })
      ).data.data,
    onSuccess: (next) => {
      setResult(next);
      toast.success(
        next.refund.status === "pending_approval"
          ? "Refund requested"
          : "Refund on its way",
        { description: next.message },
      );
      for (const key of [
        ["user-tier-membership", userId],
        ["user-tier-refunds", userId],
        ["user-audit-log", userId],
        ["tier-refunds"],
      ]) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    },
    // A stale preview (409) is read again; the API layer toasts the reason.
    onError: (error) => {
      const status = (error as { response?: { status?: number } })?.response
        ?.status;
      if (status === 409) void preview.refetch();
    },
  });

  const reset = () => {
    setChoice("full");
    setCustom("");
    setReason("");
    setAcknowledgedFor(null);
    setResult(null);
  };
  const close = () => {
    if (mutation.isPending) return;
    onOpenChange(false);
    reset();
  };

  const loading = preview.isPending || preview.isFetching || preview.isPaused;
  const blocked = (data?.blockers.length ?? 0) > 0;
  const canConfirm =
    !loading &&
    preview.isSuccess &&
    Boolean(data?.subscription) &&
    !blocked &&
    !amountError &&
    reason.trim().length >= 3 &&
    (needsApproval || acknowledged) &&
    !mutation.isPending;

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      >
        <DialogContent
          className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-3xl"
          onCloseAutoFocus={(event) => {
            const target = returnFocusTo?.();
            if (target) {
              event.preventDefault();
              target.focus();
            }
          }}
        >
          {result ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  {result.refund.status === "approved" ||
                  result.refund.status === "failed" ? (
                    <AlertTriangle className="h-5 w-5 text-amber-600" />
                  ) : (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  )}
                  {usd(result.refund.amountUsd)} refund
                  <TierRefundStatusBadge refund={result.refund} />
                </DialogTitle>
                <DialogDescription>{result.message}</DialogDescription>
              </DialogHeader>
              <div className="space-y-2 rounded-md border border-gray-200 p-3">
                <TierRefundTrail refund={result.refund} />
                {result.refund.txHash && (
                  <p className="text-xs text-gray-600">
                    Transfer: <TxLink hash={result.refund.txHash} />
                  </p>
                )}
              </div>
              <p className="text-xs text-gray-500">
                Follow it, approve it or send it again on the Tier refunds page.
              </p>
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
                <DialogTitle>Refund this membership</DialogTitle>
                <DialogDescription>
                  Sends USDC from the Tier Refund Payout Wallet back to the
                  user&apos;s wallet on Fuse and ends the membership at once.
                  Below is what the server says; nothing is sent until you
                  confirm.
                </DialogDescription>
              </DialogHeader>

              {loading ? (
                <p className="flex items-center gap-2 text-xs text-gray-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Reading the membership, its payments and what it has paid
                  out…
                </p>
              ) : preview.isError ? (
                <p className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                  The preview could not be read, so nothing can be confirmed:{" "}
                  {describeApiError(preview.error)}
                </p>
              ) : data ? (
                <PreviewBody data={data} />
              ) : null}

              {data && !blocked && !loading && (
                <>
                  <div className="space-y-2">
                    <Label>Amount</Label>
                    <div className="flex flex-wrap gap-2">
                      <AmountButton
                        active={choice === "full"}
                        onClick={() => setChoice("full")}
                        label="Full"
                        value={usd(data.suggestions.fullUsd)}
                      />
                      <AmountButton
                        active={choice === "unused"}
                        onClick={() => setChoice("unused")}
                        label="Unused time"
                        value={usd(data.suggestions.unusedUsd)}
                      />
                      {data.suggestions.netOfExtraCashbackUsd !== null && (
                        <AmountButton
                          active={choice === "net"}
                          onClick={() => setChoice("net")}
                          label="Less extra cashback"
                          value={usd(data.suggestions.netOfExtraCashbackUsd)}
                        />
                      )}
                      <AmountButton
                        active={choice === "custom"}
                        onClick={() => setChoice("custom")}
                        label="Other"
                        value="…"
                      />
                    </div>
                    {choice === "custom" && (
                      <div className="flex max-w-xs items-center gap-2">
                        <Input
                          id="tier-refund-custom-amount"
                          aria-label="Other amount, in USDC"
                          aria-describedby="tier-refund-amount-help"
                          type="number"
                          inputMode="decimal"
                          min="0.01"
                          step="0.01"
                          max={data.refundableUsd}
                          value={custom}
                          onChange={(event) => setCustom(event.target.value)}
                          aria-invalid={amountError ? true : undefined}
                          placeholder={data.refundableUsd}
                        />
                        <span className="text-sm text-gray-500">USDC</span>
                      </div>
                    )}
                    <p
                      id="tier-refund-amount-help"
                      className={cn(
                        "text-xs",
                        amountError ? "text-red-600" : "text-gray-500",
                      )}
                    >
                      {amountError ??
                        `Up to ${usd(data.refundableUsd)} (what paid for the current period).${
                          data.subscription
                            ? ` The unused share runs to ${formatDateTime(
                                data.subscription.currentPeriodEnd,
                              )}.`
                            : ""
                        }`}
                    </p>
                  </div>

                  {!amountError && (
                    <div
                      className={cn(
                        "rounded-md border p-3 text-xs",
                        needsApproval
                          ? "border-amber-200 bg-amber-50 text-amber-900"
                          : "border-emerald-200 bg-emerald-50 text-emerald-900",
                      )}
                    >
                      {needsApproval ? (
                        <>
                          <strong>Needs a second team member.</strong>{" "}
                          {approvalReasons
                            .map((r) => TIER_REFUND_APPROVAL_REASON_LABEL[r])
                            .join("; ")}
                          . Confirming asks for approval; anyone else on the
                          team can approve it on the Tier refunds page.
                        </>
                      ) : (
                        <>
                          <strong>Sent as soon as you confirm.</strong> No
                          second approval is needed for this amount.
                        </>
                      )}
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="tier-refund-reason">Reason</Label>
                    <Textarea
                      id="tier-refund-reason"
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      maxLength={500}
                      placeholder="e.g. Card account closed by the card partner — T-343"
                      disabled={mutation.isPending}
                    />
                    <p className="text-muted-foreground text-xs">
                      Required. Recorded on the refund and the user&apos;s
                      audit trail with your name.
                    </p>
                  </div>

                  {!needsApproval && !amountError && (
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id="tier-refund-ack"
                        checked={acknowledged}
                        onCheckedChange={(checked) =>
                          setAcknowledgedFor(
                            checked === true ? acknowledgement : null,
                          )
                        }
                      />
                      <Label htmlFor="tier-refund-ack" className="text-xs">
                        I understand this sends {usd(amount)} USDC now and ends
                        the {data.subscription?.tier} membership at once.
                      </Label>
                    </div>
                  )}
                </>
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
                  variant={needsApproval ? "default" : "destructive"}
                  onClick={() => mutation.mutate()}
                  disabled={!canConfirm}
                  className="cursor-pointer"
                >
                  {mutation.isPending && <Loader2 className="animate-spin" />}
                  {needsApproval
                    ? "Request approval"
                    : `Send ${amountError ? "refund" : usd(amount)}`}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function AmountButton({
  active,
  onClick,
  label,
  value,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  value: string;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant={active ? "default" : "outline"}
      onClick={onClick}
      className="cursor-pointer"
      aria-pressed={active}
    >
      {label}
      <span className={cn("font-mono", active ? "" : "text-gray-500")}>
        {value}
      </span>
    </Button>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-gray-500 uppercase">{label}</dt>
      <dd className="mt-1 text-sm font-semibold text-gray-900">{value}</dd>
    </div>
  );
}

/** The preview: the membership, its payments, what it paid out and what a refund undoes. */
function PreviewBody({ data }: { data: TierRefundPreview }) {
  const { benefits, heldCashbackPlan: plan } = data;
  const cashback = benefits.cashback;
  return (
    <div className="space-y-4">
      {data.blockers.length > 0 && (
        <div className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-900">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <ul className="list-disc space-y-1 pl-4">
            {data.blockers.map((blocker) => (
              <li key={blocker}>{blocker}</li>
            ))}
          </ul>
        </div>
      )}
      {data.existingRefund && (
        <div className="rounded-md border border-gray-200 p-3">
          <div className="mb-1 flex items-center gap-2 text-xs font-medium">
            Refund on this membership
            <TierRefundStatusBadge refund={data.existingRefund} />
          </div>
          <TierRefundTrail refund={data.existingRefund} />
        </div>
      )}
      {data.warnings.length > 0 && (
        <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <ul className="list-disc space-y-1 pl-4">
            {data.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      {data.subscription && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
          <Fact
            label="Membership"
            value={
              <span className="capitalize">
                {data.subscription.tier} · {data.subscription.status}
              </span>
            }
          />
          <Fact
            label="Paid for this period"
            value={usd(data.refundableUsd)}
          />
          <Fact label="Paid in total" value={usd(data.paidUsd)} />
          <Fact
            label="Period"
            value={`${formatDateTime(data.subscription.currentPeriodStart)} → ${formatDateTime(
              data.subscription.currentPeriodEnd,
            )}`}
          />
          <Fact
            label="Refund goes to"
            value={<AddressLink address={data.subscription.safeAddress} />}
          />
          <Fact
            label="Paid from"
            value={
              data.wallet.address ? (
                <span className="space-x-1">
                  <AddressLink address={data.wallet.address} />
                  <span className="text-xs font-normal text-gray-500">
                    {data.wallet.tokenBalanceUsd !== null
                      ? `${usd(data.wallet.tokenBalanceUsd)} USDC`
                      : ""}
                  </span>
                </span>
              ) : (
                <span className="text-xs text-amber-700">Not configured</span>
              )
            }
          />
          <Fact
            label="Left today"
            value={`${usd(data.policy.remainingTodayUsd)} of ${usd(
              data.policy.dailyLimitUsd,
            )}`}
          />
          <Fact
            label="Tier after"
            value={
              <span className="capitalize">
                {data.tiers.current} → {data.tiers.kept}
              </span>
            }
          />
        </dl>
      )}

      {data.payments.length > 0 && (
        <div>
          <h5 className="mb-1 text-xs font-medium text-gray-500 uppercase">
            Payments
          </h5>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>How</TableHead>
                <TableHead>Period from</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                <TableHead>Transaction</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.payments.map((payment) => (
                <TableRow key={`${payment.at}-${payment.amountUsd}`}>
                  <TableCell>{formatDateTime(payment.at)}</TableCell>
                  <TableCell>
                    {payment.kind === "charge" ? "Module charge" : "Transfer"}
                  </TableCell>
                  <TableCell>
                    {payment.periodStart
                      ? formatDateTime(payment.periodStart)
                      : "—"}
                  </TableCell>
                  <TableCell className="text-right font-mono">
                    {usd(payment.amountUsd)}
                  </TableCell>
                  <TableCell>
                    <TxLink hash={payment.transactionHash} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {data.subscription && (
        <div>
          <h5 className="mb-1 flex items-center gap-2 text-xs font-medium text-gray-500 uppercase">
            Paid out since {formatDateTime(data.subscription.subscribedAt)}
            <Badge variant={benefits.paidAny ? "warning" : "success"}>
              {benefits.unreadable.length > 0
                ? "Not all readable: counts as paid"
                : benefits.paidAny
                  ? "Benefits paid"
                  : "Nothing paid out"}
            </Badge>
          </h5>
          <ul className="space-y-1 text-xs text-gray-700">
            <li>
              Tier cashback paid: {cashback.paidCount} purchase
              {cashback.paidCount === 1 ? "" : "s"}
              {cashback.paidUsd > 0 && `, ${usd(cashback.paidUsd)}`}
              {cashback.paidEur > 0 && `, ${eur(cashback.paidEur)}`}
              {(cashback.extraPaidUsdEstimate > 0 ||
                cashback.extraPaidEurEstimate > 0) && (
                <span className="text-gray-500">
                  {" "}
                  (about{" "}
                  {[
                    cashback.extraPaidUsdEstimate > 0 &&
                      usd(cashback.extraPaidUsdEstimate),
                    cashback.extraPaidEurEstimate > 0 &&
                      eur(cashback.extraPaidEurEstimate),
                  ]
                    .filter(Boolean)
                    .join(" + ")}{" "}
                  more than {data.tiers.kept} would have paid — an estimate)
                </span>
              )}
            </li>
            <li>
              Cashback still held: {cashback.heldCount} purchase
              {cashback.heldCount === 1 ? "" : "s"}
              {cashback.heldUsd > 0 && `, ${usd(cashback.heldUsd)}`}
              {cashback.heldEur > 0 && `, ${eur(cashback.heldEur)}`}
            </li>
            <li>
              Yield Boost claimed:{" "}
              {benefits.unreadable.includes("Yield Boost claims") ? (
                "could not be read"
              ) : (
                <>
                  {usd(benefits.yieldBoost.claimedUsd)} in{" "}
                  {benefits.yieldBoost.claimCount} claim
                  {benefits.yieldBoost.claimCount === 1 ? "" : "s"}
                </>
              )}
            </li>
            <li>
              Referrer upgrade bonus:{" "}
              {benefits.referralBonuses === null
                ? "could not be read"
                : benefits.referralBonuses.length === 0
                  ? "none"
                  : benefits.referralBonuses
                      .map(
                        (bonus) =>
                          `${usd(bonus.amountUsd)} ${bonus.status.replace("_", " ")}${
                            bonus.credited ? " (already credited)" : ""
                          }`,
                      )
                      .join(", ")}
            </li>
          </ul>
        </div>
      )}

      {plan && data.subscription && (
        <div>
          <h5 className="mb-1 text-xs font-medium text-gray-500 uppercase">
            Held cashback once the refund lands
          </h5>
          {plan.keptTierNotLower ? (
            <p className="text-xs text-gray-600">
              The user keeps {data.tiers.kept} another way, so held cashback is
              left as it is.
            </p>
          ) : plan.rows.length === 0 ? (
            <p className="text-xs text-gray-600">
              Nothing held to lower
              {plan.skipped.length > 0
                ? ` (${plan.skipped.length} left as they are: category cashback, bands or overrides)`
                : ""}
              .
            </p>
          ) : (
            <>
              <p className="mb-1 text-xs text-gray-600">
                {plan.rows.length} held purchase
                {plan.rows.length === 1 ? "" : "s"} move to{" "}
                {data.tiers.kept} terms
                {plan.reductionUsd > 0 && `, ${usd(plan.reductionUsd)} less`}
                {plan.reductionEur > 0 && `, ${eur(plan.reductionEur)} less`}{" "}
                before caps
                {plan.skipped.length > 0
                  ? `; ${plan.skipped.length} left as they are`
                  : ""}
                .
              </p>
              <div className="max-h-48 overflow-y-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Purchase</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead>Rate</TableHead>
                      <TableHead className="text-right">Cashback</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {plan.rows.map((row) => (
                      <TableRow key={row.cashbackId}>
                        <TableCell>
                          {row.merchantName ?? row.transactionId}
                          <span className="block text-xs text-gray-500">
                            {row.purchasedAt
                              ? formatDateTime(row.purchasedAt)
                              : ""}
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {row.currency === "EUR"
                            ? eur(Number(row.fiatAmount))
                            : usd(row.fiatAmount)}
                        </TableCell>
                        <TableCell>
                          {percent(row.from.percentage)} →{" "}
                          {percent(row.to.percentage)}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {row.currency === "EUR"
                            ? `${eur(row.fromAmount)} → ${eur(row.toAmount)}`
                            : `${usd(row.fromAmount)} → ${usd(row.toAmount)}`}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
