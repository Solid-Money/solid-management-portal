/** One entry of the admin audit log, as `GET /admin/v1/audit-log` gives it. */
export interface AuditLogEntry {
  id: string;
  action: string;
  adminEmail: string;
  adminUsername: string;
  targetUserId: string | null;
  targetUsername: string | null;
  /** What was acted on, when it was not a user. */
  targetType: string | null;
  targetId: string | null;
  reason: string | null;
  success: boolean;
  error: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AuditLogPage {
  entries: AuditLogEntry[];
  /** Null on the last page. */
  nextCursor: string | null;
}

/** What there is to filter by. */
export interface AuditLogFilterOptions {
  admins: string[];
  actions: string[];
  areas: string[];
}
