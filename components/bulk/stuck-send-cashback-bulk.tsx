"use client";

import { type ReactNode, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  ScanSearch,
} from "lucide-react";
import { toast } from "sonner";

import {
  describeApiError,
  getStuckCashbackSends,
  previewStuckCashbackSend,
  resolveStuckCashbackSend,
} from "@/lib/api";
import {
  formatCashbackAssetTokenAmount,
  shortAddress,
} from "@/lib/cashback-asset";
import {
  formatCashbackMoney,
  formatCashbackTotals,
} from "@/lib/card-transactions";
import {
  STUCK_SEND_ACTIONS,
  STUCK_SEND_OUTCOMES,
  shortTxHash,
  stuckSendAge,
  stuckSendConfirmable,
} from "@/lib/stuck-cashback-sends";
import {
  formatDateTime,
  getExplorerAddressUrl,
  getExplorerTxUrl,
} from "@/lib/utils";
import { StuckSendPreview, StuckSendRow, StuckSendTransfer } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

const QUERY_KEY = ["stuck-send-cashback"];

/**
 * Cashback stuck mid-send: rows a payout marked as sending, right before its
 * transfer, and stopped on before it recorded the transfer — a deploy or a
 * crash in between. The transfer may or may not have gone out, so no payout
 * takes the row again, and it used to be closed by hand in the database.
 *
 * ## What "Check on chain" does
 *
 * Reads every soUSD or soEUR transfer from the payout wallet to the user's
 * Safe since the row was marked, on every chain the payout could have used,
 * and says what it finds. Nothing is written.
 *
 * ## What Confirm does
 *
 * Only what the check offered:
 * - **Close as paid** — the transfer is there: it is recorded on the row
 *   exactly as the payout would have, and the row reads Paid.
 * - **Release to pay again** — provably nothing went out: the mark comes off
 *   and the next hourly payout run pays the row.
 *
 * The server runs the check again before it writes, and refuses if anything
 * changed in between, so a press can never pay twice.
 */
export default function StuckSendCashbackBulk({ open }: { open: boolean }) {
  const [checking, setChecking] = useState<StuckSendRow | null>(null);

  const query = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => (await getStuckCashbackSends()).data.data,
    // Nothing is read until the section is opened.
    enabled: open,
  });

  if (!open && !query.data) return null;

  if (query.isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading cashback stuck mid-send…
      </div>
    );
  }

  if (query.isError || !query.data) {
    return (
      <div className="flex items-center gap-3 text-sm text-red-600">
        Could not load cashback stuck mid-send.
        <Button
          size="sm"
          variant="outline"
          onClick={() => void query.refetch()}
          className="cursor-pointer"
        >
          Try again
        </Button>
      </div>
    );
  }

  const { rows, summary, total, truncated, rules, generatedAt } = query.data;
  const now = new Date(generatedAt).getTime();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 text-sm text-gray-600">
          <p>
            <span className="font-semibold text-gray-900">
              {total} row{total === 1 ? "" : "s"}
            </span>{" "}
            across {summary.users} user{summary.users === 1 ? "" : "s"}
            {(summary.valueApproxUsd > 0 || summary.valueApproxEur > 0) && (
              <>
                {" "}
                · about{" "}
                <span className="font-semibold text-gray-900">
                  {formatCashbackTotals(
                    summary.valueApproxUsd,
                    summary.valueApproxEur,
                  )}
                </span>{" "}
                at today&apos;s vault rate
              </>
            )}
          </p>
          <p className="text-xs text-gray-500">
            Listed once a row has been marked as sending for{" "}
            {rules.staleAfterMinutes} minutes. Check each on chain: it is closed
            as paid only on a transfer of exactly its amount within{" "}
            {rules.windowHours} hours of the mark, and released only{" "}
            {rules.releaseAfterHours} hours after it, with nothing sent and
            nothing pending.
          </p>
          {truncated && (
            <p className="text-xs text-amber-700">
              Showing {rows.length} of {total}: rows still owed first, oldest
              first. Resolve these and refresh for the rest.
            </p>
          )}
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
          className="cursor-pointer"
          title={`Loaded ${formatDateTime(generatedAt)}`}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${query.isFetching ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-md border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-gray-500">
          Nothing stuck. Every payout that marked a row has recorded it.
        </p>
      ) : (
        <div className="max-h-[60vh] overflow-auto rounded-md border border-gray-200 [&_[data-slot=table-container]]:overflow-visible">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_var(--color-gray-200)]">
              <TableRow className="hover:bg-transparent">
                <TableHead>User</TableHead>
                <TableHead className="text-right">Cashback</TableHead>
                <TableHead>Merchant</TableHead>
                <TableHead>Stuck since</TableHead>
                <TableHead>State</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Check</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <StuckRow
                  key={row.id}
                  row={row}
                  now={now}
                  onCheck={() => setChecking(row)}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {checking && (
        <CheckDialog row={checking} onClose={() => setChecking(null)} />
      )}
    </div>
  );
}

