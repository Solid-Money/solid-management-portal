import type {
  TurnkeyOtpFlow,
  TurnkeyOtpSetting,
  TurnkeyOtpSettingField,
  TurnkeyOtpSettingKind,
  TurnkeyOtpUsage,
  TurnkeyOtpWarning,
  UpdateTurnkeyOtpSettings,
} from "@/types";

/**
 * Config → Sign-in codes: turning what the operator typed into the edit the
 * backend previews and saves.
 *
 * A draft holds what each control shows: a boolean for a switch, the text of
 * the field otherwise, and `null` for "clear the dashboard value". Only what
 * differs from the value in force goes into the edit, so toggling a switch
 * twice, or retyping the current value, is not a change.
 */
export type TurnkeyOtpDraft = Partial<
  Record<TurnkeyOtpSettingField, string | boolean | null>
>;

export const FLOW_LABEL: Record<TurnkeyOtpFlow, string> = {
  signup: "Signup",
  recovery: "Passkey recovery",
  generic: "Email change",
};

export const FLOWS: TurnkeyOtpFlow[] = ["signup", "recovery", "generic"];

/** "5 min", "1 h", "90 s", "1 h 30 min". */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds)) return String(seconds);
  if (seconds < 60 || seconds % 60 !== 0) {
    return seconds >= 60
      ? `${Math.floor(seconds / 60)} min ${seconds % 60} s`
      : `${seconds} s`;
  }
  const minutes = seconds / 60;
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** A stored or resolved value, the way a person reads it. */
export function displayValue(
  kind: TurnkeyOtpSettingKind,
  value: string | null | undefined,
): string {
  if (value === null || value === undefined || value.trim() === "") {
    return "none";
  }
  if (kind === "switch") return value === "true" ? "On" : "Off";
  if (kind === "seconds") {
    const seconds = Number(value);
    return Number.isInteger(seconds) ? formatDuration(seconds) : value;
  }
  return value;
}

/** What clearing the dashboard value would hand the setting back to. */
export function fallbackValue(setting: TurnkeyOtpSetting): string {
  return setting.environment ?? setting.publishedDefault ?? "";
}

/** What a switch shows: the draft, else the value in force. */
export function switchShown(
  setting: TurnkeyOtpSetting,
  draft: TurnkeyOtpDraft,
): boolean {
  const edited = draft[setting.field];
  if (edited === null) return fallbackValue(setting) === "true";
  if (typeof edited === "boolean") return edited;
  return setting.effective === "true";
}

/** What a text, URL or seconds field shows: the draft, else the value in force. */
export function textShown(
  setting: TurnkeyOtpSetting,
  draft: TurnkeyOtpDraft,
): string {
  const edited = draft[setting.field];
  if (edited === null) return fallbackValue(setting);
  if (typeof edited === "string") return edited;
  return setting.effective;
}

export interface TurnkeyOtpEditResult {
  edit: UpdateTurnkeyOtpSettings;
  /** Reasons the edit cannot be sent yet, in the operator's words. */
  problems: string[];
}

/**
 * The edit a draft makes against the settings as they now resolve. The
 * backend checks every value again; these checks only save a round trip on
 * the ones a person is most likely to get wrong.
 */
export function buildEdit(
  settings: TurnkeyOtpSetting[],
  draft: TurnkeyOtpDraft,
): TurnkeyOtpEditResult {
  const edit: Record<string, string | number | boolean | null> = {};
  const problems: string[] = [];

  for (const setting of settings) {
    const value = draft[setting.field];
    if (value === undefined) continue;

    const clear = () => {
      // Only a dashboard value can be cleared; anything else is already the
      // environment's (or the default's).
      if (setting.source === "database") edit[setting.field] = null;
    };

    if (value === null) {
      clear();
      continue;
    }

    if (setting.kind === "switch") {
      if (typeof value === "boolean" && value !== (setting.effective === "true")) {
        edit[setting.field] = value;
      }
      continue;
    }

    const text = String(value).trim();
    if (text === "") {
      clear();
      continue;
    }
    if (text === setting.effective) continue;

    if (setting.kind === "seconds") {
      const seconds = Number(text);
      if (!Number.isInteger(seconds)) {
        problems.push(`${setting.label} must be a whole number of seconds.`);
        continue;
      }
      if (
        (setting.min !== undefined && seconds < setting.min) ||
        (setting.max !== undefined && seconds > setting.max)
      ) {
        problems.push(
          `${setting.label} must be between ${formatDuration(setting.min ?? 0)} and ${formatDuration(setting.max ?? seconds)}.`,
        );
        continue;
      }
      edit[setting.field] = seconds;
      continue;
    }

    if (setting.kind === "url" && !/^https:\/\/\S+$/i.test(text)) {
      problems.push(`${setting.label} must be an https URL.`);
      continue;
    }

    edit[setting.field] = text;
  }

  return { edit: edit as UpdateTurnkeyOtpSettings, problems };
}

/** Whether the counts were read. Unreadable counts are unknown, not zero. */
export function usageMeasured(usage: TurnkeyOtpUsage): boolean {
  return usage.available !== false;
}

/**
 * Share of codes sent as typed by an older app build, or null with no codes
 * or when the counts could not be read.
 */
export function olderBuildShare(usage: TurnkeyOtpUsage): number | null {
  if (!usageMeasured(usage)) return null;
  const { encrypted, bridged, refused } = usage.totals;
  const total = encrypted + bridged + refused;
  return total ? (bridged + refused) / total : null;
}

/** "12%", "<1%" (some, but under one percent), "0%". */
export function formatShare(share: number | null): string {
  if (share === null) return "—";
  if (share > 0 && share < 0.01) return "<1%";
  return `${Math.round(share * 100)}%`;
}

/** The warnings that ask for a second look before saving. */
export function criticalWarnings(
  warnings: TurnkeyOtpWarning[],
): TurnkeyOtpWarning[] {
  return warnings.filter((warning) => warning.level === "critical");
}
