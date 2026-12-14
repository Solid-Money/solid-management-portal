"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Coins, ExternalLink, Loader2, RefreshCw } from "lucide-react";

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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getUserCashbackAsset } from "@/lib/api";
import {
  CASHBACK_ASSET_ACCESS_LABELS,
  CASHBACK_ASSET_REWARD_SOURCE_LABELS,
  CASHBACK_ASSET_REWARD_STATUS_LABELS,
  cashbackAssetRewardsByAsset,
  formatCashbackAssetUsd,
  formatResetDate,
  isCashbackAssetNotDeployed,
} from "@/lib/cashback-asset";
import { formatDateTime, getExplorerTxUrl } from "@/lib/utils";
import type { CashbackAssetUserView } from "@/types";

/**
 * One user's cashback asset (T-505, T-506): whether they have the picker and
 * why, what their rewards are paid in now (their pick, or the default when
 * they never picked or their pick is no longer offered to them), their
 * changes and the month's allowance, and their rewards: what is pending,
 * ready, processing and claimed, with the latest rows. "Why am I not getting
 * BTC?" and "Where is my claim?" are answered here.
 */
export default function UserCashbackAssetCard({ userId }: { userId: string }) {
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["user-cashback-asset", userId],
    queryFn: async () => (await getUserCashbackAsset(userId)).data.data,
    enabled: Boolean(userId),
  });

  return (
    <Card className="@container">
      <CardHeader className="flex-wrap">
        <CardTitle className="flex items-center gap-2">
          <Coins className="h-4 w-4 text-green-600" />
          Cashback asset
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
            Reading the cashback asset…
          </div>
        ) : isError ? (
          isCashbackAssetNotDeployed(error) ? (
            <NotAvailableYet what="Cashback asset" />
          ) : (
            <p className="text-sm text-gray-500">
              Could not read this user&apos;s cashback asset.
            </p>
          )
        ) : data ? (
          <CashbackAssetDetails view={data} />
        ) : null}
      </CardContent>
    </Card>
  );
}

