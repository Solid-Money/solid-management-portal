"use client";

import { wholeUsd } from "@/lib/incentives";
import {
  EVERYDAY_CAPTION,
  cardFxCaption,
  everydaySplit,
  membershipsCaption,
  membershipsSplit,
  revenueCaption,
  revenueChange,
  revenueSplit,
  type SplitPart,
} from "@/lib/revenue-tab";
import type { Compared, RevenueTabResponse } from "@/types/overview";
import { Chip, SplitBar } from "@/components/overview/overview-ui";
import { Tile } from "@/components/overview/kpi-tiles";
import { EVERYDAY_SHADES, MEMBERSHIP_SHADES, REVENUE_COLORS } from "@/components/overview/revenue/revenue-ui";

/** Revenue = memberships + everyday fees + card FX margin, for the picked range. */
export function RevenueTiles({ data, compare }: { data: RevenueTabResponse; compare: boolean }) {
  const { totals, range } = data;
  const chip = (value: Compared) => {
    const change = compare ? revenueChange(value.current, value.previous, range.days) : null;
    return change ? <Chip tone={change.tone}>{change.text}</Chip> : null;
  };
  const colored = (parts: SplitPart[], colors: readonly string[]) =>
    parts.map((part, i) => ({ ...part, color: colors[Math.min(i, colors.length - 1)] }));

  return (
    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4">
      <Tile
        title="Revenue"
        value={wholeUsd(totals.revenue.current)}
        chip={chip(totals.revenue)}
        context={revenueCaption(data, compare)}
      >
        <SplitBar
          parts={colored(revenueSplit(data), [
            REVENUE_COLORS.memberships,
            REVENUE_COLORS.everyday,
            totals.cardFx.current < 0 ? REVENUE_COLORS.loss : REVENUE_COLORS.cardFx,
          ])}
        />
      </Tile>

      <Tile
        title="Memberships"
        value={wholeUsd(totals.memberships.current)}
        chip={chip(totals.memberships)}
        context={membershipsCaption(data)}
      >
        <SplitBar parts={colored(membershipsSplit(data), MEMBERSHIP_SHADES)} />
      </Tile>

      <Tile
        title="Everyday fees"
        value={wholeUsd(totals.everyday.current)}
        chip={chip(totals.everyday)}
        context={EVERYDAY_CAPTION}
      >
        <SplitBar parts={colored(everydaySplit(data), EVERYDAY_SHADES)} />
      </Tile>

      <Tile
        title="Card FX margin"
        value={wholeUsd(totals.cardFx.current)}
        chip={chip(totals.cardFx)}
        context={cardFxCaption(data)}
      >
        {null}
      </Tile>
    </div>
  );
}
