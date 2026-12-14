import type {
  InvestorRoomEndpointStatus,
  InvestorRoomLimits,
  InvestorRoomLinkStatus,
  InvestorRoomNumericSetting,
  InvestorRoomSettings,
  InvestorRoomSettingsValues,
  InvestorRoomVersionStatus,
} from "@/types/investor-room";

/**
 * The investor room page's pure logic: labels, the settings form's fields and
 * bounds (the backend checks the same ones), what changed in a save, and
 * which files of an upload go up.
 */

/** "6m 12s", "1h 4m", "45s". The same wording as the Slack and email notices. */
export function formatSeconds(total: number): string {
  const seconds = Math.max(0, Math.round(total));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    const rest = seconds % 60;
    return rest ? `${minutes}m ${rest}s` : `${minutes}m`;
  }
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  return restMinutes ? `${hours}h ${restMinutes}m` : `${hours}h`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const LINK_STATUS_LABEL: Record<InvestorRoomLinkStatus, string> = {
  active: "Active",
  revoked: "Revoked",
  expired: "Expired",
};

export const LINK_STATUS_VARIANT: Record<
  InvestorRoomLinkStatus,
  "success" | "danger" | "muted"
> = {
  active: "success",
  revoked: "danger",
  expired: "muted",
};

export const VERSION_STATUS_LABEL: Record<InvestorRoomVersionStatus, string> = {
  active: "Live",
  previous: "Earlier",
  draft: "Draft",
};

export const VERSION_STATUS_VARIANT: Record<
  InvestorRoomVersionStatus,
  "success" | "muted" | "warning"
> = {
  active: "success",
  previous: "muted",
  draft: "warning",
};

export const ENDPOINT_STATUS_LABEL: Record<InvestorRoomEndpointStatus, string> = {
  set: "Already posts to the room",
  patched: "Pointed at the room on upload",
  missing: "Not found in index.html",
};

/** Slides in deck order, every slide of the deck shown (0s for one never viewed). */
export function slideRows(
  slideSeconds: Record<string, number>,
  slideCount: number,
): Array<{ slide: string; seconds: number }> {
  const keys = new Set(
    Object.entries(slideSeconds)
      .filter(([, seconds]) => seconds > 0)
      .map(([slide]) => slide),
  );
  for (let n = 1; n <= slideCount; n++) keys.add(String(n));
  return [...keys]
    .sort((a, b) => Number(a) - Number(b))
    .map((slide) => ({ slide, seconds: slideSeconds[slide] ?? 0 }));
}

/** The slide looked at longest, e.g. "Slide 7 · 1m 2s", or null. */
export function topSlide(slideSeconds: Record<string, number>): string | null {
  const [best] = Object.entries(slideSeconds).sort((a, b) => b[1] - a[1]);
  return best && best[1] > 0 ? `Slide ${best[0]} · ${formatSeconds(best[1])}` : null;
}

export function sectionRows(
  sectionSeconds: Record<string, number>,
): Array<{ section: string; seconds: number }> {
  return Object.entries(sectionSeconds)
    .filter(([, seconds]) => seconds > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([section, seconds]) => ({ section, seconds }));
}

// ---- Settings ---------------------------------------------------------------

export interface NumericField {
  key: InvestorRoomNumericSetting;
  label: string;
  unit: string;
  help: string;
  min: number;
  max: number;
}

