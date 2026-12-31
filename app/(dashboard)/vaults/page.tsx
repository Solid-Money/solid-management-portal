"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Loader2, RefreshCw, Vault } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StocksOverview } from "@/components/vault-strategy/stocks-overview";
import { VaultView } from "@/components/vault-strategy/vault-view";
import { useVaultFeeCollection } from "@/hooks/use-revenue";
import { cn } from "@/lib/utils";
import {
  VAULT_RANGES,
  VAULT_STRATEGY_KEYS,
  VAULT_TABS,
  getVaultHistory,
  getVaultPositions,
  rangeStartDay,
  resolveVaultRange,
  resolveVaultTab,
  type VaultRange,
} from "@/lib/vault-strategy";
import type { VaultStrategyTab } from "@/types/vault-strategy";

/** Positions move on each rate update (twice a day); history is cached 10 min. */
const REFRESH_MS = 5 * 60 * 1000;

/** The single-vault tabs' share symbols, as the backend names them. */
const SHARE_SYMBOL: Record<Exclude<VaultStrategyTab, "stocks">, string> = {
  sousd: "soUSD",
  soeth: "soETH",
  sofuse: "soFUSE",
  soeur: "soEUR",
  sobtc: "soBTC",
};

interface ViewState {
  vault: VaultStrategyTab;
  range: VaultRange;
  stock: string | null;
}

function viewHref({ vault, range, stock }: ViewState): string {
  const params = new URLSearchParams({ vault, range });
  if (stock) params.set("stock", stock);
  return `/vaults?${params.toString()}`;
}

/**
 * Treasury → Vaults: each vault's strategy in one place, one tab per vault and
 * one for the stock vaults. Replaces the Metabase dashboard "Solid - Strategy
 * (All Vaults)".
 */
export default function VaultsPage() {
  return (
    <Suspense fallback={<VaultsSkeleton />}>
      <VaultsContent />
    </Suspense>
  );
}

function VaultsContent() {
  const searchParams = useSearchParams();
  const tab = resolveVaultTab(searchParams.get("vault"));
  const range = resolveVaultRange(searchParams.get("range"));
  const rangeMeta = VAULT_RANGES.find((r) => r.id === range) ?? VAULT_RANGES[1];

  const positions = useQuery({
    queryKey: VAULT_STRATEGY_KEYS.positions(tab.id),
    queryFn: () => getVaultPositions(tab.id),
    refetchInterval: REFRESH_MS,
    staleTime: REFRESH_MS / 2,
  });
  const history = useQuery({
    queryKey: VAULT_STRATEGY_KEYS.history(tab.id),
    queryFn: () => getVaultHistory(tab.id),
    refetchInterval: REFRESH_MS,
    staleTime: REFRESH_MS / 2,
  });
  const fees = useVaultFeeCollection();

  const isStocks = tab.id === "stocks";
  const stocks = [
    ...(positions.data?.vaults.map((v) => v.vault) ?? []),
    ...(positions.data?.missing ?? []),
  ];
  const stockParam = searchParams.get("stock");
  // While the list loads, trust the link rather than flash the overview.
  const stock =
    isStocks && stockParam && (stocks.length === 0 || stocks.includes(stockParam))
      ? stockParam
      : null;

  const state: ViewState = { vault: tab.id, range, stock };
  const isFetching = positions.isFetching || history.isFetching || fees.isFetching;
  const refresh = () => {
    void positions.refetch();
    void history.refetch();
    void fees.refetch();
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-16">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Vault className="mt-1 h-6 w-6 text-indigo-600" aria-hidden />
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Vaults</h1>
            <p className="mt-1 max-w-3xl text-sm text-gray-500">
              Each vault&apos;s strategy: TVL and the flows behind it, where its money is
              deployed, positions pulled out pending a claim, share price, APY and fees. Amounts
              are in the vault&apos;s base asset ({tab.asset}).
            </p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={refresh} disabled={isFetching}>
          {isFetching ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <RefreshCw className="h-4 w-4" aria-hidden />
          )}
          Refresh
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 pb-3">
        <nav aria-label="Vaults" className="flex flex-wrap gap-1">
          {VAULT_TABS.map((t) => (
            <TabLink
              key={t.id}
              href={viewHref({ vault: t.id, range, stock: null })}
              active={t.id === tab.id}
            >
              {t.label}
            </TabLink>
          ))}
        </nav>
        <nav aria-label="Chart range" className="inline-flex rounded-md border border-gray-200 p-0.5">
          {VAULT_RANGES.map((r) => (
            <Link
              key={r.id}
              href={viewHref({ ...state, range: r.id })}
              aria-current={r.id === range ? "true" : undefined}
              className={cn(
                "rounded px-2.5 py-1 text-xs font-medium transition-colors",
                r.id === range ? "bg-indigo-50 text-indigo-700" : "text-gray-600 hover:bg-gray-50"
              )}
            >
              {r.label}
            </Link>
          ))}
        </nav>
      </div>

      {isStocks && stocks.length > 0 ? (
        <nav aria-label="Stock vaults" className="flex flex-wrap gap-1">
          <TabLink href={viewHref({ ...state, stock: null })} active={stock === null} small>
            All stocks
          </TabLink>
          {stocks.map((s) => (
            <TabLink key={s} href={viewHref({ ...state, stock: s })} active={stock === s} small>
              {s}
            </TabLink>
          ))}
        </nav>
      ) : null}

      {isStocks && stock === null ? (
        <StocksOverview
          stocks={stocks}
          positions={positions}
          history={history}
          fees={fees}
          rangeStart={rangeStartDay(range)}
          stockHref={(s) => viewHref({ ...state, stock: s })}
        />
      ) : (
        <VaultView
          series={isStocks ? (stock as string) : SHARE_SYMBOL[tab.id as keyof typeof SHARE_SYMBOL]}
          positions={positions}
          history={history}
          fees={fees}
          rangeStart={rangeStartDay(range)}
          rangeLabel={rangeMeta.label}
        />
      )}
    </div>
  );
}

function TabLink({
  href,
  active,
  small = false,
  children,
}: {
  href: string;
  active: boolean;
  small?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "rounded-md font-medium transition-colors",
        small ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm",
        active ? "bg-indigo-50 text-indigo-700" : "text-gray-600 hover:bg-gray-100"
      )}
    >
      {children}
    </Link>
  );
}

function VaultsSkeleton() {
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="h-10 w-48 animate-pulse rounded bg-gray-100" />
      <div className="h-9 w-full animate-pulse rounded bg-gray-100" />
      <div className="h-48 w-full animate-pulse rounded-lg bg-gray-100" />
    </div>
  );
}
