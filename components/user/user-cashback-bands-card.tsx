"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Layers, Loader2, RefreshCw } from "lucide-react";

import { NotAvailableYet } from "@/components/referral-v4/not-available";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CopyableValue } from "@/components/ui/copy-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  TierBalanceStat,
  TierBalanceTierBadge,
} from "@/components/user/tier-balance-parts";
import { getUserCashbackBands } from "@/lib/api";
import {
  CASHBACK_BANDS_USER_REASON,
  CASHBACK_PURCHASE_LIMIT_REASON,
  describeGrandfathering,
  describeUserPurchaseLimit,
  bandProgressPct,
  formatBandsMonth,
} from "@/lib/cashback-bands";
import { formatBandUsd, formatCashbackRate } from "@/lib/cashback-percentage";
import { formatUtc, isNotAvailable } from "@/lib/referral-v4";
import { cn, formatDateTime, formatNumber } from "@/lib/utils";
import type {
  CashbackBandsUserView,
  CashbackPurchaseLimitUserView,
} from "@/types";

/**
 * One user's cashback band this month: whether they are on the bands and why
 * (or why not — grandfathered on the tier they held before, not tagged, a
 * pinned rate), their eligible spend against the tier's band, the rate the
 * next purchase earns, the purchases counted, and whether each purchase
 * earns on its first part only (the per-purchase limit, T-553). "Why did I
 * only get 1%?" is answered here.
 */
export default function UserCashbackBandsCard({ userId }: { userId: string }) {
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["user-cashback-bands", userId],
    queryFn: async () => (await getUserCashbackBands(userId)).data.data,
    enabled: Boolean(userId),
  });

  return (
    <Card className="@container">
      <CardHeader className="flex-wrap">
        <CardTitle className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-green-600" />
          Cashback bands
        </CardTitle>
        <CardAction>
          <Button
            size="xs"
            variant="ghost"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="cursor-pointer text-gray-500"
          >
            <RefreshCw className={isFetching ? "animate-spin" : undefined} />
            Refresh
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent>
        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Reading the band…
          </div>
        ) : isError ? (
          isNotAvailable(error) ? (
            <NotAvailableYet what="Cashback bands" />
          ) : (
            <p className="text-sm text-gray-500">
              Could not read this user&apos;s cashback band.
            </p>
          )
        ) : data ? (
          <CashbackBandsDetails view={data} />
        ) : null}
      </CardContent>
    </Card>
  );
}

