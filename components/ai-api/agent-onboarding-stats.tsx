"use client";

import { ChevronDown, Loader2 } from "lucide-react";
import { useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAgentOnboardingStats } from "@/hooks/use-ai-api";
import { formatDay } from "@/lib/ai-api";
import {
  AGENT_STATS_COLUMNS,
  AGENT_STATS_DAYS,
  formatAgentStat,
  shareOf,
  type AgentStatsDays,
} from "@/lib/ai-api-agent-onboarding";
import { cn, formatNumber } from "@/lib/utils";
import type {
  AiApiAgentOnboardingDay,
  AiApiAgentOnboardingStats,
} from "@/types/ai-api";

/** A day key or timestamp as `Oct 14`, by its UTC date. */
const dayOf = (value: string) => formatDay(value.slice(0, 10));

/**
 * The daily lines, in the theme's chart colours (globals.css --chart-1..4).
 * The legend and the table name every line in text, so none relies on its
 * colour.
 */
const DAILY_SERIES: {
  key: Exclude<keyof AiApiAgentOnboardingDay, "date">;
  label: string;
  color: string;
}[] = [
  { key: "setupFileReads", label: "Setup file reads", color: "var(--chart-1)" },
  { key: "signInsStarted", label: "Sign-ins started", color: "var(--chart-2)" },
  { key: "keysClaimed", label: "Keys claimed", color: "var(--chart-3)" },
  {
    key: "connectorsConnected",
    label: "Connectors connected",
    color: "var(--chart-4)",
  },
];

const count = (value: number) => formatNumber(value, 0, 0);

/**
 * How onboarding through an agent is doing over the last 7, 30 or 90 days:
 * setup file reads, sign-ins, keys and connections, and what those accounts
 * did after.
 */
export default function AiApiAgentOnboardingStats() {
  const [days, setDays] = useState<AgentStatsDays>(30);
  const { data, isPending, isFetching, isError, refetch } =
    useAgentOnboardingStats(days);
  const stats = data?.data;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">Results</h3>
          <p className="text-xs text-gray-500">
            {stats
              ? `${dayOf(stats.from)} to ${dayOf(stats.to)}. Days are UTC.`
              : "Days are UTC."}
          </p>
        </div>
        <div
          role="group"
          aria-label="Range"
          className="flex gap-1 rounded-md border border-gray-200 bg-white p-1"
        >
          {AGENT_STATS_DAYS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setDays(option)}
              aria-pressed={days === option}
              className={cn(
                "cursor-pointer rounded px-3 py-1 text-sm font-medium",
                days === option
                  ? "bg-indigo-600 text-white"
                  : "text-gray-600 hover:bg-gray-100",
              )}
            >
              {option} days
            </button>
          ))}
        </div>
      </div>

      {isPending ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        </div>
      ) : (
        <div className="space-y-4">
          {isError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              <span>
                {stats
                  ? "Agent onboarding results could not be refreshed. The results below may be out of date."
                  : "Agent onboarding results could not be loaded."}
              </span>
              <button
                type="button"
                onClick={() => void refetch()}
                disabled={isFetching}
                className="inline-flex items-center gap-2 rounded-md border border-red-300 bg-white px-3 py-1 text-sm font-medium text-red-800 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
              >
                {isFetching ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : null}
                Retry
              </button>
            </div>
          ) : null}
          {stats ? (
            <div className={cn("space-y-5", isFetching && "opacity-60")}>
              <Totals stats={stats} />
              <ByAgent stats={stats} />
              <Daily daily={stats.daily} />
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}

function Totals({ stats }: { stats: AiApiAgentOnboardingStats }) {
  const { totals } = stats;
  const hints: Partial<Record<keyof typeof totals, string | null>> = {
    signInsApproved: withShare(
      shareOf(totals.signInsApproved, totals.signInsStarted),
      "of started",
    ),
    keysClaimed: withShare(
      shareOf(totals.keysClaimed, totals.signInsApproved),
      "of approved",
    ),
    paidUsd: "Credits bought after connecting",
  };
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {AGENT_STATS_COLUMNS.map(({ key, label }) => (
        <div
          key={key}
          className="rounded-lg border border-gray-200 bg-white p-3"
        >
          <div className="text-xs text-gray-500">{label}</div>
          <div className="mt-1 text-xl font-semibold text-gray-900">
            {formatAgentStat(key, totals[key])}
          </div>
          {hints[key] ? (
            <div className="mt-0.5 text-xs text-gray-500">{hints[key]}</div>
          ) : null}
        </div>
      ))}
    </div>
  );
}

function withShare(share: string | null, of: string): string | null {
  return share ? `${share} ${of}` : null;
}

