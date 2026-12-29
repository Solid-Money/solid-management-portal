import type {
  DormantCardCancelCriteria,
  DormantCardCancelField,
  DormantCardCancelItem,
  DormantCardCancelItemFilter,
  DormantCardCancelOutcome,
  DormantCardCancelRun,
  DormantCardCancelRunStatus,
  DormantCardCancelSetting,
  DormantCardCancelSettings,
  DormantCardKeepReason,
  UpdateDormantCardCancelConfig,
} from "@/types";

/**
 * Pure logic behind Config → General → Dormant cards: the settings edit and
 * its checks, how far a run has got, the words for each state and the CSV.
 * Kept apart from the component so it is unit-tested. Every rule comes from
 * the server's settings; nothing here decides which card closes.
 */

/** The text the copy settings replace with the run's day count. */
export const DAYS_TOKEN = "{days}";

/** The copy with every `{days}` filled in, as the holder would read it. */
export function fillDays(text: string, days: number): string {
  return text.split(DAYS_TOKEN).join(String(days));
}

export const SETTING_GROUPS: ReadonlyArray<{
  group: DormantCardCancelSetting["group"];
  title: string;
  description: string;
}> = [
  {
    group: "selection",
    title: "Which cards close",
    description:
      "Read when a preview starts and kept on that run until it ends: a change here takes effect from the next preview.",
  },
  {
    group: "pace",
    title: "Pace",
    description:
      "How long a preview stays confirmable and how fast cards are closed at Wirex. The pace applies to a running close at once.",
  },
  {
    group: "message",
    title: "What the cardholder sees",
    description: `The push is sent as the run's own copy, frozen at preview; the card screen line is read live. ${DAYS_TOKEN} becomes the run's day count.`,
  },
];

/** A draft value per field: text for numbers and copy, a switch, or `null` to clear. */
export type DormantCardDraft = Partial<
  Record<DormantCardCancelField, string | boolean | null>
>;

export interface DormantCardEdit {
  changes: UpdateDormantCardCancelConfig;
  errors: Partial<Record<DormantCardCancelField, string>>;
}

/**
 * Turn a draft into the edit the server takes, by the bounds the server
 * describes for each setting. A value equal to the one in force is no change;
 * clearing a setting the dashboard does not hold is no change either.
 */
export function dormantCardEdit(
  draft: DormantCardDraft,
  settings: DormantCardCancelSetting[],
  resolved: DormantCardCancelSettings,
): DormantCardEdit {
  const changes: UpdateDormantCardCancelConfig = {};
  const errors: DormantCardEdit["errors"] = {};
  for (const [key, value] of Object.entries(draft) as Array<
    [DormantCardCancelField, string | boolean | null | undefined]
  >) {
    if (value === undefined) continue;
    const setting = settings.find((candidate) => candidate.field === key);
    if (!setting) continue;
    if (value === null) {
      if (setting.source === "database") changes[key] = null;
      continue;
    }
    if (setting.kind === "boolean") {
      if (typeof value === "boolean" && value !== resolved[key]) {
        changes[key] = value;
      }
      continue;
    }
    const text = String(value).trim();
    if (setting.kind === "number") {
      const number = Number(text);
      const inRange =
        text !== "" &&
        /^-?\d+$/.test(text) &&
        (setting.min === undefined || number >= setting.min) &&
        (setting.max === undefined || number <= setting.max);
      if (!inRange) {
        errors[key] = `A whole number from ${setting.min ?? 0} to ${setting.max ?? "any"}.`;
        continue;
      }
      if (number !== resolved[key]) changes[key] = number;
      continue;
    }
    if (!text) {
      errors[key] = "Cannot be empty. Use the reset button to fall back.";
      continue;
    }
    if (/[\r\n]/.test(text)) {
      errors[key] = "Keep it to one line.";
      continue;
    }
    if (setting.maxLength && text.length > setting.maxLength) {
      errors[key] = `At most ${setting.maxLength} characters (${text.length} now).`;
      continue;
    }
    if (text !== resolved[key]) changes[key] = text;
  }
  return { changes, errors };
}

