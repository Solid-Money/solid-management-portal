"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Loader2, RefreshCw, ShieldCheck } from "lucide-react";

import { getCardSpendBlocks } from "@/lib/api";
import {
  DECLINE_WINDOW_OPTIONS,
  DEFAULT_DECLINE_WINDOW_DAYS,
  SPEND_BLOCK_KIND_ORDER,
  SPEND_BLOCK_KINDS,
} from "@/lib/card-spend-blocks";
import { formatDateTime, formatNumber } from "@/lib/utils";
import type {
  CardSpendBlockRow,
  SpendBlockKind,
} from "@/types/card-spend-blocks";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import LiftClosureBlockDialog from "@/components/user/lift-closure-block-dialog";
import UnblockCardSpendDialog from "@/components/user/unblock-card-spend-dialog";

type KindFilter = SpendBlockKind | "all";

/** The user whose leftover closure block is being lifted. */
type LiftTarget = { userId: string; username: string };

/**
 * Every card the backend is declining before the chain is read, and what to do
 * about each.
 *
 * Built so support finds a leftover closure block from the dashboard rather
 * than from a database query: those decline every payment on an account that
 * looks healthy, and the customer's only symptom is "my card stopped working".
 * Closed accounts are hidden by default — their block is expected and they are
 * most of the list.
 */
