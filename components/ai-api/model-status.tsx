"use client";

import { ChevronDown, ChevronRight, Loader2, RefreshCw } from "lucide-react";
import { Fragment, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useAiApiModelStatus } from "@/hooks/use-ai-api";
import {
  MODEL_STATUS_FILTERS,
  matchesStatusFilter,
  type ModelStatusFilter,
  perMillion,
  timeAgo,
  timeUntil,
} from "@/lib/ai-api-routing";
import type {
  AiApiModelStatus,
  AiApiModelStatusReport,
  AiApiSellerProblem,
  AiApiSellerStatus,
} from "@/types/ai-api";

/** Mirrors the accounts service's PROBLEM_LABELS. */
const PROBLEM_LABELS: Record<AiApiSellerProblem, string> = {
  low_reputation: "Reputation under the minimum",
  health_unchecked: "No health check reported",
  health_stale: "Health check too old",
  unhealthy: "Reported unhealthy",
  stakers_only: "Stakers only",
  low_success_rate: "Success rate under the minimum",
  invalid_listing: "Listing can’t be pinned or billed",
};

const SELLER_STATUS: Record<
  AiApiSellerStatus["status"],
  {
    label: string;
    variant: "success" | "info" | "muted" | "warning" | "danger";
  }
> = {
  selected: { label: "Serving", variant: "success" },
  fallback: { label: "Fallback", variant: "info" },
  eligible: { label: "Eligible", variant: "muted" },
  cooldown: { label: "Cooling down", variant: "warning" },
  over_price_cap: { label: "Over price cap", variant: "muted" },
  rejected: { label: "Fails checks", variant: "danger" },
};

const CATALOG_LABEL = {
  ok: { label: "read", variant: "success" },
  unavailable: { label: "unreadable", variant: "danger" },
  no_key: { label: "no key set", variant: "muted" },
} as const;

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** The current time, ticking every few seconds, for the "ago" labels. */
function useNow(everyMs = 5_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

/**
 * Every model live: served or hidden, by which seller and at what price, and
 * if hidden, why. Read from the accounts service's last seller lists and
 * refreshed every 30 seconds while the page is open.
 */
export default function AiApiModelStatusPanel() {
  const { data, isPending, isFetching, isError, refetch, dataUpdatedAt } =
    useAiApiModelStatus();
  const now = useNow();

  if (isPending) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
      </div>
    );
  }
  if (!data) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
      >
        <span>Model status could not be loaded.</span>
        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-2 rounded-md border border-red-300 bg-white px-3 py-1 text-sm font-medium text-red-800 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
        >
          {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Retry
        </button>
      </div>
    );
  }

  return (
    <StatusReport
      report={data.data}
      now={now}
      stale={isError}
      refreshedAt={dataUpdatedAt}
      refreshing={isFetching}
      onRefresh={() => void refetch()}
    />
  );
}