/** The same bounds as `INVESTOR_ROOM_SETTING_BOUNDS` in solid-backend. */
export const NUMERIC_FIELDS: NumericField[] = [
  {
    key: "idleMinutes",
    label: "End a visit after",
    unit: "minutes quiet",
    help: "Closing a laptop sends nothing, so a visit ends once nothing has been heard from it for this long. Its summary goes out then.",
    min: 1,
    max: 240,
  },
  {
    key: "hiddenMinutes",
    label: "End a visit once the page is out of view for",
    unit: "minutes",
    help: "Switching to another tab or locking the phone puts the page out of view. Back within this time, it's the same visit; away longer, the visit has ended and its summary goes out.",
    min: 1,
    max: 240,
  },
  {
    key: "heartbeatSeconds",
    label: "Heartbeat every",
    unit: "seconds",
    help: "How often an open page tells the room it is still in front. It is what measures the time on the page. 0 = only on open, on return and on close.",
    min: 0,
    max: 300,
  },
  {
    key: "reopenCooldownMinutes",
    label: "Don't repeat an open notice within",
    unit: "minutes",
    help: "An investor reloading or coming back soon after doesn't notify again. The visit is still recorded, and still gets its summary. 0 = notify every open.",
    min: 0,
    max: 1440,
  },
  {
    key: "minSummarySeconds",
    label: "Skip summaries shorter than",
    unit: "seconds",
    help: "A visit shorter than this (opened and closed at once) gets no summary.",
    min: 0,
    max: 3600,
  },
  {
    key: "previewMinutes",
    label: "Preview links last",
    unit: "minutes",
    help: "How long a preview link from this page keeps working.",
    min: 5,
    max: 1440,
  },
  {
    key: "eventRetentionDays",
    label: "Keep event logs and IP addresses for",
    unit: "days",
    help: "The page's events as they arrived (a visit's log) and each visit's IP address. Visits, their totals and emails are kept for good.",
    min: 1,
    max: 3650,
  },
  {
    key: "maxSecondsPerEvent",
    label: "Cap one slide or section event at",
    unit: "seconds",
    help: "A tab left open overnight can't add hours to one slide.",
    min: 60,
    max: 86400,
  },
  {
    key: "rememberEmailDays",
    label: "Remember the email on the device for",
    unit: "days",
    help: "A visitor who gave their email isn't asked again on that device for this long. 0 = asked every time a link is opened.",
    min: 0,
    max: 365,
  },
];

/** Internal emails and IP rules: at most this many of each (as solid-backend). */
export const MAX_INTERNAL = 100;

export const SETTING_LABELS: Record<keyof InvestorRoomSettingsValues | "slackWebhookUrl", string> = {
  enabled: "Room open to investors",
  emailOnOpen: "Email when opened",
  emailOnSummary: "Email the summary",
  emailRecipients: "Email recipients",
  slackOnOpen: "Slack when opened",
  slackOnSummary: "Slack the summary",
  skipAutomated: "Stay quiet about automated browsers",
  requireEmail: "Ask for an email before the room opens",
  internalEmails: "Internal emails",
  internalIps: "Internal IP addresses",
  timeZone: "Time zone in emails",
  slackWebhookUrl: "Slack webhook",
  ...Object.fromEntries(NUMERIC_FIELDS.map((field) => [field.key, field.label])),
} as Record<keyof InvestorRoomSettingsValues | "slackWebhookUrl", string>;

/** The form's working copy: the settings, plus a webhook being typed (blank = keep). */
export interface SettingsDraft extends InvestorRoomSettingsValues {
  slackWebhookUrl: string;
  removeWebhook: boolean;
}

/**
 * The door's settings as solid-backend defaults them, for settings read from
 * a backend that doesn't send them yet (deployed after this page).
 */
const DOOR_DEFAULTS = {
  requireEmail: true,
  rememberEmailDays: 90,
} as const;

export function draftOf(settings: InvestorRoomSettings): SettingsDraft {
  return {
    enabled: settings.enabled,
    emailOnOpen: settings.emailOnOpen,
    emailOnSummary: settings.emailOnSummary,
    emailRecipients: [...settings.emailRecipients],
    slackOnOpen: settings.slackOnOpen,
    slackOnSummary: settings.slackOnSummary,
    skipAutomated: settings.skipAutomated,
    requireEmail: settings.requireEmail ?? DOOR_DEFAULTS.requireEmail,
    internalEmails: [...(settings.internalEmails ?? [])],
    internalIps: [...(settings.internalIps ?? [])],
    timeZone: settings.timeZone,
    idleMinutes: settings.idleMinutes,
    hiddenMinutes: settings.hiddenMinutes,
    heartbeatSeconds: settings.heartbeatSeconds,
    reopenCooldownMinutes: settings.reopenCooldownMinutes,
    minSummarySeconds: settings.minSummarySeconds,
    previewMinutes: settings.previewMinutes,
    eventRetentionDays: settings.eventRetentionDays,
    maxSecondsPerEvent: settings.maxSecondsPerEvent,
    rememberEmailDays: settings.rememberEmailDays ?? DOOR_DEFAULTS.rememberEmailDays,
    slackWebhookUrl: "",
    removeWebhook: false,
  };
}

