/** The Audit log page's filters: the URL they live in and the query they make. */

export interface AuditLogFilters {
  admin: string;
  action: string;
  area: string;
  result: "" | "ok" | "failed";
  user: string;
  /** Calendar days, `YYYY-MM-DD`, both included. */
  from: string;
  to: string;
}

export const NO_FILTERS: AuditLogFilters = {
  admin: "",
  action: "",
  area: "",
  result: "",
  user: "",
  from: "",
  to: "",
};

const FIELDS = Object.keys(NO_FILTERS) as (keyof AuditLogFilters)[];

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const USER_ID = /^[a-f0-9]{24}$/i;

/** Midnight at the start of a day, in the reader's own time zone. */
const startOf = (day: string, plusDays = 0): Date | null => {
  if (!DAY.test(day)) return null;
  const [year, month, date] = day.split("-").map(Number);
  const start = new Date(year, month - 1, date);
  // 2026-02-31 would quietly become a day in March.
  if (start.getMonth() !== month - 1) return null;
  return new Date(year, month - 1, date + plusDays);
};

/** Filters from a link; anything it cannot mean is dropped. */
export function filtersFromParams(params: {
  get(name: string): string | null;
}): AuditLogFilters {
  const read = (name: string) => params.get(name)?.trim() ?? "";
  const result = read("result");
  const day = (name: string) => (startOf(read(name)) ? read(name) : "");
  return {
    admin: read("admin"),
    action: read("action"),
    area: read("area"),
    result: result === "ok" || result === "failed" ? result : "",
    user: read("user"),
    from: day("from"),
    to: day("to"),
  };
}

/** The same filters as a link's query, without the ones that are not set. */
export function paramsFromFilters(filters: AuditLogFilters): string {
  const params = new URLSearchParams();
  for (const field of FIELDS) {
    if (filters[field]) params.set(field, filters[field]);
  }
  return params.toString();
}

export const hasFilters = (filters: AuditLogFilters): boolean =>
  FIELDS.some((field) => filters[field] !== "");

/** Why these filters cannot be asked for, or null. */
export function filterProblem({
  user,
  from,
  to,
}: AuditLogFilters): string | null {
  if (user && !USER_ID.test(user)) {
    return "A user ID is 24 letters and digits. Copy it from the address of the user's page.";
  }
  const start = startOf(from);
  const end = startOf(to);
  if (start && end && start > end) {
    return "The first day is after the last.";
  }
  return null;
}

/** What the API is asked, with days as times: the last day is counted whole. */
export function auditLogQuery(
  filters: AuditLogFilters,
  cursor: string | null,
): Record<string, string> {
  const query: Record<string, string | undefined> = {
    adminEmail: filters.admin,
    action: filters.action,
    area: filters.area,
    success: filters.result && String(filters.result === "ok"),
    targetUserId: filters.user,
    from: startOf(filters.from)?.toISOString(),
    to: startOf(filters.to, 1)?.toISOString(),
    cursor: cursor ?? undefined,
  };
  return Object.fromEntries(
    Object.entries(query).filter((entry): entry is [string, string] =>
      Boolean(entry[1]),
    ),
  );
}