function CashbackAssetDetails({ view }: { view: CashbackAssetUserView }) {
  const change = view.change;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge variant={view.access.allowed ? "success" : "muted"}>
          {view.access.allowed ? "Has the picker" : "No picker"}
        </Badge>
        <span className="text-gray-600">
          {CASHBACK_ASSET_ACCESS_LABELS[view.access.reason] ??
            view.access.reason}
        </span>
        {view.access.reason === "not-tagged" && (
          <Link
            href="/internal-team"
            className="font-medium text-indigo-600 hover:underline"
          >
            Tag on Internal team
          </Link>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 @md:grid-cols-4">
        <div>
          <dt className="text-xs font-medium text-gray-500 uppercase">
            Paid in
          </dt>
          <dd className="mt-1 text-sm font-semibold text-gray-900">
            {view.effectiveAsset}
            {view.isDefault && (
              <span className="ml-1 font-normal text-gray-500">(default)</span>
            )}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-gray-500 uppercase">
            Country
          </dt>
          <dd className="mt-1 text-sm font-semibold text-gray-900">
            {view.country ?? "Not on file"}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-gray-500 uppercase">
            Changes left
          </dt>
          <dd className="mt-1 text-sm font-semibold text-gray-900">
            {change.remaining === null
              ? "Unlimited"
              : `${change.remaining} of ${change.limit}`}
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-gray-500 uppercase">
            Resets
          </dt>
          <dd className="mt-1 text-sm font-semibold text-gray-900">
            {change.resetsAt ? formatResetDate(change.resetsAt) : "—"}
          </dd>
        </div>
      </dl>

      {!view.access.allowed &&
        view.choice &&
        view.choice.asset !== view.effectiveAsset && (
          <p className="rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
            Picked {view.choice.asset}, which applies only while they have the
            picker: paid in {view.effectiveAsset} until then. Their pick is
            kept.
          </p>
        )}

      {view.unavailablePick && (
        <p className="rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
          Picked {view.unavailablePick}, which is no longer offered to them
          (switched off or blocked in their country): paid in{" "}
          {view.effectiveAsset} instead.
        </p>
      )}

      <p className="text-xs text-gray-500">
        Offered to them:{" "}
        {view.offered.length ? view.offered.join(", ") : "none"}.
      </p>

      {view.choice && view.choice.history.length > 0 ? (
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>From</TableHead>
                <TableHead>To</TableHead>
                <TableHead>Counted</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {view.choice.history.map((entry) => (
                <TableRow key={`${entry.at}-${entry.asset}`}>
                  <TableCell className="text-xs">
                    {formatDateTime(entry.at)}
                  </TableCell>
                  <TableCell className="text-xs text-gray-500">
                    {entry.from ?? "First pick"}
                  </TableCell>
                  <TableCell className="text-xs font-medium">
                    {entry.asset}
                  </TableCell>
                  <TableCell className="text-xs text-gray-500">
                    {entry.counted ? "Yes" : "No"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : view.choice ? (
        <p className="text-xs text-gray-500">
          Picked {view.choice.asset} {formatDateTime(view.choice.chosenAt)}; no
          change history recorded.
        </p>
      ) : (
        <p className="text-xs text-gray-500">Never picked.</p>
      )}

      <CashbackAssetRewards rewards={view.rewards} />
    </div>
  );
}

function CashbackAssetRewards({
  rewards,
}: {
  rewards: CashbackAssetUserView["rewards"] | undefined;
}) {
  if (rewards === undefined) return null;
  if (rewards === null) {
    return (
      <p className="text-xs text-gray-500">
        Could not read this user&apos;s rewards just now.
      </p>
    );
  }
  const stats: Array<[string, number]> = [
    // Held until they pick an asset; shown only when there is some.
    ...(rewards.heldUsd
      ? [["Held until they pick", rewards.heldUsd] as [string, number]]
      : []),
    ["Pending", rewards.pendingUsd],
    ["Ready to claim", rewards.readyUsd],
    ["Processing", rewards.processingUsd],
    ["Claimed", rewards.claimedUsd],
  ];
  // The same totals split by the asset each reward is held in.
  const byAsset = cashbackAssetRewardsByAsset(rewards);
  return (
    <div className="space-y-3 border-t border-gray-100 pt-4">
      <h4 className="text-xs font-medium text-gray-500 uppercase">Rewards</h4>
      <dl
        className={
          stats.length > 4
            ? "grid grid-cols-2 gap-x-4 gap-y-3 @md:grid-cols-5"
            : "grid grid-cols-2 gap-x-4 gap-y-3 @md:grid-cols-4"
        }
      >
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs font-medium text-gray-500 uppercase">
              {label}
            </dt>
            <dd
              className={
                label === "Processing" && value > 0
                  ? "mt-1 text-sm font-semibold text-amber-700"
                  : "mt-1 text-sm font-semibold text-gray-900"
              }
            >
              {formatCashbackAssetUsd(value)}
            </dd>
          </div>
        ))}
      </dl>
      {byAsset.length > 0 && (
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Asset</TableHead>
                <TableHead className="text-right">Pending</TableHead>
                <TableHead className="text-right">Ready</TableHead>
                <TableHead className="text-right">Processing</TableHead>
                <TableHead className="text-right">Claimed</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {byAsset.map((row) => (
                <TableRow key={row.asset}>
                  <TableCell className="text-xs font-medium">
                    {row.asset}
                  </TableCell>
                  <TableCell className="text-right text-xs">
                    {formatCashbackAssetUsd(row.pendingUsd)}
                  </TableCell>
                  <TableCell className="text-right text-xs">
                    {formatCashbackAssetUsd(row.readyUsd)}
                  </TableCell>
                  <TableCell className="text-right text-xs">
                    {formatCashbackAssetUsd(row.processingUsd)}
                  </TableCell>
                  <TableCell className="text-right text-xs">
                    {formatCashbackAssetUsd(row.claimedUsd)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {rewards.processingUsd > 0 && (
        <p className="rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
          A claim of theirs may have been sent without being confirmed. It stays
          processing, and is never sent again, until the Cashback Payout Wallet
          is checked.
        </p>
      )}
      {rewards.recent.length > 0 ? (
        <div className="overflow-x-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Earned</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Asset</TableHead>
                <TableHead className="text-right">USD</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rewards.recent.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="text-xs">
                    {formatDateTime(row.earnedAt)}
                  </TableCell>
                  <TableCell className="text-xs text-gray-500">
                    {CASHBACK_ASSET_REWARD_SOURCE_LABELS[row.source] ??
                      row.source}
                  </TableCell>
                  <TableCell className="text-xs">
                    <span className="font-medium">{row.label}</span>
                    {row.tokenAmount && (
                      <span className="ml-1 text-gray-500">
                        {row.tokenAmount} {row.payoutToken}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-right text-xs">
                    {formatCashbackAssetUsd(row.usd)}
                  </TableCell>
                  <TableCell className="text-xs">
                    <Badge
                      variant={
                        row.status === "ready"
                          ? "success"
                          : row.status === "processing"
                            ? "warning"
                            : "muted"
                      }
                    >
                      {CASHBACK_ASSET_REWARD_STATUS_LABELS[row.status] ??
                        row.status}
                    </Badge>
                    {row.status === "pending" &&
                      row.pendingReason === "market_closed" && (
                        <span className="ml-1 text-gray-500">
                          market closed
                        </span>
                      )}
                    {row.txHash && (
                      <a
                        href={getExplorerTxUrl(row.txHash, row.chainId)}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-1 inline-flex items-center gap-0.5 font-medium text-indigo-600 hover:underline"
                      >
                        Transaction
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <p className="text-xs text-gray-500">No rewards yet.</p>
      )}
    </div>
  );
}