/**
 * The day count `{days}` would become once the draft is saved: the drafted
 * number when it is valid, the environment or published default when the
 * draft resets a stored value, else the one in force.
 */
export function draftInactiveDays(
  draft: DormantCardDraft,
  settings: DormantCardCancelSetting[],
  resolved: DormantCardCancelSettings,
): number {
  const edited = draft.inactiveDays;
  const current = resolved.inactiveDays;
  if (edited === undefined) return current;
  const setting = settings.find((s) => s.field === "inactiveDays");
  const valid = (text: string | null | undefined): number | null => {
    const trimmed = text?.trim() ?? "";
    if (!/^\d+$/.test(trimmed)) return null;
    const number = Number(trimmed);
    if (setting?.min !== undefined && number < setting.min) return null;
    if (setting?.max !== undefined && number > setting.max) return null;
    return number;
  };
  if (edited === null) {
    // Only a stored value can be reset; it falls back as the server would.
    if (setting?.source !== "database") return current;
    return valid(setting.environment) ?? valid(setting.publishedDefault) ?? current;
  }
  return valid(String(edited)) ?? current;
}

/** A run that still has work in it: the page polls while one is shown. */
export function isDormantRunWorking(
  status: DormantCardCancelRunStatus,
): boolean {
  return status === "previewing" || status === "cancelling";
}

/** A run that holds the one active slot. */
export function isDormantRunActive(status: DormantCardCancelRunStatus): boolean {
  return isDormantRunWorking(status) || status === "ready";
}

/** Whether a ready preview can no longer be confirmed. */
export function isPreviewExpired(
  run: Pick<DormantCardCancelRun, "status" | "previewExpiresAt">,
  now: Date = new Date(),
): boolean {
  if (run.status !== "ready" || !run.previewExpiresAt) return false;
  return new Date(run.previewExpiresAt).getTime() <= now.getTime();
}

/**
 * 0–100 while closing cards; null while scanning, which has no known end
 * (the scan reads every card until there are none left).
 */
export function dormantRunProgress(run: DormantCardCancelRun): number | null {
  if (run.status === "previewing" || !run.execution) return null;
  const of = run.preview.toClose;
  if (of <= 0) return 100;
  return Math.min(100, Math.floor((run.execution.processed / of) * 100));
}

/** Cards a preview keeps open, every reason together. */
export function keptTotal(run: Pick<DormantCardCancelRun, "preview">): number {
  return Object.values(run.preview.kept).reduce((sum, n) => sum + n, 0);
}

/** What the admin types to confirm. Carries the count. */
export function confirmPhrase(count: number): string {
  return `CLOSE ${count}`;
}

/** Whether the typed text confirms, ignoring case and outer spaces. */
export function phraseMatches(typed: string, count: number): boolean {
  return typed.trim().toUpperCase() === confirmPhrase(count);
}

export const RUN_STATUS_LABEL: Record<DormantCardCancelRunStatus, string> = {
  previewing: "Scanning cards",
  ready: "Preview ready",
  cancelling: "Closing cards",
  completed: "Completed",
  stopped: "Stopped",
  discarded: "Discarded",
};

export const KEEP_REASON_LABEL: Record<DormantCardKeepReason, string> = {
  recent_purchase: "Used recently",
  recent_app_open: "Opened the app recently",
  balance: "Holds money in Solid",
  credit: "Has card credit",
  run_limit: "Over the run limit",
};

export const OUTCOME_LABEL: Record<DormantCardCancelOutcome, string> = {
  closed: "Closed",
  already_closed: "Already closed at Wirex",
  kept_on_recheck: "Kept: in use again",
  skipped_changed: "Kept: card changed",
  failed: "Failed",
};

