"use client";

import { Suspense, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Zap } from "lucide-react";

import AutoRefillDialog from "@/components/wallets/auto-refill-dialog";
import AutoRefillHistory from "@/components/wallets/auto-refill-history";
import PayoutQueue, { usePayoutQueue } from "@/components/wallets/payout-queue";
import RefillModal from "@/components/wallets/refill-modal";
import TreasuryAudit from "@/components/wallets/treasury-audit";
import TreasurySettings from "@/components/wallets/treasury-settings";
import WalletsBoard from "@/components/wallets/wallets-board";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";
import api from "@/lib/api";
import { formatDateTime, redTokens, RefillItem } from "@/lib/wallets";
import { WALLET_FILTERS, WalletFilter, WalletStatusResponse } from "@/types";

const TAB_VALUES = ["wallets", "queue", "auto-refill", "history"] as const;
type Tab = (typeof TAB_VALUES)[number];

export default function WalletsPage() {
  return (
    <Suspense fallback={null}>
      <WalletsScreen />
    </Suspense>
  );
}

function WalletsScreen() {
  const [filter, setFilter] = useState<WalletFilter>("active");
  // In the URL so search and pasted links land on the right tab.
  const [tab, setTab] = useUrlTab<Tab>(TAB_VALUES, "wallets");
  // The manual queue as it stood when Refill was clicked: a balance poll
  // while the dialog is open must not move the operator onto another token.
  // The fallback flags are kept with it: its amounts were worked out under
  // them, even if a later poll clears them.
  const [refillQueue, setRefillQueue] = useState<{
    items: RefillItem[];
    overridesUnavailable: boolean;
    settingsUnavailable: boolean;
  } | null>(null);
  const [autoRefilling, setAutoRefilling] = useState(false);

  const { data, isLoading, error } = useQuery<WalletStatusResponse>({
    queryKey: ["wallets"],
    queryFn: async () =>
      (await api.get<WalletStatusResponse>("/admin/v1/wallets/status")).data,
    refetchInterval: 60_000,
  });

  // The manual queue is every red token, emptiest first: the same tokens the
  // board colours red and Slack alerts on.
  const red = useMemo(() => redTokens(data?.wallets ?? []), [data]);
  // Users waiting on a top-up, for the Queue tab's count.
  const { data: payoutQueue } = usePayoutQueue();
  const waitingUsers = payoutQueue?.summary.users ?? 0;

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="mr-1 text-2xl font-semibold text-gray-900">
            Treasury
          </h1>
          <span
            title={
              red.length === 0
                ? "No token is red"
                : `${red.length} red token${red.length === 1 ? "" : "s"} to refill by hand`
            }
          >
            <Button
              id="refill-wallets"
              data-search-open
              variant="destructive"
              size="sm"
              disabled={red.length === 0}
              onClick={() =>
                setRefillQueue({
                  items: red,
                  overridesUnavailable: Boolean(data?.overridesUnavailable),
                  settingsUnavailable: Boolean(data?.settingsUnavailable),
                })
              }
            >
              Refill{red.length > 0 && ` (${red.length})`}
            </Button>
          </span>
          <Button
            id="auto-refill"
            data-search-open
            size="sm"
            onClick={() => setAutoRefilling(true)}
          >
            <Zap />
            Auto-refill
          </Button>
        </div>

        <div className="flex items-center gap-2">
          {tab === "wallets" && (
            <Select
              value={filter}
              onValueChange={(value) => setFilter(value as WalletFilter)}
            >
              <SelectTrigger size="sm" className="w-32" aria-label="Show">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WALLET_FILTERS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <TreasurySettings />
        </div>
      </div>

      {/* Above the tabs: what they say holds for every tab, and for Refill.
          One polite live region that is always there, so a warning a status
          poll brings in is announced (one that appears with its region
          often is not). */}
      <div role="status" aria-live="polite">
        {data?.overridesUnavailable && (
          // Otherwise indistinguishable from defaults nobody changed.
          <p className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            The saved full amounts couldn&apos;t be read, so every full amount,
            colour and Refill amount on this page is from the configured
            defaults. Auto-refill is paused until they can be read. Refresh in a
            minute.
          </p>
        )}
        {data?.settingsUnavailable && (
          <p className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            The Treasury settings couldn&apos;t be read, so the red and yellow
            lines below are the defaults
            {data.bands
              ? ` (${data.bands.redPercent}% and ${data.bands.yellowPercent}%)`
              : ""}
            , not the saved ones.
          </p>
        )}
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="mb-4">
          <TabsTrigger value="wallets">Wallets</TabsTrigger>
          <TabsTrigger value="queue">
            Queue{waitingUsers > 0 && ` (${waitingUsers})`}
          </TabsTrigger>
          <TabsTrigger value="auto-refill">Auto-refill runs</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        <TabsContent value="wallets">
          {isLoading ? (
            <div className="flex h-64 items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
            </div>
          ) : !data ? (
            <p className="rounded-md border border-red-200 bg-red-50 p-4 text-red-800">
              Failed to load wallet balances. Try again.
            </p>
          ) : (
            <>
              {error && (
                // A failed refresh keeps the last read on screen, and says so.
                <p className="mb-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  Couldn&apos;t refresh balances. These are from{" "}
                  {formatDateTime(data.lastUpdated)} and may be out of date.
                </p>
              )}
              <WalletsBoard data={data} filter={filter} />
            </>
          )}
        </TabsContent>
        <TabsContent value="queue">
          <PayoutQueue wallets={data?.wallets} />
        </TabsContent>
        <TabsContent value="auto-refill">
          <AutoRefillHistory />
        </TabsContent>
        <TabsContent value="history">
          <TreasuryAudit />
        </TabsContent>
      </Tabs>

      <RefillModal
        items={refillQueue?.items ?? []}
        open={refillQueue !== null}
        onClose={() => setRefillQueue(null)}
        overridesUnavailable={refillQueue?.overridesUnavailable ?? false}
        settingsUnavailable={refillQueue?.settingsUnavailable ?? false}
      />
      <AutoRefillDialog
        open={autoRefilling}
        onClose={() => setAutoRefilling(false)}
      />
    </div>
  );
}