export interface SettingChange {
  key: keyof InvestorRoomSettingsValues | "slackWebhookUrl";
  label: string;
  from: string;
  to: string;
}

function show(value: unknown, key?: string): string {
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (Array.isArray(value))
    return value.length ? value.join(", ") : key === "emailRecipients" ? "nobody" : "none";
  return String(value);
}

/** What a save would change, from → to, for the confirmation; and the patch to send. */
export function settingsChanges(
  settings: InvestorRoomSettings,
  draft: SettingsDraft,
): { changes: SettingChange[]; patch: Partial<InvestorRoomSettingsValues> & { slackWebhookUrl?: string | null } } {
  const changes: SettingChange[] = [];
  const patch: Partial<InvestorRoomSettingsValues> & { slackWebhookUrl?: string | null } = {};
  // Compared with the form as loaded (defaults filled in), so a field the
  // backend doesn't send yet is no change.
  const loaded = draftOf(settings);
  const keys = Object.keys(loaded).filter(
    (key) => key !== "slackWebhookUrl" && key !== "removeWebhook",
  ) as Array<keyof InvestorRoomSettingsValues>;
  for (const key of keys) {
    const before = loaded[key];
    const after = draft[key];
    const same =
      Array.isArray(before) && Array.isArray(after)
        ? before.length === after.length && before.every((v, i) => v === after[i])
        : before === after;
    if (same) continue;
    (patch as Record<string, unknown>)[key] = after;
    changes.push({ key, label: SETTING_LABELS[key], from: show(before, key), to: show(after, key) });
  }
  const typed = draft.slackWebhookUrl.trim();
  if (draft.removeWebhook && settings.slackWebhook.configured) {
    patch.slackWebhookUrl = null;
    changes.push({
      key: "slackWebhookUrl",
      label: SETTING_LABELS.slackWebhookUrl,
      from: `set (${settings.slackWebhook.hint ?? "…"})`,
      to: "removed",
    });
  } else if (typed) {
    patch.slackWebhookUrl = typed;
    changes.push({
      key: "slackWebhookUrl",
      label: SETTING_LABELS.slackWebhookUrl,
      from: settings.slackWebhook.configured ? `set (${settings.slackWebhook.hint ?? "…"})` : "not set",
      to: `new (…${typed.slice(-4)})`,
    });
  }
  return { changes, patch };
}

/** Problems that stop a save, worded for the admin. Empty when it can be saved. */
export function settingsProblems(draft: SettingsDraft, allowedDomain: string): string[] {
  const problems: string[] = [];
  for (const field of NUMERIC_FIELDS) {
    const value = draft[field.key];
    if (!Number.isInteger(value) || value < field.min || value > field.max)
      problems.push(`${field.label}: a whole number from ${field.min} to ${field.max}.`);
  }
  const outside = draft.emailRecipients.filter((e) => !e.endsWith(`@${allowedDomain}`));
  if (outside.length)
    problems.push(`Only @${allowedDomain} addresses can get these emails: ${outside.join(", ")}.`);
  const typed = draft.slackWebhookUrl.trim();
  if (typed && !isSlackWebhook(typed))
    problems.push("The Slack webhook must start with https://hooks.slack.com/.");
  const wrongEmails = draft.internalEmails.filter((rule) => !isInternalEmailRule(rule));
  if (wrongEmails.length)
    problems.push(`Internal emails are an address or a domain (@fuse.io): ${wrongEmails.join(", ")}.`);
  const wrongIps = draft.internalIps.filter((rule) => !isIpRule(rule));
  if (wrongIps.length) problems.push(`Not an IP address or a range: ${wrongIps.join(", ")}.`);
  if (draft.internalEmails.length > MAX_INTERNAL || draft.internalIps.length > MAX_INTERNAL)
    problems.push(`At most ${MAX_INTERNAL} internal emails and ${MAX_INTERNAL} IP rules.`);
  return problems;
}

