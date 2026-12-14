"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { AnalyticsKpiCard } from "@/components/analytics/kpi-card";
import { Panel } from "@/components/analytics/panel";
import { DailyApyPanel } from "@/components/vault-strategy/apy-panel";
import { FeesPanel, summarizeFees } from "@/components/vault-strategy/fees-panel";
import { PerformancePanel } from "@/components/vault-strategy/performance-panel";
import { PositionsTable } from "@/components/vault-strategy/positions-table";
import { SharePricePanel } from "@/components/vault-strategy/share-price-panel";
import { TvlFlowsPanel } from "@/components/vault-strategy/tvl-flows-panel";
import {
  apysFor,
  dailyApyFor,
  flowsFor,
  pricesFor,
} from "@/components/vault-strategy/vault-data";
import { formatDateTime } from "@/lib/utils";
import {
  formatAmount,
  formatPct,
  formatSignedAmount,
} from "@/lib/vault-strategy";
import type { VaultFeeCollectionResponse } from "@/types/revenue";
import type {
  VaultStrategyHistory,
  VaultStrategyHistoryError,
  VaultStrategyHistoryPart,
  VaultStrategyPositions,
} from "@/types/vault-strategy";

interface VaultViewProps {
  /** Share symbol, e.g. soUSD or soAAPL. */
  series: string;
  positions: UseQueryResult<VaultStrategyPositions>;
  history: UseQueryResult<VaultStrategyHistory>;
  fees: UseQueryResult<VaultFeeCollectionResponse>;
  /** First day the charts show, or null for all history. */
  rangeStart: string | null;
  rangeLabel: string;
}

