"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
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
  ChartLegend,
  ChartTooltipCard,
  EmptyChart,
  GRID_STROKE,
  type HoverProps,
  formatDayLong,
  formatDayTick,
} from "@/components/vault-strategy/chart-parts";
import {
  FLOW_COLORS,
  formatAmount,
  formatCompact,
  formatSignedAmount,
} from "@/lib/vault-strategy";
import type { DayFlow } from "@/components/vault-strategy/vault-data";

const TVL_COLOR = "#257de0";

interface TvlFlowsPanelProps {
  flows: DayFlow[];
  unit: string;
  /** What the series covers, e.g. "soUSD" or "all stock vaults". */
  subject: string;
  isLoading: boolean;
  error: unknown;
  updatedAt?: string;
}

/**
 * TVL on top, the daily flows that moved it underneath, on one time axis.
 * Two charts rather than Metabase's combo: TVL in the hundreds of thousands
 * and a day's flows in the hundreds do not share a y-scale honestly.
 */
export function TvlFlowsPanel({
  flows,
  unit,
  subject,
  isLoading,
  error,
  updatedAt,
}: TvlFlowsPanelProps) {
  const withYear =
    flows.length > 0 && flows[0].date.slice(0, 4) !== flows[flows.length - 1].date.slice(0, 4);
  const totals = flows.reduce(
    (acc, day) => ({
      deposits: acc.deposits + day.deposits,
      withdrawals: acc.withdrawals + day.withdrawals,
    }),
    { deposits: 0, withdrawals: 0 }
  );

  return (
    <Panel
      title="TVL & daily flows"
      question={`Is ${subject} growing, and is it deposits or withdrawals moving it? TVL is net deposits, in ${unit}.`}
      source="on-chain"
      updatedAt={updatedAt}
      isLoading={isLoading}
      error={error}
    >
      {flows.length === 0 ? (
        <EmptyChart>No deposits or withdrawals in this range.</EmptyChart>
      ) : (
        <div className="space-y-4">
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={flows} margin={{ top: 8, right: 16, bottom: 0, left: 8 }}>
                <defs>
                  <linearGradient id="tvl-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={TVL_COLOR} stopOpacity={0.18} />
                    <stop offset="100%" stopColor={TVL_COLOR} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={GRID_STROKE} vertical={false} />
                {/* Band scale, as the flows chart below has: each day sits at
                    the centre of its band, over its bar. */}
                <XAxis
                  dataKey="date"
                  scale="band"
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
                  width={56}
                  tickFormatter={formatCompact}
                  domain={["auto", "auto"]}
                />
                <Tooltip
                  cursor={{ stroke: "#9ca3af", strokeDasharray: "3 3" }}
                  content={(props) => <FlowTooltip {...props} unit={unit} />}
                />
                <Area
                  type="monotone"
                  dataKey="tvl"
                  name="TVL"
                  stroke={TVL_COLOR}
                  strokeWidth={2}
                  fill="url(#tvl-fill)"
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: "#ffffff" }}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <ChartLegend
              items={[
                { label: `Deposits ${formatAmount(totals.deposits, unit)}`, color: FLOW_COLORS.deposits },
                {
                  label: `Withdrawals ${formatAmount(Math.abs(totals.withdrawals), unit)}`,
                  color: FLOW_COLORS.withdrawals,
                },
              ]}
            />
            <span className="text-xs text-gray-500">
              Net {formatSignedAmount(totals.deposits + totals.withdrawals, unit)} over the range
            </span>
          </div>
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={flows}
                stackOffset="sign"
                barCategoryGap={2}
                margin={{ top: 4, right: 16, bottom: 0, left: 8 }}
              >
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
                  width={56}
                  tickFormatter={formatCompact}
                />
                <ReferenceLine y={0} stroke="#d1d5db" />
                <Tooltip
                  cursor={{ fill: "rgba(17, 24, 39, 0.04)" }}
                  content={(props) => <FlowTooltip {...props} unit={unit} />}
                />
                <Bar
                  dataKey="deposits"
                  name="Deposits"
                  stackId="flow"
                  fill={FLOW_COLORS.deposits}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={18}
                  isAnimationActive={false}
                />
                {/* Negative bars draw from their data end, so the same radius
                    rounds the bottom of a withdrawal. */}
                <Bar
                  dataKey="withdrawals"
                  name="Withdrawals"
                  stackId="flow"
                  fill={FLOW_COLORS.withdrawals}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={18}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </Panel>
  );
}

function FlowTooltip({
  active,
  payload,
  unit,
}: HoverProps & { unit: string }) {
  if (!active || !payload?.length) return null;
  const day = payload[0].payload as DayFlow;
  return (
    <ChartTooltipCard
      title={formatDayLong(day.date)}
      lines={[
        { label: "TVL", value: formatAmount(day.tvl, unit), color: TVL_COLOR },
        { label: "Deposits", value: formatAmount(day.deposits, unit), color: FLOW_COLORS.deposits },
        {
          label: "Withdrawals",
          value: formatAmount(Math.abs(day.withdrawals), unit),
          color: FLOW_COLORS.withdrawals,
        },
        { label: "Net", value: formatSignedAmount(day.netFlow, unit) },
      ]}
    />
  );
}