/** An internal email: an address (`luka@fuse.io`) or a whole domain (`@fuse.io`). */
export function isInternalEmailRule(value: string): boolean {
  return /^[^\s@]*@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
}

function isIpv4(value: string): boolean {
  const parts = value.split(".");
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

function isIpv6(value: string): boolean {
  if (!/^[0-9a-f:.]+$/i.test(value) || !value.includes(":")) return false;
  try {
    // The URL parser knows IPv6 (and the IPv4 it can end with).
    return new URL(`http://[${value}]/`).hostname.length > 2;
  } catch {
    return false;
  }
}

/** An IP address or a range (CIDR: `203.0.113.0/24`, `2001:db8::/32`), as the backend checks. */
export function isIpRule(value: string): boolean {
  const [address, prefix, extra] = value.trim().split("/");
  if (extra !== undefined) return false;
  const max = isIpv4(address) ? 32 : isIpv6(address) ? 128 : 0;
  if (!max) return false;
  return prefix === undefined || (/^\d{1,3}$/.test(prefix) && Number(prefix) <= max);
}

export function isSlackWebhook(url: string): boolean {
  return /^https:\/\/hooks\.slack\.com\/(services|workflows|triggers)\/[A-Za-z0-9_/-]{10,250}$/.test(url);
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** Every IANA time zone the browser knows, UTC first. */
export function timeZones(current: string): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (key: string) => string[] };
  const zones = intl.supportedValuesOf?.("timeZone") ?? [];
  return [...new Set(["UTC", current, ...zones])];
}

// ---- Uploads ----------------------------------------------------------------

export interface PickedFile {
  /** As it was in the zip or folder. */
  path: string;
  size: number;
  read: () => Promise<Blob>;
}

export interface SkippedFile {
  path: string;
  reason: string;
  /**
   * Left out only because the page is over the room's total size or file
   * count (the zip reader stops unpacking there): the upload can't go ahead.
   */
  over?: { limit: "total" | "count"; size: number };
}

export interface PreparedUpload {
  files: Array<PickedFile & { uploadPath: string }>;
  skipped: SkippedFile[];
  totalBytes: number;
  /** Why it can't be uploaded at all, or null. */
  problem: string | null;
}

const JUNK = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)(\/|$)|(^|\/)\._/i;

/** macOS and Windows debris: left out without a mention. */
export function isJunkPath(path: string): boolean {
  return JUNK.test(path.replace(/\\/g, "/"));
}

function extensionOf(path: string): string {
  const name = path.split("/").pop() ?? "";
  return name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
}

/**
 * Why a file is left out on its type or size alone, or null. Checked on a
 * zip's directory before anything is decompressed, and again on every file.
 */
export function earlySkipReason(path: string, size: number, limits: InvestorRoomLimits): string | null {
  const ext = extensionOf(path);
  if (!limits.allowedExtensions.some((allowed) => allowed.toLowerCase() === ext))
    return `.${ext || "?"} isn't served`;
  if (size > limits.maxFileBytes) return `over ${formatBytes(limits.maxFileBytes)}`;
  return null;
}

/** A path as uploaded: forward slashes, no leading `./` or `/`. */
export function cleanPath(path: string): string {
  return path.replace(/\\/g, "/").replace(/^\.?\/+/, "");
}

/** A hidden file or folder anywhere in the path (and `..`): never part of a page. */
export function isHiddenPath(path: string): boolean {
  return cleanPath(path)
    .split("/")
    .some((segment) => segment.startsWith(".") || segment === "..");
}

