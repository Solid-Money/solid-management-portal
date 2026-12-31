"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Loader2, RefreshCw, Undo2, Wallet } from "lucide-react";

import UserLink from "@/components/user-link";
import {
  AddressLink,
  TierRefundActions,
  TierRefundEffectsList,
  TierRefundStatusBadge,
  TierRefundTrail,
  TxLink,
} from "@/components/tier-refunds/tier-refund-parts";
import TierRefundSettings from "@/components/tier-refunds/tier-refund-settings";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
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
import { describeApiError, getTierRefundsOverview } from "@/lib/api";
import { usd } from "@/lib/tier-refunds";
import { formatDateTime } from "@/lib/utils";
import type { TierRefundOverview, TierRefundView } from "@/types/tier-refunds";

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-gray-500 uppercase">{label}</dt>
      <dd className="mt-1 text-sm font-semibold text-gray-900">{value}</dd>
    </div>
  );
}

/**
 * Tier refunds (T-453): refunding a user's paid Prime or Ultra membership in
 * USDC from the Tier Refund Payout Wallet.
 *
 * A refund is asked for from the user's Rewards tab (Tier membership →
 * Refund). This page is where the team approves the ones that need a second
 * person, sends the ones still waiting, follows them until they land, and
 * changes the rules.
 */
export default function TierRefundsPage() {
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["tier-refunds"],
    queryFn: async () => (await getTierRefundsOverview()).data.data,
    // Sent refunds settle within a minute or two; keep them moving on screen.
    refetchInterval: (query) =>
      query.state.data?.open.some((refund) =>
        ["sending", "submitted"].includes(refund.status),
      )
        ? 15_000
        : false,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
            <Undo2 className="h-5 w-5 text-gray-400" />
            Tier refunds
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-gray-500">
            Refunds of paid Prime and Ultra memberships: USDC sent back from the
            Tier Refund Payout Wallet to the user&apos;s wallet on Fuse, and the
            membership ended at once. Ask for one from the user&apos;s Rewards
            tab (Tier membership → Refund). FUSE locks and Hold in Earn are not
            refundable: the user never paid us for them.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="cursor-pointer"
        >
          <RefreshCw className={isFetching ? "animate-spin" : undefined} />
          Refresh
        </Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        </div>
      ) : !data ? (
        <p className="text-sm text-red-600">
          Could not load tier refunds: {describeApiError(error)}
        </p>
      ) : (
        <>
          {/* A failed refresh keeps the last overview on screen, and any
              settings draft with it. */}
          {error && (
            <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              Could not refresh: {describeApiError(error)}. Showing what was
              loaded before.
            </p>
          )}
          <WalletCard overview={data} />
          <OpenRefunds refunds={data.open} />
          <RecentRefunds refunds={data.recent} />
          <TierRefundSettings overview={data} />
        </>
      )}
    </div>
  );
}

function WalletCard({ overview }: { overview: TierRefundOverview }) {
  const { wallet, config } = overview;
  const short =
    wallet.tokenBalanceUsd !== null &&
    Number(wallet.tokenBalanceUsd) < config.maxRefundUsd;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-gray-500" />
          Tier Refund Payout Wallet
        </CardTitle>
        <CardDescription>
          Holds a USDC float on Fuse, topped up by hand from the membership
          revenue treasury. Its balance alerts live on the Wallets page.
        </CardDescription>
        <CardAction>
          <span
            className={
              config.enabled
                ? "text-xs font-medium text-emerald-700"
                : "text-xs font-medium text-red-700"
            }
          >
            Refunds {config.enabled ? "on" : "off"}
          </span>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        {!wallet.configured && (
          <p className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            TIER_REFUND_PAYOUT_PRIVATE_KEY is not set in this environment:
            refunds can be asked for and approved, and are sent once it is.
          </p>
        )}
        {wallet.error && (
          <p className="text-xs text-red-700">{wallet.error}</p>
        )}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-5">
          <Fact label="Address" value={<AddressLink address={wallet.address} />} />
          <Fact
            label="USDC"
            value={
              <span className={short ? "text-amber-700" : undefined}>
                {wallet.tokenBalanceUsd !== null
                  ? usd(wallet.tokenBalanceUsd)
                  : "—"}
              </span>
            }
          />
          <Fact
            label="FUSE for gas"
            value={
              wallet.gasBalanceFuse !== null
                ? Number(wallet.gasBalanceFuse).toLocaleString("en-US", {
                    maximumFractionDigits: 2,
                  })
                : "—"
            }
          />
          <Fact
            label="Sent today (UTC)"
            value={`${usd(overview.sentTodayUsd)} of ${usd(config.dailyLimitUsd)}`}
          />
          <Fact label="Left today" value={usd(overview.remainingTodayUsd)} />
        </dl>
      </CardContent>
    </Card>
  );
}

function RefundCard({ refund }: { refund: TierRefundView }) {
  return (
    <li className="space-y-2 rounded-md border border-gray-200 p-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">{usd(refund.amountUsd)}</span>
        <span className="text-gray-500">to</span>
        <UserLink userId={refund.userId} username={refund.username} />
        <span className="text-xs text-gray-500 capitalize">
          {refund.tier} · of {usd(refund.paidUsd)} paid
        </span>
        <TierRefundStatusBadge refund={refund} />
        {refund.txHash && <TxLink hash={refund.txHash} />}
      </div>
      <TierRefundTrail refund={refund} />
      <TierRefundEffectsList effects={refund.effects} />
      <TierRefundActions refund={refund} />
    </li>
  );
}

function OpenRefunds({ refunds }: { refunds: TierRefundView[] }) {
  return (
    <Card id="open-refunds">
      <CardHeader>
        <CardTitle>Waiting</CardTitle>
        <CardDescription>
          Refunds waiting for a second team member, approved and waiting to
          send, on their way, or whose transfer failed.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {refunds.length === 0 ? (
          <p className="text-sm text-gray-500">Nothing waiting.</p>
        ) : (
          <ul className="space-y-2">
            {refunds.map((refund) => (
              <RefundCard key={refund.id} refund={refund} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function RecentRefunds({ refunds }: { refunds: TierRefundView[] }) {
  return (
    <Card id="recent-refunds">
      <CardHeader>
        <CardTitle>All refunds</CardTitle>
        <CardDescription>Newest first.</CardDescription>
      </CardHeader>
      <CardContent>
        {refunds.length === 0 ? (
          <p className="text-sm text-gray-500">No refunds yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Asked</TableHead>
                <TableHead>User</TableHead>
                <TableHead>Tier</TableHead>
                <TableHead className="text-right">Refund</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>By</TableHead>
                <TableHead>Transaction</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {refunds.map((refund) => (
                <TableRow key={refund.id}>
                  <TableCell className="whitespace-nowrap">
                    {formatDateTime(refund.requestedAt)}
                  </TableCell>
                  <TableCell>
                    <UserLink
                      userId={refund.userId}
                      username={refund.username}
                    />
                  </TableCell>
                  <TableCell className="capitalize">{refund.tier}</TableCell>
                  <TableCell className="text-right font-mono">
                    {usd(refund.amountUsd)}
                    <span className="block text-xs text-gray-500">
                      of {usd(refund.paidUsd)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <TierRefundStatusBadge refund={refund} />
                  </TableCell>
                  <TableCell className="text-xs">
                    {refund.requestedBy}
                    {refund.approvedBy && (
                      <span className="block text-gray-500">
                        approved by {refund.approvedBy}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    <TxLink hash={refund.txHash} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
