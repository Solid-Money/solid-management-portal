"use client";

import { useSearchParams } from "next/navigation";
import { SubTabBar } from "@/components/analytics/analytics-header";
import { PendingSubTab } from "@/components/analytics/panel";
import { CreditBookView } from "@/components/analytics/credit/book-view";
import { CreditSpendingView } from "@/components/analytics/credit/spending-view";
import { CreditTokensView } from "@/components/analytics/credit/tokens-view";
import { CreditInterestView } from "@/components/analytics/credit/interest-view";
import { CreditUsersView } from "@/components/analytics/credit/users-view";
import { analyticsTab, resolveSubTab } from "@/lib/analytics-navigation";

const TAB_ID = "credit";

/**
 * Card credit: the book (debt against collateral), credit spend against cash
 * spend, the tokens on each path, interest earned, and users.
 *
 * Every view reads the spend-module cores through the `solid-credit-*`
 * subgraphs, so it counts what was booked on chain on Fuse and Base. Positions
 * (debt, collateral) are as of now; flows follow the header's date range.
 */
export default function CreditAnalyticsPage() {
  const searchParams = useSearchParams();
  const tab = analyticsTab(TAB_ID)!;
  const subTab = resolveSubTab(tab, searchParams.get("tab") ?? undefined);

  return (
    <div className="space-y-6">
      <SubTabBar tabId={TAB_ID} />

      {subTab?.pending ? (
        <PendingSubTab tabLabel={tab.label} subTab={subTab} />
      ) : subTab?.id === "book" ? (
        <CreditBookView />
      ) : subTab?.id === "spending" ? (
        <CreditSpendingView />
      ) : subTab?.id === "tokens" ? (
        <CreditTokensView />
      ) : subTab?.id === "interest" ? (
        <CreditInterestView />
      ) : subTab?.id === "users" ? (
        <CreditUsersView />
      ) : null}
    </div>
  );
}
