"use client";

import { Suspense, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import BankDepositsTab from "@/components/stuck-transfers/bank-deposits-tab";
import PayoutDialog from "@/components/stuck-transfers/payout-dialog";
import PayoutHistory from "@/components/stuck-transfers/payout-history";
import SettingsPanel from "@/components/stuck-transfers/settings-panel";
import StrandedTokensTab from "@/components/stuck-transfers/stranded-tokens-tab";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUrlTab } from "@/hooks/use-url-tab";
import { getStuckTransfersAccess } from "@/lib/stuck-transfers";
import type { PayoutView } from "@/types/stuck-transfers";

const TAB_VALUES = ["bank-deposits", "deposit-addresses", "history", "settings"] as const;
type Tab = (typeof TAB_VALUES)[number];

export default function StuckTransfersPage() {
  return (
    <Suspense fallback={null}>
      <StuckTransfersScreen />
    </Suspense>
  );
}

/**
 * Customer money our wallets hold that never reached the customer, and the
 * buttons to send it on — so anyone on the team can fix a stuck transfer
 * without an engineer or a script. Every movement is a preview read from the
 * chain, then a confirm by the same admin, recorded against their account.
 */
function StuckTransfersScreen() {
  const [tab, setTab] = useUrlTab<Tab>(TAB_VALUES, "bank-deposits");
  const [payout, setPayout] = useState<PayoutView | null>(null);
  const { data: access } = useQuery({
    queryKey: ["stuck-transfers", "access"],
    queryFn: getStuckTransfersAccess,
    staleTime: 5 * 60_000,
  });
  const canOperate = access?.canOperate === true;

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold text-gray-900">Stuck transfers</h1>
        {access && !canOperate && (
          <Badge variant="muted">View only — not in STUCK_TRANSFERS_ADMIN_EMAILS</Badge>
        )}
      </div>
      <p className="mb-4 max-w-3xl text-sm text-gray-600">
        Money that reached one of our wallets but not the customer. Preview
        shows exactly what would be sent, from where, to which address, and
        anything that stops it; Confirm sends it. Payouts always go to the Safe
        on the user&apos;s account, never to an address typed here.
      </p>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="bank-deposits">Bank deposits</TabsTrigger>
          <TabsTrigger value="deposit-addresses">Deposit addresses</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>
        <TabsContent value="bank-deposits" className="mt-4">
          <BankDepositsTab canOperate={canOperate} onPreview={setPayout} />
        </TabsContent>
        <TabsContent value="deposit-addresses" className="mt-4">
          <StrandedTokensTab canOperate={canOperate} onPreview={setPayout} />
        </TabsContent>
        <TabsContent value="history" className="mt-4">
          <PayoutHistory onOpen={setPayout} />
        </TabsContent>
        <TabsContent value="settings" className="mt-4">
          <SettingsPanel canOperate={canOperate} />
        </TabsContent>
      </Tabs>

      {payout && (
        <PayoutDialog
          key={payout.id}
          payout={payout}
          canOperate={canOperate}
          onClose={() => setPayout(null)}
        />
      )}
    </div>
  );
}
