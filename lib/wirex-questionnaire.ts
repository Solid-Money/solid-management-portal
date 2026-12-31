import type {
  WirexQuestionnaireAction,
  WirexQuestionnaireCondition,
  WirexQuestionnaireSetting,
  WirexQuestionnaireSettingGroup,
  WirexQuestionnaireSubmissionStatus,
} from "@/types";

/** The settings this page reasons about by name (the backend's names). */
export const SETTING_NAME = {
  ENABLED: "WIREX_QUESTIONNAIRE_ENABLED",
  PROMPT_ENABLED: "WIREX_QUESTIONNAIRE_PROMPT_ENABLED",
  REMINDERS_ENABLED: "WIREX_QUESTIONNAIRE_REMINDERS_ENABLED",
} as const;

/**
 * Whether saving `edits` switches `name` on: off in force now, on after the
 * save.
 */
export function turnsOn(
  settings: WirexQuestionnaireSetting[],
  edits: WirexQuestionnaireEdits,
  name: string,
): boolean {
  const setting = settings.find((candidate) => candidate.name === name);
  return (
    !!setting &&
    name in edits &&
    setting.effective !== "true" &&
    draftValue(setting, edits) === "true"
  );
}

/** Pending edits by setting name; null hands the setting back to its fallback. */
export type WirexQuestionnaireEdits = Record<string, string | null>;

export const SETTING_GROUPS: Array<{
  key: WirexQuestionnaireSettingGroup;
  title: string;
  description: string;
}> = [
  {
    key: "rollout",
    title: "Rollout",
    description:
      "Whether the questionnaire is on, which Wirex users it covers, and the deadline Wirex set.",
  },
  {
    key: "app",
    title: "In the app",
    description: "What existing card users see on the card screen.",
  },
  {
    key: "delivery",
    title: "Sending to Wirex",
    description: "How answers reach Wirex, and how failed sends are retried.",
  },
  {
    key: "reminders",
    title: "Reminders",
    description: "Push reminders to users who have not answered yet.",
  },
];

/** What the setting falls back to when its stored value is cleared. */
export function fallbackValue(setting: WirexQuestionnaireSetting): string {
  return setting.environment ?? setting.publishedDefault ?? "";
}

/** What a setting's control shows: the pending edit, else the value in force. */
export function draftValue(
  setting: WirexQuestionnaireSetting,
  edits: WirexQuestionnaireEdits,
): string {
  if (!(setting.name in edits)) return setting.effective;
  const edited = edits[setting.name];
  return edited === null ? fallbackValue(setting) : edited;
}

/**
 * Record an edit. Typing a setting back to the value in force drops the edit
 * rather than pinning the same value in the database.
 */
export function applyEdit(
  edits: WirexQuestionnaireEdits,
  setting: WirexQuestionnaireSetting,
  value: string,
): WirexQuestionnaireEdits {
  const next = { ...edits };
  if (value === setting.effective) delete next[setting.name];
  else next[setting.name] = value;
  return next;
}

/** Clear the stored value, so the environment or code default applies. */
export function applyReset(
  edits: WirexQuestionnaireEdits,
  setting: WirexQuestionnaireSetting,
): WirexQuestionnaireEdits {
  return { ...edits, [setting.name]: null };
}

/**
 * The edits as the backend takes them. A text field emptied by hand is a
 * reset: an empty stored value falls back anyway, so it is sent as one.
 */
export function editsToPayload(edits: WirexQuestionnaireEdits): {
  values: Record<string, string | null>;
} {
  const values: Record<string, string | null> = {};
  for (const [name, value] of Object.entries(edits)) {
    values[name] = value === null || value.trim() === "" ? null : value.trim();
  }
  return { values };
}

