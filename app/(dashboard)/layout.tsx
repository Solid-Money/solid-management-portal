"use client";

import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import DashboardNav from "@/components/dashboard-nav";
import SectionScroller from "@/components/section-scroller";
import { SettingsReviewProvider } from "@/components/settings-review/settings-review-provider";
import { CommandPaletteProvider } from "@/components/command-palette/command-palette-provider";
import { useLiveCardTransactions } from "@/hooks/use-live-card-transactions";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (!user) {
    return null; // Will be redirected by AuthProvider
  }

  // Keyed by the admin: signing in over an open session swaps the account with
  // no signed-out moment, and AuthProvider emptying the query cache doesn't
  // reach the queries already on screen. Mounting everything again does, and
  // it takes the last admin's drafts, open dialogs and live connection with it.
  return <SignedInPortal key={user.uid}>{children}</SignedInPortal>;
}

function SignedInPortal({ children }: { children: React.ReactNode }) {
  // Card transaction views update as Rain and Wirex report changes.
  useLiveCardTransactions(true);

  return (
    <CommandPaletteProvider>
      <div className="min-h-screen bg-gray-100">
        <DashboardNav />
        <main className="mx-auto py-6 px-4 sm:px-6 lg:px-8">
          <SettingsReviewProvider>{children}</SettingsReviewProvider>
        </main>
      </div>
      {/* Lands on the section a search result or a pasted link names. */}
      <Suspense fallback={null}>
        <SectionScroller />
      </Suspense>
    </CommandPaletteProvider>
  );
}
