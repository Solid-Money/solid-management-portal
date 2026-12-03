"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatUsd } from "@/lib/utils";
import {
  formatAge,
  formatDateTime,
  getPayoutQueue,
  PAYOUT_QUEUE_QUERY_KEY,
  waitingCount,
  waitingOnLabel,
} from "@/lib/wallets";
import { WalletInfo, WalletPayoutQueueItem } from "@/types";

/** The payout queue, polled with the balances. */
export function usePayoutQueue() {
  return useQuery({
    queryKey: PAYOUT_QUEUE_QUERY_KEY,
    queryFn: getPayoutQueue,
    refetchInterval: 60_000,
  });
}

/**
 * The Queue tab: every user waiting for a payout until a wallet is topped up,
 * by wallet, oldest first.
 */
export default function PayoutQueue({ wallets }: { wallets?: WalletInfo[] }) {
  const { data, isLoading, error } = usePayoutQueue();

  if (isLoading) {
    return (
      <div className="flex h-32 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
      </div>
    );
  }
  if (!data) {
    return (
      <p className="rounded-md border border-red-200 bg-red-50 p-4 text-red-800">
        {error ? "Couldn't load the payout queue. Try again." : "No data."}
      </p>
    );
  }

  // Grouped by wallet, in the order their oldest payout joined the queue.
  const groups = new Map<string, WalletPayoutQueueItem[]>();
  for (const item of data.items) {
    groups.set(item.walletName, [...(groups.get(item.walletName) ?? []), item]);
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-700">
        {data.summary.users} user{data.summary.users === 1 ? "" : "s"} waiting ·{" "}
        {data.summary.payouts} payout{data.summary.payouts === 1 ? "" : "s"} ·{" "}
        {formatUsd(data.summary.amountUsd)}
        {data.summary.oldestAt &&
          ` · oldest since ${formatDateTime(data.summary.oldestAt)}`}
      </p>

      {data.incomplete.length > 0 && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Some payouts couldn&apos;t be read ({data.incomplete.join(", ")}), so
          this list may be short.
        </p>
      )}

      {data.items.length === 0 ? (
        <p className="text-muted-foreground rounded-md border p-8 text-center text-sm">
          Nobody is waiting on a top-up.
        </p>
      ) : (
        [...groups].map(([walletName, items]) => (
          <section key={walletName} className="space-y-2">
            <h2 className="text-sm font-semibold text-gray-800">
              {walletName}{" "}
              <span className="font-normal text-gray-500">
                · {waitingCount(items)} waiting
              </span>
            </h2>
            <PayoutQueueTable items={items} wallets={wallets} />
          </section>
        ))
      )}

      <p className="text-xs text-gray-500">
        These pay by themselves once their wallet is topped up. Payouts that
        stopped retrying need an operator, so they aren&apos;t listed.
      </p>
    </div>
  );
}

/** The users waiting on one token, opened from its row on the board. */
export function WaitingUsersDialog({
  target,
  items,
  wallets,
  onClose,
}: {
  target: { walletName: string; tokenLabel: string } | null;
  items: WalletPayoutQueueItem[];
  wallets?: WalletInfo[];
  onClose: () => void;
}) {
  return (
    <Dialog open={target != null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            Waiting on {target?.tokenLabel} · {target?.walletName}
          </DialogTitle>
          <DialogDescription>
            {waitingCount(items)} waiting for a payout. They pay by themselves
            once this token is topped up.
          </DialogDescription>
        </DialogHeader>
        {items.length === 0 ? (
          <p className="text-muted-foreground rounded-md border p-6 text-center text-sm">
            Nobody is waiting on this token now.
          </p>
        ) : (
          <PayoutQueueTable items={items} wallets={wallets} />
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Who is waiting, for what, and since when. */
export function PayoutQueueTable({
  items,
  wallets,
}: {
  items: WalletPayoutQueueItem[];
  wallets?: WalletInfo[];
}) {
  return (
    <div className="overflow-x-auto rounded-md border bg-white">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-3">User</TableHead>
            <TableHead>For</TableHead>
            <TableHead>Amount</TableHead>
            <TableHead>Waiting on</TableHead>
            <TableHead className="pr-3">Since</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item, index) => (
            <TableRow key={item.reference ?? `${item.waitingSince}:${index}`}>
              <TableCell className="pl-3">
                {item.userId ? (
                  <Link
                    href={`/users/${item.userId}`}
                    className="font-mono text-xs text-indigo-600 hover:underline"
                  >
                    {item.userId}
                  </Link>
                ) : (
                  <span className="text-xs text-gray-400">—</span>
                )}
              </TableCell>
              <TableCell title={item.cause}>{item.action}</TableCell>
              <TableCell>
                {item.amountUsd != null ? formatUsd(item.amountUsd) : "—"}
              </TableCell>
              <TableCell className="text-xs text-gray-600">
                {waitingOnLabel(wallets, item)}
              </TableCell>
              <TableCell
                className="pr-3 text-xs text-gray-600"
                title={formatDateTime(item.waitingSince)}
              >
                {formatAge(item.waitingSince)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
