"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ExternalLink } from "lucide-react";
import api from "@/lib/api";
import { AnalyticsKpiCard } from "@/components/analytics/kpi-card";
import { MetricLabel } from "@/components/analytics/metric-label";
import { Panel } from "@/components/analytics/panel";
import { useRewardsPaid } from "@/hooks/use-analytics";
import { useAnalyticsFilters } from "@/components/analytics/analytics-filters";
import { formatEur, formatNumber, formatUsd } from "@/lib/utils";
import { readChainAsset } from "@/lib/wallets";
import type { WalletInfo, WalletStatusResponse } from "@/types";

/**
 * The two wallets that pay users, matched by name.
 *
 * Matched on a substring rather than an address so a wallet rotation does not
 * silently empty this panel — a renamed wallet is a visible mismatch, a
 * rotated address would just disappear.
 */
const PAYOUT_WALLET_MATCHERS = [
  { id: "cashback", label: "Cashback payout", match: /cashback/i },
  { id: "referral", label: "Referral payout", match: /referral/i },
] as const;

/** Below this many days of runway, the wallet needs topping up now. */
const RUNWAY_ALERT_DAYS = 14;

export function RewardsWalletsView() {
  const { queryString } = useAnalyticsFilters();

  const wallets = useQuery<WalletStatusResponse>({
    queryKey: ["wallets"],
    queryFn: async () => {
      const response = await api.get("/admin/v1/wallets/status");
      return response.data;
    },
    refetchInterval: 60_000,
  });

  const paid = useRewardsPaid(queryString());

  /**
   * Runway in days = balance ÷ average daily outflow over the selected window.
   *
   * Outflow is averaged over the window rather than the trailing 7 days alone,
   * so the number responds to the range in the header; a payout programme that
   * only sweeps some days would otherwise read as infinite runway on a quiet
   * week.
   */
  const outflow = useMemo(() => {
    if (!paid.data) return null;

    const days = Math.max(
      1,
      new Set([
        ...paid.data.cashback.byDay.map((row) => row.date),
        ...paid.data.referrals.byDay.map((row) => row.date),
      ]).size
    );

    return {
      cashback: paid.data.cashback.totalUsd / days,
      // Euro cashback leaves the soEUR float on Base, so it has its own
      // outflow and its own runway — never folded into the dollar one. Null
      // when the response carries no euro measurement at all (a backend
      // without euro cashback), which is not the same as a measured zero.
      cashbackEur:
        typeof paid.data.cashback.totalEur === "number"
          ? paid.data.cashback.totalEur / days
          : null,
      referral: paid.data.referrals.totalUsd / days,
      days,
    };
  }, [paid.data]);

  const payoutWallets = useMemo(() => {
    const all = wallets.data?.wallets ?? [];
    return PAYOUT_WALLET_MATCHERS.map((matcher) => ({
      ...matcher,
      wallet: all.find((wallet) => matcher.match.test(wallet.name)),
      dailyOutflow:
        matcher.id === "cashback" ? outflow?.cashback : outflow?.referral,
    }));
  }, [wallets.data, outflow]);

  /** The cashback wallet's euro float, when it holds one. */
  const euroFloat = useMemo(() => {
    const wallet = payoutWallets.find((entry) => entry.id === "cashback")
      ?.wallet;
    if (!wallet || !holdsSoEur(wallet)) return null;

    const balance = payoutBalanceEur(wallet);
    // Null when the paid query failed or measured no euro outflow: runway is
    // then unknown, not "no outflow".
    const dailyOutflow = outflow?.cashbackEur ?? null;
    return {
      balance,
      dailyOutflow,
      runway:
        dailyOutflow !== null && dailyOutflow > 0
          ? balance / dailyOutflow
          : null,
    };
  }, [payoutWallets, outflow]);

  return (
    <div className="space-y-6">
      <div
        className={`grid grid-cols-1 gap-4 ${
          euroFloat ? "lg:grid-cols-3" : "lg:grid-cols-2"
        }`}
      >
        {payoutWallets.map((entry) => {
          const balance = entry.wallet ? payoutBalanceUsd(entry.wallet) : null;
          const soFuse = entry.wallet ? unpricedSoFuse(entry.wallet) : 0;
          const runway =
            balance !== null && entry.dailyOutflow && entry.dailyOutflow > 0
              ? balance / entry.dailyOutflow
              : null;

          return (
            <AnalyticsKpiCard
              key={entry.id}
              title={`${entry.label} runway`}
              metric="payoutRunway"
              value={
                wallets.isLoading || paid.isLoading
                  ? undefined
                  : entry.wallet === undefined
                    ? null
                    : runway === null
                      ? "No outflow in period"
                      : `${formatNumber(runway, 0, 0)} days`
              }
              scope={
                balance === null
                  ? "Wallet not found in /wallets/status"
                  : `${formatUsd(balance)} held${
                      soFuse > 0
                        ? ` (+ ${formatNumber(soFuse, 0, 0)} soFUSE, not counted)`
                        : ""
                    } · ${formatUsd(entry.dailyOutflow ?? 0)}/day average outflow`
              }
              source="on-chain"
              updatedAt={wallets.data?.lastUpdated}
              invertTrendColor
            />
          );
        })}
        {euroFloat ? (
          <AnalyticsKpiCard
            title="Cashback payout runway (EUR)"
            metric="payoutRunway"
            value={
              paid.isLoading
                ? undefined
                : euroFloat.dailyOutflow === null
                  ? "Unavailable"
                  : euroFloat.runway === null
                    ? "No outflow in period"
                    : `${formatNumber(euroFloat.runway, 0, 0)} days`
            }
            scope={
              euroFloat.dailyOutflow === null
                ? `${formatEur(euroFloat.balance)} soEUR held on Base · euro cashback outflow could not be measured`
                : `${formatEur(euroFloat.balance)} soEUR held on Base · ${formatEur(
                    euroFloat.dailyOutflow
                  )}/day average euro cashback outflow`
            }
            source="on-chain"
            updatedAt={wallets.data?.lastUpdated}
            invertTrendColor
          />
        ) : null}
      </div>

      {payoutWallets.some(
        (entry) => entry.wallet === undefined && !wallets.isLoading
      ) ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
              aria-hidden
            />
            <p>
              A payout wallet could not be matched by name in{" "}
              <code className="rounded bg-amber-100 px-1">
                /admin/v1/wallets/status
              </code>
              . Runway cannot be computed for it — check whether the wallet was
              renamed.
            </p>
          </div>
        </div>
      ) : null}

      <Panel
        title="Payout wallet balances"
        question="Can the payout wallets cover what we owe?"
        source="on-chain"
        updatedAt={wallets.data?.lastUpdated}
        isLoading={wallets.isLoading}
        error={wallets.error}
        actions={
          <Link
            href="/wallets"
            className="inline-flex items-center gap-1 text-sm text-indigo-600 hover:underline"
          >
            All wallets
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </Link>
        }
      >
        <div className="space-y-6">
          {payoutWallets.map((entry) => (
            <div key={entry.id} className="space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="text-sm font-semibold text-gray-900">
                  {entry.wallet?.name ?? entry.label}
                </h4>
                {entry.wallet ? (
                  <code className="text-xs text-gray-500">
                    {entry.wallet.address}
                  </code>
                ) : null}
              </div>

              {entry.wallet ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 text-sm">
                    <thead>
                      <tr className="text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                        <th className="py-2 pr-4">Chain</th>
                        <th className="py-2 pr-4 text-right">soUSD</th>
                        <th className="py-2 pr-4 text-right">soFUSE</th>
                        <th className="py-2 pr-4 text-right">soEUR</th>
                        <th className="py-2 pr-4 text-right">Gas</th>
                        <th className="py-2 text-right">Needs top-up</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {entry.wallet.chains.map((chain) => (
                        <tr key={chain.chainId}>
                          <td className="py-2 pr-4 text-gray-900">
                            {chain.chainName}
                          </td>
                          <td className="py-2 pr-4 text-right text-gray-700">
                            {balanceCell(chain.soUsdBalance)}
                          </td>
                          <td className="py-2 pr-4 text-right text-gray-700">
                            {balanceCell(chain.soFuseBalance)}
                          </td>
                          <td className="py-2 pr-4 text-right text-gray-700">
                            {balanceCell(chain.soEurBalance)}
                          </td>
                          <td className="py-2 pr-4 text-right text-gray-700">
                            {balanceCell(chain.gasBalance)}{" "}
                            <span className="text-xs text-gray-400">
                              {chain.gasTokenSymbol}
                            </span>
                          </td>
                          <td className="py-2 text-right">
                            {chain.needsTopUp ? (
                              <span className="font-medium text-red-600">
                                Yes
                              </span>
                            ) : (
                              <span className="text-gray-400">No</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-gray-500">
                  Not found in the wallet status response.
                </p>
              )}
            </div>
          ))}

          <p className="border-t border-gray-100 pt-4 text-xs leading-relaxed text-gray-500">
            The cashback wallet also receives Wirex card spend, so its balance
            moves on inflows as well as payouts — a rising balance there is not
            evidence that payouts have stopped. Its soEUR float on Base pays
            euro cardholders and gets its own runway from euro cashback
            outflow; it is never added to the soUSD balance. Runway assumes the
            average daily outflow over the selected window holds; the alert
            threshold is {RUNWAY_ALERT_DAYS} days.
          </p>
        </div>
      </Panel>

      <Panel
        title="What the runway is computed from"
        question="Which payouts are included in the outflow figure?"
        source="derived"
        updatedAt={paid.data?.generatedAt}
        isLoading={paid.isLoading}
        error={paid.error}
      >
        <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-xs text-gray-500">Cashback paid</dt>
            <dd className="font-medium text-gray-900">
              {paid.data ? formatUsd(paid.data.cashback.totalUsd) : "—"}
            </dd>
          </div>
          {paid.data?.cashback.totalEur !== undefined && (
            <div>
              <dt className="text-xs text-gray-500">Euro cashback paid</dt>
              <dd className="font-medium text-gray-900">
                {formatEur(paid.data.cashback.totalEur)}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-gray-500">Referral payouts</dt>
            <dd className="font-medium text-gray-900">
              {paid.data ? formatUsd(paid.data.referrals.totalUsd) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">Days with a payout</dt>
            <dd className="font-medium text-gray-900">
              {outflow ? formatNumber(outflow.days, 0, 0) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-gray-500">
              <MetricLabel metric="incentiveCost" label="Excluded" />
            </dt>
            <dd className="text-xs leading-relaxed text-gray-500">
              Points — a liability, not an outflow, until they are redeemed.
            </dd>
          </div>
        </dl>
      </Panel>
    </div>
  );
}

/**
 * The payout float in USD: soUSD, at face value.
 *
 * soUSD is counted one share to the dollar: a precise figure needs its rate,
 * which this endpoint does not carry, and the gap is small enough for a float
 * size — enough to answer "how many more payouts fit in here". soFUSE is not:
 * a share is worth FUSE times the vault rate, a few cents, and counting shares
 * as dollars overstated the float many times over. It is left out of this
 * figure and shown in shares by {@link unpricedSoFuse}. soEUR is not dollars
 * either; it is {@link payoutBalanceEur}.
 */
function payoutBalanceUsd(wallet: WalletInfo): number {
  return wallet.chains.reduce((sum, chain) => {
    const soUsd = Number(chain.soUsdBalance ?? 0);
    return sum + (Number.isFinite(soUsd) ? soUsd : 0);
  }, 0);
}

/** soFUSE shares the wallet holds, which {@link payoutBalanceUsd} cannot price. */
function unpricedSoFuse(wallet: WalletInfo): number {
  return wallet.chains.reduce((sum, chain) => {
    const soFuse = Number(chain.soFuseBalance ?? 0);
    return sum + (Number.isFinite(soFuse) ? soFuse : 0);
  }, 0);
}

/** Whether the wallet is monitored for soEUR on any chain. */
function holdsSoEur(wallet: WalletInfo): boolean {
  return wallet.chains.some(
    (chain) => readChainAsset(chain, "soEUR").status !== "N/A"
  );
}

/**
 * The euro payout float: soEUR at face value, for the same reason soUSD is
 * counted that way in {@link payoutBalanceUsd}. Kept apart from it — euro
 * cashback is paid from this alone.
 */
function payoutBalanceEur(wallet: WalletInfo): number {
  return wallet.chains.reduce((sum, chain) => {
    const soEur = Number(chain.soEurBalance ?? 0);
    return sum + (Number.isFinite(soEur) ? soEur : 0);
  }, 0);
}

function balanceCell(value: string | undefined): string {
  if (value === undefined || value === "") return "—";
  const parsed = Number(value);
  return Number.isFinite(parsed) ? formatNumber(parsed, 4, 2) : "—";
}

export default RewardsWalletsView;
