"use client";

import { useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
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
import UserLink from "@/components/user-link";
import { CopyableValue } from "@/components/ui/copy-button";
import { Input } from "@/components/ui/input";
import { useCreditUsers } from "@/hooks/use-credit-analytics";
import { formatUsd } from "@/lib/utils";
import {
  CREDIT_COLORS,
  CREDIT_MODE_LABELS,
  type CreditCohortStats,
  type CreditUserRow,
} from "@/types/credit-analytics";

const AXIS_TICK = { fontSize: 11, fill: "#6b7280" };
/** Rows shown before "show all": the book is a few hundred Safes at most. */
const PAGE_ROWS = 50;

type SortKey = "debt" | "collateral" | "creditSpent" | "cashSpent" | "ltv";

const SORTS: Record<SortKey, { label: string; value: (row: CreditUserRow) => number }> = {
  debt: { label: "Debt", value: (row) => row.debtUsd },
  collateral: { label: "Collateral", value: (row) => row.collateralValueUsd },
  ltv: { label: "LTV", value: (row) => row.loanToValue ?? -1 },
  creditSpent: { label: "Credit spend", value: (row) => row.creditSpentUsd },
  cashSpent: { label: "Cash spend", value: (row) => row.cashSpentUsd },
};

/**
 * Who uses credit, and how their spending compares with cash-mode users.
 *
 * The cohort comparison is over the header's window: Safes whose mode allows
 * credit now, against Safes in cash mode that spent. Positions (debt,
 * collateral, LTV) are as of now.
 */
export function CreditUsersView() {
  const { queryString, scope } = useCreditRange();
  const { data, isLoading, error } = useCreditUsers(queryString());
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("debt");
  const [showAll, setShowAll] = useState(false);

  const rows = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const filtered = (data?.users ?? []).filter(
      (row) =>
        !needle ||
        row.safeAddress.includes(needle) ||
        row.userId?.toLowerCase().includes(needle) ||
        row.username?.toLowerCase().includes(needle)
    );
    const by = SORTS[sort].value;
    return [...filtered].sort((a, b) => by(b) - by(a));
  }, [data, search, sort]);

  const visible = showAll ? rows : rows.slice(0, PAGE_ROWS);
  const cohorts = data?.cohorts;
  // Null stays null: a cohort with no active Safe has no average, not a $0 one,
  // and the chart then leaves its bar out, as the table shows a dash.
  const comparison = cohorts
    ? [
        {
          metric: "Avg per active Safe",
          credit: cohorts.credit.avgSpendPerActiveSafeUsd,
          cash: cohorts.cash.avgSpendPerActiveSafeUsd,
        },
        {
          metric: "Median per active Safe",
          credit: cohorts.credit.medianSpendPerActiveSafeUsd,
          cash: cohorts.cash.medianSpendPerActiveSafeUsd,
        },
        {
          metric: "Avg ticket",
          credit: cohorts.credit.avgTicketUsd,
          cash: cohorts.cash.avgTicketUsd,
        },
      ]
    : [];
  const hasComparison = comparison.some((row) => row.credit != null || row.cash != null);

  return (
    <div className="space-y-6">
      <SourcesNotice sources={[data?.sources]} />

      {data?.identity?.ok === false ? (
        <div className="flex gap-3 rounded-md border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p>
            Safes could not be matched to users ({data.identity.error ?? "lookup failed"}), so the
            user and username columns are blank for now. A blank here does not mean the Safe has no
            user.
          </p>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Panel
          title="Credit users vs cash users"
          question={`Do users with credit on spend more than those spending in cash mode? ${scope}.`}
          source="on-chain"
          isLoading={isLoading}
          error={error}
        >
          {cohorts ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-500">
                  <th className="pb-2 font-medium" />
                  <th className="pb-2 text-right font-medium" style={{ color: CREDIT_COLORS.credit }}>
                    Credit-enabled
                  </th>
                  <th className="pb-2 text-right font-medium" style={{ color: CREDIT_COLORS.cash }}>
                    Cash mode
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                <CohortRow
                  label="Safes"
                  hint="Credit: mode allows credit now. Cash: Debit mode and spent in the window."
                  credit={cohorts.credit}
                  cash={cohorts.cash}
                  value={(c) => formatCount(c.safes)}
                />
                <CohortRow
                  label="Spent in the window"
                  credit={cohorts.credit}
                  cash={cohorts.cash}
                  value={(c) => `${formatCount(c.activeSafes)} (${formatPercent(c.safes ? c.activeSafes / c.safes : null)})`}
                />
                <CohortRow
                  label="Total spend"
                  credit={cohorts.credit}
                  cash={cohorts.cash}
                  value={(c) => formatUsd(c.spentUsd)}
                />
                <CohortRow
                  label="Of which on credit"
                  credit={cohorts.credit}
                  cash={cohorts.cash}
                  value={(c) =>
                    c.spentUsd > 0
                      ? `${formatUsd(c.creditSpentUsd)} (${formatPercent(c.creditSpentUsd / c.spentUsd)})`
                      : "—"
                  }
                />
                <CohortRow
                  label="Purchases"
                  credit={cohorts.credit}
                  cash={cohorts.cash}
                  value={(c) => formatCount(c.spendCount)}
                />
                <CohortRow
                  label="Avg per active Safe"
                  credit={cohorts.credit}
                  cash={cohorts.cash}
                  value={(c) => money(c.avgSpendPerActiveSafeUsd)}
                />
                <CohortRow
                  label="Median per active Safe"
                  credit={cohorts.credit}
                  cash={cohorts.cash}
                  value={(c) => money(c.medianSpendPerActiveSafeUsd)}
                />
                <CohortRow
                  label="Avg ticket"
                  credit={cohorts.credit}
                  cash={cohorts.cash}
                  value={(c) => money(c.avgTicketUsd)}
                />
              </tbody>
            </table>
          ) : (
            <EmptyPanel>No spend in this window.</EmptyPanel>
          )}
        </Panel>

        <Panel
          title="Spend per Safe, side by side"
          question="How far apart are the two cohorts per Safe and per purchase?"
          source="derived"
          isLoading={isLoading}
          error={error}
        >
          {!hasComparison ? (
            <EmptyPanel>No spend in this window.</EmptyPanel>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={comparison} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                <XAxis dataKey="metric" axisLine={false} tickLine={false} tick={AXIS_TICK} />
                <YAxis
                  tickFormatter={(value: number) => formatUsd(value, 0)}
                  axisLine={false}
                  tickLine={false}
                  tick={AXIS_TICK}
                  width={72}
                />
                <Tooltip
                  contentStyle={{ fontSize: 12, borderRadius: 6 }}
                  formatter={(value, name) => [money(typeof value === "number" ? value : null), name]}
                />
                <Legend wrapperStyle={{ paddingTop: 8, fontSize: 12 }} />
                <Bar dataKey="credit" name="Credit-enabled" fill={CREDIT_COLORS.credit} radius={[4, 4, 0, 0]} />
                <Bar dataKey="cash" name="Cash mode" fill={CREDIT_COLORS.cash} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </Panel>
      </div>

      <Panel
        title="Credit users"
        question={`Every Safe that allows credit or owes: position now, spend ${scope}.`}
        source="on-chain"
        isLoading={isLoading}
        error={error}
        actions={
          <div className="flex items-center gap-2">
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Username, user id or Safe"
              className="h-8 w-56 text-sm"
            />
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as SortKey)}
              className="h-8 rounded-md border border-gray-200 bg-white px-2 text-sm"
              aria-label="Sort by"
            >
              {(Object.keys(SORTS) as SortKey[]).map((key) => (
                <option key={key} value={key}>
                  Sort: {SORTS[key].label}
                </option>
              ))}
            </select>
          </div>
        }
      >
        {rows.length === 0 ? (
          <EmptyPanel>{search ? "No user matches." : "No Safe has enabled credit."}</EmptyPanel>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1180px] text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-left text-xs uppercase tracking-wide text-gray-500">
                  <th className="pb-2 font-medium">User</th>
                  <th className="pb-2 font-medium">Safe</th>
                  <th className="pb-2 font-medium">Mode</th>
                  <th className="pb-2 text-right font-medium">Debt</th>
                  <th className="pb-2 font-medium pl-4">Collateral</th>
                  <th className="pb-2 text-right font-medium">LTV</th>
                  <th className="pb-2 text-right font-medium">Credit spend</th>
                  <th className="pb-2 text-right font-medium">Cash spend</th>
                  <th className="pb-2 text-right font-medium">Lifetime credit</th>
                  <th className="pb-2 text-right font-medium">Repaid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {visible.map((row) => (
                  <tr key={row.safeAddress} className="align-top">
                    <td className="py-2">
                      <UserLink userId={row.userId} username={row.username} />
                    </td>
                    <td className="py-2">
                      <CopyableValue value={row.safeAddress} truncate />
                      <div className="mt-0.5 flex gap-1 text-xs text-gray-400">
                        {row.cores.map((core) => (
                          <CoreLabel key={core} core={core} />
                        ))}
                      </div>
                    </td>
                    <td className="py-2 whitespace-nowrap">
                      {CREDIT_MODE_LABELS[row.mode]}
                      {row.pendingMode ? (
                        <span className="ml-1 text-xs text-amber-600">
                          → {CREDIT_MODE_LABELS[row.pendingMode]}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2 text-right tabular-nums font-medium">
                      {row.debtUsd > 0 ? formatUsd(row.debtUsd) : <span className="text-gray-400">—</span>}
                    </td>
                    <td className="py-2 pl-4 text-xs text-gray-600">
                      {row.collateral.length === 0 ? (
                        <span className="text-gray-400">—</span>
                      ) : (
                        <>
                          <div className="tabular-nums text-sm text-gray-900">
                            {formatUsd(row.collateralValueUsd)}
                          </div>
                          {row.collateral.map((c) => (
                            <div key={c.symbol} className="tabular-nums">
                              {formatTokens(c.amount)} {c.symbol}
                            </div>
                          ))}
                        </>
                      )}
                    </td>
                    <td className={`py-2 text-right tabular-nums ${ltvClass(row.loanToValue)}`}>
                      {formatPercent(row.loanToValue)}
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {formatUsd(row.creditSpentUsd)}
                      <span className="text-gray-400"> ({formatCount(row.creditSpendCount)})</span>
                    </td>
                    <td className="py-2 text-right tabular-nums">
                      {formatUsd(row.cashSpentUsd)}
                      <span className="text-gray-400"> ({formatCount(row.cashSpendCount)})</span>
                    </td>
                    <td className="py-2 text-right tabular-nums text-gray-600">
                      {formatUsd(row.lifetimeCreditSpentUsd)}
                    </td>
                    <td className="py-2 text-right tabular-nums text-gray-600">
                      {formatUsd(row.lifetimeRepaidUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length > PAGE_ROWS ? (
              <button
                type="button"
                onClick={() => setShowAll((value) => !value)}
                className="mt-3 text-sm font-medium text-indigo-600 hover:text-indigo-800"
              >
                {showAll ? "Show fewer" : `Show all ${formatCount(rows.length)}`}
              </button>
            ) : null}
          </div>
        )}
      </Panel>
    </div>
  );
}

function CohortRow({
  label,
  hint,
  credit,
  cash,
  value,
}: {
  label: string;
  hint?: string;
  credit: CreditCohortStats;
  cash: CreditCohortStats;
  value: (cohort: CreditCohortStats) => string;
}) {
  return (
    <tr>
      <td className="py-2 text-gray-600" title={hint}>
        {label}
      </td>
      <td className="py-2 text-right tabular-nums text-gray-900">{value(credit)}</td>
      <td className="py-2 text-right tabular-nums text-gray-900">{value(cash)}</td>
    </tr>
  );
}

function money(value: number | null): string {
  return value != null ? formatUsd(value) : "—";
}

/**
 * Amber from 60%, red from 75%: an eye-guide only. Liquidation depends on each
 * token's own threshold, which a blended row does not carry.
 */
function ltvClass(ltv: number | null): string {
  if (ltv == null) return "text-gray-400";
  if (ltv >= 0.75) return "text-red-600 font-medium";
  if (ltv >= 0.6) return "text-amber-600";
  return "text-gray-900";
}

export default CreditUsersView;