function CashbackBandsDetails({ view }: { view: CashbackBandsUserView }) {
  const reason = CASHBACK_BANDS_USER_REASON[view.reason];
  const progress = bandProgressPct(view.spentUsd, view.limitUsd);
  const pastBand = view.remainingFullRateUsd <= 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge variant={view.onBands ? "success" : "muted"}>
          {view.onBands ? "On the bands" : "On the monthly cap"}
        </Badge>
        <span className="text-gray-600">{reason?.label ?? view.reason}</span>
        {view.reason === "grandfathered" && describeGrandfathering(view) && (
          <span className="text-gray-600">{describeGrandfathering(view)}</span>
        )}
        {view.reason === "not-tagged" && (
          <Link
            href="/internal-team"
            className="font-medium text-indigo-600 hover:underline"
          >
            Tag on Internal team
          </Link>
        )}
      </div>
      {!view.onBands && (
        <p className="text-xs text-gray-500">
          Their purchases are held to the monthly cap, not priced by the band
          below. It shows what the band would be for their tier.
        </p>
      )}
      {/* Absent: a server from before the limit. */}
      {view.purchaseLimit !== undefined && (
        <PurchaseLimitLine limit={view.purchaseLimit} />
      )}
      {view.postponedTerms && (
        <PostponedTermsLine terms={view.postponedTerms} />
      )}

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 @lg:grid-cols-5">
        <TierBalanceStat
          label="Tier"
          value={<TierBalanceTierBadge tier={view.tier} />}
        />
        <TierBalanceStat
          label="Spent this month"
          value={`${formatBandUsd(view.spentUsd)} of ${formatBandUsd(view.limitUsd)}`}
          hint={`Eligible card spend, ${formatBandsMonth(view.month)}`}
        />
        <TierBalanceStat
          label="Rate now"
          value={formatCashbackRate(view.currentRate)}
          hint={`${formatCashbackRate(view.fullRate)} in the band, ${formatCashbackRate(
            view.baseRate,
          )} after`}
        />
        <TierBalanceStat
          label="Left at full rate"
          value={formatBandUsd(Math.max(0, view.remainingFullRateUsd))}
        />
        <TierBalanceStat
          label="Resets"
          value={formatUtc(view.resetsAt)}
        />
      </dl>

      <div>
        <div className="mb-1 flex items-center justify-between text-[11px] text-gray-500">
          <span>
            {pastBand
              ? `Past the ${formatBandUsd(view.limitUsd)} band: ${formatCashbackRate(
                  view.baseRate,
                )} on the rest of the month`
              : `${formatBandUsd(view.spentUsd)} of the ${formatBandUsd(
                  view.limitUsd,
                )} band at ${formatCashbackRate(view.fullRate)}`}
          </span>
          <span>{Math.round(progress)}%</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
          <div
            className={cn(
              "h-full rounded-full",
              pastBand ? "bg-amber-500" : "bg-indigo-500",
            )}
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <div>
        <h4 className="mb-1 text-xs font-medium text-gray-500 uppercase">
          Counted this month (newest first,{" "}
          {formatNumber(view.purchases.length, 0, 0)})
        </h4>
        {view.purchases.length === 0 ? (
          <p className="text-xs text-gray-500">
            No purchases counted this month.
          </p>
        ) : (
          <div className="max-h-80 overflow-y-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Transaction</TableHead>
                  <TableHead>Counted at</TableHead>
                  <TableHead className="text-right">Spend</TableHead>
                  <TableHead className="text-right">Spend before</TableHead>
                  <TableHead className="text-right">Released</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {view.purchases.map((purchase) => (
                  <TableRow key={`${purchase.transactionId}-${purchase.countedAt}`}>
                    <TableCell>
                      <CopyableValue
                        value={purchase.transactionId}
                        label="Transaction ID"
                        truncate
                      />
                    </TableCell>
                    <TableCell className="text-gray-500">
                      {formatDateTime(purchase.countedAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatBandUsd(purchase.spendUsd)}
                    </TableCell>
                    <TableCell className="text-right text-gray-500">
                      {formatBandUsd(purchase.spendBeforeUsd)}
                    </TableCell>
                    <TableCell className="text-right">
                      {purchase.releasedUsd > 0 ? (
                        <span title="Taken back out of the month: refunded, or found ineligible">
                          −{formatBandUsd(purchase.releasedUsd)}
                        </span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}

/** Whether this user's purchases earn on their first part only, and why. */
function PurchaseLimitLine({
  limit,
}: {
  limit: CashbackPurchaseLimitUserView | null;
}) {
  if (limit === null) {
    return (
      <p className="text-xs text-gray-500">
        Per-purchase limit: could not be read just now.
      </p>
    );
  }
  const reason = CASHBACK_PURCHASE_LIMIT_REASON[limit.reason];
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-gray-100 bg-gray-50 px-3 py-2 text-xs">
      <span className="font-medium text-gray-700">Per-purchase limit</span>
      <Badge variant={limit.limited ? "warning" : "muted"}>
        {limit.limited ? "Limited" : "Whole purchase"}
      </Badge>
      <span className="text-gray-600">{describeUserPurchaseLimit(limit)}</span>
      <span className="text-gray-500">{reason?.label ?? limit.reason}</span>
      {limit.reason === "not-started" && limit.startsAt && (
        <span className="text-gray-500">
          Starts {formatUtc(limit.startsAt)}.
        </span>
      )}
      {limit.reason === "not-tagged" && (
        <Link
          href="/internal-team"
          className="font-medium text-indigo-600 hover:underline"
        >
          Tag on Internal team
        </Link>
      )}
    </div>
  );
}

/**
 * Postponed terms: the rule that keeps them on the previous terms, until when,
 * and what those terms give at the tier they hold now. The figures above are
 * those terms while it covers their tier.
 */
function PostponedTermsLine({
  terms,
}: {
  terms: NonNullable<CashbackBandsUserView["postponedTerms"]>;
}) {
  return (
    <div className="rounded-md border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs text-indigo-900">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={terms.activeNow ? "info" : "muted"}>
          {terms.activeNow
            ? "Previous terms"
            : "Previous terms on another tier"}
        </Badge>
        {terms.activeNow && terms.until ? (
          <span>
            Until {formatUtc(terms.until)}:{" "}
            {formatCashbackRate(terms.previous.fullRate)} on{" "}
            {formatBandUsd(terms.previous.limitUsd)}, then{" "}
            {formatCashbackRate(terms.previous.baseRate)}; card payment fee{" "}
            {terms.previous.cardPaymentFeeRate > 0
              ? formatCashbackRate(terms.previous.cardPaymentFeeRate)
              : "none"}
            .
          </span>
        ) : (
          <span>
            Covered on{" "}
            {terms.tiers
              .map((entry) => `${entry.tier} until ${formatUtc(entry.until)}`)
              .join(", ")}
            ; on their tier now they get today&apos;s terms.
          </span>
        )}
        <Link
          href="/rewards-config#postponed-terms"
          className="font-medium text-indigo-600 hover:underline"
        >
          Rules
        </Link>
      </div>
    </div>
  );
}
