"use client";

import Link from "next/link";
import type { UseQueryResult } from "@tanstack/react-query";
import { AnalyticsKpiCard } from "@/components/analytics/kpi-card";
import { Panel } from "@/components/analytics/panel";
import { FeesPanel, summarizeFees } from "@/components/vault-strategy/fees-panel";
import { PositionsTable } from "@/components/vault-strategy/positions-table";
import { TvlFlowsPanel } from "@/components/vault-strategy/tvl-flows-panel";
import {
  flowsFor,
  latestPriceBySeries,
  latestTvlBySeries,
} from "@/components/vault-strategy/vault-data";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatUsd } from "@/lib/utils";
import { formatAmount, formatPct, formatPrice } from "@/lib/vault-strategy";
import type { VaultFeeCollectionResponse } from "@/types/revenue";
import type {
  VaultStrategyHistory,
  VaultStrategyHistoryError,
  VaultStrategyHistoryPart,
  VaultStrategyPositions,
} from "@/types/vault-strategy";

interface StocksOverviewProps {
  /** Every stock vault's share symbol, in display order. */
  stocks: string[];
  positions: UseQueryResult<VaultStrategyPositions>;
  history: UseQueryResult<VaultStrategyHistory>;
  fees: UseQueryResult<VaultFeeCollectionResponse>;
  rangeStart: string | null;
  /** Href for one stock's own view. */
  stockHref: (stock: string) => string;
}

/**
 * Every stock vault at once. Each holds a different stock, so only USD adds
 * across them: TVL and flows are summed in USD, and everything counted in a
 * stock (positions, share price, fees) stays per vault. Charts that need one
 * line per vault (share price, daily APY, performance) are on each stock's
 * own view: nine lines would outrun the palette.
 */
