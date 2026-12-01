"use client";

import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime, getWalletAudit } from "@/lib/wallets";
import { formatNumber } from "@/lib/utils";
import { WalletTreasuryAuditEntry } from "@/types";

/** Who changed what on this page, newest first. */
export default function TreasuryAudit() {
  const { data, isLoading, error } = useQuery<WalletTreasuryAuditEntry[]>({
    queryKey: ["wallet-audit"],
    queryFn: () => getWalletAudit(100),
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
        Failed to load the history.
      </p>
    );
  }
  if (!data || data.length === 0) {
    return (
      <p className="text-muted-foreground rounded-md border p-8 text-center">
        Nothing has been changed from this page yet.
      </p>
    );
  }

  return (
    <div className="rounded-lg border bg-white">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Who</TableHead>
            <TableHead>What</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((entry, index) => (
            <TableRow key={`${entry.at}:${index}`}>
              <TableCell className="text-muted-foreground whitespace-nowrap">
                {formatDateTime(entry.at)}
              </TableCell>
              <TableCell>{entry.actor}</TableCell>
              <TableCell>{describe(entry)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

const SETTING_LABELS: Record<string, string> = {
  pingOnUrgent: "Slack mention",
  alertIntervalMinutes: "Slack alert interval (minutes)",
  redPercent: "Red line (%)",
  yellowPercent: "Yellow line (%)",
  autoRefillEnabled: "Auto-refill",
  refillBelowPercent: "Refill below (%)",
  maxPerRunUsd: "Max per run ($)",
  maxPerDayUsd: "Max per day ($)",
  maxPerAssetPerDay: "Max per token per day (× full)",
  minLegUsd: "Smallest refill ($)",
  maxSlippagePercent: "Max slippage (%)",
  masterGasReserve: "Master wallet gas reserve (ETH)",
};

/**
 * An amount as the trail records it. Not the page's rounded `formatAmount`:
 * a change from 1,000.1 to 1,000.2 must not read as 1,000 to 1,000.
 */
const exact = (value?: string): string => {
  const amount = Number.parseFloat(value ?? "");
  return Number.isFinite(amount) ? formatNumber(amount, 18, 0) : (value ?? "—");
};

/** One entry as a sentence. */
function describe(entry: WalletTreasuryAuditEntry): string {
  const where = entry.walletName
    ? `${entry.walletName} · ${entry.symbol ?? entry.asset ?? ""}`
    : "";

  switch (entry.action) {
    case "threshold_changed":
      return `Changed the ${where} full amount from ${exact(entry.previousValue)} to ${exact(entry.newValue)}`;
    case "threshold_reset":
      return `Reset the ${where} full amount to the default ${exact(entry.newValue)}`;
    case "refill_acknowledged":
      return `Marked ${where} as paid by hand`;
    case "setting_changed": {
      const setting = String(entry.details?.setting ?? "");
      const label = SETTING_LABELS[setting] ?? setting;
      return `Changed ${label} from ${entry.previousValue} to ${entry.newValue}`;
    }
    case "auto_refill_asset_changed":
      return `Turned auto-refill ${entry.newValue === "true" ? "on" : "off"} for ${where}`;
    case "auto_refill_run":
      return `Confirmed an auto-refill of ${exact(entry.newValue)} USDC`;
    default:
      return entry.action;
  }
}
