"use client";

import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Loader2, RefreshCw, X } from "lucide-react";

import AuditLogEntryRow from "@/components/audit-log/audit-log-entry";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuditLog, useAuditLogFilterOptions } from "@/hooks/use-audit-log";
import { auditActionName, auditAreaLabel } from "@/lib/audit-actions";
import {
  NO_FILTERS,
  filterProblem,
  filtersFromParams,
  hasFilters,
  paramsFromFilters,
  type AuditLogFilters,
} from "@/lib/audit-log";

/** A select cannot hold an empty value, so "no filter" has a name. */
const ANY = "any";

function FilterSelect({
  id,
  label,
  value,
  any,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  any: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  // A linked filter shows even before (or without) an entry that offers it.
  const known = options.some((option) => option.value === value);
  const shown =
    value && !known ? [{ value, label: value }, ...options] : options;
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs text-gray-500">
        {label}
      </Label>
      <Select
        value={value || ANY}
        onValueChange={(next) => onChange(next === ANY ? "" : next)}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY}>{any}</SelectItem>
          {shown.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

const byLabel = (a: { label: string }, b: { label: string }) =>
  a.label.localeCompare(b.label);

/** The whole admin audit log, filtered by the address bar so a view can be shared. */
export default function AuditLog() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const filters = filtersFromParams(params);
  const [typedUser, setTypedUser] = useState(filters.user);
  // The address bar can change under the box: back, forward, a shared link.
  const [appliedUser, setAppliedUser] = useState(filters.user);
  if (appliedUser !== filters.user) {
    setAppliedUser(filters.user);
    setTypedUser(filters.user);
  }

  const problem = filterProblem(filters);
  const log = useAuditLog(filters);
  const { data: options } = useAuditLogFilterOptions();
  const entries = log.data?.pages.flatMap((page) => page.entries) ?? [];

  const apply = (next: Partial<AuditLogFilters>) => {
    const query = paramsFromFilters({ ...filters, ...next });
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-gray-200 bg-white p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <FilterSelect
            id="audit-admin"
            label="Who"
            any="Any admin"
            value={filters.admin}
            options={(options?.admins ?? []).map((email) => ({
              value: email,
              label: email,
            }))}
            onChange={(admin) => apply({ admin })}
          />
          <FilterSelect
            id="audit-area"
            label="Part of the portal"
            any="Any part"
            value={filters.area}
            options={(options?.areas ?? [])
              .map((area) => ({ value: area, label: auditAreaLabel(area) }))
              .sort(byLabel)}
            onChange={(area) => apply({ area })}
          />
          <FilterSelect
            id="audit-action"
            label="Action"
            any="Any action"
            value={filters.action}
            options={(options?.actions ?? [])
              .map((action) => ({
                value: action,
                label: auditActionName(action),
              }))
              .sort(byLabel)}
            onChange={(action) => apply({ action })}
          />
          <FilterSelect
            id="audit-result"
            label="Result"
            any="Worked or failed"
            value={filters.result}
            options={[
              { value: "ok", label: "Worked" },
              { value: "failed", label: "Failed" },
            ]}
            onChange={(result) =>
              apply({ result: result as AuditLogFilters["result"] })
            }
          />
          <div className="space-y-1">
            <Label htmlFor="audit-from" className="text-xs text-gray-500">
              From
            </Label>
            <Input
              id="audit-from"
              type="date"
              value={filters.from}
              max={filters.to || undefined}
              onChange={(event) => apply({ from: event.target.value })}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="audit-to" className="text-xs text-gray-500">
              To (included)
            </Label>
            <Input
              id="audit-to"
              type="date"
              value={filters.to}
              min={filters.from || undefined}
              onChange={(event) => apply({ to: event.target.value })}
            />
          </div>
          <form
            className="space-y-1 lg:col-span-2"
            onSubmit={(event) => {
              event.preventDefault();
              apply({ user: typedUser.trim() });
            }}
          >
            <Label htmlFor="audit-user" className="text-xs text-gray-500">
              Done to this user (user ID)
            </Label>
            <div className="flex gap-2">
              <Input
                id="audit-user"
                value={typedUser}
                onChange={(event) => setTypedUser(event.target.value)}
              />
              <Button type="submit" variant="outline">
                Find
              </Button>
            </div>
          </form>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <p className="text-xs text-red-600" role="status">
            {problem}
          </p>
          <div className="flex gap-2">
            {hasFilters(filters) ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setTypedUser("");
                  apply(NO_FILTERS);
                }}
              >
                <X /> Clear filters
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              disabled={log.isFetching || problem !== null}
              onClick={() => void log.refetch()}
            >
              <RefreshCw className={log.isFetching ? "animate-spin" : ""} />
              Refresh
            </Button>
          </div>
        </div>
      </div>

      {problem ? null : log.isPending ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        </div>
      ) : log.isError && entries.length === 0 ? (
        <p className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          The audit log could not be loaded. Use Refresh to try again.
        </p>
      ) : entries.length === 0 ? (
        <p className="rounded-lg border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
          {hasFilters(filters)
            ? "No entry matches these filters."
            : "Nothing recorded yet."}
        </p>
      ) : (
        <>
          <ul
            className={`divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white ${
              log.isPlaceholderData ? "opacity-50" : ""
            }`}
          >
            {entries.map((entry) => (
              <AuditLogEntryRow key={entry.id} entry={entry} />
            ))}
          </ul>
          {log.isError ? (
            <p
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800"
            >
              {log.isFetchNextPageError
                ? "Older entries could not be loaded. Use Load more to try again."
                : "The audit log could not be refreshed, so newer entries may be missing. Use Refresh to try again."}
            </p>
          ) : null}
          {log.hasNextPage ? (
            <div className="flex justify-center">
              <Button
                variant="outline"
                disabled={log.isFetching}
                onClick={() => void log.fetchNextPage()}
              >
                {log.isFetchingNextPage ? (
                  <Loader2 className="animate-spin" />
                ) : null}
                Load more
              </Button>
            </div>
          ) : (
            <p className="text-center text-xs text-gray-400">
              That is the whole log for these filters.
            </p>
          )}
        </>
      )}
    </div>
  );
}
