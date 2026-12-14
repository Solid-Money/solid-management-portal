"use client";

import { ExternalLink } from "lucide-react";
import { Panel } from "@/components/analytics/panel";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDateTime, formatUsd } from "@/lib/utils";
import { formatAmount } from "@/lib/vault-strategy";
import type { VaultFeeAccountant } from "@/types/revenue";

export interface FeeSummary {
  /** The base asset when every accountant shares one, else null. */
  unit: string | null;
  unclaimed: number | null;
  claimed: number | null;
  unclaimedUsd: number | null;
  claimedUsd: number | null;
  /** Some accountant could not be read: the asset sums leave it out. */
  partial: boolean;
  /** Some accountant has no USD figure: the USD sums leave it out. */
  usdPartial: boolean;
}

const sumOf = (values: Array<number | null>): number | null =>
  values.some((v) => v !== null) ? values.reduce<number>((acc, v) => acc + (v ?? 0), 0) : null;

const units = (value: string | null): number | null =>
  value === null || value === "" || !Number.isFinite(Number(value)) ? null : Number(value);

/**
 * The fees a set of accountants hold and have paid, all-time. Asset amounts
 * add only within one asset; USD adds across vaults (the stock vaults).
 */
export function summarizeFees(accountants: VaultFeeAccountant[]): FeeSummary {
  const assets = new Set(accountants.map((a) => a.asset.symbol));
  const unit = assets.size === 1 ? [...assets][0] : null;
  const partial = accountants.some(
    (a) => a.unclaimed === null || a.claimed === null || (a.errors?.length ?? 0) > 0
  );
  const usdPartial = accountants.some((a) => a.unclaimedUsd === null || a.claimedUsd === null);
  return {
    unit,
    unclaimed: unit ? sumOf(accountants.map((a) => units(a.unclaimed))) : null,
    claimed: unit ? sumOf(accountants.map((a) => units(a.claimed))) : null,
    unclaimedUsd: sumOf(accountants.map((a) => a.unclaimedUsd)),
    claimedUsd: sumOf(accountants.map((a) => a.claimedUsd)),
    partial,
    usdPartial,
  };
}

interface FeesPanelProps {
  accountants: VaultFeeAccountant[];
  showVault: boolean;
  isLoading: boolean;
  error: unknown;
  readAt?: string;
}

/**
 * Performance fees per accountant: what it still holds (accrued on every rate
 * update until someone calls `claimFees()`) and what it has paid out. Read
 * from the chain, cached for ten minutes by the vault-manager.
 */
export function FeesPanel({ accountants, showVault, isLoading, error, readAt }: FeesPanelProps) {
  return (
    <Panel
      title="Fees"
      question="What has each accountant accrued and not yet paid out, and what has it paid in total?"
      source="on-chain"
      updatedAt={readAt}
      isLoading={isLoading}
      error={error}
    >
      {accountants.length === 0 ? (
        <p className="text-sm text-gray-500">No accountant configured for this vault.</p>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {showVault ? <TableHead>Vault</TableHead> : null}
                <TableHead>Chain</TableHead>
                <TableHead className="text-right">Unclaimed</TableHead>
                <TableHead className="text-right">Claimed (all time)</TableHead>
                <TableHead className="text-right">Claims</TableHead>
                <TableHead>Last claim</TableHead>
                <TableHead>Payout to</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accountants.map((a) => (
                <TableRow key={`${a.vault}:${a.chainId}`}>
                  {showVault ? (
                    <TableCell className="font-medium text-gray-900">{a.vault}</TableCell>
                  ) : null}
                  <TableCell>
                    <a
                      href={a.accountantExplorerUrl ?? undefined}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-gray-900 hover:text-indigo-700"
                      title={a.accountant}
                    >
                      {a.chainName ?? `Chain ${a.chainId}`}
                      {a.accountantExplorerUrl ? <ExternalLink className="h-3 w-3" aria-hidden /> : null}
                    </a>
                    {a.errors?.length ? (
                      <p className="mt-0.5 max-w-xs text-xs text-amber-800">{a.errors.join(" ")}</p>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <AmountWithUsd value={units(a.unclaimed)} unit={a.asset.symbol} usd={a.unclaimedUsd} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    <AmountWithUsd value={units(a.claimed)} unit={a.asset.symbol} usd={a.claimedUsd} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-gray-600">
                    {a.claimCount ?? "—"}
                  </TableCell>
                  <TableCell className="text-gray-600">
                    {a.lastClaimAt ? (
                      <a
                        href={a.lastClaimExplorerUrl ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:text-indigo-700"
                      >
                        {formatDateTime(a.lastClaimAt, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </a>
                    ) : (
                      "Never"
                    )}
                  </TableCell>
                  <TableCell className="font-mono text-xs text-gray-600">
                    {a.payoutAddress ? (
                      <a
                        href={a.payoutExplorerUrl ?? undefined}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:text-indigo-700"
                        title={a.payoutAddress}
                      >
                        {a.payoutAddress.slice(0, 6)}…{a.payoutAddress.slice(-4)}
                      </a>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Panel>
  );
}

function AmountWithUsd({
  value,
  unit,
  usd,
}: {
  value: number | null;
  unit: string;
  usd: number | null;
}) {
  if (value === null) return <span className="text-gray-400">Not read</span>;
  return (
    <span className="inline-flex flex-col items-end">
      <span className="text-gray-900">{formatAmount(value, unit)}</span>
      {usd !== null && unit !== "USDC" ? (
        <span className="text-xs text-gray-500">{formatUsd(usd)}</span>
      ) : null}
    </span>
  );
}
