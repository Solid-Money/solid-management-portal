"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Coins, Loader2, RefreshCw } from "lucide-react";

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
  formatResetDate,
} from "@/lib/cashback-asset";
import { isNotAvailable } from "@/lib/referral-v4";
import { formatDateTime } from "@/lib/utils";
import type { CashbackAssetUserView } from "@/types";

/**
 * One user's cashback asset (T-505): whether they have the picker and why,
 * what their rewards are paid in now (their pick, or the default when they
 * never picked or their pick is no longer offered to them), their changes
 * and the month's allowance. "Why am I not getting BTC?" is answered here.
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
          isNotAvailable(error) ? (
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
          {CASHBACK_ASSET_ACCESS_LABELS[view.access.reason] ?? view.access.reason}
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

      {view.unavailablePick && (
        <p className="rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
          Picked {view.unavailablePick}, which is no longer offered to them
          (switched off or blocked in their country): paid in{" "}
          {view.effectiveAsset} instead.
        </p>
      )}

      <p className="text-xs text-gray-500">
        Offered to them: {view.offered.length ? view.offered.join(", ") : "none"}.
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
      ) : (
        <p className="text-xs text-gray-500">Never picked.</p>
      )}
    </div>
  );
}
