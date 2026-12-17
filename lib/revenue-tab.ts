import { compactUsd, formatCount } from "@/lib/overview-format";
import { dayLabel } from "@/lib/overview-range";
import { changeVsText, keepTogether, previousRangeLabel, shortSpan, wholeUsd } from "@/lib/incentives";
import type { RevenueTabCheckStatus, RevenueTabResponse, RevenueTabSource } from "@/types/overview";

/**
 * The Revenue tab's derived numbers and wording, kept free of React so the
 * rules are tested once.
 */

// ---------------------------------------------------------------------------
// Response check
// ---------------------------------------------------------------------------

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isNumberOrNull = (value: unknown): boolean => value === null || isNumber(value);
const isString = (value: unknown): value is string => typeof value === "string";
const hasNumbers = (value: unknown, keys: string[]): boolean =>
  isObject(value) && keys.every((key) => isNumber(value[key]));
const hasStrings = (value: unknown, keys: string[]): boolean =>
  isObject(value) && keys.every((key) => isString(value[key]));
const isListOf = (value: unknown, check: (item: unknown) => boolean): boolean =>
  Array.isArray(value) && value.every(check);

const COMPARED = ["current", "previous"];
const isStatus = (value: unknown): boolean => value === "ok" || value === "watch";

/** Whether a payload has everything the tab reads, checked at runtime. */
export function isRevenueTabResponse(value: unknown): value is RevenueTabResponse {
  if (!isObject(value) || !isString(value.generatedAt)) return false;
  const { range, totals, notCounted, checks } = value;
  const payout = isObject(notCounted) ? notCounted.lastPartnerPayout : undefined;
  return (
    hasStrings(range, ["from", "to", "previousFrom", "previousTo", "today"]) &&
    hasNumbers(range, ["days"]) &&
    isObject(range) &&
    typeof range.includesToday === "boolean" &&
    isObject(totals) &&
    hasNumbers(totals.revenue, COMPARED) &&
    hasNumbers(totals.memberships, COMPARED) &&
    hasNumbers(totals.everyday, COMPARED) &&
    hasNumbers(totals.membershipPayments, COMPARED) &&
    isNumber(value.payments) &&
    isListOf(
      value.sources,
      (s) =>
        hasStrings(s, ["key", "label"]) &&
        hasNumbers(s, ["usd", "share"]) &&
        isObject(s) &&
        (s.group === "memberships" || s.group === "everyday") &&
        isNumberOrNull(s.payments) &&
        isNumberOrNull(s.payers),
    ) &&
    isListOf(value.periods, (p) => hasStrings(p, ["from", "to"]) && hasNumbers(p, ["membershipsUsd", "everydayUsd"])) &&
    Array.isArray(value.periods) &&
    value.periods.length > 0 &&
    isObject(notCounted) &&
    isNumber(notCounted.treasuryInterestUsd) &&
    typeof notCounted.creditInterestRecorded === "boolean" &&
    hasNumbers(notCounted.waived, ["cardFxBaseUsd", "bankDepositBaseUsd", "otherBaseUsd"]) &&
    (payout === null || (hasStrings(payout, ["date", "provider"]) && hasNumbers(payout, ["usd"]))) &&
    hasNumbers(notCounted.wirexFx, [
      "feesUsd",
      "wirexChargedUsd",
      "netUsd",
      "markupEstimateUsd",
      "markupBaseUsd",
      "markupRate",
    ]) &&
    isObject(notCounted.wirexFx) &&
    typeof notCounted.wirexFx.payoutRecorded === "boolean" &&
    isObject(checks) &&
    hasNumbers(checks.feeRecords, ["revenueUsd", "recordsUsd", "rows"]) &&
    hasNumbers(checks.memberships, ["withTransaction", "payments"]) &&
    hasNumbers(checks.savingsFee, ["recorded", "days"]) &&
    hasNumbers(checks.leftOut, ["rows", "usd"]) &&
    [checks.feeRecords, checks.memberships, checks.savingsFee, checks.leftOut].every(
      (check) => isObject(check) && isStatus(check.status),
    )
  );
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

const cents = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** `$1,890.32`: to the cent, for the table and the checks. */
export function exactUsd(value: number | null | undefined): string {
  const v = Number.isFinite(value) ? (value as number) : 0;
  return `${v < 0 ? "−" : ""}$${cents.format(Math.abs(v))}`;
}

const plural = (n: number, one: string, many = `${one}s`) => `${formatCount(n)} ${n === 1 ? one : many}`;

/** `Prime, Ultra and Core` */
function listWords(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** A card partner's name as written: `rain` → `Rain`. An unnamed one is "a partner". */
const partnerName = (provider: string) => (provider && provider !== "unknown" ? capital(provider) : "a partner");

/** `0.005` → `0.5%` */
const ratePercent = (rate: number) => `${Number((rate * 100).toFixed(2))}%`;

/** The range as `Dec 9 – 15`, carrying the year when it is not this one. */
export function rangeSpan(data: RevenueTabResponse): string {
  return keepTogether(shortSpan(data.range.from, data.range.to, data.range.today.slice(0, 4)));
}

// ---------------------------------------------------------------------------
// Tiles
// ---------------------------------------------------------------------------

export type ChangeTone = "good" | "bad" | "neutral";

/** A change chip's text and tone. More revenue is good news. */
export function revenueChange(
  current: number,
  previous: number,
  days: number,
): { text: string; tone: ChangeTone } | null {
  const text = changeVsText(current, previous, days);
  if (!text) return null;
  const pct = Math.round(((current - previous) / previous) * 100);
  return { text, tone: pct > 0 ? "good" : pct < 0 ? "bad" : "neutral" };
}

/** "Collected Dec 9 – 15. Last week was $6,399, with 41 memberships bought." */
export function revenueCaption(data: RevenueTabResponse, compare: boolean): string {
  const collected = `Collected ${rangeSpan(data)}.`;
  if (!compare) return collected;
  const { revenue, membershipPayments } = data.totals;
  const label = capital(previousRangeLabel(data.range.days));
  const verb = data.range.days === 1 || data.range.days === 7 ? "was" : "were";
  const bought =
    membershipPayments.previous > 0 ? `, with ${plural(membershipPayments.previous, "membership")} bought` : "";
  return `${collected} ${label} ${verb} ${wholeUsd(revenue.previous)}${bought}.`;
}

/** The memberships a source line is for: "Prime memberships" → "Prime". */
const tierName = (source: RevenueTabSource) => source.label.replace(/ memberships?$/i, "");

const membershipSources = (data: RevenueTabResponse) => data.sources.filter((s) => s.group === "memberships");
const everydaySources = (data: RevenueTabResponse) => data.sources.filter((s) => s.group === "everyday");

/** "13 yearly payments: 12 Prime and 1 Ultra. Each is paid once for a full year, so this number jumps around." */
export function membershipsCaption(data: RevenueTabResponse): string {
  const why = "Each is paid once for a full year, so this number jumps around.";
  const paid = membershipSources(data).filter((s) => (s.payments ?? 0) > 0);
  const total = data.totals.membershipPayments.current;
  if (total === 0 || paid.length === 0) return `No membership payments in this range. ${why}`;
  const split = listWords(paid.map((s) => `${formatCount(s.payments ?? 0)} ${tierName(s)}`));
  return `${plural(total, "yearly payment")}: ${split}. ${why}`;
}

export const EVERYDAY_CAPTION = "What customers pay as they use the app. This is the steady part of revenue.";

export interface SplitPart {
  label: string;
  value: number;
}

/** Revenue = memberships + everyday fees. */
export function revenueSplit(data: RevenueTabResponse): SplitPart[] {
  const { memberships, everyday } = data.totals;
  return [
    { label: `Memberships ${wholeUsd(memberships.current)}`, value: memberships.current },
    { label: `Everyday fees ${wholeUsd(everyday.current)}`, value: everyday.current },
  ];
}

export function membershipsSplit(data: RevenueTabResponse): SplitPart[] {
  return membershipSources(data).map((s) => ({ label: `${tierName(s)} ${wholeUsd(s.usd)}`, value: s.usd }));
}

/** The biggest everyday lines, with the rest as "Other" once there are more than `max`. */
export function everydaySplit(data: RevenueTabResponse, max = 4): SplitPart[] {
  const earned = everydaySources(data)
    .filter((s) => s.usd > 0)
    .sort((a, b) => b.usd - a.usd);
  const shown = earned.length > max ? earned.slice(0, max - 1) : earned;
  const rest = earned.slice(shown.length).reduce((sum, s) => sum + s.usd, 0);
  const parts = shown.map((s) => ({ label: `${s.label} ${wholeUsd(s.usd)}`, value: s.usd }));
  return rest > 0 ? [...parts, { label: `Other ${wholeUsd(rest)}`, value: rest }] : parts;
}

// ---------------------------------------------------------------------------
// Chart
// ---------------------------------------------------------------------------

export type RevenueSeries = "membershipsUsd" | "everydayUsd";

/** "Revenue by week" for a seven-day range, "by day" for one, otherwise "by period". */
export function chartTitle(days: number): string {
  if (days === 7) return "Revenue by week";
  if (days === 1) return "Revenue by day";
  return "Revenue by period";
}

/** "Each bar is 7 days. The last bar is the selected range, Dec 9 – 15." */
export function chartSubtitle(data: RevenueTabResponse): string {
  const each = data.range.days === 1 ? "Each bar is 1 day." : `Each bar is ${data.range.days} days.`;
  return `${each} The last bar is the selected range, ${rangeSpan(data)}.`;
}

const periodsWord = (data: RevenueTabResponse) => {
  const n = data.periods.length;
  if (data.range.days === 7) return plural(n, "week");
  if (data.range.days === 1) return plural(n, "day");
  return plural(n, "period");
};

/**
 * "13 weeks: $40.9K, 68% of it in the week of Nov 25": the series' total over
 * the bars, naming one bar when it holds half the money or more.
 */
export function seriesNote(data: RevenueTabResponse, series: RevenueSeries): string {
  const total = data.periods.reduce((sum, p) => sum + p[series], 0);
  const base = `${periodsWord(data)}: ${compactUsd(total)}`;
  if (total <= 0 || data.periods.length < 3) return base;
  const top = data.periods.reduce((best, p) => (p[series] > best[series] ? p : best));
  const share = top[series] / total;
  if (share < 0.5) return base;
  const where =
    data.range.days === 7
      ? `the week of ${dayLabel(top.from)}`
      : data.range.days === 1
        ? dayLabel(top.from)
        : keepTogether(shortSpan(top.from, top.to));
  return `${base}, ${Math.round(share * 100)}% of it in ${where}`;
}

/**
 * A bar's value label: compact, but an amount under a dollar keeps its cents so
 * real revenue never reads as `$0`.
 */
export function barUsd(value: number): string {
  if (value > 0 && value < 1) return `$${value.toFixed(2)}`;
  return compactUsd(value);
}

/** An axis tick: `$0`, `$200`, `$15K`; a tick that is not whole dollars keeps its cents. */
export function tickUsd(value: number): string {
  if (value > 0 && value < 1_000 && !Number.isInteger(value)) return `$${value.toFixed(2)}`;
  return compactUsd(value).replace(/\.0(?=[KM]$)/, "");
}

/**
 * The response arrived but is missing what the tab reads. Not a connection
 * failure, so it carries its own message for the page to show.
 */
export class RevenueResponseError extends Error {
  constructor() {
    super("The server answered, but the Revenue numbers were incomplete");
    this.name = "RevenueResponseError";
  }
}

/** The next round number at or above the tallest bar, so the axis ends on a clean tick. */
export function axisMax(values: number[]): number {
  const max = Math.max(0, ...values);
  if (max <= 0) return 1;
  // Under a dollar the axis ends on an even number of cents, so the middle
  // tick, half of it, is a whole cent too.
  if (max < 1) {
    const centsMax = Math.max(Math.ceil(max * 100 - 1e-9), 2);
    const tens = 10 ** Math.floor(Math.log10(centsMax));
    // From ten cents up every step halves to whole cents; below that only the even ones do.
    const steps = tens >= 10 ? [1, 2, 3, 4, 5, 6, 8, 10] : [2, 4, 6, 8, 10];
    const even = steps.find((s) => s * tens >= centsMax) ?? 10;
    return (even * tens) / 100;
  }
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 3, 4, 5, 6, 8, 10].find((s) => s * magnitude >= max) ?? 10;
  return step * magnitude;
}

// ---------------------------------------------------------------------------
// Where it came from
// ---------------------------------------------------------------------------

/** "Payers are different customers who paid. … Partners last paid a card FX payout on Nov 30: $70.54." */
export function sourcesNote(data: RevenueTabResponse): string {
  const payout = data.notCounted.lastPartnerPayout;
  const year = data.range.today.slice(0, 4);
  return (
    "Payers are different customers who paid. The savings fee is 10% of the yield customers earn, so it has no payments." +
    (payout
      ? ` The last card FX payout was from ${partnerName(payout.provider)} on ${keepTogether(dayLabel(payout.date, year))}: ${exactUsd(payout.usd)}.`
      : "")
  );
}

// ---------------------------------------------------------------------------
// Not counted here
// ---------------------------------------------------------------------------

export interface NotCountedRow {
  key: string;
  label: string;
  why: string;
  size: string;
  /** A real amount reads as a number; a status reads quieter. */
  strong: boolean;
}

export function notCountedRows(data: RevenueTabResponse): NotCountedRow[] {
  const { treasuryInterestUsd, lastPartnerPayout, wirexFx, waived, creditInterestRecorded } = data.notCounted;
  const year = data.range.today.slice(0, 4);
  const rows: NotCountedRow[] = [
    {
      key: "treasury_interest",
      label: "Treasury interest",
      why: "Yield on Solid's own money. It doesn't come from customers.",
      size: exactUsd(treasuryInterestUsd),
      strong: true,
    },
  ];

  // Measured on every Wirex purchase charged at the tier FX price: the fee the
  // customer paid Solid against what Wirex charged Solid over Visa's price.
  if (wirexFx.feesUsd !== 0 || wirexFx.wirexChargedUsd !== 0) {
    rows.push({
      key: "wirex_fx",
      label: "Card FX on Wirex cards",
      why: `Customers paid ${exactUsd(wirexFx.feesUsd)} in card FX fees and Wirex charged us ${exactUsd(wirexFx.wirexChargedUsd)} for the same purchases. Neither is in the totals.`,
      size: exactUsd(wirexFx.netUsd),
      strong: true,
    });
  }

  // Wirex takes this inside its charge and has to pay it back, so it is an
  // estimate until a payout arrives.
  if (wirexFx.markupEstimateUsd > 0) {
    rows.push({
      key: "wirex_markup",
      label: `Wirex's ${ratePercent(wirexFx.markupRate)} markup for Solid (estimate)`,
      why: (
        `${ratePercent(wirexFx.markupRate)} of ${compactUsd(wirexFx.markupBaseUsd)} of Wirex purchases with a foreign-currency fee. Wirex collects it inside its charge, and it counts on the day Wirex pays it to us. ` +
        (wirexFx.payoutRecorded ? "" : "No payout from Wirex has been recorded yet.")
      ).trim(),
      size: `About ${wholeUsd(wirexFx.markupEstimateUsd)}`,
      strong: false,
    });
  }

  rows.push({
    key: "partner_payouts",
    label: "Card FX payouts still to come",
    why:
      "Counted on the day a card partner pays. " +
      (lastPartnerPayout
        ? `The last payout was from ${partnerName(lastPartnerPayout.provider)} on ${keepTogether(dayLabel(lastPartnerPayout.date, year))}.`
        : "No payout has been recorded yet."),
    size: "Not known yet",
    strong: false,
  });

  const parts = [
    waived.cardFxBaseUsd > 0 ? `card FX on ${compactUsd(waived.cardFxBaseUsd)} of spend (switched off)` : null,
    waived.bankDepositBaseUsd > 0
      ? `bank deposit fees on ${compactUsd(waived.bankDepositBaseUsd)} of deposits (promotions and free tiers)`
      : null,
    waived.otherBaseUsd > 0 ? `other fees on ${compactUsd(waived.otherBaseUsd)}` : null,
  ].filter((part): part is string => part !== null);
  if (parts.length > 0) {
    rows.push({
      key: "waived",
      label: "Fees we waived",
      why: `${capital(listWords(parts))}.`,
      size: "$0 collected",
      strong: false,
    });
  }

  if (!creditInterestRecorded) {
    rows.push({
      key: "credit_interest",
      label: "Credit interest",
      why: "No interest from Credit mode shows up in the revenue records.",
      size: "Not recorded",
      strong: false,
    });
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Checks
// ---------------------------------------------------------------------------

export interface CheckRow {
  key: string;
  label: string;
  detail: string;
  value: string;
  status: RevenueTabCheckStatus;
}

/** A match as a percent, cut (never rounded up) so 99.96% does not read as 100%. */
function matchPercent(a: number, b: number): string {
  const high = Math.max(a, b);
  if (high <= 0) return "—";
  const pct = (Math.min(a, b) / high) * 100;
  if (pct >= 100) return "100%";
  return `${(Math.floor(pct * 10 + 1e-9) / 10).toFixed(1)}%`;
}

export function checkRows(data: RevenueTabResponse): CheckRow[] {
  const { feeRecords, memberships, savingsFee, leftOut } = data.checks;
  const span = rangeSpan(data);
  const same = feeRecords.revenueUsd.toFixed(2) === feeRecords.recordsUsd.toFixed(2);
  const noTx = memberships.payments - memberships.withTransaction;
  const noFeeDays = savingsFee.days - savingsFee.recorded;

  return [
    {
      key: "fee_records",
      label: "Fees on record match the revenue records",
      detail:
        feeRecords.rows === 0 && feeRecords.revenueUsd === 0
          ? `${span}. No fees were charged.`
          : same
            ? `${span}. ${plural(feeRecords.rows, "fee charge")}, ${exactUsd(feeRecords.recordsUsd)} in both places.`
            : `${span}. ${plural(feeRecords.rows, "fee charge")}: ${exactUsd(feeRecords.recordsUsd)} on record, ${exactUsd(feeRecords.revenueUsd)} in the revenue records.`,
      value: matchPercent(feeRecords.revenueUsd, feeRecords.recordsUsd),
      status: feeRecords.status,
    },
    {
      key: "memberships",
      label: "Membership payments confirmed on-chain",
      detail:
        memberships.payments === 0
          ? "No membership payments in the range."
          : noTx <= 0
            ? `${memberships.payments === 1 ? "The payment" : `All ${formatCount(memberships.payments)} payments`} in the range ${memberships.payments === 1 ? "has" : "have"} an on-chain transaction.`
            : `${plural(noTx, "payment")} in the range ${noTx === 1 ? "has" : "have"} no on-chain transaction.`,
      value:
        memberships.payments === 0
          ? "—"
          : `${formatCount(memberships.withTransaction)} of ${formatCount(memberships.payments)}`,
      status: memberships.status,
    },
    {
      key: "savings_fee",
      label: "Savings fee recorded every day",
      detail:
        savingsFee.days === 0
          ? "Today's entry is written after the day closes."
          : noFeeDays <= 0
            ? `Every ${data.range.includesToday ? "closed day" : "day"} in the range has a savings fee entry.`
            : `${plural(noFeeDays, "day")} in the range ${noFeeDays === 1 ? "has" : "have"} no savings fee entry.`,
      value: savingsFee.days === 0 ? "—" : `${formatCount(savingsFee.recorded)} of ${formatCount(savingsFee.days)}`,
      status: savingsFee.status,
    },
    {
      key: "left_out",
      label: "Broken amounts left out",
      detail:
        leftOut.rows === 0
          ? "Voided fees, impossible fees and single fees of $1,000 or more are left out. None in this range."
          : `${plural(leftOut.rows, "row")} worth ${wholeUsd(leftOut.usd)} left out: voided, impossible, or a single fee of $1,000 or more.`,
      value: formatCount(leftOut.rows),
      status: leftOut.status,
    },
  ];
}
