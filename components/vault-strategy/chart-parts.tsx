"use client";

import type { ReactNode } from "react";
import { formatDateTime } from "@/lib/utils";

/** Recessive chrome, shared by every chart on the page. */
export const AXIS_TICK = { fontSize: 11, fill: "#6b7280" } as const;
export const AXIS_LINE = { stroke: "#d1d5db" } as const;
export const GRID_STROKE = "#eef0f3";

/** A `YYYY-MM-DD` day as an axis tick, read in UTC as it was bucketed. */
export function formatDayTick(day: string, withYear = false): string {
  return formatDateTime(`${day.slice(0, 10)}T00:00:00Z`, {
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "2-digit" } : {}),
    timeZone: "UTC",
  });
}

export function formatDayLong(day: string): string {
  return formatDateTime(`${day.slice(0, 10)}T00:00:00Z`, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * What a chart's custom tooltip reads from recharts: whether it is shown and
 * the hovered row. Narrower than recharts' own props, which it is spread from.
 */
export interface HoverProps {
  active?: boolean;
  payload?: ReadonlyArray<{ payload?: unknown }>;
}

export interface TooltipLine {
  label: string;
  value: string;
  color?: string;
}

/**
 * The hover card every chart uses: the day on top, then one row per series,
 * swatch beside a text-coloured value (identity is never colour alone).
 */
export function ChartTooltipCard({
  title,
  lines,
  footer,
}: {
  title: string;
  lines: TooltipLine[];
  footer?: ReactNode;
}) {
  return (
    <div className="min-w-44 rounded-md border border-gray-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium text-gray-900">{title}</p>
      <ul className="space-y-0.5">
        {lines.map((line) => (
          <li key={line.label} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-gray-600">
              {line.color ? (
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: line.color }}
                  aria-hidden
                />
              ) : null}
              {line.label}
            </span>
            <span className="font-medium tabular-nums text-gray-900">{line.value}</span>
          </li>
        ))}
      </ul>
      {footer ? <div className="mt-1.5 border-t border-gray-100 pt-1.5">{footer}</div> : null}
    </div>
  );
}

/** A legend row above a chart with two or more series. */
export function ChartLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600">
      {items.map((item) => (
        <li key={item.label} className="inline-flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-sm"
            style={{ backgroundColor: item.color }}
            aria-hidden
          />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

/** The empty state inside a panel whose window has nothing in it. */
export function EmptyChart({ children, height = 240 }: { children: ReactNode; height?: number }) {
  return (
    <div
      className="flex items-center justify-center rounded-md border border-dashed border-gray-200 px-6 text-center text-sm text-gray-500"
      style={{ height }}
    >
      {children}
    </div>
  );
}

/**
 * A direct label at the end of a line: the series name and its last value, in
 * text ink. Recharts calls this for every point; only the last draws.
 */
export function endLabel(
  lastIndex: number,
  text: (value: number) => string,
  /** Vertical nudge, so two lines ending close together keep apart. */
  dy = 4
) {
  function EndLabel(props: { x?: number; y?: number; index?: number; value?: number }) {
    const { x, y, index, value } = props;
    if (index !== lastIndex || x === undefined || y === undefined || value === undefined) {
      return <g />;
    }
    return (
      <text x={x + 6} y={y} dy={dy} fontSize={11} fill="#374151">
        {text(value)}
      </text>
    );
  }
  return EndLabel;
}