/** Every pending edit as from → to, for the review dialog. */
export function pendingChanges(
  settings: WirexQuestionnaireSetting[],
  edits: WirexQuestionnaireEdits,
): Array<{ field: string; from: string; to: string }> {
  return settings.flatMap((setting) => {
    if (!(setting.name in edits)) return [];
    const edited = edits[setting.name];
    const cleared = edited === null || edited.trim() === "";
    const to = cleared
      ? `${fallbackValue(setting) || "—"} (${
          setting.environment !== null ? "environment" : "default"
        })`
      : edited.trim();
    return [{ field: setting.label, from: setting.effective, to }];
  });
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A calendar date that exists, as YYYY-MM-DD. */
export function isRealDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

/** A comma-separated status list as its parts. */
export function splitStatuses(value: string): string[] {
  return value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Why a value would be refused, or null. The same rules the backend applies
 * before it writes anything, so a bad field shows before the save. An empty
 * value is always fine: it clears the setting.
 */
export function checkValue(
  setting: WirexQuestionnaireSetting,
  value: string,
): string | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  switch (setting.kind) {
    case "switch":
      return trimmed === "true" || trimmed === "false"
        ? null
        : "Must be on or off.";
    case "date":
      return isRealDate(trimmed) ? null : "Must be a real date.";
    case "integer": {
      if (!/^-?\d+$/.test(trimmed)) return "Must be a whole number.";
      const number = Number(trimmed);
      const min = setting.min ?? Number.MIN_SAFE_INTEGER;
      const max = setting.max ?? Number.MAX_SAFE_INTEGER;
      if (number < min || number > max) {
        return `Must be from ${setting.min ?? "—"} to ${setting.max ?? "—"}.`;
      }
      return null;
    }
    case "statuses": {
      const statuses = splitStatuses(trimmed);
      const options = setting.options ?? [];
      return statuses.length > 0 &&
        statuses.every((status) => options.includes(status))
        ? null
        : "Pick at least one status.";
    }
    case "text":
    case "longText":
      return setting.maxLength !== undefined &&
        trimmed.length > setting.maxLength
        ? `At most ${setting.maxLength} characters.`
        : null;
    default:
      return null;
  }
}

/** Every refused edit, by setting name. */
export function editErrors(
  settings: WirexQuestionnaireSetting[],
  edits: WirexQuestionnaireEdits,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const setting of settings) {
    const edited = edits[setting.name];
    if (edited === undefined || edited === null) continue;
    const error = checkValue(setting, edited);
    if (error) errors[setting.name] = error;
  }
  return errors;
}

export const SUBMISSION_STATUS_LABEL: Record<
  WirexQuestionnaireSubmissionStatus,
  string
> = {
  awaiting: "Not answered",
  pending: "Answered, sending",
  submitted: "Sent to Wirex",
  failed: "Send failed",
};

export const SUBMISSION_STATUS_TONE: Record<
  WirexQuestionnaireSubmissionStatus,
  string
> = {
  awaiting: "bg-gray-100 text-gray-600",
  pending: "bg-indigo-50 text-indigo-700",
  submitted: "bg-emerald-50 text-emerald-700",
  failed: "bg-red-50 text-red-700",
};

/** What one user's run ended in, as the result lists it. */
export const OUTCOME_LABEL: Record<string, string> = {
  submitted: "Sent to Wirex",
  retry_scheduled: "Wirex unavailable, retry scheduled",
  failed: "Failed",
  skipped: "Skipped (in progress or done)",
  no_answers: "No answers in Sumsub",
  check_not_saved: "Check not saved (picked again sooner)",
  already_answered: "Already answered",
  error: "Could not read Sumsub",
  sent: "Reminder sent",
};

export function outcomeLabel(outcome: string): string {
  return OUTCOME_LABEL[outcome] ?? outcome;
}

export const ACTION_COPY: Record<
  WirexQuestionnaireAction,
  { title: string; description: string; confirm: string; noun: string }
> = {
  retry: {
    title: "Retry failed sends",
    description:
      "Send again the answers Wirex refused, or that ran out of automatic retries.",
    confirm: "Send again",
    noun: "submissions",
  },
  backfill: {
    title: "Forward answers from Sumsub",
    description:
      "Send Wirex the answers new applicants gave in the Sumsub verification, for users not sent yet.",
    confirm: "Forward answers",
    noun: "users",
  },
  reminders: {
    title: "Send reminders",
    description:
      "Push a reminder to users who have not answered, within the reminder interval and limit.",
    confirm: "Send reminders",
    noun: "users",
  },
};

/** When a conditional section or question is shown, in words; null if always. */
export function describeCondition(
  condition: WirexQuestionnaireCondition | null,
): string | null {
  if (!condition) return null;
  const operator = condition.operator === "notEquals" ? "is not" : "is";
  return `Only when ${condition.sectionId}.${condition.itemId} ${operator} "${condition.value}"`;
}
