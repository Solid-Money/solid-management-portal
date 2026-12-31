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
  ChartTooltipCard,
  EmptyChart,
  GRID_STROKE,
  type HoverProps,
  formatDayTick,
} from "@/components/vault-strategy/chart-parts";
import { formatDateTime } from "@/lib/utils";
import { formatPrice, formatSignedPct } from "@/lib/vault-strategy";
import type { VaultStrategyPricePoint } from "@/types/vault-strategy";

const PRICE_COLOR = "#257de0";

interface SharePricePanelProps {
  points: VaultStrategyPricePoint[];
  share: string;
  /** What the price is quoted in, e.g. USDC or AAPLc. */
  quote: string;
  isLoading: boolean;
  error: unknown;
  updatedAt?: string;
}

/**
 * What one share is worth in the base asset, at every rate update. It should
 * only climb; a step down is a loss the strategy booked.
 */
export function SharePricePanel({
  points,
  share,
  quote,
  isLoading,
  error,
  updatedAt,
}: SharePricePanelProps) {
  const first = points[0];
  const last = points[points.length - 1];
  const change = first && last && first.price > 0 ? (last.price / first.price - 1) * 100 : null;
  const drops = points.filter((p, i) => i > 0 && p.price < points[i - 1].price).length;
  const withYear =
    points.length > 0 && points[0].at.slice(0, 4) !== points[points.length - 1].at.slice(0, 4);

  return (
    <Panel
      title={`${share} vs ${quote}`}
      question={`What is one ${share} worth in ${quote}, at every rate update? It should only go up.`}
      source="on-chain"
      updatedAt={updatedAt}
      isLoading={isLoading}
      error={error}
    >
      {points.length === 0 ? (
        <EmptyChart>No rate updates in this range.</EmptyChart>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-gray-600">
            <span className="font-medium tabular-nums text-gray-900">{formatPrice(last.price)}</span>{" "}
            {quote} per share now · {formatSignedPct(change, 3)} over the range ·{" "}
            {drops === 0 ? (
              "no drops"
            ) : (
              <span className="font-medium text-red-700">
                {drops} drop{drops === 1 ? "" : "s"}
              </span>
            )}
          </p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={points} margin={{ top: 8, right: 16, bottom: 0, left: 8 }}>
                <CartesianGrid stroke={GRID_STROKE} vertical={false} />
                <XAxis
                  dataKey="at"
                  tick={AXIS_TICK}
                  axisLine={AXIS_LINE}
                  tickLine={false}
                  minTickGap={32}
                  tickFormatter={(at: string) => formatDayTick(at, withYear)}
                />
                <YAxis
                  tick={AXIS_TICK}
                  axisLine={false}
                  tickLine={false}
                  width={64}
                  domain={["auto", "auto"]}
                  tickFormatter={(value: number) => value.toFixed(4)}
                />
                <Tooltip
                  cursor={{ stroke: "#9ca3af", strokeDasharray: "3 3" }}
                  content={(props) => <PriceTooltip {...props} quote={quote} />}
                />
                <Line
                  type="stepAfter"
                  dataKey="price"
                  stroke={PRICE_COLOR}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: "#ffffff" }}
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

function PriceTooltip({ active, payload, quote }: HoverProps & { quote: string }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload as VaultStrategyPricePoint;
  return (
    <ChartTooltipCard
      title={`${formatDateTime(point.at, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "UTC",
      })} UTC`}
      lines={[{ label: `${quote} per share`, value: formatPrice(point.price), color: PRICE_COLOR }]}
    />
  );
}