function StuckRow({
  row,
  now,
  onCheck,
}: {
  row: StuckSendRow;
  now: number;
  onCheck: () => void;
}) {
  return (
    <TableRow>
      <TableCell>
        <Link
          href={`/users/${row.userId}`}
          className="font-medium text-indigo-600 hover:text-indigo-800 hover:underline"
        >
          {row.username ?? "Unknown user"}
        </Link>
        {row.email && <div className="text-xs text-gray-500">{row.email}</div>}
      </TableCell>
      <TableCell className="text-right tabular-nums">
        <div className="font-medium text-gray-900">
          {row.shares === null
            ? "—"
            : `${formatCashbackAssetTokenAmount(row.shares)} ${row.token}`}
        </div>
        {row.valueApprox !== null && (
          <div className="text-xs text-gray-500">
            ≈ {formatCashbackMoney(row.valueApprox, row.currency)}
          </div>
        )}
      </TableCell>
      <TableCell className="max-w-56 truncate" title={row.merchantName}>
        {row.merchantName ?? "—"}
        <div className="flex items-center gap-1 font-mono text-xs text-gray-500">
          {row.id}
          <CopyButton value={row.id} label="Cashback id" />
        </div>
      </TableCell>
      <TableCell className="text-gray-600">
        {formatDateTime(row.markedAt)}
        <div className="text-xs text-gray-500">
          {stuckSendAge(row.markedAt, now)}
        </div>
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap gap-1">
          <Badge variant="muted">{row.status}</Badge>
          {row.parkedTxHash && (
            <Badge
              variant="warning"
              title="A payout wrote its transaction on the row but could not record it as paid"
            >
              Sent, not recorded
            </Badge>
          )}
          {row.pendingDebts > 0 && (
            <Badge
              variant="info"
              title="Debts the payout took off it; given back if it is released"
            >
              {row.pendingDebts} debt{row.pendingDebts === 1 ? "" : "s"} taken
            </Badge>
          )}
        </div>
      </TableCell>
      <TableCell className="text-right">
        <Button
          size="sm"
          variant="outline"
          onClick={onCheck}
          className="cursor-pointer"
        >
          <ScanSearch className="h-3.5 w-3.5" />
          Check on chain
        </Button>
      </TableCell>
    </TableRow>
  );
}

