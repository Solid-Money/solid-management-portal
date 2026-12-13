"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2, RefreshCw } from "lucide-react";

import {
  TierRefundActions,
  TierRefundEffectsList,
  TierRefundStatusBadge,
  TierRefundTrail,
  TxLink,
} from "@/components/tier-refunds/tier-refund-parts";
import { Button } from "@/components/ui/button";
import { describeApiError, getUserTierRefunds } from "@/lib/api";
import { usd } from "@/lib/tier-refunds";

/** Every refund this user has had, with what can still be done to each. */
export default function UserTierRefunds({ userId }: { userId: string }) {
  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ["user-tier-refunds", userId],
    queryFn: async () => (await getUserTierRefunds(userId)).data.data,
    enabled: Boolean(userId),
    // A sent refund settles within a minute or two; keep it moving on screen.
    refetchInterval: (query) =>
      query.state.data?.some((refund) =>
        ["sending", "submitted"].includes(refund.status),
      )
        ? 15_000
        : false,
  });

  // A failed refresh keeps the cached history (and its actions) on screen,
  // with the failure and a Retry beside it.
  const failure = error ? (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
      <span>
        {data ? "Could not refresh" : "Could not load"} this user&apos;s
        refunds: {describeApiError(error)}
      </span>
      <Button
        size="sm"
        variant="outline"
        onClick={() => void refetch()}
        disabled={isFetching}
        className="cursor-pointer"
      >
        {isFetching ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <RefreshCw className="h-3.5 w-3.5" />
        )}
        Retry
      </Button>
    </div>
  ) : null;

  if (!data || data.length === 0) return failure;

  return (
    <div>
      <h4 className="mb-1 text-xs font-medium text-gray-500 uppercase">
        Refunds
      </h4>
      {failure && <div className="mb-2">{failure}</div>}
      <ul className="space-y-2">
        {data.map((refund) => (
          <li
            key={refund.id}
            className="space-y-2 rounded-md border border-gray-200 p-3"
          >
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold">{usd(refund.amountUsd)}</span>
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
        ))}
      </ul>
    </div>
  );
}
