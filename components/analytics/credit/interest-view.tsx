"use client";

import { useMemo } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AnalyticsKpiCard } from "@/components/analytics/kpi-card";
import { Panel } from "@/components/analytics/panel";
import { EmptyPanel, formatDay, formatPercent } from "@/components/analytics/card/card-shared";
import {
  SourcesNotice,
  loadFailure,
  useCreditRange,
} from "@/components/analytics/credit/credit-shared";
import { useCreditOverview, useCreditSeries } from "@/hooks/use-credit-analytics";
import { formatUsd } from "@/lib/utils";
import { CREDIT_COLORS } from "@/types/credit-analytics";

const AXIS_TICK = { fontSize: 11, fill: "#6b7280" };

/**
 * What the credit book earns.
 *
 * Interest is accrued, not collected: it adds to each borrower's debt and is
 * earned as they repay. Daily figures spread accrual evenly over each day
 * rather than lumping it on the days the core happened to update its index.
 */
export function CreditInterestView() {
  const overview = useCreditOverview();
  const { queryString, scope } = useCreditRange();
  const series = useCreditSeries(queryString());
  const totals = overview.data?.totals;
  // The overview feeds only the KPI cards here, so its failure shows on them.
  const overviewFailed = loadFailure(overview);
  const days = useMemo(() => series.data?.days ?? [], [series.data]);

  const windowInterest = days.reduce((acc, d) => acc + d.interestAccruedUsd, 0);
  // The last full day, annualised: what the book earns a year at today's size.
  const lastFull = days.length > 1 ? days[days.length - 2] : days[0];
  const runRate = lastFull ? lastFull.interestAccruedUsd * 365 : null;

  return (
    <div className="space-y-6">
      <SourcesNotice sources={[overview.data?.sources, series.data?.sources]} />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <AnalyticsKpiCard
          title="Interest accrued, lifetime"
          value={totals ? formatUsd(totals.interestAccruedUsd) : overviewFailed ? "—" : undefined}
          scope={
            overviewFailed
              ? `Could not load: ${overviewFailed}`
              : "Every dollar of interest the book has accrued, to now"
          }
          source="on-chain"
          updatedAt={overview.data?.asOf}
        />
        <AnalyticsKpiCard
          title="Interest in window"
          value={series.data ? formatUsd(windowInterest) : undefined}
          scope={scope}
          source="on-chain"
        />
        <AnalyticsKpiCard
          title="Unpaid interest"
          value={totals ? formatUsd(totals.unpaidInterestUsd) : overviewFailed ? "—" : undefined}
          scope={
            overviewFailed
              ? `Could not load: ${overviewFailed}`
              : "Accrued and still owed, on top of principal"
          }
          source="on-chain"
          updatedAt={overview.data?.asOf}
        />
        <AnalyticsKpiCard
          title="Annual run rate"
          value={runRate != null ? formatUsd(runRate) : series.data ? "—" : undefined}
          scope={
            totals?.borrowApr != null
              ? `Last full day × 365, at a fixed ${formatPercent(totals.borrowApr, 2)} APR`
              : "Last full day × 365"
          }
          source="derived"
        />
      </div>

      <Panel
        title="Interest per day"
        question={`How fast is the book earning, and how much has it earned? ${scope}.`}
        source="on-chain"
        isLoading={series.isLoading}
        error={series.error}
      >
        {days.length === 0 ? (
          <EmptyPanel>No debt in this window.</EmptyPanel>
        ) : (
          <ResponsiveContainer width="100%" height={300}>
            <ComposedChart data={days} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={(value: string) => formatDay(value)}
                axisLine={false}
                tickLine={false}
                tick={AXIS_TICK}
              />
              <YAxis
                yAxisId="daily"
                tickFormatter={(value: number) => formatUsd(value)}
                axisLine={false}
                tickLine={false}
                tick={AXIS_TICK}
                width={72}
              />
              <YAxis
                yAxisId="cumulative"
                orientation="right"
                tickFormatter={(value: number) => formatUsd(value, 0)}
                axisLine={false}
                tickLine={false}
                tick={AXIS_TICK}
                width={72}
              />
              <Tooltip
                contentStyle={{ fontSize: 12, borderRadius: 6 }}
                labelFormatter={(value) => formatDay(value as string, true)}
                formatter={(value: number, name) => [formatUsd(value, 4), name]}
              />
              <Legend wrapperStyle={{ paddingTop: 8, fontSize: 12 }} />
              <Bar
                yAxisId="daily"
                dataKey="interestAccruedUsd"
                name="Accrued that day"
                fill={CREDIT_COLORS.interest}
                radius={[4, 4, 0, 0]}
              />
              <Line
                yAxisId="cumulative"
                type="monotone"
                dataKey="cumulativeInterestUsd"
                name="Lifetime to date"
                stroke="#b45309"
                strokeWidth={2}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </Panel>
    </div>
  );
}

export default CreditInterestView;
