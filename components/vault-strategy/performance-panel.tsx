"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Panel } from "@/components/analytics/panel";
import {
  AXIS_LINE,
  AXIS_TICK,
  ChartTooltipCard,
  EmptyChart,
  GRID_STROKE,
  type HoverProps,
  formatDayLong,
  formatDayTick,
} from "@/components/vault-strategy/chart-parts";
import { cn } from "@/lib/utils";
import {
  buildPerformanceChart,
  formatAmount,
  formatCompact,
  formatSignedAmount,
  formatSignedPct,
  type PerformanceSeries,
} from "@/lib/vault-strategy";
import type { VaultStrategyPerformancePoint } from "@/types/vault-strategy";

type Measure = "gain" | "pct";

interface PerformancePanelProps {
  points: VaultStrategyPerformancePoint[];
  days: number;
  unit: string;
  isLoading: boolean;
  error: unknown;
  updatedAt?: string;
}

/**
 * Each position's unrealised gain (value less what was deposited) at the end
 * of each day. A rebalance resets a line, since it changes what was deposited.
 */
export function PerformancePanel({
  points,
  days,
  unit,
  isLoading,
  error,
  updatedAt,
}: PerformancePanelProps) {
  const [measure, setMeasure] = useState<Measure>("gain");
  const chart = useMemo(() => buildPerformanceChart(points), [points]);
  const withYear =
    chart.rows.length > 0 &&
    String(chart.rows[0].date).slice(0, 4) !==
      String(chart.rows[chart.rows.length - 1].date).slice(0, 4);

  const toggle = (
    <div className="inline-flex rounded-md border border-gray-200 p-0.5 text-xs" role="group">
      {(
        [
          ["gain", `Gain (${unit})`],
          ["pct", "Gain %"],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          onClick={() => setMeasure(id)}
          aria-pressed={measure === id}
          className={cn(
            "rounded px-2 py-1 font-medium transition-colors",
            measure === id ? "bg-indigo-50 text-indigo-700" : "text-gray-600 hover:bg-gray-50"
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <Panel
      title={`Strategy performance (${days} days)`}
      question="How much is each position up on what was deposited into it, day by day?"
      source="database"
      updatedAt={updatedAt}
      isLoading={isLoading}
      error={error}
      actions={chart.series.length > 0 ? toggle : null}
    >
      {chart.series.length === 0 ? (
        <EmptyChart>No position snapshots in the last {days} days.</EmptyChart>
      ) : (
        <div className="space-y-4">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart.rows} margin={{ top: 8, right: 16, bottom: 0, left: 8 }}>
                <CartesianGrid stroke={GRID_STROKE} vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={AXIS_TICK}
                  axisLine={AXIS_LINE}
                  tickLine={false}
                  minTickGap={24}
                  tickFormatter={(day: string) => formatDayTick(day, withYear)}
                />
                <YAxis
                  tick={AXIS_TICK}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                  tickFormatter={(value: number) =>
                    measure === "pct" ? `${value.toFixed(1)}%` : formatCompact(value)
                  }
                />
                <ReferenceLine y={0} stroke="#d1d5db" />
                <Tooltip
                  cursor={{ stroke: "#9ca3af", strokeDasharray: "3 3" }}
                  content={(props) => (
                    <PerformanceTooltip
                      {...props}
                      series={chart.series}
                      measure={measure}
                      unit={unit}
                    />
                  )}
                />
                {chart.series.map((series) => (
                  <Line
                    key={series.key}
                    type="monotone"
                    dataKey={`${measure}:${series.key}`}
                    name={series.label}
                    stroke={series.color}
                    strokeWidth={2}
                    dot={false}
                    connectNulls
                    activeDot={{ r: 4, strokeWidth: 2, stroke: "#ffffff" }}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* The legend, with each line's latest figures: identity and values
              in text, which several of the line colours need on white. */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-500">
                  <th className="py-1.5 pr-3 font-medium">Position</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Deposited</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Value</th>
                  <th className="py-1.5 pr-3 text-right font-medium">Gain</th>
                  <th className="py-1.5 text-right font-medium">Gain %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {chart.series.map((series) => (
                  <tr key={series.key}>
                    <td className="py-1.5 pr-3">
                      <span className="inline-flex items-center gap-2 text-gray-900">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: series.color }}
                          aria-hidden
                        />
                        {series.label}
                      </span>
                    </td>
                    <td className="py-1.5 pr-3 text-right tabular-nums text-gray-600">
                      {formatAmount(series.latest.amount, unit)}
                    </td>
                    <td className="py-1.5 pr-3 text-right tabular-nums text-gray-600">
                      {formatAmount(series.latest.value, unit)}
                    </td>
                    <td className="py-1.5 pr-3 text-right tabular-nums text-gray-900">
                      {formatSignedAmount(series.latest.gain, unit)}
                    </td>
                    <td className="py-1.5 text-right tabular-nums text-gray-900">
                      {formatSignedPct(series.latest.gainPct, 3)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Panel>
  );
}

function PerformanceTooltip({
  active,
  payload,
  series,
  measure,
  unit,
}: HoverProps & {
  series: PerformanceSeries[];
  measure: Measure;
  unit: string;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload as Record<string, number | string | null>;
  return (
    <ChartTooltipCard
      title={formatDayLong(String(row.date))}
      lines={series
        .filter((s) => row[`${measure}:${s.key}`] !== undefined)
        .map((s) => {
          const value = row[`${measure}:${s.key}`] as number | null;
          return {
            label: s.label,
            color: s.color,
            value:
              measure === "pct" ? formatSignedPct(value, 3) : formatSignedAmount(value, unit),
          };
        })}
    />
  );
}
