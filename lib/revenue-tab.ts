import { change, compactUsd, formatCount, type Change } from "@/lib/overview-format";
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
    hasNumbers(totals.cardFx, COMPARED) &&
    hasNumbers(totals.membershipPayments, COMPARED) &&
    isNumber(value.payments) &&
    isListOf(
      value.sources,
      (s) =>
        hasStrings(s, ["key", "label"]) &&
        hasNumbers(s, ["usd", "share"]) &&
        isObject(s) &&
        (s.group === "memberships" || s.group === "everyday" || s.group === "cardFx") &&
        isNumberOrNull(s.payments) &&
        isNumberOrNull(s.payers),
    ) &&
    isListOf(value.periods, (p) => hasStrings(p, ["from", "to"]) && hasNumbers(p, ["membershipsUsd", "everydayUsd", "cardFxUsd"])) &&
    Array.isArray(value.periods) &&
    value.periods.length > 0 &&
    isObject(notCounted) &&
    isNumber(notCounted.treasuryInterestUsd) &&
    typeof notCounted.creditInterestRecorded === "boolean" &&
    hasNumbers(notCounted.waived, ["cardFxBaseUsd", "bankDepositBaseUsd", "otherBaseUsd"]) &&
    (payout === null || (hasStrings(payout, ["date", "provider"]) && hasNumbers(payout, ["usd"]))) &&
    hasNumbers(notCounted.wirexMarkup, ["estimateUsd", "baseUsd", "rate"]) &&
    isObject(notCounted.wirexMarkup) &&
    typeof notCounted.wirexMarkup.payoutRecorded === "boolean" &&
    isNumber(notCounted.fuseShareUsd) &&
    hasNumbers(notCounted.aiApi, ["chargedUsd", "charges"]) &&
    isObject(checks) &&
    hasNumbers(checks.feeRecords, ["revenueUsd", "recordsUsd", "rows"]) &&
    hasNumbers(checks.memberships, ["withTransaction", "payments"]) &&
    hasNumbers(checks.savingsFee, ["recorded", "days"]) &&
    hasNumbers(checks.leftOut, ["rows", "usd"]) &&
    hasNumbers(checks.cardFx, ["priced", "payments"]) &&
    [checks.feeRecords, checks.memberships, checks.savingsFee, checks.leftOut, checks.cardFx].every(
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

/**
 * A change chip's text and tone. More revenue is good news. A percent only
 * means something between two positive amounts; when either side is zero or
 * a loss, the chip says which way it moved and by how much.
 */
export function revenueChange(
  current: number,
  previous: number,
  days: number,
): { text: string; tone: ChangeTone } | null {
  const delta = current - previous;
  const tone: ChangeTone = delta > 0 ? "good" : delta < 0 ? "bad" : "neutral";
  if (current > 0 && previous > 0) {
    const text = changeVsText(current, previous, days);
    return text ? { text, tone: text.startsWith("0%") ? "neutral" : tone } : null;
  }
  if (current === 0 && previous === 0) return null;
  const label = previousRangeLabel(days);
  if (Math.round(Math.abs(delta)) === 0) return { text: `Same as ${label}`, tone: "neutral" };
  return { text: `${wholeUsd(Math.abs(delta))} ${delta > 0 ? "better" : "worse"} than ${label}`, tone };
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

/**
 * Revenue = memberships + everyday fees + card FX margin. A part that lost
 * money has no width on the bar (its value is clamped there) but keeps its
 * label, so the three always add up to the tile.
 */
export function revenueSplit(data: RevenueTabResponse): SplitPart[] {
  const { memberships, everyday, cardFx } = data.totals;
  return [
    { label: `Memberships ${wholeUsd(memberships.current)}`, value: memberships.current },
    { label: `Everyday fees ${wholeUsd(everyday.current)}`, value: everyday.current },
    { label: `Card FX ${wholeUsd(cardFx.current)}`, value: cardFx.current },
  ];
}

/**
 * "What customers were charged on Wirex card payments, less what Wirex took.
 * Solid paid the difference." The last sentence follows the sign.
 */
export function cardFxCaption(data: RevenueTabResponse): string {
  const usd = data.totals.cardFx.current;
  const base = "What customers were charged on Wirex card payments, less what Wirex took.";
  if (usd < 0) return `${base} Wirex took more, so Solid paid the difference.`;
  if (usd > 0) return `${base} Solid kept the difference.`;
  return base;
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

export type RevenueSeries = "membershipsUsd" | "everydayUsd" | "cardFxUsd";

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
  const base = `${periodsWord(data)}: ${signedCompactUsd(total)}`;
  // Naming the biggest bar only reads right when every bar adds to the total.
  if (total <= 0 || data.periods.length < 3 || data.periods.some((p) => p[series] < 0)) return base;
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
 * The Summary tile's change chip for a total that can be below zero. Two
 * positive totals compare as a percent; otherwise a percent would point the
 * wrong way, so the chip gives the dollar move: `▲ $100`.
 */
export function signedTotalChange(current: number, previous: number): Change {
  if (current > 0 && previous > 0) return change(current, previous);
  if (!Number.isFinite(current) || !Number.isFinite(previous) || (current === 0 && previous === 0)) {
    return { ratio: null, text: null, tone: "flat" };
  }
  const delta = current - previous;
  if (Math.round(Math.abs(delta)) === 0) return { ratio: null, text: "0%", tone: "flat" };
  return {
    ratio: null,
    text: `${delta > 0 ? "▲" : "▼"} ${compactUsd(Math.abs(delta))}`,
    tone: delta > 0 ? "up" : "down",
  };
}

/** `compactUsd` with a real minus sign: `−$1.1K`. */
export function signedCompactUsd(value: number): string {
  const text = compactUsd(Math.abs(value));
  return value < 0 && text !== "$0" ? `−${text}` : text;
}

/**
 * The axis for a series: up to a round number above the tallest bar and, when
 * any bar is a loss, down to a round number below the deepest one.
 */
export function axisRange(values: number[]): { min: number; max: number } {
  const lows = values.filter((v) => v < 0).map((v) => -v);
  const highs = values.filter((v) => v > 0);
  if (lows.length === 0) return { min: 0, max: axisMax(values) };
  return { min: -axisMax(lows), max: highs.length > 0 ? axisMax(highs) : 0 };
}

/**
 * A bar's value label: compact, but an amount under a dollar keeps its cents so
 * real revenue never reads as `$0`.
 */
export function barUsd(value: number): string {
  const abs = Math.abs(value);
  const text = abs > 0 && abs < 1 ? `$${abs.toFixed(2)}` : compactUsd(abs);
  return value < 0 && text !== "$0" ? `−${text}` : text;
}

/** An axis tick: `$0`, `$200`, `−$2K`; a tick that is not whole dollars keeps its cents. */
export function tickUsd(value: number): string {
  const abs = Math.abs(value);
  const text =
    abs > 0 && abs < 1_000 && !Number.isInteger(abs)
      ? `$${abs.toFixed(2)}`
      : compactUsd(abs).replace(/\.0(?=[KM]$)/, "");
  return value < 0 ? `−${text}` : text;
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
    "Payers are different customers who paid. The savings fee is 10% of the yield customers earn, so it has no payments. The card FX margin is what customers were charged on Wirex card payments less what Wirex took, counted from Oct 9, 2026." +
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
  const { treasuryInterestUsd, lastPartnerPayout, wirexMarkup, fuseShareUsd, aiApi, waived, creditInterestRecorded } =
    data.notCounted;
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

  // Cashback Solid did not pay out: it lowers what rewards cost, and no
  // customer paid it, so it is not revenue.
  if (fuseShareUsd > 0) {
    rows.push({
      key: "fuse_share",
      label: "Cashback kept back to buy FUSE",
      why: "The 10% share of rewards taken in another asset. It lowers what rewards cost; no customer paid it.",
      size: exactUsd(fuseShareUsd),
      strong: true,
    });
  }

  if (aiApi.chargedUsd > 0) {
    rows.push({
      key: "ai_api",
      label: "AI API charges",
      why: "What customers paid for AI API usage. What the models cost Solid is not in the records, so the margin is not known.",
      size: exactUsd(aiApi.chargedUsd),
      strong: true,
    });
  }

  // Wirex takes this inside its charge, which the card FX margin already
  // counts in full. If Wirex pays it out, the payout is added to revenue.
  if (wirexMarkup.estimateUsd > 0) {
    rows.push({
      key: "wirex_markup",
      label: `Wirex's ${ratePercent(wirexMarkup.rate)} markup for Solid (estimate)`,
      why: (
        `${ratePercent(wirexMarkup.rate)} of ${compactUsd(wirexMarkup.baseUsd)} of Wirex payments with a foreign-currency fee. It is inside what Wirex took, so the card FX margin already paid it. It counts as revenue on the day Wirex pays it back. ` +
        (wirexMarkup.payoutRecorded ? "" : "No payout from Wirex has been recorded yet.")
      ).trim(),
      size: `About ${wholeUsd(wirexMarkup.estimateUsd)}`,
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
  const { feeRecords, memberships, savingsFee, leftOut, cardFx } = data.checks;
  const unpriced = cardFx.payments - cardFx.priced;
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
    {
      key: "card_fx",
      label: "Wirex card payments with a known cost",
      detail:
        cardFx.payments === 0
          ? "No Wirex card payments in the range."
          : unpriced <= 0
            ? "What Wirex took is on record for every payment, so each has a margin."
            : `${plural(unpriced, "payment")} ${unpriced === 1 ? "has" : "have"} no Wirex cost on record and ${unpriced === 1 ? "is" : "are"} left out of the card FX margin.`,
      value:
        cardFx.payments === 0 ? "—" : `${formatCount(cardFx.priced)} of ${formatCount(cardFx.payments)}`,
      status: cardFx.status,
    },
  ];
}