/** Runs the check as it opens, shows what it found, and confirms its one action. */
function CheckDialog({
  row,
  onClose,
}: {
  row: StuckSendRow;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");

  const check = useQuery({
    queryKey: ["stuck-send-cashback-check", row.id],
    queryFn: async () => (await previewStuckCashbackSend(row.id)).data.data,
    // A chain read each time it opens: never served from an earlier check.
    gcTime: 0,
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });

  // Only the check now on screen: a failed or running re-check keeps the
  // earlier result's data, whose action is no longer shown.
  const confirmable =
    check.isSuccess && !check.isFetching
      ? stuckSendConfirmable(check.data)
      : null;

  const resolve = useMutation({
    mutationFn: async () => {
      if (!confirmable) throw new Error("Nothing to confirm");
      return (
        await resolveStuckCashbackSend(row.id, {
          ...confirmable,
          reason: reason.trim(),
        })
      ).data.data;
    },
    onSuccess: (data) => {
      toast.success(
        `${STUCK_SEND_ACTIONS[data.action].done} — ${
          row.username ?? row.userId
        }'s ${row.merchantName ?? "cashback"}`,
      );
      if (data.auditPending) {
        // Done: only its audit entry's outcome is missing. Nothing to redo.
        toast.warning(
          "Its audit entry could not be completed and shows as pending. The change itself is saved: do not resolve it again.",
        );
      }
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      onClose();
    },
    onError: () => {
      // The API layer shows the server's reason. A changed chain or row is
      // refused; check again to see what it shows now.
      void check.refetch();
    },
  });

  const close = () => {
    if (resolve.isPending) return;
    onClose();
  };

  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : close())}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {row.username ?? "Unknown user"} · {row.merchantName ?? "Cashback"}
          </DialogTitle>
          <DialogDescription>
            Marked as sending {formatDateTime(row.markedAt)}
            {row.shares !== null &&
              ` · ${formatCashbackAssetTokenAmount(row.shares)} ${row.token}`}
          </DialogDescription>
        </DialogHeader>

        {check.isFetching ? (
          <div className="flex items-center gap-2 py-6 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Reading the payout wallet&apos;s transfers on chain…
          </div>
        ) : check.isError || !check.data ? (
          <div className="space-y-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <p>{describeApiError(check.error)}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void check.refetch()}
              className="cursor-pointer"
            >
              Check again
            </Button>
          </div>
        ) : (
          <CheckResult preview={check.data} />
        )}

        {confirmable && (
          <div className="space-y-2">
            <Label htmlFor="resolve-stuck-send-reason">Reason</Label>
            <Textarea
              id="resolve-stuck-send-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              placeholder="e.g. T-661"
              disabled={resolve.isPending}
            />
            <p className="text-muted-foreground text-xs">
              Optional. Recorded on the user&apos;s audit trail.
            </p>
          </div>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={close}
            disabled={resolve.isPending}
            className="cursor-pointer"
          >
            {confirmable ? "Cancel" : "Close"}
          </Button>
          {check.isSuccess && !check.isFetching && (
            <Button
              variant="outline"
              onClick={() => void check.refetch()}
              disabled={resolve.isPending}
              className="cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Check again
            </Button>
          )}
          {confirmable && (
            <Button
              onClick={() => resolve.mutate()}
              disabled={resolve.isPending}
              className="cursor-pointer"
            >
              {resolve.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              {STUCK_SEND_ACTIONS[confirmable.action].button}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CheckResult({ preview }: { preview: StuckSendPreview }) {
  const outcome = STUCK_SEND_OUTCOMES[preview.outcome];
  const token = preview.token;
  const amount = (value: string | null) =>
    value === null ? "—" : `${formatCashbackAssetTokenAmount(value)} ${token}`;

  return (
    <div className="space-y-4 text-sm">
      <div
        className={`space-y-1.5 rounded-md border px-4 py-3 ${
          preview.outcome === "unclear"
            ? "border-amber-200 bg-amber-50"
            : "border-emerald-200 bg-emerald-50"
        }`}
      >
        <p className="flex items-center gap-2 font-medium text-gray-900">
          {preview.outcome === "unclear" ? (
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          )}
          <Badge variant={outcome.variant}>{outcome.label}</Badge>
        </p>
        <p className="text-gray-600">{outcome.explanation}</p>
        {preview.reasons.map((reason) => (
          <p key={reason} className="text-gray-700">
            {reason}
          </p>
        ))}
        {preview.action === "close_paid" && preview.transfer && (
          <p className="text-gray-700">
            <span className="font-medium text-gray-900">Close as paid</span>{" "}
            records{" "}
            <TxLink transfer={preview.transfer}>
              {amount(preview.transfer.amount)} on {preview.transfer.chain}
            </TxLink>{" "}
            on the row, sent {formatDateTime(preview.transfer.at)}, and the row
            reads Paid. The vault rate written is today&apos;s, {preview.rate}:
            the rate at the send wasn&apos;t kept.
          </p>
        )}
        {preview.action === "release" && (
          <p className="text-gray-700">
            <span className="font-medium text-gray-900">
              Release to pay again
            </span>{" "}
            takes the sending mark off. The next hourly payout run pays it
            through the normal payout path
            {preview.debtsTaken !== null && Number(preview.debtsTaken) > 0
              ? ", giving back the debts it took first"
              : ""}
            . Nothing is sent from here.
          </p>
        )}
      </div>

      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-xs">
        <dt className="text-gray-500">Payout was sending</dt>
        <dd className="text-gray-900 tabular-nums">{amount(preview.shares)}</dd>
        {preview.debtsTaken !== null && Number(preview.debtsTaken) > 0 && (
          <>
            <dt className="text-gray-500">Debts it took</dt>
            <dd className="text-gray-900 tabular-nums">
              {amount(preview.debtsTaken)}
            </dd>
          </>
        )}
        <dt className="text-gray-500">So it would have sent</dt>
        <dd className="text-gray-900 tabular-nums">
          {preview.expectedAmount === null
            ? "Unknown — its debts couldn't be read"
            : amount(preview.expectedAmount)}
        </dd>
        {preview.payoutWallet && (
          <>
            <dt className="text-gray-500">From</dt>
            <dd className="flex items-center gap-1 font-mono text-gray-900">
              {shortAddress(preview.payoutWallet)} (payout wallet)
              <CopyButton value={preview.payoutWallet} label="Payout wallet" />
            </dd>
          </>
        )}
        {preview.userAddress && (
          <>
            <dt className="text-gray-500">To</dt>
            <dd className="flex items-center gap-1 font-mono text-gray-900">
              <a
                href={getExplorerAddressUrl(
                  preview.userAddress,
                  preview.searched[0]?.chainId,
                )}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-0.5 text-indigo-600 hover:underline"
              >
                {shortAddress(preview.userAddress)} (user&apos;s Safe)
                <ExternalLink className="h-3 w-3" />
              </a>
              <CopyButton value={preview.userAddress} label="User's Safe" />
            </dd>
          </>
        )}
        {preview.searched.map((lane) => (
          <span key={lane.chainId} className="contents">
            <dt className="text-gray-500">{lane.chain}</dt>
            <dd className="text-gray-900">
              {lane.token}, blocks {lane.fromBlock.toLocaleString("en-US")}–
              {lane.toBlock.toLocaleString("en-US")}
              {lane.pending > 0 && (
                <span className="text-amber-700">
                  {" "}
                  · {lane.pending} pending from the payout wallet
                </span>
              )}
            </dd>
          </span>
        ))}
      </dl>

      <div className="space-y-1.5">
        <p className="text-xs font-medium text-gray-700">
          Transfers to the user since it was marked
        </p>
        {preview.transfers.length === 0 ? (
          <p className="rounded-md border border-dashed border-gray-200 px-3 py-3 text-center text-xs text-gray-500">
            None.
          </p>
        ) : (
          <div className="rounded-md border border-gray-200">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Sent</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Transaction</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {preview.transfers.map((transfer) => (
                  <TableRow key={transfer.txHash}>
                    <TableCell className="text-xs text-gray-600">
                      {formatDateTime(transfer.at)}
                      <div className="text-gray-500">{transfer.chain}</div>
                    </TableCell>
                    <TableCell className="text-right text-xs tabular-nums">
                      {formatCashbackAssetTokenAmount(transfer.amount)}{" "}
                      {transfer.token}
                      <div className="flex justify-end gap-1 pt-0.5">
                        {transfer.exactAmount && (
                          <Badge variant="success">Exact amount</Badge>
                        )}
                        {transfer.recordedOn && (
                          <Badge
                            variant="muted"
                            title={`Recorded on cashback ${transfer.recordedOn}`}
                          >
                            Paid another row
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <TxLink transfer={transfer}>
                        {shortTxHash(transfer.txHash)}
                      </TxLink>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <p className="text-xs text-gray-500">
        Checked {formatDateTime(preview.checkedAt)}. Confirm checks again and
        refuses if anything changed.
      </p>
    </div>
  );
}

function TxLink({
  transfer,
  children,
}: {
  transfer: StuckSendTransfer;
  children: ReactNode;
}) {
  return (
    <a
      href={getExplorerTxUrl(transfer.txHash, transfer.chainId)}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-0.5 font-medium text-indigo-600 hover:underline"
    >
      {children}
      <ExternalLink className="h-3 w-3" />
    </a>
  );
}
