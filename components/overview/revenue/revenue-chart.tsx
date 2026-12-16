"use client";

import { axisUsd, compactUsd } from "@/lib/overview-format";
import { dayLabel } from "@/lib/overview-range";
import { keepTogether, shortSpan } from "@/lib/incentives";
import { axisMax, chartSubtitle, chartTitle, exactUsd, seriesNote, type RevenueSeries } from "@/lib/revenue-tab";
import type { RevenueTabPeriod, RevenueTabResponse } from "@/types/overview";
import { OverviewCard, SectionHeader } from "@/components/overview/overview-ui";
import { REVENUE_COLORS } from "@/components/overview/revenue/revenue-ui";

/** Room above the tallest bar for its value label. */
const LABEL_PX = 16;

/**
 * Revenue per period, as two small charts with a scale each: memberships are
 * rare and large, everyday fees small and steady, and one shared scale would
 * flatten the fees to a line. The last bar is the picked range.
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
          axis
        />
        </div>
      </div>
      <p className="mt-auto pt-4 text-[11.5px] leading-[15.5px] text-gray-500">
        Memberships are yearly, so each one comes up for renewal a year after it was paid.
      </p>
    </OverviewCard>
  );
}

function Panel({
  title,
  series,
  color,
  data,
  year,
  axis = false,
}: {
  title: string;
  series: RevenueSeries;
  color: string;
  data: RevenueTabResponse;
  year: string;
  /** Whether this panel carries the dates under its bars. */
  axis?: boolean;
}) {
  const periods = data.periods;
  const max = axisMax(periods.map((p) => p[series]));
  const ticks = [max, max / 2, 0];
  const lastIndex = periods.length - 1;
  const columns = { gridTemplateColumns: `repeat(${periods.length}, minmax(0, 1fr))` };

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="text-xs font-semibold text-gray-900">{title}</p>
        <p className="text-[11px] text-gray-500">{seriesNote(data, series)}</p>
      </div>
      <div className="mt-1 flex">
        <div className="relative w-10 shrink-0" style={{ height: 104 }} aria-hidden>
          {ticks.map((tick, i) => (
            <span
              key={tick}
              className="absolute left-0 -translate-y-1/2 text-[10.5px] text-gray-400"
              style={{ top: `calc(${LABEL_PX}px + (100% - ${LABEL_PX}px) * ${i / 2})` }}
            >
              {axisUsd(tick)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1" style={{ height: 104 }}>
          {ticks.map((tick, i) => (
            <span
              key={tick}
              aria-hidden
              className="absolute inset-x-0 h-px"
              style={{
                top: `calc(${LABEL_PX}px + (100% - ${LABEL_PX}px) * ${i / 2})`,
                background: tick === 0 ? "#e5e7eb" : "#f1f2f6",
              }}
            />
          ))}
          <div className="relative grid h-full items-end" style={columns} role="list">
            {periods.map((period, i) => (
              <Bar
                key={period.from}
                period={period}
                value={period[series]}
                max={max}
                color={color}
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
  max,
  color,
  current,
  year,
  title,
}: {
  period: RevenueTabPeriod;
  value: number;
  max: number;
  color: string;
  current: boolean;
  year: string;
  title: string;
}) {
  const ratio = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0;
  const span = keepTogether(shortSpan(period.from, period.to, year));
  return (
    <div
      role="listitem"
      className="flex h-full min-w-0 flex-col items-center justify-end"
      title={`${title}, ${span}: ${exactUsd(value)}`}
      aria-label={`${title}, ${span}: ${exactUsd(value)}`}
    >
      <span
        className={`text-[10.5px] leading-4 whitespace-nowrap ${
          current ? "font-semibold text-gray-900" : "text-gray-500"
        }`}
      >
        {compactUsd(value)}
      </span>
      <span
        className="w-[52%] max-w-[30px] min-w-[6px] rounded-t-[2px]"
        style={{
          height: value > 0 ? `max(1px, calc((100% - ${LABEL_PX}px) * ${ratio}))` : 0,
          background: color,
          opacity: current ? 1 : 0.45,
        }}
      />
    </div>
  );
}
