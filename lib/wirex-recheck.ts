import type { WirexRecheckConfig } from "@/types";

/**
 * How long a user has waited on Wirex, for the list on Config → General:
 * 45 -> "45 min", 95 -> "1 h 35 min", 3000 -> "2 d 2 h". Null reads "—".
 */
export function formatWaitMinutes(minutes: number | null): string {
  if (minutes === null || !Number.isFinite(minutes) || minutes < 0) return "—";
  const whole = Math.floor(minutes);
  if (whole < 60) return `${whole} min`;
  const hours = Math.floor(whole / 60);
  if (hours < 24) {
    const rest = whole % 60;
    return rest ? `${hours} h ${rest} min` : `${hours} h`;
  }
  const days = Math.floor(hours / 24);
  const restHours = hours % 24;
  return restHours ? `${days} d ${restHours} h` : `${days} d`;
}

/** The wording used when a save says it was not audited but gives none. */
const UNAUDITED_SAVE =
  "The settings were saved, but the audit entry could not be written; note this change on the ticket.";

/**
 * What to keep on screen after a Wirex re-check settings save: the server's
 * warning, or ours when it says the saved edit has no audit entry but gives
 * no wording. Null when the save leaves nothing for the admin to do.
 */
export function settingsSaveWarning(
  saved: Pick<WirexRecheckConfig, "auditRecorded" | "warning">,
): string | null {
  if (saved.warning) return saved.warning;
  return saved.auditRecorded === false ? UNAUDITED_SAVE : null;
}
