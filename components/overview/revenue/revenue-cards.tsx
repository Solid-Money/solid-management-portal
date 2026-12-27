"use client";

import { sharePercent } from "@/lib/incentives";
import { formatCount } from "@/lib/overview-format";
import { checkRows, exactUsd, notCountedRows, rangeSpan, sourcesNote } from "@/lib/revenue-tab";
import type { RevenueTabResponse } from "@/types/overview";
import { Chip, OverviewCard, SectionHeader } from "@/components/overview/overview-ui";
import { REVENUE_COLORS } from "@/components/overview/revenue/revenue-ui";

/** "Where it came from": one row per source, to the cent, adding up to the total. */
export function SourcesCard({ data }: { data: RevenueTabResponse }) {
  const head = "py-1.5 text-[10.5px] font-semibold tracking-[0.4px] text-gray-400 uppercase";
  const total = data.totals.revenue.current;

  return (
    <OverviewCard className="flex h-full flex-col p-5">
      <SectionHeader title="Where it came from" subtitle={`${rangeSpan(data)}, by source`} />
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[460px] text-[12.5px]">
          <thead>
            <tr className="border-b border-[#eef0f3] text-left">
              <th className={`pr-3 ${head}`}>Source</th>
              <th className={`pr-3 text-right ${head}`}>Revenue</th>
              <th className={`pr-3 text-right ${head}`}>Payments</th>
              <th className={`pr-3 text-right ${head}`}>Payers</th>
              <th className={`pl-1 ${head}`}>Share</th>
            </tr>
          </thead>
          <tbody>
            {data.sources.map((source) => {
              const empty = source.usd === 0;
              const loss = source.usd < 0;
              const barColor =
                source.group === "memberships"
                  ? REVENUE_COLORS.memberships
                  : source.group === "cardFx"
                    ? REVENUE_COLORS.cardFx
                    : REVENUE_COLORS.everyday;
              return (
                <tr key={source.key} className="h-[30px] border-b border-[#eef0f3]">
                  <td className="py-1.5 pr-3 font-medium whitespace-nowrap text-gray-900">{source.label}</td>
                  <td
                    className={`py-1.5 pr-3 text-right whitespace-nowrap ${
                      empty ? "text-gray-400" : loss ? "text-red-600" : "text-gray-700"
                    }`}
                  >
                    {exactUsd(source.usd)}
                  </td>
                  <td className="py-1.5 pr-3 text-right text-gray-700">
                    {source.payments === null ? <Dash /> : formatCount(source.payments)}
                  </td>
                  <td className="py-1.5 pr-3 text-right text-gray-700">
                    {source.payers === null ? <Dash /> : formatCount(source.payers)}
                  </td>
                  <td className="py-1.5 pl-1">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-full min-w-12 overflow-hidden rounded-full bg-[#f1f2f6]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(Math.max(source.share * 100, 0), 100)}%`,
                            minWidth: source.usd > 0 ? 1 : 0,
                            background: barColor,
                          }}
                        />
                      </div>
                      <span
                        className={`w-11 shrink-0 text-right ${empty || loss ? "text-gray-400" : "text-gray-700"}`}
                      >
                        {/* A line that lost money has no share of the total. */}
                        {loss ? "—" : sharePercent(source.share)}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="h-[30px] font-semibold text-gray-900">
              <td className="py-1.5 pr-3">Total</td>
              <td className={`py-1.5 pr-3 text-right whitespace-nowrap ${total < 0 ? "text-red-600" : ""}`}>
                {exactUsd(total)}
              </td>
              <td className="py-1.5 pr-3 text-right">{formatCount(data.payments)}</td>
              <td className="py-1.5 pr-3" />
              <td className="py-1.5 pl-1" />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-auto pt-3 text-[11.5px] leading-[15.5px] text-gray-500">{sourcesNote(data)}</p>
    </OverviewCard>
  );
}

function Dash() {
  return <span className="text-gray-300">—</span>;
}

/** Money that looks like revenue but stays out of the totals, so nobody adds it by hand. */
export function RevenueNotCountedCard({ data }: { data: RevenueTabResponse }) {
  return (
    <OverviewCard className="flex h-full flex-col p-5">
      <SectionHeader title="Not counted here" subtitle="Money that looks like revenue but isn't in the totals" />
      <ul className="mt-3 flex flex-col">
        {notCountedRows(data).map((row) => (
          <li key={row.key} className="flex items-center gap-4 border-b border-[#eef0f3] py-2 last:border-b-0">
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] leading-4 font-medium text-gray-900">{row.label}</p>
              <p className="mt-0.5 text-[11.5px] leading-[15.5px] text-gray-500">{row.why}</p>
            </div>
            <span
              className={
                row.strong
                  ? "text-[15px] font-semibold whitespace-nowrap text-gray-900"
                  : "text-xs font-medium whitespace-nowrap text-gray-500"
              }
            >
              {row.size}
            </span>
          </li>
        ))}
      </ul>
    </OverviewCard>
  );
}

/** Whether the number can be trusted, one row per check. */
export function RevenueChecksCard({ data }: { data: RevenueTabResponse }) {
  return (
    <OverviewCard className="flex h-full flex-col p-5">
      <SectionHeader title="Checks" subtitle="Can we trust the number?" />
      <div className="mt-3 flex flex-col">
        {checkRows(data).map((check) => (
          <div key={check.key} className="flex items-center gap-3 border-b border-[#eef0f3] py-2 last:border-b-0">
            <div className="min-w-0 flex-1">
              <p className="text-[12.5px] leading-4 font-medium text-gray-900">{check.label}</p>
              <p className="mt-0.5 text-[11.5px] leading-[15.5px] text-gray-500">{check.detail}</p>
            </div>
            <span className="text-[15px] font-semibold whitespace-nowrap text-gray-900">{check.value}</span>
            <Chip tone={check.status === "ok" ? "good" : "warn"}>{check.status === "ok" ? "OK" : "Watch"}</Chip>
          </div>
        ))}
      </div>
    </OverviewCard>
  );
}