function StatusReport({
  report,
  now,
  stale,
  refreshedAt,
  refreshing,
  onRefresh,
}: {
  report: AiApiModelStatusReport;
  now: number;
  stale: boolean;
  refreshedAt: number;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const [filter, setFilter] = useState<ModelStatusFilter>("all");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const sellers = report.mode === "sellers";
  const { sellerCounts } = report;

  const counts = useMemo(() => {
    const out = {} as Record<ModelStatusFilter, number>;
    for (const { value } of MODEL_STATUS_FILTERS) {
      out[value] = report.models.filter((m) => matchesStatusFilter(m, value)).length;
    }
    return out;
  }, [report.models]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return report.models.filter(
      (m) =>
        matchesStatusFilter(m, filter) &&
        (!q ||
          m.id.toLowerCase().includes(q) ||
          m.name.toLowerCase().includes(q) ||
          (m.seller ?? "").toLowerCase().includes(q)),
    );
  }, [report.models, filter, search]);

  const toggle = (id: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-gray-600">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>
            Updated {timeAgo(new Date(refreshedAt).toISOString(), now)}
            {report.catalogReadAt
              ? ` · seller lists read ${timeAgo(report.catalogReadAt, now)}`
              : ""}
          </span>
          {report.catalog ? (
            <span className="flex items-center gap-2">
              Paid list
              <Badge variant={CATALOG_LABEL[report.catalog.paid].variant}>
                {CATALOG_LABEL[report.catalog.paid].label}
              </Badge>
              Free list
              <Badge variant={CATALOG_LABEL[report.catalog.free].variant}>
                {CATALOG_LABEL[report.catalog.free].label}
              </Badge>
            </span>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
          />
          Refresh
        </button>
      </div>

      {stale ? (
        <div
          role="status"
          className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800"
        >
          The last refresh failed: this is what was read{" "}
          {timeAgo(new Date(refreshedAt).toISOString(), now)}.
        </div>
      ) : null}

      {!sellers ? (
        <div className="rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          Models are on the table&apos;s fixed prices, not routed to AntSeed
          sellers, so there are no sellers to show.
        </div>
      ) : null}

      {sellerCounts ? (
        <div className="grid gap-2 sm:grid-cols-2 text-sm">
          {(["free", "paid"] as const).map((route) => {
            const c = sellerCounts[route];
            return (
              <div
                key={route}
                className="rounded-md border border-gray-200 px-3 py-2"
              >
                <span className="font-medium text-gray-800">
                  {route === "free" ? "Free" : "Paid"} sellers:
                </span>{" "}
                <span className="text-gray-700">
                  {c.eligible} pass the checks
                  {c.grace ? `, ${c.grace} kept in grace` : ""}, {c.rejected}{" "}
                  fail
                </span>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Show">
          {MODEL_STATUS_FILTERS.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              aria-pressed={filter === value}
              className={`rounded-full border px-3 py-1 text-xs font-medium cursor-pointer ${
                filter === value
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
              }`}
            >
              {label} ({counts[value]})
            </button>
          ))}
        </div>
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search model or seller"
          aria-label="Search models"
          className="w-60"
        />
      </div>

      <div className="overflow-x-auto rounded-md border border-gray-200">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr>
              <th className="w-8 px-2 py-2" />
              <th className="px-3 py-2 font-medium">Model</th>
              <th className="px-3 py-2 font-medium">State</th>
              <th className="px-3 py-2 font-medium">Route</th>
              <th className="px-3 py-2 font-medium">Seller</th>
              <th className="px-3 py-2 font-medium">In / out per 1M</th>
              {sellers ? (
                <th className="px-3 py-2 font-medium">Sellers</th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td
                  colSpan={sellers ? 7 : 6}
                  className="px-3 py-6 text-center text-gray-500"
                >
                  No models match.
                </td>
              </tr>
            ) : null}
            {rows.map((model) => {
              const expanded = open.has(model.id);
              const canExpand = model.sellers.length > 0;
              return (
                <Fragment key={model.id}>
                  <tr className="border-t border-gray-100 align-top">
                    <td className="px-2 py-2">
                      {canExpand ? (
                        <button
                          type="button"
                          onClick={() => toggle(model.id)}
                          aria-expanded={expanded}
                          aria-label={`${expanded ? "Hide" : "Show"} sellers for ${model.id}`}
                          className="rounded p-0.5 text-gray-500 hover:bg-gray-100 cursor-pointer"
                        >
                          {expanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </button>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-mono text-xs text-gray-900">
                        {model.id}
                      </div>
                      <div className="text-xs text-gray-500">
                        {model.name}
                        {model.source === "discovered" ? (
                          <Badge variant="info" className="ml-2">
                            Discovered
                          </Badge>
                        ) : null}
                      </div>
                      {model.reason ? (
                        <div className="mt-1 max-w-md text-xs text-red-700">
                          {model.reason}
                        </div>
                      ) : null}
                      {model.routeSince && model.previousRoute ? (
                        <div className="mt-1 text-xs text-gray-400">
                          Was {model.previousRoute}, changed{" "}
                          {timeAgo(model.routeSince, now)}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-col items-start gap-1">
                        <Badge
                          variant={
                            model.state === "served"
                              ? "success"
                              : model.state === "hidden"
                                ? "danger"
                                : "muted"
                          }
                        >
                          {model.state === "served"
                            ? "Served"
                            : model.state === "hidden"
                              ? "Hidden"
                              : "Off"}
                        </Badge>
                        {model.inGrace && model.graceEndsAt ? (
                          <Badge
                            variant="warning"
                            title="Its seller's health check is late; it is kept until this time unless a request to it fails."
                          >
                            In grace until {clock(model.graceEndsAt)}
                          </Badge>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-gray-700">
                      {model.route === "free"
                        ? "Free"
                        : model.route === "paid"
                          ? "Paid"
                          : "—"}
                    </td>
                    <td className="px-3 py-2">
                      {model.seller || model.pin ? (
                        <span
                          className="block max-w-[14rem] truncate text-gray-700"
                          title={model.pin ?? undefined}
                        >
                          {model.seller ?? model.pin}
                        </span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                      {model.fallbacks > 0 ? (
                        <span className="text-xs text-gray-500">
                          +{model.fallbacks} fallback
                          {model.fallbacks === 1 ? "" : "s"}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-gray-700">
                      {perMillion(model.inputUsdPerMTok)} /{" "}
                      {perMillion(model.outputUsdPerMTok)}
                    </td>
                    {sellers ? (
                      <td className="px-3 py-2 text-xs text-gray-600">
                        <OfferSummary offers={model.offers} />
                      </td>
                    ) : null}
                  </tr>
                  {expanded ? (
                    <tr className="bg-gray-50/60">
                      <td />
                      <td colSpan={sellers ? 6 : 5} className="px-3 py-2">
                        <SellerTable sellers={model.sellers} now={now} />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function OfferSummary({ offers }: { offers: AiApiModelStatus["offers"] }) {
  if (offers.listed === 0) return <span>None listed</span>;
  const usable = offers.eligible + offers.grace;
  const extra = [
    offers.grace ? `${offers.grace} in grace` : null,
    offers.rejected ? `${offers.rejected} fail checks` : null,
    offers.cooldown ? `${offers.cooldown} cooling down` : null,
    offers.overPriceCap ? `${offers.overPriceCap} over price cap` : null,
  ].filter(Boolean);
  return (
    <span>
      {usable} of {offers.listed} usable
      {extra.length > 0 ? (
        <span className="block text-gray-500">{extra.join(", ")}</span>
      ) : null}
    </span>
  );
}

function SellerTable({
  sellers,
  now,
}: {
  sellers: AiApiSellerStatus[];
  now: number;
}) {
  return (
    <table className="min-w-full text-xs">
      <thead className="text-left text-gray-500">
        <tr>
          <th className="py-1 pr-3 font-medium">Seller</th>
          <th className="py-1 pr-3 font-medium">Route</th>
          <th className="py-1 pr-3 font-medium">In / out per 1M</th>
          <th className="py-1 pr-3 font-medium">Status</th>
          <th className="py-1 pr-3 font-medium">Problems</th>
          <th className="py-1 font-medium">Last passed</th>
        </tr>
      </thead>
      <tbody>
        {sellers.map((s) => {
          const status = SELLER_STATUS[s.status];
          return (
            <tr key={`${s.route}|${s.pin}`} className="border-t border-gray-100">
              <td className="py-1 pr-3">
                <span
                  className="block max-w-[14rem] truncate text-gray-800"
                  title={s.pin}
                >
                  {s.seller ?? s.pin}
                </span>
              </td>
              <td className="py-1 pr-3 text-gray-600">
                {s.route === "free" ? "Free" : "Paid"}
              </td>
              <td className="py-1 pr-3 whitespace-nowrap text-gray-600">
                {perMillion(s.inputUsdPerMTok)} /{" "}
                {perMillion(s.outputUsdPerMTok)}
              </td>
              <td className="py-1 pr-3">
                <div className="flex flex-wrap gap-1">
                  <Badge variant={status.variant}>{status.label}</Badge>
                  {s.inGrace ? (
                    <Badge variant="warning">
                      Grace ends {s.graceEndsAt ? timeUntil(s.graceEndsAt, now) : ""}
                    </Badge>
                  ) : null}
                  {s.status === "cooldown" && s.cooldownEndsAt ? (
                    <span className="text-gray-500">
                      back {timeUntil(s.cooldownEndsAt, now)}
                    </span>
                  ) : null}
                </div>
              </td>
              <td className="py-1 pr-3 text-gray-600">
                {s.problems.length > 0
                  ? s.problems.map((p) => PROBLEM_LABELS[p]).join(", ")
                  : "—"}
              </td>
              <td className="py-1 text-gray-600">
                {/* Seen by this server since it started (kept 24 hours). */}
                {s.lastPassedAt ? timeAgo(s.lastPassedAt, now) : "—"}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
