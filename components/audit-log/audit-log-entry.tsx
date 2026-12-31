"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

import { ChangeList } from "@/components/settings-review/change-list";
import { Badge } from "@/components/ui/badge";
import UserLink from "@/components/user-link";
import {
  auditActionLabel,
  auditAreaLabel,
  auditChanges,
  auditDetail,
} from "@/lib/audit-actions";
import { formatDateTime } from "@/lib/utils";
import type { AuditLogEntry } from "@/types/audit-log";

const TIME: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
};

/** One entry: who, what and when at a glance, with everything recorded behind it. */
export default function AuditLogEntryRow({ entry }: { entry: AuditLogEntry }) {
  const [open, setOpen] = useState(false);
  const action = auditActionLabel(entry);
  const detail = auditDetail(entry);
  const changes = auditChanges(entry);
  // What was acted on, unless it only repeats where the change was made.
  const item = [
    entry.targetType && entry.targetType !== entry.metadata?.area
      ? auditAreaLabel(entry.targetType)
      : null,
    entry.targetId,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <li className="space-y-2 p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={entry.success ? action.variant : "danger"}>
          {action.label}
          {!entry.success && " (failed)"}
        </Badge>
        <span className="font-medium text-gray-900">{entry.adminEmail}</span>
        {entry.targetUserId ? (
          <span className="text-gray-500">
            on{" "}
            <UserLink
              userId={entry.targetUserId}
              username={entry.targetUsername}
            />
          </span>
        ) : null}
        <time
          dateTime={entry.createdAt}
          title={entry.createdAt}
          className="ml-auto text-xs text-gray-500"
        >
          {formatDateTime(entry.createdAt, TIME)}
        </time>
      </div>

      {detail ? <p className="text-gray-700">{detail}</p> : null}
      {item ? <p className="text-xs break-all text-gray-500">{item}</p> : null}
      {entry.reason ? (
        <p className="break-words whitespace-pre-line text-gray-600">
          “{entry.reason}”
        </p>
      ) : null}
      {entry.error ? (
        <p className="break-words text-red-600">{entry.error}</p>
      ) : null}
      {changes.length > 0 && !entry.success ? (
        <p className="font-medium text-gray-700">
          Saved before it failed:
        </p>
      ) : null}
      {changes.length > 0 ? <ChangeList changes={changes} /> : null}

      <button
        type="button"
        onClick={() => setOpen((shown) => !shown)}
        aria-expanded={open}
        className="inline-flex cursor-pointer items-center gap-1 text-xs text-gray-500 hover:text-gray-700"
      >
        {open ? (
          <ChevronDown className="h-3.5 w-3.5" aria-hidden />
        ) : (
          <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        )}
        Everything recorded
      </button>
      {open ? (
        <pre className="max-h-96 overflow-auto rounded-md bg-gray-50 p-3 text-xs break-words whitespace-pre-wrap text-gray-700">
          {JSON.stringify(
            { id: entry.id, action: entry.action, ...entry.metadata },
            null,
            2,
          )}
        </pre>
      ) : null}
    </li>
  );
}
