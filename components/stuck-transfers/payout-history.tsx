"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  PAYOUT_KIND_LABELS,
  PAYOUT_STATUS_LABELS,
  getRecentPayouts,
  payoutStatusTone,
} from "@/lib/stuck-transfers";
import { formatDateTime, getExplorerTxUrl } from "@/lib/utils";
import type { PayoutView } from "@/types/stuck-transfers";

/** Every payout and recovery made from this page, newest first, with who confirmed it. */
export default function PayoutHistory({
  onOpen,
}: {
  onOpen: (payout: PayoutView) => void;
}) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["stuck-transfers", "payouts"],
    queryFn: () => getRecentPayouts(100),
    refetchInterval: 30_000,
  });

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-gray-500">
        <Loader2 className="size-4 animate-spin" /> Loading…
      </div>
    );
  }
  if (error || !data) {
    return <p className="py-10 text-sm text-red-600">Could not load payouts.</p>;
  }
  const payouts = data.payouts.filter((payout) => payout.status !== "preview");
  if (payouts.length === 0) {
    return (
      <p className="rounded-md border bg-white py-10 text-center text-sm text-gray-500">
        No payouts yet.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-md border bg-white">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>What</TableHead>
            <TableHead>User</TableHead>
            <TableHead>Amount</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Transaction</TableHead>
            <TableHead>By</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {payouts.map((payout) => (
            <TableRow key={payout.id}>
              <TableCell className="whitespace-nowrap text-sm">
                {formatDateTime(payout.confirmedAt ?? payout.updatedAt)}
              </TableCell>
              <TableCell className="text-sm">{PAYOUT_KIND_LABELS[payout.kind]}</TableCell>
              <TableCell className="text-sm">
                {payout.userId ? (
                  <a href={`/users/${payout.userId}`} className="text-indigo-600 hover:underline">
                    {payout.username ? `@${payout.username}` : payout.userId}
                  </a>
                ) : (
                  "—"
                )}
              </TableCell>
              <TableCell className="whitespace-nowrap text-sm">
                {payout.amountFormatted} {payout.tokenSymbol}
                <span className="ml-1 text-xs text-gray-500">{payout.network}</span>
              </TableCell>
              <TableCell>
                <Badge variant={payoutStatusTone(payout.status)}>
                  {PAYOUT_STATUS_LABELS[payout.status]}
                </Badge>
              </TableCell>
              <TableCell>
                {payout.txHash ? (
                  <CopyableValue
                    value={payout.txHash}
                    truncate
                    href={getExplorerTxUrl(payout.txHash, payout.chainId)}
                  />
                ) : (
                  <span className="text-gray-400">—</span>
                )}
              </TableCell>
              <TableCell className="text-xs text-gray-600">
                {payout.confirmedBy ?? payout.previewedBy}
                {payout.reason && <div className="text-gray-400">{payout.reason}</div>}
              </TableCell>
              <TableCell>
                <Button size="xs" variant="outline" onClick={() => onOpen(payout)}>
                  Details
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
