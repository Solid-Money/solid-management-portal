"use client";

import { Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";
import type { VaultFundsRun, VaultFundsRunStatus } from "@/types/withdraw-queues";

const STATUS: Record<
  VaultFundsRunStatus,
  { label: string; variant: "info" | "success" | "warning" | "danger" }
> = {
  running: { label: "Running", variant: "info" },
  success: { label: "Done", variant: "success" },
  partial: { label: "Partly done", variant: "warning" },
  failed: { label: "Failed", variant: "danger" },
};

/**
 * The latest protocol withdraws and bridges started from this page for one
 * vault. They run in the background; the page refreshes to show how they end.
 * Kept in the vault-manager's memory, so a restart empties the list (Slack
 * keeps every outcome).
 */
export default function RunsList({ runs }: { runs: VaultFundsRun[] }) {
  if (runs.length === 0) return null;
  return (
    <div className="space-y-2">
      <h4 className="text-sm font-medium text-gray-900">
        Recent withdraws and bridges
      </h4>
      <ul className="space-y-2">
        {runs.map((run) => {
          const status = STATUS[run.status];
          return (
            <li
              key={run.id}
              className="rounded-md border border-gray-200 bg-white px-3 py-2 text-sm"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={status.variant}>
                  {run.status === "running" ? (
                    <Loader2 className="size-3 animate-spin" />
                  ) : null}
                  {status.label}
                </Badge>
                <span className="text-gray-900">{run.summary}</span>
              </div>
              <div className="mt-1 text-xs text-gray-500">
                {run.adminEmail} · started {formatDateTime(run.startedAt)}
                {run.finishedAt
                  ? ` · finished ${formatDateTime(run.finishedAt)}`
                  : ""}
              </div>
              {run.detail.length > 0 ? (
                <ul className="mt-1 list-disc pl-5 text-xs text-gray-600">
                  {run.detail.map((line, index) => (
                    <li key={index}>{line}</li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