export function StocksOverview({
  stocks,
  positions,
  history,
  fees,
  rangeStart,
  stockHref,
}: StocksOverviewProps) {
  // TVL and flows come from the history alone: every series in the stocks
  // tab's history is a stock vault. Waiting on the positions read (or
  // trusting it when it failed) would show $0 for a TVL that is not.
  const historySeries = new Set([
    ...(history.data?.flows.map((f) => f.series) ?? []),
    ...(history.data?.apys.map((a) => a.series) ?? []),
  ]);
  /** The table's rows: the vault-manager's list, or the history's. */
  const rows = stocks.length > 0 ? stocks : [...historySeries].sort();
  const seriesSet = new Set([...rows, ...historySeries]);
  const partError = (part: VaultStrategyHistoryError["part"]) => {
    if (history.error) return history.error;
    const failed = history.data?.errors.find((e) => e.part === part);
    return failed ? new Error(failed.message) : undefined;
  };

  const flowsInRange = history.data ? flowsFor(history.data.flows, seriesSet, rangeStart) : [];
  const tvlBySeries = history.data ? latestTvlBySeries(history.data.flows) : new Map<string, number>();
  const totalTvl = [...tvlBySeries.values()].reduce((sum, tvl) => sum + tvl, 0);
  const sparkline = flowsInRange.map((day) => day.tvl);
  const priceBySeries = history.data
    ? latestPriceBySeries(history.data.sharePrice)
    : new Map();

  const accountants = fees.data?.accountants.filter((a) => seriesSet.has(a.vault)) ?? [];
  const feeSummary = summarizeFees(accountants);
  const live = positions.data?.positions ?? [];
  const pending = positions.data?.pendingClaims ?? [];

  const usdValue = (value: number | null) =>
    fees.isLoading ? undefined : fees.error || value === null ? "—" : formatUsd(value);
  // These sums are in USD, so an unpriced accountant leaves them short too.
  const feesPartial = feeSummary.partial || feeSummary.usdPartial;
  const partReadAt = (part: VaultStrategyHistoryPart) =>
    history.data?.partsReadAt?.[part] ?? history.data?.readAt;

  return (
    <div className="space-y-6">
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AnalyticsKpiCard
          title="TVL"
          value={history.isLoading ? undefined : history.data ? formatUsd(totalTvl) : "—"}
          scope="Net deposits to date, each valued in USD when it was made"
          source="on-chain"
          updatedAt={partReadAt("flows")}
          sparkline={sparkline}
        />
        <AnalyticsKpiCard
          title="Stock vaults"
          value={
            positions.isLoading
              ? undefined
              : positions.error
                ? "—"
                : String(positions.data?.vaults.length ?? 0)
          }
          scope={
            positions.data?.missing.length
              ? `${positions.data.missing.length} not in this environment's vault-manager`
              : `${live.length} strategy positions`
          }
        />
        <AnalyticsKpiCard
          title="Fees unclaimed"
          value={usdValue(feeSummary.unclaimedUsd)}
          scope={feesPartial ? "Some accountants not read or priced; see Fees" : "Every stock vault, in USD"}
        />
        <AnalyticsKpiCard
          title="Fees claimed"
          value={usdValue(feeSummary.claimedUsd)}
          scope={
            feesPartial
              ? "Some accountants not read or priced; see Fees"
              : "Paid out by claimFees(), all time, in USD"
          }
        />
      </section>

      <Panel
        title="Stock vaults"
        question="How big is each stock vault, what is a share worth, and what has it paid?"
        source="on-chain"
        updatedAt={partReadAt("apys")}
        isLoading={history.isLoading}
        error={history.error}
      >
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Vault</TableHead>
                <TableHead className="text-right">TVL</TableHead>
                <TableHead className="text-right">Deployed</TableHead>
                <TableHead className="text-right">Share price</TableHead>
                <TableHead className="text-right">APY 7d</TableHead>
                <TableHead className="text-right">APY 15d</TableHead>
                <TableHead className="text-right">APY 30d</TableHead>
                <TableHead className="text-right">All time</TableHead>
                <TableHead className="text-right">Fee unclaimed</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((stock) => {
                const vault = positions.data?.vaults.find((v) => v.vault === stock);
                const asset = vault?.asset ?? "";
                const deployed = live
                  .filter((p) => p.vault === stock)
                  .reduce((sum, p) => sum + p.value, 0);
                const apys = history.data?.apys.find((a) => a.series === stock);
                const fee = summarizeFees(accountants.filter((a) => a.vault === stock));
                const price = priceBySeries.get(stock);
                return (
                  <TableRow key={stock}>
                    <TableCell>
                      <Link
                        href={stockHref(stock)}
                        className="font-medium text-indigo-700 hover:underline"
                      >
                        {stock}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {tvlBySeries.has(stock) ? formatUsd(tvlBySeries.get(stock) ?? 0) : "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {vault ? formatAmount(deployed, asset) : "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {price ? formatPrice(price.price) : "—"}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{formatPct(apys?.sevenDay)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatPct(apys?.fifteenDay)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatPct(apys?.thirtyDay)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatPct(apys?.allTime)}</TableCell>
                    <TableCell className="text-right tabular-nums">
                      {fee.unclaimed !== null && fee.unit ? formatAmount(fee.unclaimed, fee.unit) : "—"}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
        <p className="mt-3 text-xs text-gray-500">
          Share price is in each vault&apos;s own stock (1.0 at launch). APYs are computed as the
          app&apos;s are; a vault younger than a window has no figure for it. Open a vault for its
          share price, daily APY and strategy performance.
        </p>
      </Panel>

      <TvlFlowsPanel
        flows={flowsInRange}
        unit="USD"
        subject="the stock vaults together"
        isLoading={history.isLoading}
        error={partError("flows")}
        updatedAt={partReadAt("flows")}
      />

      <Panel
        title="Strategy allocation"
        question="Where is each stock vault's stock deployed, and what is it earning?"
        source="database"
        updatedAt={positions.data?.readAt}
        isLoading={positions.isLoading}
        error={positions.error}
      >
        {live.length === 0 ? (
          <p className="text-sm text-gray-500">No strategy positions.</p>
        ) : (
          <PositionsTable rows={live} variant="allocation" showVault />
        )}
      </Panel>

      <Panel
        title="Depegged — pending claim"
        question="Which positions were pulled out of the strategy while a claim against them is pending?"
        source="database"
        updatedAt={positions.data?.readAt}
        isLoading={positions.isLoading}
        error={positions.error}
      >
        {pending.length === 0 ? (
          <p className="text-sm text-gray-500">None pending.</p>
        ) : (
          <PositionsTable rows={pending} variant="pending" showVault />
        )}
      </Panel>

      <FeesPanel
        accountants={accountants}
        showVault
        isLoading={fees.isLoading}
        error={fees.error}
        readAt={fees.data?.readAt}
      />
    </div>
  );
}
