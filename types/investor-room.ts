/**
 * The investor room (`/admin/v1/investor-room/*`): the deck and data page on
 * investors.solid.xyz, one link per investor, and every visit. Mirrors
 * `libs/common/src/types/investor-room.types.ts` in solid-backend.
 */

export interface InvestorRoomSettingsValues {
  enabled: boolean;
  emailOnOpen: boolean;
  emailOnSummary: boolean;
  emailRecipients: string[];
  slackOnOpen: boolean;
  slackOnSummary: boolean;
  skipAutomated: boolean;
  /** Ask for the visitor's email before the room opens (portal previews never are). */
  requireEmail: boolean;
  /** The team's own visits: an email (`luka@fuse.io`) or a whole domain (`@fuse.io`). */
  internalEmails: string[];
  /** The same by address: an IP or a range (CIDR). */
  internalIps: string[];
  timeZone: string;
  idleMinutes: number;
  hiddenMinutes: number;
  heartbeatSeconds: number;
  reopenCooldownMinutes: number;
  minSummarySeconds: number;
  previewMinutes: number;
  eventRetentionDays: number;
  maxSecondsPerEvent: number;
  rememberEmailDays: number;
}

export type InvestorRoomNumericSetting =
  | "idleMinutes"
  | "hiddenMinutes"
  | "heartbeatSeconds"
  | "reopenCooldownMinutes"
  | "minSummarySeconds"
  | "previewMinutes"
  | "eventRetentionDays"
  | "maxSecondsPerEvent"
  | "rememberEmailDays";

export interface InvestorRoomSettings extends InvestorRoomSettingsValues {
  slackWebhook: { configured: boolean; hint: string | null };
  activeVersionId: string | null;
  version: number;
  updatedBy: string | null;
  updatedAt: string | null;
}

/** What a save sends: only what changed, at the version the form was loaded at. */
export type InvestorRoomSettingsPatch = Partial<InvestorRoomSettingsValues> & {
  expectedVersion: number;
  /** Absent: unchanged; null: removed. */
  slackWebhookUrl?: string | null;
};

export type InvestorRoomLinkStatus = "active" | "revoked" | "expired";

export interface InvestorRoomPerson {
  email: string;
  name?: string;
}

/** One email or IP address a link was opened with: how often, and when last. */
export interface InvestorRoomVisitorTally {
  value: string;
  visits: number;
  lastOpenedAt: string;
}

export interface InvestorRoomLinkStats {
  /** Counted visits: previews, automated browsers and the team's own visits left out. */
  visits: number;
  lastOpenedAt: string | null;
  totalSeconds: number;
  slideSeconds: Record<string, number>;
  sectionSeconds: Record<string, number>;
  places: number;
  countries: string[];
  /** The emails given at the door, most recent first: more than one can mean it was forwarded. */
  emails: InvestorRoomVisitorTally[];
  /** The IP addresses, most recent first. */
  ips: InvestorRoomVisitorTally[];
  live: boolean;
}

export interface InvestorRoomLink {
  id: string;
  url: string;
  investorName: string;
  firm: string | null;
  email: string | null;
  note: string | null;
  expiresAt: string | null;
  muted: boolean;
  status: InvestorRoomLinkStatus;
  createdBy: InvestorRoomPerson;
  createdAt: string;
  revokedAt: string | null;
  revokedBy: InvestorRoomPerson | null;
  stats: InvestorRoomLinkStats;
}

export interface InvestorRoomLinkInput {
  investorName?: string;
  firm?: string | null;
  email?: string | null;
  note?: string | null;
  expiresAt?: string | null;
  muted?: boolean;
}

export interface InvestorRoomNotice {
  at: string;
  outcome: string;
}

export interface InvestorRoomSession {
  id: string;
  linkId: string | null;
  investorName: string | null;
  firm: string | null;
  preview: boolean;
  previewBy: string | null;
  automated: boolean;
  /** The team's own visit (an internal email or IP): not counted, never notified. */
  internal: boolean;
  /** The email given at the room's door (null: a preview, or before the door). */
  email: string | null;
  /** The visitor's IP address (dropped after the retention set in Settings). */
  ip: string | null;
  versionNumber: number | null;
  startedAt: string;
  openedAt: string | null;
  lastActivityAt: string | null;
  endedAt: string | null;
  endReason: "closed" | "hidden" | "idle" | null;
  live: boolean;
  durationSeconds: number;
  visibleSeconds: number;
  reportedSeconds: number | null;
  slideSeconds: Record<string, number>;
  sectionSeconds: Record<string, number>;
  eventCount: number;
  country: string | null;
  device: string | null;
  openNotice: InvestorRoomNotice | null;
  summaryNotice: InvestorRoomNotice | null;
}

export interface InvestorRoomEvent {
  type: string;
  slide: number | null;
  section: string | null;
  seconds: number | null;
  raw: string | null;
  at: string;
}

export interface InvestorRoomSessionDetail extends InvestorRoomSession {
  events: InvestorRoomEvent[];
}

export interface InvestorRoomLinkDetail extends InvestorRoomLink {
  sessions: InvestorRoomSession[];
}

export interface InvestorRoomSessionsQuery {
  linkId?: string;
  includePreviews?: boolean;
  includeAutomated?: boolean;
  /** The team's own visits (an internal email or IP). */
  includeInternal?: boolean;
  limit?: number;
}

export type InvestorRoomEndpointStatus = "set" | "patched" | "missing";

export interface InvestorRoomFile {
  path: string;
  size: number;
  contentType: string;
}

export type InvestorRoomVersionStatus = "active" | "previous" | "draft";

export interface InvestorRoomVersion {
  id: string;
  number: number;
  label: string;
  status: InvestorRoomVersionStatus;
  fileCount: number;
  totalBytes: number;
  slideCount: number;
  endpoint: { status: InvestorRoomEndpointStatus; found: string | null };
  externalOrigins: string[];
  allowedOrigins: string[];
  warnings: string[];
  files: InvestorRoomFile[];
  createdBy: InvestorRoomPerson;
  createdAt: string;
  publishedAt: string | null;
  publishedBy: InvestorRoomPerson | null;
}

export interface InvestorRoomVersionInput {
  label?: string;
  slideCount?: number;
  allowedOrigins?: string[];
}

export interface InvestorRoomUploadedFile {
  path: string;
  key: string;
  size: number;
  contentType: string;
}

export interface InvestorRoomLimits {
  maxFileBytes: number;
  maxFiles: number;
  maxTotalBytes: number;
  allowedExtensions: string[];
}

export interface InvestorRoomOverview {
  roomUrl: string;
  /** What index.html's ROOM.endpoint is set to: relative (`_room/events`), so each visit posts to its own address. */
  endpointUrl: string;
  allowedEmailDomain: string;
  settings: InvestorRoomSettings;
  activeVersion: InvestorRoomVersion | null;
  counts: {
    links: number;
    activeLinks: number;
    visitsLast7Days: number;
    liveNow: number;
  };
  limits: InvestorRoomLimits;
}

export interface InvestorRoomPreviewLink {
  url: string;
  expiresAt: string;
}

export interface InvestorRoomMessagePreview {
  slack: string;
  emailSubject: string;
  emailHtml: string;
}

export interface InvestorRoomNotifyPreview {
  open: InvestorRoomMessagePreview;
  summary: InvestorRoomMessagePreview;
}

export interface InvestorRoomNotifyTestResult {
  channel: "slack" | "email";
  sent: boolean;
  detail: string;
}
