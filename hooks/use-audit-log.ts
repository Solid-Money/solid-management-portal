"use client";

import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";

import { useAuth } from "@/components/auth-provider";
import { getAuditLog, getAuditLogFilterOptions } from "@/lib/api";
import {
  auditLogQuery,
  filterProblem,
  type AuditLogFilters,
} from "@/lib/audit-log";

export const AUDIT_LOG_KEYS = {
  list: (filters: AuditLogFilters) => ["audit-log", "list", filters] as const,
  options: ["audit-log", "options"] as const,
};

/** The log, newest first, a page at a time. */
export function useAuditLog(filters: AuditLogFilters) {
  const { user } = useAuth();
  return useInfiniteQuery({
    queryKey: AUDIT_LOG_KEYS.list(filters),
    queryFn: async ({ pageParam }) =>
      (await getAuditLog(auditLogQuery(filters, pageParam))).data,
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: !!user && filterProblem(filters) === null,
    placeholderData: keepPreviousData,
  });
}

/** The admins, actions and areas the log has entries for. */
export function useAuditLogFilterOptions() {
  const { user } = useAuth();
  return useQuery({
    queryKey: AUDIT_LOG_KEYS.options,
    queryFn: async () => (await getAuditLogFilterOptions()).data,
    enabled: !!user,
    staleTime: 5 * 60_000,
  });
}