/** Why a file at this path (as it would be uploaded) is left out, or null. */
export function excludedReason(uploadPath: string): string | null {
  if (isHiddenPath(uploadPath)) return "hidden file";
  if (uploadPath.split("/")[0] === "_room") return "the room's own folder name";
  if (uploadPath.length > 200) return "path too long";
  return null;
}

/**
 * The folder a zip or folder wraps the page in (`investor-room/`), dropped
 * from every path: one top-level folder around everything, with index.html
 * inside it. '' when there is none. `paths` are cleaned, junk left out.
 */
export function wrappingFolder(paths: string[]): string {
  const tops = new Set(paths.map((path) => path.split("/")[0]));
  const wrapped =
    tops.size === 1 &&
    paths.every((path) => path.includes("/")) &&
    paths.some((path) => /^[^/]+\/index\.html?$/i.test(path));
  return wrapped ? `${[...tops][0]}/` : "";
}

/** A path inside the page: the wrapping folder dropped. */
export function inPage(path: string, prefix: string): string {
  const clean = cleanPath(path);
  return clean.startsWith(prefix) ? clean.slice(prefix.length) : clean;
}

/**
 * Which files of a zip or folder go up, and under which path. A zip of a
 * folder (`investor-room/index.html`) loses the folder, so index.html is at
 * the top; macOS and Windows debris, hidden files and unserved types are left
 * out and listed (with any the zip reader already left out, `skippedEarly`).
 */
export function prepareUpload(
  picked: PickedFile[],
  limits: InvestorRoomLimits,
  skippedEarly: PreparedUpload["skipped"] = [],
): PreparedUpload {
  const skipped: PreparedUpload["skipped"] = [...skippedEarly];
  const candidates = picked.filter((file) => {
    const path = cleanPath(file.path);
    if (!path || path.endsWith("/")) return false;
    if (isJunkPath(path)) return false;
    return true;
  });
  const normalized = candidates.map((file) => ({ ...file, clean: cleanPath(file.path) }));
  // One folder around everything, and index.html inside it: drop the folder.
  // "Everything" includes whatever the zip reader left out before unpacking
  // (its type, size, a hidden name, the limits), so a zip is read exactly as
  // the same files picked as a folder would be.
  const prefix = wrappingFolder([
    ...normalized.map((f) => f.clean),
    ...skippedEarly.map((file) => cleanPath(file.path)).filter((path) => path && !isJunkPath(path)),
  ]);
  const files: PreparedUpload["files"] = [];
  for (const file of normalized) {
    const uploadPath = file.clean.slice(prefix.length);
    const excluded = excludedReason(uploadPath);
    const early = earlySkipReason(uploadPath, file.size, limits);
    if (excluded) skipped.push({ path: file.path, reason: excluded });
    else if (early) skipped.push({ path: file.path, reason: early });
    else files.push({ ...file, uploadPath });
  }
  files.sort((a, b) => a.uploadPath.localeCompare(b.uploadPath, undefined, { numeric: true }));
  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
  // What the page really is, counting the files the zip reader left out for
  // being over the limits (those that would have gone up): a zip over them
  // is refused, as the same folder would be, never uploaded in part.
  const over = skippedEarly.filter((file) => file.over && !excludedReason(inPage(file.path, prefix)));
  const fileCount = files.length + over.length;
  const pageBytes = totalBytes + over.reduce((sum, file) => sum + (file.over?.size ?? 0), 0);
  let problem: string | null = null;
  if (fileCount > limits.maxFiles)
    problem = `That is ${fileCount} files; the room takes at most ${limits.maxFiles}.`;
  else if (pageBytes > limits.maxTotalBytes)
    problem = `That is ${formatBytes(pageBytes)}; the room takes at most ${formatBytes(limits.maxTotalBytes)}.`;
  else if (over.length)
    problem = `${over.length} file${over.length === 1 ? " wasn't" : "s weren't"} read to stay within the room's limits; remove what isn't part of the page and try again.`;
  else if (!files.some((f) => /^index\.html?$/i.test(f.uploadPath)))
    problem = "There is no index.html at the top of the zip or folder.";
  return { files, skipped, totalBytes, problem };
}
