"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Eye, FileCheck2, Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyableValue } from "@/components/ui/copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  PAYOUT_STATUS_LABELS,
  bankDepositStatusLabel,
  canPreviewPayout,
  describeLocation,
  getStuckBankDeposits,
  isTxHash,
  payoutStatusTone,
  previewBankDepositPayout,
  previewRecordExistingPayout,
} from "@/lib/stuck-transfers";
import { formatDateTime, formatUsd, getExplorerTxUrl } from "@/lib/utils";
import type { PayoutView, StuckBankDepositRow } from "@/types/stuck-transfers";

/**
 * Bank deposits whose money reached our auto-deposit wallet but not the user:
 * the payout failed, or the deposit was never routed. Preview pays it to the
 * Safe on the user's record; "Record payout made by hand" closes one that was
 * already paid outside the dashboard, against the transfer that paid it.
 */
export default function BankDepositsTab({
  canOperate,
  onPreview,
}: {
  canOperate: boolean;
  onPreview: (payout: PayoutView) => void;
}) {
  const [recordFor, setRecordFor] = useState<StuckBankDepositRow | null>(null);
  const { data, isLoading, error } = useQuery({
    queryKey: ["stuck-transfers", "bank-deposits"],
    queryFn: getStuckBankDeposits,
    refetchInterval: 60_000,
  });

  const preview = useMutation({
    mutationFn: (transferId: string) => previewBankDepositPayout(transferId),
    onSuccess: onPreview,
  });

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-gray-500">
        <Loader2 className="size-4 animate-spin" /> Reading deposits and the chain…
      </div>
    );
  }
  if (error || !data) {
    return <p className="py-10 text-sm text-red-600">Could not load bank deposits.</p>;
  }

  const { settings } = data;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-gray-600">
        <span>
          Paying from <CopyableValue value={data.wallet.address} truncate />
        </span>
        <span>
          Sent today {formatUsd(data.spentTodayUsd)} of {formatUsd(settings.dailyLimitUsd)}
        </span>
        <span>Max per payout {formatUsd(settings.maxPayoutUsd)}</span>
        {!settings.payoutsEnabled && (
          <Badge variant="danger">Payouts switched off in Settings</Badge>
        )}
      </div>

      {data.deposits.length === 0 ? (
        <p className="rounded-md border bg-white py-10 text-center text-sm text-gray-500">
          No stuck bank deposits in the last {settings.lookbackDays} days.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-md border bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Wired</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Where the money is</TableHead>
                <TableHead>Payout</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.deposits.map((row) => (
                <TableRow key={row.transferId}>
                  <TableCell className="align-top">
                    {row.userId ? (
                      <a
                        href={`/users/${row.userId}`}
                        className="text-indigo-600 hover:underline"
                      >
                        {row.username ? `@${row.username}` : row.userId}
                      </a>
                    ) : (
                      "—"
                    )}
                    <div className="mt-1 text-xs text-gray-500">
                      Safe <CopyableValue value={row.safeAddress} truncate />
                    </div>
                  </TableCell>
                  <TableCell className="align-top whitespace-nowrap">
                    {row.sourceAmount ?? "—"} {row.sourceCurrency?.toUpperCase()}
                    <div className="text-xs text-gray-500">
                      {row.receivedAt
                        ? `arrived ${formatDateTime(row.receivedAt)}`
                        : `created ${formatDateTime(row.createdAt)}`}
                    </div>
                    <div className="text-xs text-gray-400">
                      <CopyableValue value={row.transferId} truncate label="transfer id" />
                    </div>
                  </TableCell>
                  <TableCell className="max-w-[16rem] align-top">
                    <Badge variant={row.status === "failed" ? "danger" : "warning"}>
                      {bankDepositStatusLabel(row)}
                    </Badge>
                    {row.failureReason && (
                      <p className="mt-1 text-xs break-words text-gray-500">
                        {row.failureReason}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="max-w-[18rem] align-top text-sm">
                    {describeLocation(row)}
                    {row.location.bridge?.txHash && (
                      <a
                        className="ml-1 text-xs text-indigo-600 hover:underline"
                        href={getExplorerTxUrl(row.location.bridge.txHash, row.location.chainId)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        bridge tx
                      </a>
                    )}
                  </TableCell>
                  <TableCell className="align-top">
                    {row.payout ? (
                      <div className="space-y-1">
                        <Badge variant={payoutStatusTone(row.payout.status)}>
                          {PAYOUT_STATUS_LABELS[row.payout.status]}
                        </Badge>
                        {row.payout.txHash && (
                          <div>
                            <CopyableValue
                              value={row.payout.txHash}
                              truncate
                              href={getExplorerTxUrl(row.payout.txHash, row.payout.chainId)}
                            />
                          </div>
                        )}
                        {row.payout.confirmedBy && (
                          <div className="text-xs text-gray-500">{row.payout.confirmedBy}</div>
                        )}
                      </div>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </TableCell>
                  <TableCell className="align-top text-right">
                    <div className="flex flex-col items-end gap-1">
                      <Button
                        size="sm"
                        disabled={
                          !canOperate || !canPreviewPayout(row) || preview.isPending
                        }
                        onClick={() => preview.mutate(row.transferId)}
                      >
                        {preview.isPending && preview.variables === row.transferId ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Eye className="size-4" />
                        )}
                        Preview payout
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!canPreviewPayout(row) || !canOperate}
                        onClick={() => setRecordFor(row)}
                      >
                        <FileCheck2 className="size-4" />
                        Record payout made by hand
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <RecordPayoutDialog
        row={recordFor}
        onClose={() => setRecordFor(null)}
        onPreview={(payout) => {
          setRecordFor(null);
          onPreview(payout);
        }}
      />
    </div>
  );
}

/** Asks for the hash of a payout made outside the dashboard, then previews closing the deposit with it. */
function RecordPayoutDialog({
  row,
  onClose,
  onPreview,
}: {
  row: StuckBankDepositRow | null;
  onClose: () => void;
  onPreview: (payout: PayoutView) => void;
}) {
  const [txHash, setTxHash] = useState("");
  const preview = useMutation({
    mutationFn: () => previewRecordExistingPayout(row!.transferId, txHash.trim()),
    onSuccess: (payout) => {
      setTxHash("");
      onPreview(payout);
    },
  });
  if (!row) return null;
  const valid = isTxHash(txHash);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record a payout made by hand</DialogTitle>
          <DialogDescription>
            For a deposit someone already paid outside the dashboard. Paste the
            transaction that sent it; it is checked on Ethereum and Base to be a
            USDC transfer from our deposit wallet to this user&apos;s Safe, and
            not already used for another deposit. Nothing is sent.
          </DialogDescription>
        </DialogHeader>
        <label className="block text-sm">
          <span className="text-gray-700">Transaction hash</span>
          <Input
            className="mt-1 font-mono"
            placeholder="0x…"
            value={txHash}
            onChange={(event) => setTxHash(event.target.value)}
          />
          {txHash && !valid && (
            <span className="mt-1 block text-xs text-red-600">
              A transaction hash is 0x followed by 64 hex characters.
            </span>
          )}
        </label>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!valid || preview.isPending} onClick={() => preview.mutate()}>
            {preview.isPending && <Loader2 className="size-4 animate-spin" />}
            Verify and preview
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
