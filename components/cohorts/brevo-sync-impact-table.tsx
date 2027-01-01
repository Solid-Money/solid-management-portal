"use client";

import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BREVO_EXCLUSION_LABELS,
  BREVO_PURPOSE_LABELS,
  totalExcluded,
} from "@/lib/brevo-sync";
import type {
  BrevoContactExclusion,
  BrevoListPlan,
} from "@/types/brevo-sync";

const EXCLUSION_ORDER: BrevoContactExclusion[] = [
  "closed",
  "noConsent",
  "noConsentRecord",
  "noEmail",
];

function count(value: number | null): string {
  return value === null ? "—" : value.toLocaleString("en-US");
}

/**
 * What a sync would do (or did) to each list: who belongs on it, who is left
 * off and why, and how many addresses it adds and removes. Shared by the
 * settings preview, the run preview and the last run.
 */
export function BrevoSyncImpactTable({
  plans,
  mode,
}: {
  plans: BrevoListPlan[];
  /** `preview` says "will"; `result` reports what a run did. */
  mode: "preview" | "result";
}) {
  if (plans.length === 0) {
    return (
      <p className="rounded-md border border-dashed px-3 py-4 text-center text-sm text-gray-500">
        No lists are synced.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>List</TableHead>
            <TableHead>Cohort</TableHead>
            <TableHead className="text-right">Belong on it</TableHead>
            <TableHead>Left off</TableHead>
            {mode === "preview" && (
              <TableHead className="text-right">On it now</TableHead>
            )}
            <TableHead className="text-right">
              {mode === "preview" ? "Will add" : "Added"}
            </TableHead>
            <TableHead className="text-right">
              {mode === "preview" ? "Will remove" : "Removed"}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {plans.map((plan) => (
            <TableRow key={`${plan.listId}-${plan.cohortId}`}>
              <TableCell className="align-top">
                <div className="font-medium">#{plan.listId}</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  <Badge
                    variant={plan.purpose === "service" ? "warning" : "info"}
                  >
                    {BREVO_PURPOSE_LABELS[plan.purpose].label}
                  </Badge>
                  {!plan.enabled && <Badge variant="muted">Paused</Badge>}
                </div>
              </TableCell>
              <TableCell className="align-top">
                <div>{plan.cohortName}</div>
                <div className="text-xs text-gray-500">
                  {plan.cohortMembers.toLocaleString("en-US")} members
                </div>
                {plan.error && (
                  <div className="mt-1 max-w-xs whitespace-normal text-xs text-red-600">
                    {plan.error}
                  </div>
                )}
              </TableCell>
              <TableCell className="text-right align-top">
                {plan.eligible.toLocaleString("en-US")}
              </TableCell>
              <TableCell className="align-top text-xs text-gray-600">
                {totalExcluded(plan.excluded) === 0 ? (
                  "—"
                ) : (
                  <ul className="space-y-0.5">
                    {EXCLUSION_ORDER.filter(
                      (reason) => plan.excluded[reason] > 0,
                    ).map((reason) => (
                      <li key={reason}>
                        {BREVO_EXCLUSION_LABELS[reason]}:{" "}
                        {plan.excluded[reason].toLocaleString("en-US")}
                      </li>
                    ))}
                  </ul>
                )}
              </TableCell>
              {mode === "preview" && (
                <TableCell className="text-right align-top">
                  {count(plan.inList)}
                </TableCell>
              )}
              <TableCell className="text-right align-top text-emerald-700">
                {plan.toAdd ? `+${count(plan.toAdd)}` : count(plan.toAdd)}
              </TableCell>
              <TableCell className="text-right align-top text-red-700">
                {plan.toRemove
                  ? `−${count(plan.toRemove)}`
                  : count(plan.toRemove)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
