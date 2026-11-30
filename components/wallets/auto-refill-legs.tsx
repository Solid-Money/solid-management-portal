"use client";

import { ExternalLink } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { explorerTxUrl, formatAmount } from "@/lib/wallets";
import {
  AutoRefillLeg,
  AutoRefillLegStatus,
  AutoRefillRoute,
  AutoRefillRunStatus,
  AutoRefillSkippedAsset,
} from "@/types";

/**
 * Every auto-refill transaction is sent by the master wallet, which lives on
 * Base; a bridge's arrival on the other chain is LI.FI's to show.
 */
const MASTER_CHAIN_ID = 8453;

const ROUTE_LABELS: Record<AutoRefillRoute, string> = {
  transfer: "Send",
  swap: "Swap",
  bridge: "Bridge",
  vault: "Vault deposit",
};

const LEG_STATUS: Record<
  AutoRefillLegStatus,
  { label: string; variant: "muted" | "info" | "success" | "warning" | "danger" }
> = {
  planned: { label: "Planned", variant: "muted" },
  submitted: { label: "Sending", variant: "info" },
  bridging: { label: "Bridging", variant: "info" },
  done: { label: "Done", variant: "success" },
  skipped: { label: "Skipped", variant: "muted" },
  failed: { label: "Failed", variant: "danger" },
  // Money may have moved: the error says what to look at.
  check: { label: "Check", variant: "warning" },
};

export const RUN_STATUS: Record<
  AutoRefillRunStatus,
  {
    label: string;
    variant: "muted" | "info" | "success" | "warning" | "danger";
  }
> = {
  preview: { label: "Preview", variant: "muted" },
  running: { label: "Running", variant: "info" },
  done: { label: "Done", variant: "success" },
  partial: { label: "Partly done", variant: "warning" },
  failed: { label: "Failed", variant: "danger" },
  expired: { label: "Not confirmed", variant: "muted" },
};

/** The top-ups of one run: planned in a preview, live once confirmed. */
export function AutoRefillLegs({
  legs,
  live,
}: {
  legs: AutoRefillLeg[];
  /** True once the run is confirmed, to show progress rather than the plan. */
  live: boolean;
}) {
  if (legs.length === 0) {
    return (
      <p className="text-muted-foreground rounded-md border p-4 text-center text-sm">
        Nothing to refill.
      </p>
    );
  }

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-3">Wallet · token</TableHead>
            <TableHead>Left</TableHead>
            <TableHead className="text-right">USDC</TableHead>
            <TableHead>Route</TableHead>
            {live && <TableHead className="pr-3">Status</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {legs.map((leg) => (
            <TableRow key={leg.key}>
              <TableCell className="pl-3">
                <div className="font-medium text-gray-900">{leg.walletName}</div>
                <div className="text-xs text-gray-500">
                  {formatAmount(leg.expectedAmount)} {leg.symbol} on{" "}
                  {leg.chainName}
                </div>
              </TableCell>
              <TableCell className="whitespace-nowrap">
                <span className="text-red-700">{leg.percentBefore}%</span>
                {" → "}
                <span className="text-emerald-700">
                  {leg.percentAfterActual ?? leg.percentAfter}%
                </span>
              </TableCell>
              <TableCell className="text-right font-medium">
                {formatAmount(leg.usdcAmount)}
                {leg.feeUsd != null && leg.feeUsd > 0 && (
                  <div className="text-xs font-normal text-gray-500">
                    fee ~${formatAmount(leg.feeUsd)}
                  </div>
                )}
              </TableCell>
              <TableCell>
                <Badge variant="outline">{ROUTE_LABELS[leg.route]}</Badge>
              </TableCell>
              {live && (
                <TableCell className="pr-3">
                  <div className="flex flex-col items-start gap-1">
                    <Badge variant={LEG_STATUS[leg.status].variant}>
                      {LEG_STATUS[leg.status].label}
                    </Badge>
                    {leg.txHashes.map((hash) => (
                      <a
                        key={hash}
                        href={
                          leg.route === "bridge"
                            ? `https://scan.li.fi/tx/${hash}`
                            : explorerTxUrl(MASTER_CHAIN_ID, hash)
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 font-mono text-xs text-indigo-600 hover:underline"
                      >
                        {hash.slice(0, 10)}…
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                    {leg.error && (
                      <span
                        className={`max-w-56 text-xs break-words ${
                          leg.status === "skipped" ? "text-gray-600" : "text-red-700"
                        }`}
                      >
                        {leg.error}
                      </span>
                    )}
                  </div>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Tokens a run looked at and left alone, and why. */
export function AutoRefillSkipped({
  skipped,
}: {
  skipped: AutoRefillSkippedAsset[];
}) {
  if (skipped.length === 0) return null;
  return (
    <details className="rounded-md border px-3 py-2 text-sm">
      <summary className="cursor-pointer text-gray-700">
        {skipped.length} token{skipped.length === 1 ? "" : "s"} left out
      </summary>
      <ul className="mt-2 space-y-1">
        {skipped.map((item) => (
          <li key={item.key} className="text-xs text-gray-600">
            <span className="font-medium text-gray-800">
              {item.walletName} · {item.symbol} on {item.chainName}
            </span>
            {item.percent != null && ` (${item.percent}% left)`}: {item.reason}
          </li>
        ))}
      </ul>
    </details>
  );
}
