"use client";

import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";

import { getTierRefundPolicy, getUserTierRefunds } from "@/lib/tier-refund-api";
import {
  TIER_REFUND_MODE_LABEL,
  TIER_REFUND_STATUS_LABEL,
  TIER_REFUND_STATUS_VARIANT,
  formatRefundUsd,
} from "@/lib/tier-refund";
import { formatDateTime, getExplorerTxUrl } from "@/lib/utils";
import type { TierRefundView } from "@/types/tier-refunds";
import { Badge } from "@/components/ui/badge";
import RecordTierRefundPayoutDialog from "@/components/user/record-tier-refund-payout-dialog";

function RefundRow({
  userId,
  refund,
  payoutInstructions,
}: {
  userId: string;
  refund: TierRefundView;
  payoutInstructions?: string;
}) {
  return (
    <li className="space-y-1 border-t border-gray-100 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge variant={TIER_REFUND_STATUS_VARIANT[refund.status] ?? "muted"}>
          {TIER_REFUND_STATUS_LABEL[refund.status] ?? refund.status}
        </Badge>
        <span className="font-semibold text-gray-900">
          {formatRefundUsd(refund.amountUsd)}
        </span>
        <span className="text-gray-500">
          {TIER_REFUND_MODE_LABEL[refund.mode] ?? refund.mode} of{" "}
          {formatRefundUsd(refund.paidUsd)} · {refund.unusedDays}/
          {refund.totalDays} days unused
        </span>
        {refund.status === "owed" && (
          <span className="ml-auto">
            <RecordTierRefundPayoutDialog
              userId={userId}
              refund={refund}
              payoutInstructions={payoutInstructions}
            />
          </span>
        )}
      </div>
      <div className="text-gray-500">
        {refund.tier} ended {formatDateTime(refund.endedAt)} by{" "}
        {refund.createdBy}
        {refund.reason ? ` — ${refund.reason}` : ""}
      </div>
      {refund.status === "paid" && (
        <div className="text-gray-500">
          {formatRefundUsd(refund.paidAmountUsd)} paid
          {refund.paidAt ? ` ${formatDateTime(refund.paidAt)}` : ""}, recorded
          by {refund.paidRecordedBy ?? "—"}
          {refund.paidTxHash && (
            <a
              href={getExplorerTxUrl(refund.paidTxHash, refund.chainId)}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-1 inline-flex items-center gap-0.5 text-blue-600 hover:underline"
            >
              tx <ExternalLink className="h-3 w-3" />
            </a>
          )}
          {refund.paidNote ? ` — ${refund.paidNote}` : ""}
        </div>
      )}
    </li>
  );
}

/**
 * The membership refunds recorded for this member, with Record payout on any
 * still owed. Renders nothing until there is one: most members never have a
 * membership ended early.
 */
export default function UserTierRefunds({ userId }: { userId: string }) {
  const refunds = useQuery({
    queryKey: ["user-tier-refunds", userId],
    queryFn: () => getUserTierRefunds(userId),
    enabled: Boolean(userId),
  });
  const owed = (refunds.data ?? []).some((refund) => refund.status === "owed");
  // Only read when there is something to pay: it says how to pay it.
  const policy = useQuery({
    queryKey: ["tier-refund-policy"],
    queryFn: getTierRefundPolicy,
    enabled: owed,
  });

  if (!refunds.data?.length) return null;
  return (
    <div>
      <h4 className="mb-1 text-xs font-medium uppercase text-gray-500">
        Refunds
      </h4>
      <ul>
        {refunds.data.map((refund) => (
          <RefundRow
            key={refund.id}
            userId={userId}
            refund={refund}
            payoutInstructions={policy.data?.policy.payoutInstructions}
          />
        ))}
      </ul>
    </div>
  );
}
