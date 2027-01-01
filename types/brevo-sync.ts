import type { CohortGroup } from "@/types";

/**
 * Cohorts → Brevo list sync. Mirrors accounts-service's
 * `cohort-snapshots/interfaces/brevo-list-sync.interface.ts`, which is the
 * authority.
 */

/**
 * What a Brevo list is for. `marketing`: only open accounts whose owners
 * agreed to marketing. `service`: every open account, for account notices.
 */
export type BrevoListPurpose = "marketing" | "service";

export interface BrevoListMapping {
  cohortId: string;
  listId: number;
  purpose: BrevoListPurpose;
  enabled: boolean;
}

export interface BrevoListSyncConfig {
  syncEnabled: boolean;
  excludeClosedAccounts: boolean;
  requireMarketingConsent: boolean;
  includeUsersWithoutConsentRecord: boolean;
  removeFromListsOnOptOut: boolean;
  lists: BrevoListMapping[];
}

export type BrevoBooleanSetting = Exclude<keyof BrevoListSyncConfig, "lists">;

export type BrevoContactExclusion =
  | "noEmail"
  | "closed"
  | "noConsent"
  | "noConsentRecord";

export interface BrevoListPlan {
  cohortId: string;
  cohortName: string;
  listId: number;
  purpose: BrevoListPurpose;
  enabled: boolean;
  cohortMembers: number;
  eligible: number;
  excluded: Record<BrevoContactExclusion, number>;
  /** Null when the list was not read (disabled, or Brevo failed). */
  inList: number | null;
  toAdd: number | null;
  toRemove: number | null;
  error?: string;
}

export interface BrevoListSyncRunStatus {
  state: "running" | "succeeded" | "failed" | "partial";
  /** `cron`, or the email of the admin who started it. */
  trigger: string;
  startedAt: string;
  finishedAt: string | null;
  revision: string;
  lists: BrevoListPlan[];
  error?: string;
}

export interface BrevoSyncCohortOption {
  cohortId: string;
  cohortName: string;
  group: CohortGroup;
  active: boolean;
}

export interface BrevoListSyncOverview {
  config: BrevoListSyncConfig;
  revision: string;
  updatedAt: string | null;
  usingDeploymentDefaults: boolean;
  unreadable: boolean;
  cohorts: BrevoSyncCohortOption[];
  lastRun: BrevoListSyncRunStatus | null;
  running: boolean;
}

export interface BrevoListSyncChange {
  field: keyof BrevoListSyncConfig;
  from: unknown;
  to: unknown;
}

export interface BrevoListSyncPreview {
  current: BrevoListSyncConfig;
  proposed: BrevoListSyncConfig;
  changes: BrevoListSyncChange[];
  warnings: string[];
  revision: string;
  confirmation: string;
  impact: BrevoListPlan[];
}

export interface BrevoListSyncRunPreview {
  revision: string;
  confirmation: string;
  impact: BrevoListPlan[];
  warnings: string[];
}

export type BrevoListSyncPatch = Partial<BrevoListSyncConfig>;

export interface BrevoListSyncSaveRequest extends BrevoListSyncPatch {
  reason?: string;
  expectedRevision: string;
  confirmation: string;
}

export interface BrevoListSyncRunRequest {
  reason?: string;
  expectedRevision: string;
  confirmation: string;
}

/** A cohort email export under the rules of a list of `purpose`. */
export interface CohortEmailExport {
  cohortId: string;
  cohortName: string;
  purpose: BrevoListPurpose;
  emails: string[];
  excluded: Record<BrevoContactExclusion, number>;
}