export default function CardSpendBlocksPanel() {
  const [windowDays, setWindowDays] = useState(DEFAULT_DECLINE_WINDOW_DAYS);
  const [includeClosed, setIncludeClosed] = useState(false);
  const [kind, setKind] = useState<KindFilter>("all");
  // Owned here, not by the row: a lift refreshes the list, which removes the
  // row, and the dialog's outcome has to stay up until support presses Done.
  const [lifting, setLifting] = useState<LiftTarget | null>(null);

  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["card-spend-blocks", { windowDays, includeClosed }],
    queryFn: async () =>
      (await getCardSpendBlocks({ windowDays, includeClosed })).data.data,
  });

  const rows = useMemo(
    () =>
      (data?.blocks ?? []).filter((row) => kind === "all" || row.kind === kind),
    [data, kind],
  );

  return (
    <div className="space-y-4">
      {lifting && (
        <LiftClosureBlockDialog
          userId={lifting.userId}
          username={lifting.username}
          open
          onClose={() => setLifting(null)}
        />
      )}

      {data && (
        <div className="grid gap-3 sm:grid-cols-4">
          {SPEND_BLOCK_KIND_ORDER.map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setKind(kind === key ? "all" : key);
                if (key === "account_closure") setIncludeClosed(true);
              }}
              className="cursor-pointer text-left"
            >
              <Card
                className={
                  kind === key ? "border-indigo-400 ring-1 ring-indigo-200" : ""
                }
              >
                <CardHeader className="gap-1">
                  <CardDescription>
                    <Badge variant={SPEND_BLOCK_KINDS[key].variant}>
                      {SPEND_BLOCK_KINDS[key].label}
                    </Badge>
                  </CardDescription>
                  <CardTitle className="text-2xl">
                    {formatNumber(data.counts[key] ?? 0, 0, 0)}
                  </CardTitle>
                </CardHeader>
              </Card>
            </button>
          ))}
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <CardTitle>Blocked cards</CardTitle>
              <CardDescription>
                Most urgent first: leftover closure blocks, then arrears, then
                anything else. Within each, the card declined most recently
                comes first.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <Label className="text-xs text-gray-500">Kind</Label>
                <Select
                  value={kind}
                  onValueChange={(value) => setKind(value as KindFilter)}
                >
                  <SelectTrigger size="sm" className="min-w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All kinds</SelectItem>
                    {SPEND_BLOCK_KIND_ORDER.map((key) => (
                      <SelectItem key={key} value={key}>
                        {SPEND_BLOCK_KINDS[key].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2">
                <Label className="text-xs text-gray-500">Declines over</Label>
                <Select
                  value={String(windowDays)}
                  onValueChange={(value) => setWindowDays(Number(value))}
                >
                  <SelectTrigger size="sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DECLINE_WINDOW_OPTIONS.map((days) => (
                      <SelectItem key={days} value={String(days)}>
                        Last {days} days
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="card-spend-blocks-include-closed"
                  checked={includeClosed}
                  onCheckedChange={setIncludeClosed}
                  aria-label="Include closed accounts"
                />
                <Label
                  htmlFor="card-spend-blocks-include-closed"
                  className="text-xs text-gray-500"
                >
                  Include closed accounts
                </Label>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void refetch()}
                disabled={isFetching}
                className="cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
                />
                Refresh
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
            </div>
          ) : isError || !data ? (
            // Never "nothing is blocked" on a failed read: support would take
            // it at its word and tell a declined customer their card is fine.
            <div className="py-10 text-center text-sm text-red-700">
              Could not load card-spend blocks.{" "}
              <button
                onClick={() => void refetch()}
                className="cursor-pointer underline"
              >
                Retry
              </button>
            </div>
          ) : rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-gray-500">
              {kind === "all"
                ? `No card is blocked${includeClosed ? "" : " on an open account"}.`
                : `No ${SPEND_BLOCK_KINDS[kind].label.toLowerCase()} blocks${includeClosed ? "" : " on open accounts"}.`}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Kind</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Declines ({data.windowDays}d)</TableHead>
                  <TableHead>Config changed</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <BlockRow key={row.userId} row={row} onLift={setLifting} />
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function BlockRow({
  row,
  onLift,
}: {
  row: CardSpendBlockRow;
  onLift: (target: LiftTarget) => void;
}) {
  const kind = SPEND_BLOCK_KINDS[row.kind];
  const name = row.username || row.email || row.userId;

  return (
    <TableRow className="align-top">
      <TableCell className="whitespace-normal">
        <Link
          href={`/users/${row.userId}`}
          className="font-medium text-indigo-600 hover:underline"
        >
          {name}
        </Link>
        {row.email && row.email !== name && (
          <p className="text-xs text-gray-500">{row.email}</p>
        )}
        {row.safeAddress && (
          <p className="flex items-center gap-1 font-mono text-[11px] text-gray-500">
            {row.safeAddress.slice(0, 6)}…{row.safeAddress.slice(-4)}
            <CopyButton value={row.safeAddress} label="Safe address" />
          </p>
        )}
        {row.accountMissing && (
          <p className="text-xs text-gray-500">No user row behind this Safe</p>
        )}
        {row.securityHold && (
          <Badge variant="danger" className="mt-1">
            Closed for security
          </Badge>
        )}
      </TableCell>
      <TableCell className="whitespace-normal">
        <Badge variant={kind.variant}>{kind.label}</Badge>
        <p className="mt-1 max-w-56 text-xs text-gray-500">{kind.action}</p>
      </TableCell>
      <TableCell className="max-w-64 whitespace-normal break-words font-mono text-xs text-gray-700">
        {row.reason ?? "—"}
      </TableCell>
      <TableCell className="text-xs">
        <span
          className={
            row.declines.count > 0 ? "font-medium text-red-700" : "text-gray-500"
          }
        >
          {formatNumber(row.declines.count, 0, 0)}
        </span>
        {row.declines.lastAt && (
          <p className="text-gray-500">
            last {formatDateTime(row.declines.lastAt)}
          </p>
        )}
      </TableCell>
      <TableCell className="text-xs text-gray-500">
        {row.updatedAt ? formatDateTime(row.updatedAt) : "—"}
      </TableCell>
      <TableCell className="text-right">
        <RowAction row={row} name={name} onLift={onLift} />
      </TableCell>
    </TableRow>
  );
}

/** The one action that fits the block, or a link to the user when none does. */
function RowAction({
  row,
  name,
  onLift,
}: {
  row: CardSpendBlockRow;
  name: string;
  onLift: (target: LiftTarget) => void;
}) {
  if (row.kind === "closure_leftover" && !row.securityHold) {
    return (
      <Button
        size="sm"
        onClick={() => onLift({ userId: row.userId, username: name })}
        className="cursor-pointer"
      >
        <ShieldCheck className="h-4 w-4" />
        Preview lift
      </Button>
    );
  }
  if (row.kind === "arrears" && row.safeAddress && !row.accountClosed) {
    // Arrears are collected from the user's card panel first; the unblock
    // dialog says so before it lets the card spend again.
    return (
      <div className="flex justify-end gap-2">
        <Button asChild size="sm" variant="outline">
          <Link href={`/users/${row.userId}`}>Open user</Link>
        </Button>
        <UnblockCardSpendDialog
          userId={row.userId}
          username={name}
          block={{
            blocked: true,
            reason: row.reason,
            safeAddress: row.safeAddress,
            accountClosure: false,
          }}
        />
      </div>
    );
  }
  return (
    <Button asChild size="sm" variant="outline">
      <Link href={`/users/${row.userId}`}>Open user</Link>
    </Button>
  );
}
