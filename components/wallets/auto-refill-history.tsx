"use client";

import { Fragment, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight, Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AutoRefillLegs,
  AutoRefillSkipped,
  RUN_STATUS,
} from "@/components/wallets/auto-refill-legs";
import {
  formatAmount,
  formatDateTime,
  getAutoRefillHistory,
} from "@/lib/wallets";
import { AutoRefillRun } from "@/types";

/**
 * Every confirmed auto-refill, newest first: who sent it, and each token's
 * level before and after. The log is what the per-token daily cap is checked
 * against, so this is also where to see why a token was left out.
 */
export default function AutoRefillHistory() {
  const [openId, setOpenId] = useState<string | null>(null);
  const { data, isLoading, error } = useQuery<AutoRefillRun[]>({
    queryKey: ["auto-refill", "history"],
    queryFn: () => getAutoRefillHistory(20),
    refetchInterval: (query) =>
      query.state.data?.some((run) => run.status === "running") ? 10_000 : false,
  });

  if (isLoading) {
    return (
      <div className="flex h-40 items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
      </div>
    );
  }
  if (error) {
    return (
      <p className="rounded-md border border-red-200 bg-red-50 p-4 text-red-800">
        Failed to load auto-refill runs.
      </p>
    );
  }
  if (!data || data.length === 0) {
    return (
      <p className="text-muted-foreground rounded-md border p-8 text-center">
        No auto-refill has been sent yet.
      </p>
    );
  }

  return (
    <div className="rounded-lg border bg-white">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-8" />
            <TableHead>When</TableHead>
            <TableHead>Who</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="text-right">USDC</TableHead>
            <TableHead className="text-right">Tokens</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((run) => {
            const open = openId === run.id;
            const done = run.legs.filter((leg) => leg.status === "done").length;
            return (
              <Fragment key={run.id}>
                <TableRow>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-expanded={open}
                      aria-label={`${open ? "Hide" : "Show"} the tokens of this run`}
                      onClick={() => setOpenId(open ? null : run.id)}
                    >
                      {open ? <ChevronDown /> : <ChevronRight />}
                    </Button>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {formatDateTime(run.confirmedAt ?? run.createdAt)}
                  </TableCell>
                  <TableCell>{run.confirmedBy ?? run.createdBy}</TableCell>
                  <TableCell>
                    <Badge variant={RUN_STATUS[run.status].variant}>
                      {RUN_STATUS[run.status].label}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {formatAmount(run.totalUsdc)}
                  </TableCell>
                  <TableCell className="text-right">
                    {done} / {run.legs.length}
                  </TableCell>
                </TableRow>
                {open && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={6} className="space-y-3 bg-gray-50 p-3">
                      <AutoRefillLegs legs={run.legs} live />
                      <AutoRefillSkipped skipped={run.skipped} />
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
