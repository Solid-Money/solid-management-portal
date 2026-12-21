"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from "recharts";

import {
  formatBucket,
  formatRate,
  SWAP_OUTCOME_COLORS,
  SWAP_OUTCOME_LABELS,
  type SwapStatsBucket,
  type SwapStatsPoint,
} from "@/lib/swaps";
import { formatNumber } from "@/lib/utils";

const OUTCOMES = ["success", "failed", "pending"] as const;

function SwapsTooltip({
  active,
  payload,
  bucket,
}: TooltipProps<number, string> & { bucket: SwapStatsBucket }) {
  const point = payload?.[0]?.payload as SwapStatsPoint | undefined;
  if (!active || !point) return null;
  const finished = point.success + point.failed;
  return (
    <div className="rounded-md border border-gray-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium text-gray-900">
        {formatBucket(point.start, bucket, { long: true })}
      </p>
      {OUTCOMES.map((outcome) => (
        <p key={outcome} className="flex items-center justify-between gap-6">
          <span className="flex items-center gap-1.5 text-gray-600">
            <span
              className="inline-block h-2 w-2 rounded-sm"
              style={{ background: SWAP_OUTCOME_COLORS[outcome] }}
            />
            {SWAP_OUTCOME_LABELS[outcome]}
          </span>
          <span className="tabular-nums text-gray-900">
            {formatNumber(point[outcome], 0, 0)}
          </span>
        </p>
      ))}
      <p className="mt-1 flex justify-between gap-6 border-t border-gray-100 pt-1 text-gray-600">
        <span>Success rate</span>
        <span className="tabular-nums text-gray-900">
          {formatRate(finished ? point.success / finished : null)}
        </span>
      </p>
    </div>
  );
}

/** Swaps per bucket, stacked by outcome, so a red band stands out at a glance. */
export function SwapsChart({
  series,
  bucket,
  height = 280,
}: {
  series: SwapStatsPoint[];
  bucket: SwapStatsBucket;
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={series} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
        <XAxis
          dataKey="start"
          tickFormatter={(start: string) => formatBucket(start, bucket)}
          tick={{ fontSize: 11, fill: "#6b7280" }}
          tickLine={false}
          axisLine={false}
          minTickGap={24}
        />
        <YAxis
          allowDecimals={false}
          tick={{ fontSize: 11, fill: "#6b7280" }}
          tickLine={false}
          axisLine={false}
        />
        <Tooltip
          cursor={{ fill: "rgba(99, 102, 241, 0.06)" }}
          content={<SwapsTooltip bucket={bucket} />}
        />
        <Legend
          iconType="square"
          iconSize={8}
          wrapperStyle={{ fontSize: 12 }}
          formatter={(value: string) =>
            SWAP_OUTCOME_LABELS[value as (typeof OUTCOMES)[number]] ?? value
          }
        />
        {OUTCOMES.map((outcome, index) => (
          <Bar
            key={outcome}
            dataKey={outcome}
            stackId="swaps"
            fill={SWAP_OUTCOME_COLORS[outcome]}
            radius={index === OUTCOMES.length - 1 ? [2, 2, 0, 0] : undefined}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
