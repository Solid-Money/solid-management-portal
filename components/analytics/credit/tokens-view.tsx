"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Panel } from "@/components/analytics/panel";
import { EmptyPanel, formatCount, formatPercent } from "@/components/analytics/card/card-shared";
import {
  CoreLabel,
  SourcesNotice,
  formatTokens,
  useCreditRange,
} from "@/components/analytics/credit/credit-shared";
import { useCreditOverview, useCreditTokens } from "@/hooks/use-credit-analytics";
import { formatUsd } from "@/lib/utils";
import { CREDIT_COLORS } from "@/types/credit-analytics";

const AXIS_TICK = { fontSize: 11, fill: "#6b7280" };

const PRICE_SOURCE_LABELS = {
  provider: "Price provider",
  last_spend: "Last spend (the provider gave no price)",
  none: "No price",
} as const;

/**
 * The tokens on each path: what backs credit now, and over the window what was
 * locked as collateral against what was sold on the cash path.
 *
 * Grouped by symbol in the chart (soUSD on Fuse and on Base are one bar), and
 * kept per core in the tables, where the price and its source differ by chain.
 */
export function CreditTokensView() {
  const overview = useCreditOverview();
  const { queryString, scope } = useCreditRange();
  const tokens = useCreditTokens(queryString());

  const collateral = overview.data?.collateral ?? [];
  const totalCollateral = collateral.reduce((acc, t) => acc + (t.valueUsd ?? 0), 0);

  const bySymbol = useMemo(() => {
    const map = new Map<string, { symbol: string; cash: number; locked: number }>();
    for (const t of tokens.data?.tokens ?? []) {
      const entry = map.get(t.symbol) ?? { symbol: t.symbol, cash: 0, locked: 0 };
      entry.cash += t.cashSpentUsd;
      entry.locked += t.collateralLockedUsd;
      map.set(t.symbol, entry);
    }
    return [...map.values()].sort((a, b) => b.cash + b.locked - (a.cash + a.locked));
  }, [tokens.data]);

  return (
    <div className="space-y-6">
      <SourcesNotice sources={[overview.data?.sources, tokens.data?.sources]} />

      <Panel
        title="Collateral in escrow"
        question="Which tokens back the credit book now, and at what price?"
        source="on-chain"
        updatedAt={overview.data?.asOf}
        isLoading={overview.isLoading}
        error={overview.error}
      >
        {collateral.length === 0 ? (
          <EmptyPanel>No collateral is locked.</EmptyPanel>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-500">
                  <th className="pb-2 font-medium">Token</th>
                  <th className="pb-2 font-medium">Core</th>
                  <th className="pb-2 text-right font-medium">Amount</th>
                  <th className="pb-2 text-right font-medium">Price</th>
                  <th className="pb-2 text-right font-medium">Value</th>
                  <th className="pb-2 text-right font-medium" title="Of the collateral that has a price; unpriced tokens are left out">
                    Share of priced value
                  </th>
                  <th className="pb-2 text-right font-medium">Holders</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {collateral.map((t) => (
                  <tr key={`${t.core}:${t.token}`}>
                    <td className="py-2 font-medium text-gray-900">{t.symbol}</td>
                    <td className="py-2 text-gray-600">
                      <CoreLabel core={t.core} />
                    </td>
                    <td className="py-2 text-right tabular-nums">{formatTokens(t.amount)}</td>
                    <td
                      className="py-2 text-right tabular-nums"
                      title={PRICE_SOURCE_LABELS[t.priceSource]}
                    >
                      {t.priceUsd != null ? formatUsd(t.priceUsd, t.priceUsd < 10 ? 4 : 2) : "—"}
                      {t.priceSource === "last_spend" ? (
                        <span className="ml-1 text-amber-600">*</span>
                      ) : t.priceSource === "none" ? (
                        <span className="ml-1 text-amber-600">†</span>
                      ) : !t.priceUsable ? (
                        <span className="ml-1 text-red-600" title="The provider marks this price unusable">
                          !
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {t.valueUsd != null ? formatUsd(t.valueUsd) : "—"}
                    </td>
                    <td className="py-2 text-right tabular-nums text-gray-500">
                      {formatPercent(
                        totalCollateral > 0 && t.valueUsd != null ? t.valueUsd / totalCollateral : null
                      )}
                    </td>
                    <td className="py-2 text-right tabular-nums">{formatCount(t.holders)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-gray-400">
              * the provider gave no price, so this is the last price the core spent this token at.
              † no price: the provider gave none and the core has never spent this token, so its value is
              unknown and left out of the shares.
              ! the provider marks the price unusable, so it backs no new credit.
            </p>
          </div>
        )}
      </Panel>

      <Panel
        title="Locked as collateral vs sold for cash"
        question={`Which tokens do users borrow against, and which do they spend outright? ${scope}.`}
        source="on-chain"
        isLoading={tokens.isLoading}
        error={tokens.error}
      >
        {bySymbol.length === 0 ? (
          <EmptyPanel>No token moved on either path in this window.</EmptyPanel>
        ) : (
          <ResponsiveContainer width="100%" height={Math.max(220, bySymbol.length * 36)}>
            <BarChart
              data={bySymbol}
              layout="vertical"
              margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" horizontal={false} />
              <XAxis
                type="number"
                tickFormatter={(value: number) => formatUsd(value, 0)}
                axisLine={false}
                tickLine={false}
                tick={AXIS_TICK}
              />
              <YAxis
                type="category"
                dataKey="symbol"
                axisLine={false}
                tickLine={false}
                tick={AXIS_TICK}
                width={72}
              />
              <Tooltip
                contentStyle={{ fontSize: 12, borderRadius: 6 }}
                formatter={(value: number, name) => [formatUsd(value), name]}
              />
              <Legend wrapperStyle={{ paddingTop: 8, fontSize: 12 }} />
              <Bar
                dataKey="locked"
                name="Locked as collateral"
                fill={CREDIT_COLORS.credit}
                radius={[0, 4, 4, 0]}
              />
              <Bar
                dataKey="cash"
                name="Sold in cash mode"
                fill={CREDIT_COLORS.cash}
                radius={[0, 4, 4, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </Panel>

      <Panel
        title="Token flows by core"
        question={`The same window in token units, with collateral that left escrow. ${scope}.`}
        source="on-chain"
        isLoading={tokens.isLoading}
        error={tokens.error}
      >
        {(tokens.data?.tokens.length ?? 0) === 0 ? (
          <EmptyPanel>No token moved on either path in this window.</EmptyPanel>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-500">
                  <th className="pb-2 font-medium">Token</th>
                  <th className="pb-2 font-medium">Core</th>
                  <th className="pb-2 text-right font-medium">Sold (cash)</th>
                  <th className="pb-2 text-right font-medium">Sold, tokens</th>
                  <th className="pb-2 text-right font-medium">Purchases</th>
                  <th className="pb-2 text-right font-medium">Locked</th>
                  <th className="pb-2 text-right font-medium">Locked, tokens</th>
                  <th className="pb-2 text-right font-medium">Left escrow, tokens</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {tokens.data!.tokens.map((t) => (
                  <tr key={`${t.core}:${t.token}`}>
                    <td className="py-2 font-medium text-gray-900">{t.symbol}</td>
                    <td className="py-2 text-gray-600">
                      <CoreLabel core={t.core} />
                    </td>
                    <td className="py-2 text-right tabular-nums">{formatUsd(t.cashSpentUsd)}</td>
                    <td className="py-2 text-right tabular-nums text-gray-500">
                      {formatTokens(t.cashSpentAmount)}
                    </td>
                    <td className="py-2 text-right tabular-nums">{formatCount(t.cashSpendCount)}</td>
                    <td className="py-2 text-right tabular-nums">
                      {formatUsd(t.collateralLockedUsd)}
                    </td>
                    <td className="py-2 text-right tabular-nums text-gray-500">
                      {formatTokens(t.collateralLockedAmount)}
                    </td>
                    <td className="py-2 text-right tabular-nums text-gray-500">
                      {formatTokens(t.collateralOutAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

export default CreditTokensView;