function ByAgent({ stats }: { stats: AiApiAgentOnboardingStats }) {
  return (
    <div>
      <h4 className="text-sm font-medium text-gray-800">By agent</h4>
      <div className="mt-2 rounded-md border border-gray-200">
        <Table>
          <TableHeader className="bg-gray-50">
            <TableRow>
              <TableHead className="text-xs uppercase text-gray-500">
                Agent
              </TableHead>
              {AGENT_STATS_COLUMNS.map(({ key, column }) => (
                <TableHead
                  key={key}
                  className="text-right text-xs uppercase text-gray-500"
                >
                  {column}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {stats.byAgent.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={AGENT_STATS_COLUMNS.length + 1}
                  className="py-6 text-center text-gray-500"
                >
                  No activity in this range.
                </TableCell>
              </TableRow>
            ) : (
              stats.byAgent.map((row) => (
                <TableRow key={row.agent}>
                  <TableCell className="font-medium text-gray-900">
                    {row.label}
                  </TableCell>
                  {AGENT_STATS_COLUMNS.map(({ key }) => (
                    <TableCell key={key} className="text-right tabular-nums">
                      {formatAgentStat(key, row[key])}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

function Daily({ daily }: { daily: AiApiAgentOnboardingDay[] }) {
  const [tableOpen, setTableOpen] = useState(false);
  const empty = daily.every((day) =>
    DAILY_SERIES.every((series) => day[series.key] === 0),
  );
  return (
    <div>
      <h4 className="text-sm font-medium text-gray-800">Per day</h4>
      {empty ? (
        <p className="mt-2 py-6 text-center text-sm text-gray-500">
          No activity in this range.
        </p>
      ) : (
        <>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-700">
            {DAILY_SERIES.map((series) => (
              <li key={series.key} className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="inline-block h-0.5 w-4 rounded-full"
                  style={{ backgroundColor: series.color }}
                />
                {series.label}
              </li>
            ))}
          </ul>
          <div className="mt-2 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={daily}
                margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#E5E7EB"
                />
                <XAxis
                  dataKey="date"
                  tickFormatter={dayOf}
                  tick={{ fontSize: 12, fill: "#6B7280" }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  allowDecimals={false}
                  tickFormatter={count}
                  tick={{ fontSize: 12, fill: "#6B7280" }}
                  axisLine={false}
                  tickLine={false}
                  width={40}
                />
                <Tooltip
                  cursor={{ stroke: "#9CA3AF", strokeDasharray: "3 3" }}
                  content={({ active, payload }) => {
                    const day = active
                      ? (payload?.[0]?.payload as
                          | AiApiAgentOnboardingDay
                          | undefined)
                      : undefined;
                    if (!day) return null;
                    return (
                      <div className="rounded-md border border-gray-200 bg-white px-3 py-2 text-xs shadow-sm">
                        <div className="font-medium text-gray-900">
                          {dayOf(day.date)}
                        </div>
                        {DAILY_SERIES.map((series) => (
                          <div
                            key={series.key}
                            className="flex items-center gap-1.5 text-gray-700"
                          >
                            <span
                              aria-hidden
                              className="inline-block h-0.5 w-3 rounded-full"
                              style={{ backgroundColor: series.color }}
                            />
                            {series.label}: {count(day[series.key])}
                          </div>
                        ))}
                      </div>
                    );
                  }}
                />
                {DAILY_SERIES.map((series) => (
                  <Line
                    key={series.key}
                    type="monotone"
                    dataKey={series.key}
                    name={series.label}
                    stroke={series.color}
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4, strokeWidth: 2, stroke: "#ffffff" }}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </>
      )}

      {daily.length > 0 ? (
        <Collapsible open={tableOpen} onOpenChange={setTableOpen}>
          <CollapsibleTrigger className="mt-2 inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-indigo-600 hover:underline">
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 transition-transform",
                tableOpen && "rotate-180",
              )}
            />
            {tableOpen ? "Hide the table" : "Show as a table"}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="mt-2 max-h-72 overflow-y-auto rounded-md border border-gray-200">
              <Table>
                <TableHeader className="sticky top-0 bg-gray-50">
                  <TableRow>
                    <TableHead className="text-xs uppercase text-gray-500">
                      Day
                    </TableHead>
                    {DAILY_SERIES.map((series) => (
                      <TableHead
                        key={series.key}
                        className="text-right text-xs uppercase text-gray-500"
                      >
                        {series.label}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...daily].reverse().map((day) => (
                    <TableRow key={day.date}>
                      <TableCell>{dayOf(day.date)}</TableCell>
                      {DAILY_SERIES.map((series) => (
                        <TableCell
                          key={series.key}
                          className="text-right tabular-nums"
                        >
                          {count(day[series.key])}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </div>
  );
}
