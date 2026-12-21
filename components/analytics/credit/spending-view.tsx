"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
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
import { SourcesNotice, useCreditRange } from "@/components/analytics/credit/credit-shared";
import { useCreditSeries } from "@/hooks/use-credit-analytics";
import { formatUsd } from "@/lib/utils";
import { CREDIT_COLORS } from "@/types/credit-analytics";

const AXIS_TICK = { fontSize: 11, fill: "#6b7280" };

/**
 * Card spend on the two on-chain paths: credit (`spendCredit`, debt against
 * collateral) and cash (`spend`, tokens sold at purchase).
 *
 * Read from the spend-module cores, so it counts what was booked on chain. It
 * will differ a little from the Card tab, which counts settled card
 * transactions: refunds, card credit and arrears are booked differently.
 */
export function CreditSpendingView() {
  const { queryString, scope } = useCreditRange();
  const { data, isLoading, error } = useCreditSeries(queryString());
  const days = useMemo(() => data?.days ?? [], [data]);

  const totals = useMemo(() => {
    const sum = (pick: (d: (typeof days)[number]) => number) =>
      days.reduce((acc, d) => acc + pick(d), 0);
    const credit = sum((d) => d.creditSpentUsd);
    const cash = sum((d) => d.cashSpentUsd);
    const creditCount = sum((d) => d.creditSpendCount);
    const cashCount = sum((d) => d.cashSpendCount);
    return {
      credit,
      cash,
      creditCount,
      cashCount,
      share: credit + cash > 0 ? credit / (credit + cash) : null,
      creditTicket: creditCount > 0 ? credit / creditCount : null,
      cashTicket: cashCount > 0 ? cash / cashCount : null,
    };
  }, [days]);

  const shareByDay = useMemo(
    () =>
      days.map((d) => ({
        date: d.date,
        share:
          d.creditSpentUsd + d.cashSpentUsd > 0
            ? d.creditSpentUsd / (d.creditSpentUsd + d.cashSpentUsd)
            : null,
        creditSpenders: d.creditSpenders,
        cashSpenders: d.cashSpenders,
      })),
    [days]
  );

  return (
    <div className="space-y-6">
      <SourcesNotice sources={[data?.sources]} />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <AnalyticsKpiCard
          title="Spent on credit"
          value={data ? formatUsd(totals.credit) : undefined}
          scope={`${formatCount(totals.creditCount)} purchases, ${scope}`}
          source="on-chain"
        />
        <AnalyticsKpiCard
          title="Spent in cash mode"
          value={data ? formatUsd(totals.cash) : undefined}
          scope={`${formatCount(totals.cashCount)} purchases, ${scope}`}
          source="on-chain"
        />
        <AnalyticsKpiCard
          title="Credit share of spend"
          value={data ? formatPercent(totals.share) : undefined}
          scope="Credit over credit plus cash, by dollars"
          source="derived"
        />
        <AnalyticsKpiCard
          title="Average ticket"
          value={
            data
              ? `${totals.creditTicket != null ? formatUsd(totals.creditTicket) : "—"} / ${
                  totals.cashTicket != null ? formatUsd(totals.cashTicket) : "—"
                }`
              : undefined
          }
          scope="Credit / cash, per purchase"
          source="derived"
        />
      </div>

      <Panel
        title="Credit and cash spend per day"
        question={`How much spend goes through credit rather than selling tokens? ${scope}.`}
        source="on-chain"
        isLoading={isLoading}
        error={error}
      >
        {days.length === 0 ? (
          <EmptyPanel>No spend in this window.</EmptyPanel>
        ) : (
          <ResponsiveContainer width="100%" height={300}>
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
                dataKey="cashSpentUsd"
                name="Cash mode"
                stackId="spend"
                fill={CREDIT_COLORS.cash}
                stroke="#ffffff"
                strokeWidth={1}
              />
              <Bar
                dataKey="creditSpentUsd"
                name="Credit"
                stackId="spend"
                fill={CREDIT_COLORS.credit}
                stroke="#ffffff"
                strokeWidth={1}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </Panel>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel
          title="Credit share per day"
          question="Is credit taking a growing share of card spend?"
          source="derived"
          isLoading={isLoading}
          error={error}
        >
          {days.length === 0 ? (
            <EmptyPanel>No spend in this window.</EmptyPanel>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={shareByDay} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={(value: string) => formatDay(value)}
                  axisLine={false}
                  tickLine={false}
                  tick={AXIS_TICK}
                />
                <YAxis
                  tickFormatter={(value: number) => formatPercent(value, 0)}
                  axisLine={false}
                  tickLine={false}
                  tick={AXIS_TICK}
                  width={56}
                  domain={[0, "auto"]}
                />
                <Tooltip
                  contentStyle={{ fontSize: 12, borderRadius: 6 }}
                  labelFormatter={(value) => formatDay(value as string, true)}
                  formatter={(value: number, name) => [formatPercent(value), name]}
                />
                <Line
                  type="monotone"
                  dataKey="share"
                  name="Credit share"
                  stroke={CREDIT_COLORS.credit}
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </Panel>

        <Panel
          title="Spenders per day"
          question="How many Safes spend on each path each day? Summed per core: a Safe that spends on two cores in a day counts twice."
          source="on-chain"
          isLoading={isLoading}
          error={error}
        >
          {days.length === 0 ? (
            <EmptyPanel>No spend in this window.</EmptyPanel>
          ) : (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={shareByDay} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={(value: string) => formatDay(value)}
                  axisLine={false}
                  tickLine={false}
                  tick={AXIS_TICK}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={AXIS_TICK}
                  width={48}
                />
                <Tooltip
                  contentStyle={{ fontSize: 12, borderRadius: 6 }}
                  labelFormatter={(value) => formatDay(value as string, true)}
                />
                <Legend wrapperStyle={{ paddingTop: 8, fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="cashSpenders"
                  name="Cash mode"
                  stroke={CREDIT_COLORS.cash}
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="creditSpenders"
                  name="Credit"
                  stroke={CREDIT_COLORS.credit}
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </Panel>
      </div>
    </div>
  );
}

export default CreditSpendingView;