/** One vault's strategy, top to bottom in the order the Metabase tab had it. */
export function VaultView({
  series,
  positions,
  history,
  fees,
  rangeStart,
  rangeLabel,
}: VaultViewProps) {
  const vault = positions.data?.vaults.find((v) => v.vault === series);
  /** What positions, gains and fees are counted in: the vault's base asset. */
  const asset = vault?.asset ?? "";
  const flowsUnit = history.data?.flowsUnit ?? "";
  // A stock vault's price is quoted in its own stock, not "stock".
  const priceQuote =
    history.data?.priceUnit === "stock" ? asset || "stock" : (history.data?.priceUnit ?? "");

  const partError = (part: VaultStrategyHistoryError["part"]) => {
    if (history.error) return history.error;
    const failed = history.data?.errors.find((e) => e.part === part);
    return failed ? new Error(failed.message) : undefined;
  };

  const seriesSet = new Set([series]);
  const flowsInRange = history.data ? flowsFor(history.data.flows, seriesSet, rangeStart) : [];
  const allFlows = history.data ? flowsFor(history.data.flows, seriesSet, null) : [];
  const tvl = allFlows.length > 0 ? allFlows[allFlows.length - 1].tvl : undefined;
  const sparkline = flowsInRange.map((day) => day.tvl);
  const tvlTrend =
    sparkline.length > 1
      ? sparkline[sparkline.length - 1] > sparkline[0]
        ? "up"
        : sparkline[sparkline.length - 1] < sparkline[0]
          ? "down"
          : "flat"
      : undefined;

  const live = positions.data?.positions.filter((p) => p.vault === series) ?? [];
  const pending = positions.data?.pendingClaims.filter((p) => p.vault === series) ?? [];
  const deployedValue = live.reduce((sum, p) => sum + p.value, 0);
  const deployedGain = live.reduce((sum, p) => sum + p.gain, 0);

  const apys = history.data ? apysFor(history.data.apys, series) : undefined;
  const apysError = partError("apys");
  const apyValue = (value: number | undefined) =>
    history.isLoading ? undefined : apys && value !== undefined ? formatPct(value) : "—";

  const accountants = fees.data?.accountants.filter((a) => a.vault === series) ?? [];
  const feeSummary = summarizeFees(accountants);
  const feeValue = (value: number | null, usd: number | null) => {
    if (fees.isLoading) return undefined;
    if (fees.error || value === null || !feeSummary.unit) return "—";
    // The USD beside it only when every accountant was priced.
    const showUsd = usd !== null && !feeSummary.usdPartial && feeSummary.unit !== "USDC";
    return formatAmount(value, feeSummary.unit) + (showUsd ? ` · ${formatUsdShort(usd)}` : "");
  };
  const feesPartialScope = "Some accountants not read; see Fees";
  const partReadAt = (part: VaultStrategyHistoryPart) =>
    history.data?.partsReadAt?.[part] ?? history.data?.readAt;

  const missing = positions.data?.missing.includes(series);

  return (
    <div className="space-y-6">
      {missing ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          The vault-manager has no Token for {series} in this environment, so it has no
          strategy positions here.
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AnalyticsKpiCard
          title="TVL"
          value={
            history.isLoading
              ? undefined
              : tvl !== undefined
                ? formatAmount(tvl, flowsUnit)
                : "—"
          }
          scope={`Net deposits to date, in ${flowsUnit || "the base asset"}`}
          sparkline={sparkline}
          trend={tvlTrend}
        />
        <AnalyticsKpiCard
          title="Deployed in strategies"
          value={
            positions.isLoading
              ? undefined
              : positions.error
                ? "—"
                : formatAmount(deployedValue, asset)
          }
          scope={
            positions.data
              ? `${live.length} position${live.length === 1 ? "" : "s"}, ${formatSignedAmount(deployedGain, asset)} on deposits`
              : "Current value of every position"
          }
        />
        <AnalyticsKpiCard
          title="Fees unclaimed"
          value={feeValue(feeSummary.unclaimed, feeSummary.unclaimedUsd)}
          scope={
            feeSummary.partial
              ? feesPartialScope
              : `Held by ${accountants.length} accountant${accountants.length === 1 ? "" : "s"}, on-chain`
          }
        />
        <AnalyticsKpiCard
          title="Fees claimed"
          value={feeValue(feeSummary.claimed, feeSummary.claimedUsd)}
          scope={feeSummary.partial ? feesPartialScope : "Paid out by claimFees(), all time"}
        />
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <AnalyticsKpiCard
          title="APY 7d"
          value={apyValue(apys?.sevenDay)}
          scope="Trailing 7 days"
          source="on-chain"
          updatedAt={partReadAt("apys")}
        />
        <AnalyticsKpiCard
          title="APY 15d"
          value={apyValue(apys?.fifteenDay)}
          scope="Trailing 15 days"
          source="on-chain"
          updatedAt={partReadAt("apys")}
        />
        <AnalyticsKpiCard
          title="APY 30d"
          value={apyValue(apys?.thirtyDay)}
          scope="Trailing 30 days"
          source="on-chain"
          updatedAt={partReadAt("apys")}
        />
        <AnalyticsKpiCard
          title="APY all time"
          source="on-chain"
          updatedAt={partReadAt("apys")}
          value={apyValue(apys?.allTime)}
          scope={
            apys?.firstRateAt
              ? `Since ${formatDateTime(apys.firstRateAt, { month: "short", day: "numeric", year: "numeric" })}`
              : "Since the first rate update"
          }
        />
      </section>
      {apysError ? (
        <p className="-mt-3 text-xs text-red-700">
          APYs could not be read: {apysError instanceof Error ? apysError.message : String(apysError)}
        </p>
      ) : null}

      <TvlFlowsPanel
        flows={flowsInRange}
        unit={flowsUnit}
        subject={series}
        isLoading={history.isLoading}
        error={partError("flows")}
        updatedAt={partReadAt("flows")}
      />

      <Panel
        title="Strategy allocation"
        question={`Where is ${series}'s money deployed, at what share, and what is each position earning?`}
        source="database"
        updatedAt={positions.data?.readAt}
        isLoading={positions.isLoading}
        error={positions.error}
      >
        {live.length === 0 ? (
          <p className="text-sm text-gray-500">No strategy positions.</p>
        ) : (
          <PositionsTable rows={live} variant="allocation" />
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
          <PositionsTable rows={pending} variant="pending" />
        )}
      </Panel>

      <SharePricePanel
        points={history.data ? pricesFor(history.data.sharePrice, series, rangeStart) : []}
        share={series}
        quote={priceQuote}
        isLoading={history.isLoading}
        error={partError("sharePrice")}
        updatedAt={partReadAt("sharePrice")}
      />

      <DailyApyPanel
        points={history.data ? dailyApyFor(history.data.dailyApy, series, rangeStart) : []}
        share={series}
        isLoading={history.isLoading}
        error={partError("dailyApy")}
        updatedAt={partReadAt("dailyApy")}
      />

      <PerformancePanel
        points={positions.data?.performance.filter((p) => p.vault === series) ?? []}
        days={positions.data?.performanceDays ?? 15}
        unit={asset}
        isLoading={positions.isLoading}
        error={positions.error}
        updatedAt={positions.data?.readAt}
      />

      <FeesPanel
        accountants={accountants}
        showVault={false}
        isLoading={fees.isLoading}
        error={fees.error}
        readAt={fees.data?.readAt}
      />

      <p className="text-xs text-gray-400">
        Charts show {rangeLabel === "All" ? "all history" : `the last ${rangeLabel}`}; performance
        is always the last {positions.data?.performanceDays ?? 15} days.
      </p>
    </div>
  );
}

/** `$1.2K`-style USD for a secondary figure beside an asset amount. */
function formatUsdShort(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: Math.abs(value) >= 10_000 ? "compact" : "standard",
    maximumFractionDigits: 2,
  }).format(value);
}
