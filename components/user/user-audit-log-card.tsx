"use client";

import { useQuery } from "@tanstack/react-query";
import { History, Loader2 } from "lucide-react";

import { getUserAuditLog } from "@/lib/api";
import { auditActionLabel, auditDetail } from "@/lib/audit-actions";
import { formatDateTime } from "@/lib/utils";
import { AdminAuditEntry } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * Every admin action taken on this user — card, cashback, tier trial and
 * account alike — newest first, with who did it, when and why.
 *
 * The card panel keeps its own narrower history; this is the one that answers
 * "what has support done to this account?", including recoveries of a closed
 * account, which used to be done by hand in the database with no record at all.
 */
export default function UserAuditLogCard({ userId }: { userId: string }) {
  const { data, isLoading, isError } = useQuery<{ data: AdminAuditEntry[] }>({
    queryKey: ["user-audit-log", userId],
    queryFn: async () => (await getUserAuditLog(userId)).data,
  });

  const entries = data?.data ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <History className="h-4 w-4 text-gray-400" />
          Admin audit trail
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-4">
            <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          </div>
        ) : isError ? (
          <p className="text-xs text-red-600">
            The audit trail could not be loaded.
          </p>
        ) : entries.length === 0 ? (
          <p className="text-xs text-gray-500">
            No admin has changed anything on this account.
          </p>
        ) : (
          <ul className="space-y-3">
            {entries.map((entry) => {
              const action = auditActionLabel(entry);
              const detail = auditDetail(entry);

              return (
                <li
                  key={entry._id}
                  className="flex flex-col gap-1 border-l-2 border-gray-200 pl-3 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={entry.success ? action.variant : "danger"}>
                      {action.label}
                      {!entry.success && " (failed)"}
                    </Badge>
                    <span
                      className="font-medium text-gray-900"
                      title={entry.adminEmail}
                    >
                      {entry.adminUsername}
                    </span>
                    <span className="text-gray-500">
                      {formatDateTime(entry.createdAt)}
                    </span>
                  </div>
                  {detail && <span className="text-gray-500">{detail}</span>}
                  {entry.reason && (
                    <span className="whitespace-pre-line text-gray-600">
                      “{entry.reason}”
                    </span>
                  )}
                  {entry.error && (
                    <span className="text-red-600">{entry.error}</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
