"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Panel } from "@/components/analytics/panel";
import {
  AXIS_LINE,
  AXIS_TICK,
  ChartLegend,
  ChartTooltipCard,
  EmptyChart,
  GRID_STROKE,
  type HoverProps,
  endLabel,
  formatDayLong,
  formatDayTick,
} from "@/components/vault-strategy/chart-parts";
import { SERIES_COLORS, formatPct } from "@/lib/vault-strategy";
import type { VaultStrategyDailyApyPoint } from "@/types/vault-strategy";

const APY_30D_COLOR = SERIES_COLORS[0];
const APY_15D_COLOR = SERIES_COLORS[1];

interface DailyApyPanelProps {
  points: VaultStrategyDailyApyPoint[];
  share: string;
  isLoading: boolean;
  error: unknown;
  updatedAt?: string;
}

/**
 * The trailing 15- and 30-day APY each day: one chart, one unit (%), so the
 * two windows can be read against each other. The 15-day reacts first when
 * the strategy's yield moves; the 30-day is the figure the app leads with.
 */
export function DailyApyPanel({ points, share, isLoading, error, updatedAt }: DailyApyPanelProps) {
  const lastIndex = points.length - 1;
  // The higher line's label sits above its end, the lower one's below.
  const last = points[lastIndex];
  const thirtyOnTop = (last?.apy30d ?? 0) >= (last?.apy15d ?? 0);
  const withYear =
    points.length > 0 && points[0].date.slice(0, 4) !== points[lastIndex].date.slice(0, 4);

  return (
    <Panel
      title="APY — daily 15-day and 30-day"
      question={`What has ${share} paid over the trailing 15 and 30 days, day by day? Each window is exactly that many calendar days.`}
      source="on-chain"
      updatedAt={updatedAt}
      isLoading={isLoading}
      error={error}
    >
      {points.length === 0 ? (
        <EmptyChart>
          Nothing to chart yet: the 15-day APY needs 15 days of rate updates.
        </EmptyChart>
      ) : (
        <div className="space-y-3">
          <ChartLegend
            items={[
              { label: "30-day APY", color: APY_30D_COLOR },
              { label: "15-day APY", color: APY_15D_COLOR },
            ]}
          />
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={points} margin={{ top: 8, right: 64, bottom: 0, left: 8 }}>
                <CartesianGrid stroke={GRID_STROKE} vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={AXIS_TICK}
                  axisLine={AXIS_LINE}
                  tickLine={false}
                  minTickGap={32}
                  tickFormatter={(day: string) => formatDayTick(day, withYear)}
                />
                <YAxis
                  tick={AXIS_TICK}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                  domain={["auto", "auto"]}
                  tickFormatter={(value: number) => `${value.toFixed(1)}%`}
                />
                <Tooltip
                  cursor={{ stroke: "#9ca3af", strokeDasharray: "3 3" }}
                  content={(props) => <ApyTooltip {...props} />}
                />
                <Line
                  type="monotone"
                  dataKey="apy30d"
                  name="30-day"
                  stroke={APY_30D_COLOR}
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                  activeDot={{ r: 4, strokeWidth: 2, stroke: "#ffffff" }}
                  label={endLabel(lastIndex, (value) => `30d ${formatPct(value)}`, thirtyOnTop ? -4 : 12)}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="apy15d"
                  name="15-day"
                  stroke={APY_15D_COLOR}
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                  activeDot={{ r: 4, strokeWidth: 2, stroke: "#ffffff" }}
                  label={endLabel(lastIndex, (value) => `15d ${formatPct(value)}`, thirtyOnTop ? 12 : -4)}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </Panel>
  );
}

function ApyTooltip({ active, payload }: HoverProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload as VaultStrategyDailyApyPoint;
  return (
    <ChartTooltipCard
      title={formatDayLong(point.date)}
      lines={[
        { label: "30-day APY", value: formatPct(point.apy30d), color: APY_30D_COLOR },
        { label: "15-day APY", value: formatPct(point.apy15d), color: APY_15D_COLOR },
      ]}
    />
  );
}
