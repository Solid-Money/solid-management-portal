"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatUsd } from "@/lib/utils";
import { formatAge, getWalletFailures } from "@/lib/wallets";
import { WalletInfo } from "@/types";

/** How far back the dialog looks. */
const SINCE_DAYS = 30;

/**
 * What failed on this wallet in the last 30 days, and whether the wallet
 * running dry was the cause — paid since or not. Who is still waiting on a
 * top-up is the board's Waiting column and the Queue tab.
 */
export default function WaitingPayoutsDialog({
  wallet,
  onClose,
}: {
  wallet: WalletInfo | null;
  onClose: () => void;
}) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["wallet-failures", wallet?.name],
    queryFn: () =>
      getWalletFailures(wallet?.name ?? "", {
        sinceDays: SINCE_DAYS,
        limit: 100,
      }),
    enabled: wallet != null,
  });

  return (
    <Dialog open={wallet != null} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Recent failures · {wallet?.name}</DialogTitle>
          <DialogDescription>
            What failed on this wallet in the last {SINCE_DAYS} days, paid since
            or not. Users still waiting on a top-up are in the Queue tab.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex h-32 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
          </div>
        ) : error || !data ? (
          <p className="text-sm text-red-700">Could not load the payouts.</p>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-gray-700">
              {data.summary.affectedUsers} user
              {data.summary.affectedUsers === 1 ? "" : "s"} ·{" "}
              {formatUsd(data.summary.amountUsd)} held up by the balance
              {data.summary.firstFailureAt &&
                ` · first failure ${formatAge(data.summary.firstFailureAt)}`}
            </p>
            {data.note && <p className="text-xs text-gray-500">{data.note}</p>}
            {data.events.length === 0 ? (
              <p className="text-muted-foreground rounded-md border p-6 text-center text-sm">
                Nothing has failed on this wallet.
              </p>
            ) : (
              <ul className="divide-y rounded-md border">
                {data.events.map((event, index) => (
                  <li
                    key={event.reference ?? `${event.occurredAt}:${index}`}
                    className="space-y-1 px-3 py-2 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {event.attributedToBalance && (
                        <Badge variant="danger">out of funds</Badge>
                      )}
                      <span className="font-medium">{event.action}</span>
                      <span className="text-xs text-gray-500">
                        {formatAge(event.occurredAt)}
                      </span>
                      {event.amountUsd != null && (
                        <span className="text-xs text-gray-600">
                          {formatUsd(event.amountUsd)}
                        </span>
                      )}
                    </div>
                    {event.userId && (
                      <Link
                        href={`/users/${event.userId}`}
                        className="font-mono text-xs text-indigo-600 hover:underline"
                      >
                        {event.userId}
                      </Link>
                    )}
                    <p className="text-xs break-words text-gray-600">
                      {event.internalCause}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
