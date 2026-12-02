"use client";

import { useQuery } from "@tanstack/react-query";

import {
  TierRefundActions,
  TierRefundEffectsList,
  TierRefundStatusBadge,
  TierRefundTrail,
  TxLink,
} from "@/components/tier-refunds/tier-refund-parts";
import { getUserTierRefunds } from "@/lib/api";
import { usd } from "@/lib/tier-refunds";

/** Every refund this user has had, with what can still be done to each. */
export default function UserTierRefunds({ userId }: { userId: string }) {
  const { data } = useQuery({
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

  if (!data || data.length === 0) return null;

  return (
    <div>
      <h4 className="mb-1 text-xs font-medium text-gray-500 uppercase">
        Refunds
      </h4>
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
