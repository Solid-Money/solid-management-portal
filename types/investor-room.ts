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
  timeZone: string;
  idleMinutes: number;
  hiddenMinutes: number;
  heartbeatSeconds: number;
  reopenCooldownMinutes: number;
  minSummarySeconds: number;
  previewMinutes: number;
  eventRetentionDays: number;
  maxSecondsPerEvent: number;
}

export type InvestorRoomNumericSetting =
  | "idleMinutes"
  | "hiddenMinutes"
  | "heartbeatSeconds"
  | "reopenCooldownMinutes"
  | "minSummarySeconds"
  | "previewMinutes"
  | "eventRetentionDays"
  | "maxSecondsPerEvent";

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

export interface InvestorRoomLinkStats {
  visits: number;
  lastOpenedAt: string | null;
  totalSeconds: number;
  slideSeconds: Record<string, number>;
  sectionSeconds: Record<string, number>;
  places: number;
  countries: string[];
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
