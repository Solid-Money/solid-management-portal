"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AnalyticsKpiCard } from "@/components/analytics/kpi-card";
import { Panel } from "@/components/analytics/panel";
import {
  EmptyPanel,
  formatCount,
  formatDay,
  formatPercent,
} from "@/components/analytics/card/card-shared";
import {
  CoreLabel,
  SourcesNotice,
  useCreditRange,
} from "@/components/analytics/credit/credit-shared";
import { useCreditOverview, useCreditSeries } from "@/hooks/use-credit-analytics";
import { formatUsd } from "@/lib/utils";
import { CREDIT_COLORS } from "@/types/credit-analytics";

const AXIS_TICK = { fontSize: 11, fill: "#6b7280" };

/**
 * The credit book: what is lent, what backs it, and whether it is coming back.
 *
 * The KPIs and the per-core table are positions as of now (debt accrued to this
 * second, collateral at each core's own price provider), so they ignore the
 * header's dates. The two charts follow the header's window.
 */
export function CreditBookView() {
  const overview = useCreditOverview();
  const { queryString, scope } = useCreditRange();
  const series = useCreditSeries(queryString());
  const totals = overview.data?.totals;
  const days = series.data?.days ?? [];

  return (
    <div className="space-y-6">
      <SourcesNotice sources={[overview.data?.sources, series.data?.sources]} />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <AnalyticsKpiCard
          title="Credit outstanding"
          value={totals ? formatUsd(totals.debtUsd) : undefined}
          scope={
            totals
              ? `${formatUsd(totals.principalUsd)} principal + ${formatUsd(
                  totals.unpaidInterestUsd
                )} unpaid interest, now`
              : "Principal plus interest accrued to now"
          }
          source="on-chain"
          updatedAt={overview.data?.asOf}
        />
        <AnalyticsKpiCard
          title="Collateral in escrow"
          value={totals ? formatUsd(totals.collateralValueUsd) : undefined}
          scope={
            totals
              ? `Loan-to-value ${formatPercent(totals.loanToValue)}, at each core's price provider`
              : "At each core's price provider"
          }
          source="on-chain"
          updatedAt={overview.data?.asOf}
        />
        <AnalyticsKpiCard
          title="Borrowers"
          value={totals ? formatCount(totals.openLoans) : undefined}
          scope={
            totals
              ? `${formatCount(totals.creditModeSafes)} Safes in Credit or Smart mode, ${formatCount(
                  totals.pendingCreditSafes
                )} switching, of ${formatCount(totals.registeredSafes)} registered`
              : "Safes that owe anything"
          }
          source="on-chain"
          updatedAt={overview.data?.asOf}
        />
        <AnalyticsKpiCard
          title="Repaid, lifetime"
          value={
            totals ? formatUsd(totals.repaidUsd + totals.repaidFromCollateralUsd) : undefined
          }
          scope={
            totals
              ? `${formatUsd(totals.repaidFromCollateralUsd)} from collateral, ${formatUsd(
                  totals.liquidatedUsd
                )} liquidated, ${formatUsd(totals.writtenOffUsd)} written off`
              : "From wallets and from collateral"
          }
          source="on-chain"
          updatedAt={overview.data?.asOf}
        />
      </div>

      <Panel
        title="Book by core"
        question="Where is the credit, and how much collateral stands behind each core?"
        source="on-chain"
        updatedAt={overview.data?.asOf}
        isLoading={overview.isLoading}
        error={overview.error}
      >
        {overview.data && overview.data.cores.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-500">
                  <th className="pb-2 font-medium">Core</th>
                  <th className="pb-2 text-right font-medium">Outstanding</th>
                  <th className="pb-2 text-right font-medium">Collateral</th>
                  <th className="pb-2 text-right font-medium">LTV</th>
                  <th className="pb-2 text-right font-medium">APR</th>
                  <th className="pb-2 text-right font-medium">Borrowers</th>
                  <th className="pb-2 text-right font-medium">Credit spent</th>
                  <th className="pb-2 text-right font-medium">Repaid</th>
                  <th className="pb-2 text-right font-medium">Refunded</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {overview.data.cores.map((core) => (
                  <tr key={core.core}>
                    <td className="py-2 font-medium text-gray-900">
                      <CoreLabel core={core.core} />
                    </td>
                    <td className="py-2 text-right tabular-nums">{formatUsd(core.debtUsd)}</td>
                    <td className="py-2 text-right tabular-nums">
                      {formatUsd(core.collateralValueUsd)}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {formatPercent(core.loanToValue)}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {formatPercent(core.borrowApr, 2)}
                    </td>
                    <td className="py-2 text-right tabular-nums">{formatCount(core.openLoans)}</td>
                    <td className="py-2 text-right tabular-nums">
                      {formatUsd(core.creditSpentUsd)}
                      <span className="text-gray-400"> ({formatCount(core.creditSpendCount)})</span>
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {formatUsd(core.repaidUsd + core.repaidFromCollateralUsd)}
                    </td>
                    <td className="py-2 text-right tabular-nums text-gray-500">
                      {formatUsd(core.reversedUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyPanel>No core has reported yet.</EmptyPanel>
        )}
      </Panel>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel
          title="Credit outstanding per day"
          question={`Is the book growing? Principal and interest at each day's end, ${scope}.`}
          source="on-chain"
          isLoading={series.isLoading}
          error={series.error}
        >
          {days.length === 0 ? (
            <EmptyPanel>No credit in this window.</EmptyPanel>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={days} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={(value: string) => formatDay(value)}
                  axisLine={false}
                  tickLine={false}
                  tick={AXIS_TICK}
                />
                <YAxis
                  tickFormatter={(value: number) => formatUsd(value, 0)}
                  axisLine={false}
                  tickLine={false}
                  tick={AXIS_TICK}
                  width={80}
                />
                <Tooltip
                  contentStyle={{ fontSize: 12, borderRadius: 6 }}
                  labelFormatter={(value) => formatDay(value as string, true)}
                  formatter={(value: number, name) => [formatUsd(value), name]}
                />
                <Legend wrapperStyle={{ paddingTop: 8, fontSize: 12 }} />
                <Area
                  type="monotone"
                  dataKey="debtUsd"
                  name="Outstanding (with interest)"
                  stroke={CREDIT_COLORS.debt}
                  fill={CREDIT_COLORS.debt}
                  fillOpacity={0.15}
                />
                <Area
                  type="monotone"
                  dataKey="principalUsd"
                  name="Principal"
                  stroke="#9ca3af"
                  fill="none"
                  strokeDasharray="4 3"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </Panel>

        <Panel
          title="Borrowed and repaid per day"
          question={`Is credit coming back as fast as it goes out? ${scope}.`}
          source="on-chain"
          isLoading={series.isLoading}
          error={series.error}
        >
          {days.length === 0 ? (
            <EmptyPanel>No credit in this window.</EmptyPanel>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={days} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={(value: string) => formatDay(value)}
                  axisLine={false}
                  tickLine={false}
                  tick={AXIS_TICK}
                />
                <YAxis
                  tickFormatter={(value: number) => formatUsd(value, 0)}
                  axisLine={false}
                  tickLine={false}
                  tick={AXIS_TICK}
                  width={80}
                />
                <Tooltip
                  contentStyle={{ fontSize: 12, borderRadius: 6 }}
                  labelFormatter={(value) => formatDay(value as string, true)}
                  formatter={(value: number, name) => [formatUsd(value), name]}
                />
                <Legend wrapperStyle={{ paddingTop: 8, fontSize: 12 }} />
                <Bar
                  dataKey="creditSpentUsd"
                  name="Borrowed (credit spend)"
                  fill={CREDIT_COLORS.credit}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="repaidUsd"
                  name="Repaid"
                  fill={CREDIT_COLORS.repaid}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Panel>
      </div>
    </div>
  );
}

export default CreditBookView;
