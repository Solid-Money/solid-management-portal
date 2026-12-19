"use client";

import { dayLabel } from "@/lib/overview-range";
import { keepTogether, shortSpan } from "@/lib/incentives";
import {
  axisRange,
  barUsd,
  chartSubtitle,
  chartTitle,
  exactUsd,
  seriesNote,
  tickUsd,
  type RevenueSeries,
} from "@/lib/revenue-tab";
import type { RevenueTabPeriod, RevenueTabResponse } from "@/types/overview";
import { OverviewCard, SectionHeader } from "@/components/overview/overview-ui";
import { REVENUE_COLORS } from "@/components/overview/revenue/revenue-ui";

/** Room beyond the tallest (and the deepest) bar for its value label. */
const LABEL_PX = 16;
const PANEL_PX = 104;

/**
 * Revenue per period, as three small charts with a scale each: memberships are
 * rare and large, everyday fees small and steady, and the card FX margin can
 * be a loss. One shared scale would flatten the fees to a line. The last bar
 * is the picked range.
 */
export function RevenueChart({ data }: { data: RevenueTabResponse }) {
  const year = data.range.today.slice(0, 4);
  return (
    <OverviewCard className="flex h-full flex-col p-5">
      <SectionHeader title={chartTitle(data.range.days)} subtitle={chartSubtitle(data)} />
      {/* Thirteen labelled bars need room: a narrow screen scrolls the chart sideways. */}
      <div className="mt-4 overflow-x-auto">
        <div className="flex min-w-[620px] flex-col gap-5">
          <Panel
            title="Memberships"
            series="membershipsUsd"
            color={REVENUE_COLORS.memberships}
            data={data}
            year={year}
          />
          <Panel
            title="Everyday fees"
            series="everydayUsd"
            color={REVENUE_COLORS.everyday}
            data={data}
            year={year}
          />
          <Panel
            title="Card FX margin"
            series="cardFxUsd"
            color={REVENUE_COLORS.cardFx}
            lossColor={REVENUE_COLORS.loss}
            data={data}
            year={year}
            axis
          />
        </div>
      </div>
      <p className="mt-auto pt-4 text-[11.5px] leading-[15.5px] text-gray-500">
        Memberships are yearly, so each one comes up for renewal a year after it was paid. The card FX margin
        is counted from Oct 9, 2026, when Wirex card payments began to be recorded one by one.
      </p>
    </OverviewCard>
  );
}

function Panel({
  title,
  series,
  color,
  lossColor,
  data,
  year,
  axis = false,
}: {
  title: string;
  series: RevenueSeries;
  color: string;
  /** The colour of a bar below zero, where the series can lose money. */
  lossColor?: string;
  data: RevenueTabResponse;
  year: string;
  /** Whether this panel carries the dates under its bars. */
  axis?: boolean;
}) {
  const periods = data.periods;
  const { min, max } = axisRange(periods.map((p) => p[series]));
  const span = max - min || 1;
  const padBottom = min < 0 ? LABEL_PX : 0;
  // A value's distance from the top of the panel, as a CSS length.
  const top = (value: number) =>
    `calc(${LABEL_PX}px + (100% - ${LABEL_PX + padBottom}px) * ${(max - value) / span})`;
  const ticks = min < 0 ? (max > 0 ? [max, 0, min] : [0, min / 2, min]) : [max, max / 2, 0];
  const lastIndex = periods.length - 1;
  const columns = { gridTemplateColumns: `repeat(${periods.length}, minmax(0, 1fr))` };

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="text-xs font-semibold text-gray-900">{title}</p>
        <p className="text-[11px] text-gray-500">{seriesNote(data, series)}</p>
      </div>
      <div className="mt-1 flex">
        <div className="relative w-10 shrink-0" style={{ height: PANEL_PX }} aria-hidden>
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute left-0 -translate-y-1/2 text-[10.5px] whitespace-nowrap text-gray-400"
              style={{ top: top(tick) }}
            >
              {tickUsd(tick)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1" style={{ height: PANEL_PX }}>
          {ticks.map((tick) => (
            <span
              key={tick}
              aria-hidden
              className="absolute inset-x-0 h-px"
              style={{ top: top(tick), background: tick === 0 ? "#e5e7eb" : "#f1f2f6" }}
            />
          ))}
          <div className="relative grid h-full" style={columns} role="list">
            {periods.map((period, i) => (
              <Bar
                key={period.from}
                period={period}
                value={period[series]}
                top={top}
                span={span}
                padPx={LABEL_PX + padBottom}
                color={period[series] < 0 && lossColor ? lossColor : color}
                current={i === lastIndex}
                year={year}
                title={title}
              />
            ))}
          </div>
        </div>
      </div>
      {axis ? (
        <div className="mt-1.5 flex">
          <div className="w-10 shrink-0" />
          <div className="grid min-w-0 flex-1" style={columns} aria-hidden>
            {periods.map((period, i) => (
              <span
                key={period.from}
                className={`truncate text-center text-[10.5px] ${
                  i === lastIndex ? "font-medium text-gray-900" : "text-gray-400"
                }`}
              >
                {dayLabel(period.from)}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Bar({
  period,
  value,
  top,
  span,
  padPx,
  color,
  current,
  year,
  title,
}: {
  period: RevenueTabPeriod;
  value: number;
  top: (value: number) => string;
  span: number;
  /** The panel's label room, top and bottom together, which bars do not use. */
  padPx: number;
  color: string;
  current: boolean;
  year: string;
  title: string;
}) {
  const text = `${title}, ${keepTogether(shortSpan(period.from, period.to, year))}: ${exactUsd(value)}`;
  const height = `max(1px, calc((100% - ${padPx}px) * ${Math.abs(value) / span}))`;
  const labelClass = `absolute left-1/2 -translate-x-1/2 text-[10.5px] leading-4 whitespace-nowrap ${
    current ? "font-semibold text-gray-900" : "text-gray-500"
  }`;
  return (
    <div role="listitem" className="relative h-full min-w-0" title={text} aria-label={text}>
      {value !== 0 ? (
        <span
          className={`absolute left-1/2 w-[52%] max-w-[30px] min-w-[6px] -translate-x-1/2 ${
            value > 0 ? "rounded-t-[2px]" : "rounded-b-[2px]"
          }`}
          style={{
            // A gain rises from zero to its value; a loss hangs from zero.
            top: top(Math.max(value, 0)),
            height,
            background: color,
            opacity: current ? 1 : 0.45,
          }}
        />
      ) : null}
      {value < 0 ? (
        <span className={labelClass} style={{ top: `calc(${top(0)} + ${height})` }}>
          {barUsd(value)}
        </span>
      ) : (
        <span className={labelClass} style={{ top: `calc(${top(value)} - ${LABEL_PX}px)` }}>
          {barUsd(value)}
        </span>
      )}
    </div>
  );
}