/** The list filters a run offers: results only once it is confirmed. */
export function itemFilters(
  run: Pick<DormantCardCancelRun, "confirmedAt">,
): Array<{ value: DormantCardCancelItemFilter; label: string }> {
  const preview: Array<{ value: DormantCardCancelItemFilter; label: string }> =
    [
      { value: "all", label: "All" },
      { value: "close", label: "To close" },
      { value: "kept", label: "Kept" },
    ];
  if (!run.confirmedAt) return preview;
  return [
    ...preview,
    { value: "closed", label: "Closed" },
    { value: "pending", label: "Not closed yet" },
    { value: "skipped", label: "Kept on re-check" },
    { value: "failed", label: "Failed" },
  ];
}

/** What happened to a card, or what will, for its row and the CSV. */
export function itemResultLabel(
  item: Pick<
    DormantCardCancelItem,
    "decision" | "keepReason" | "outcome" | "recheckReason"
  >,
  run: Pick<DormantCardCancelRun, "status" | "confirmedAt">,
): string {
  if (item.outcome) {
    const label = OUTCOME_LABEL[item.outcome];
    return item.outcome === "kept_on_recheck" && item.recheckReason
      ? `${label} (${KEEP_REASON_LABEL[item.recheckReason].toLowerCase()})`
      : label;
  }
  if (item.decision === "keep") {
    return item.keepReason
      ? `Kept: ${KEEP_REASON_LABEL[item.keepReason].toLowerCase()}`
      : "Kept";
  }
  if (!run.confirmedAt) return "Will close";
  return run.status === "cancelling" ? "Waiting" : "Not reached";
}

/** The selection a run uses, in one sentence. */
export function describeCriteria(
  criteria: Pick<
    DormantCardCancelCriteria,
    | "inactiveDays"
    | "minCardAgeDays"
    | "recentAppOpenDays"
    | "keepWithBalance"
    | "keepMinBalanceUsd"
    | "keepWithCredit"
    | "includeFrozen"
    | "maxCardsPerRun"
  >,
): string {
  const keeps = [
    criteria.recentAppOpenDays > 0
      ? `opened the app in the last ${criteria.recentAppOpenDays} days`
      : null,
    criteria.keepWithBalance
      ? `holds $${criteria.keepMinBalanceUsd} or more in Solid`
      : null,
    criteria.keepWithCredit ? "has card credit left" : null,
  ].filter((part): part is string => part !== null);
  const kept =
    keeps.length > 0
      ? ` Keeps the card of anyone who ${joinOr(keeps)}.`
      : " Keeps no card for app opens, balance or credit.";
  return (
    `Closes ${criteria.includeFrozen ? "active and frozen" : "active"} Wirex cards with no purchase in ${criteria.inactiveDays} days, ` +
    `issued at least ${Math.max(criteria.minCardAgeDays, criteria.inactiveDays)} days ago.` +
    kept +
    ` At most ${criteria.maxCardsPerRun.toLocaleString("en-US")} cards a run.`
  );
}

function joinOr(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} or ${parts[parts.length - 1]}`;
}

/** One CSV field, quoted when it has to be. */
function csvField(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  // Neutralise spreadsheet formulas in user-supplied text (usernames).
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** A run's cards as CSV, one row per card. */
export function dormantItemsToCsv(
  items: DormantCardCancelItem[],
  run: Pick<DormantCardCancelRun, "status" | "confirmedAt">,
): string {
  const header = [
    "userId",
    "username",
    "email",
    "cardId",
    "cardStatus",
    "cardIssuedAt",
    "lastPurchaseAt",
    "lastAppOpenAt",
    "balanceUsd",
    "creditUsd",
    "accountClosed",
    "decision",
    "keepReason",
    "result",
    "resultError",
    "attempts",
    "processedAt",
    "notifiedAt",
  ];
  const rows = items.map((item) =>
    [
      item.userId,
      item.username,
      item.email,
      item.cardId,
      item.cardStatus,
      item.cardCreatedAt,
      item.lastPurchaseAt,
      item.lastAppOpenAt,
      item.balanceUsd,
      item.creditUsd,
      item.accountDeleted,
      item.decision,
      item.keepReason,
      itemResultLabel(item, run),
      item.outcomeError,
      item.attempts,
      item.processedAt,
      item.notifiedAt,
    ]
      .map(csvField)
      .join(","),
  );
  return [header.join(","), ...rows].join("\n");
}
