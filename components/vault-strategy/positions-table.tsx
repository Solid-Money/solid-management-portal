"use client";

import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn, formatDateTime } from "@/lib/utils";
import {
  chainLabel,
  formatAmount,
  formatPct,
  formatSignedPct,
} from "@/lib/vault-strategy";
import type { VaultStrategyPosition } from "@/types/vault-strategy";

interface PositionsTableProps {
  rows: VaultStrategyPosition[];
  /** Show which vault each row belongs to (the all-stocks view). */
  showVault?: boolean;
  /**
   * "allocation": target share, APYs and a total row.
   * "pending": a position pulled out while its claim is pending.
   */
  variant: "allocation" | "pending";
}

/**
 * Where a vault's money sits. Amount is what was put in, value what it is
 * worth now, both in the vault's base asset as the vault-manager records them.
 */
export function PositionsTable({ rows, showVault = false, variant }: PositionsTableProps) {
  // A total only adds like with like: one base asset across every row.
  const units = new Set(rows.map((row) => row.asset));
  const unit = units.size === 1 ? rows[0]?.asset : undefined;
  const totals = unit
    ? rows.reduce(
        (acc, row) => ({
          amount: acc.amount + row.amount,
          value: acc.value + row.value,
          share: acc.share + row.sharePct,
          effective: acc.effective + row.effectiveApyPct,
        }),
        { amount: 0, value: 0, share: 0, effective: 0 }
      )
    : null;
  const allocation = variant === "allocation";

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            {showVault ? <TableHead>Vault</TableHead> : null}
            <TableHead>Protocol</TableHead>
            <TableHead>Chain</TableHead>
            <TableHead className="text-right">Amount</TableHead>
            <TableHead className="text-right">Value</TableHead>
            <TableHead className="text-right">Net gains</TableHead>
            {allocation ? (
              <>
                <TableHead className="min-w-36">Share</TableHead>
                <TableHead className="text-right">Max APY</TableHead>
                <TableHead className="text-right">Effective APY</TableHead>
                <TableHead>Expiry</TableHead>
              </>
            ) : (
              <TableHead>Pulled out</TableHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={`${row.vault}:${row.name}`} className={cn(row.isPaused && "text-gray-500")}>
              {showVault ? (
                <TableCell className="font-medium text-gray-900">{row.vault}</TableCell>
              ) : null}
              <TableCell>
                <div className="flex flex-col gap-0.5">
                  <span className="font-medium text-gray-900">{row.title ?? row.name}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
                    {row.type}
                    {row.isPaused ? <Badge variant="muted">Paused</Badge> : null}
                    {row.isWithdrawPending ? <Badge variant="warning">Withdraw pending</Badge> : null}
                  </span>
                </div>
              </TableCell>
              <TableCell className="text-gray-600">{chainLabel(row.chainId)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatAmount(row.amount, row.asset)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatAmount(row.value, row.asset)}</TableCell>
              <TableCell
                className={cn(
                  "text-right tabular-nums",
                  (row.netGainPct ?? 0) < 0 ? "text-red-700" : "text-gray-900"
                )}
              >
                {formatSignedPct(row.netGainPct)}
              </TableCell>
              {allocation ? (
                <>
                  <TableCell>
                    <ShareBar pct={row.sharePct} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatPct(row.maxApyPct)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatPct(row.effectiveApyPct)}
                  </TableCell>
                  <TableCell className="text-gray-600">
                    {row.expiresAt
                      ? formatDateTime(`${row.expiresAt}T00:00:00Z`, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          timeZone: "UTC",
                        })
                      : "—"}
                  </TableCell>
                </>
              ) : (
                <TableCell className="text-gray-600">
                  {row.updatedAt ? formatDateTime(row.updatedAt) : "—"}
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
        {totals && unit && rows.length > 1 ? (
          <TableFooter>
            <TableRow>
              {showVault ? <TableCell /> : null}
              <TableCell className="font-medium">Total</TableCell>
              <TableCell />
              <TableCell className="text-right tabular-nums font-medium">
                {formatAmount(totals.amount, unit)}
              </TableCell>
              <TableCell className="text-right tabular-nums font-medium">
                {formatAmount(totals.value, unit)}
              </TableCell>
              <TableCell className="text-right tabular-nums font-medium">
                {formatSignedPct(
                  totals.amount === 0 ? null : ((totals.value - totals.amount) / totals.amount) * 100
                )}
              </TableCell>
              {allocation ? (
                <>
                  <TableCell className="tabular-nums font-medium">{formatPct(totals.share, 0)}</TableCell>
                  <TableCell />
                  <TableCell
                    className="text-right tabular-nums font-medium"
                    title="The sum of each position's contribution: the vault's expected APY at these shares"
                  >
                    {formatPct(totals.effective)}
                  </TableCell>
                  <TableCell />
                </>
              ) : (
                <TableCell />
              )}
            </TableRow>
          </TableFooter>
        ) : null}
      </Table>
    </div>
  );
}

/** Target share as a number with a thin bar beside it. */
function ShareBar({ pct }: { pct: number }) {
  const width = Math.max(0, Math.min(100, pct));
  return (
    <div className="flex items-center gap-2">
      <span className="w-10 text-right tabular-nums text-gray-900">{formatPct(pct, 0)}</span>
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-100" aria-hidden>
        <span
          className="block h-full rounded-full bg-indigo-500"
          style={{ width: `${width}%` }}
        />
      </span>
    </div>
  );
}
