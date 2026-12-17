"use client";

import { Loader2 } from "lucide-react";
import { useRevenueTab } from "@/hooks/use-revenue-tab";
import { describeApiError } from "@/lib/api";
import { keepTogether, shortSpan } from "@/lib/incentives";
import { dayLabel } from "@/lib/overview-range";
import { RevenueResponseError } from "@/lib/revenue-tab";
import type { RevenueTabResponse } from "@/types/overview";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RevenueTiles } from "@/components/overview/revenue/revenue-tiles";
import { RevenueChart } from "@/components/overview/revenue/revenue-chart";
import {
  RevenueChecksCard,
  RevenueNotCountedCard,
  SourcesCard,
} from "@/components/overview/revenue/revenue-cards";

/**
 * The Overview's Revenue tab: what Solid earned from customers in the range
 * (memberships, fees, the savings fee and the margin on Wirex card payments),
 * where it came from, what is left out, and the checks that say the number
 * can be trusted.
 */
export function RevenueTab({ from, to, compare }: { from: string; to: string; compare: boolean }) {
  const { data, error, isLoading, isPlaceholderData, isRefetchError, refetch } = useRevenueTab(from, to, true);

  if (error && !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
        Revenue could not load: {revenueErrorText(error)}{" "}
        <button type="button" onClick={() => void refetch()} className="font-medium underline">
          Try again
        </button>
      </div>
    );
  }
  if (isLoading || !data) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="size-6 animate-spin text-gray-400" />
      </div>
    );
  }

  // While a new range loads, the previous one stays on screen, dimmed and
  // marked, so its numbers are never read as the new range's.
  if (isPlaceholderData) {
    return (
      <div aria-busy="true" className="relative">
        <p className="mb-3 inline-flex items-center gap-2 text-[12.5px] text-gray-500">
          <Loader2 className="size-3.5 animate-spin" />
          Updating to {shortSpan(from, to)}…
        </p>
        <div className="pointer-events-none opacity-50">
          <RevenueView data={data} compare={compare} />
        </div>
      </div>
    );
  }
  // A refresh that failed keeps the last numbers on screen, and says so: they
  // are older than "Live" suggests until a retry goes through.
  if (isRefetchError && error) {
    return (
      <div className="flex flex-col gap-3">
        <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-3 text-[13px] text-amber-800">
          These numbers could not be refreshed: {revenueErrorText(error)} Showing the last ones that loaded.{" "}
          <button type="button" onClick={() => void refetch()} className="font-medium underline">
            Try again
          </button>
        </div>
        <RevenueView data={data} compare={compare} />
      </div>
    );
  }
  return <RevenueView data={data} compare={compare} />;
}

/**
 * Why a read failed, as a full sentence. A response that arrived incomplete
 * says so; `describeApiError` would call it a connection problem.
 */
function revenueErrorText(error: unknown): string {
  if (error instanceof RevenueResponseError) return `${error.message}.`;
  const text = describeApiError(error);
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

/** The tab's content for one response; no fetching. */
export function RevenueView({ data, compare }: { data: RevenueTabResponse; compare: boolean }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <p className="min-w-0 flex-1 text-[12.5px] text-gray-500">
          Money Solid earns from customers: memberships, fees, the savings fee and the margin on Wirex card
          payments, which can be a loss. Counted on the day it is collected. Our own treasury interest is not
          included.
        </p>
        <Definitions />
      </div>
      <RevenueTiles data={data} compare={compare} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <RevenueChart data={data} />
        </div>
        <div className="lg:col-span-2">
          <SourcesCard data={data} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <RevenueNotCountedCard data={data} />
        <RevenueChecksCard data={data} />
      </div>
      <Footer data={data} />
    </div>
  );
}

const DEFINITIONS: Array<[string, string]> = [
  [
    "Revenue",
    "Memberships plus everyday fees plus the card FX margin. The same total as the Revenue tile on the Summary tab.",
  ],
  [
    "Memberships",
    "Prime and Ultra payments that succeeded, on the day they were charged. A refunded payment is counted net of its refund.",
  ],
  [
    "Everyday fees",
    "Fees customers pay as they use the app (bank deposits, swaps, bridges and the rest), the savings fee (10% of the yield customers earn) and card FX payouts from card partners, on the day each is collected.",
  ],
  [
    "Card FX margin",
    "On every Wirex card payment: what the customer was charged, less what Wirex took from Solid. Positive where our FX fee is more than Wirex's charge, negative where Solid pays the difference. Refunds net out. Card credit that paid part of a payment counts as paid, because it is a reward and is counted with rewards. Counted from Oct 9, 2026.",
  ],
  ["Payers", "Different customers who paid in the range."],
  [
    "Left out",
    "Treasury interest, cashback kept back to buy FUSE, AI API charges (their cost is not on record), voided fees, a swap or stock fee larger than the amount it was taken from, and any single row of $1,000 or more.",
  ],
];

/** "How it's counted →" opens each number's definition in plain words. */
function Definitions() {
  return (
    <Popover>
      <PopoverTrigger className="text-[13px] font-medium whitespace-nowrap text-[#3b3bd6] hover:underline">
        How it&apos;s counted →
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[400px] max-w-[calc(100vw-2rem)] bg-white p-4 text-gray-900">
        <p className="text-[13px] font-semibold">How the Revenue numbers are counted</p>
        <dl className="mt-2 flex flex-col gap-2 text-[12px] leading-4">
          {DEFINITIONS.map(([term, text]) => (
            <div key={term}>
              <dt className="font-medium text-gray-900">{term}</dt>
              <dd className="text-gray-500">{text}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-[11px] text-gray-400">Definition v2. Days are UTC.</p>
      </PopoverContent>
    </Popover>
  );
}

function Footer({ data }: { data: RevenueTabResponse }) {
  const at = data.generatedAt;
  const asOf = keepTogether(`${dayLabel(at.slice(0, 10))} ${at.slice(0, 4)}, ${at.slice(11, 16)} UTC`);
  return (
    <p className="text-[11px] leading-[15px] text-gray-400">
      Definition v2, data as of {asOf}. Revenue = membership payments that succeeded + fees, the savings fee
      and partner card FX payouts in the revenue records + the margin on Wirex card payments (what customers
      were charged less what Wirex took), by the day collected (UTC). Left out: treasury interest, cashback
      kept back to buy FUSE, AI API charges and any single row of $1,000 or more; the amounts are under
      &ldquo;Not counted here&rdquo;. It is the same total as the Revenue tile on the Summary tab.
    </p>
  );
}
