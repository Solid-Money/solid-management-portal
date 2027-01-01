"use client";

import { useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { BrevoSyncImpactTable } from "@/components/cohorts/brevo-sync-impact-table";
import type { BrevoListPlan } from "@/types/brevo-sync";

export interface BrevoSyncChangeRow {
  label: string;
  from: string;
  to: string;
}

/** Longest reason the server keeps. */
const REASON_MAX = 500;

/**
 * The confirm step of every Brevo sync change: what moves, what to watch out
 * for, and what each list would gain and lose. Nothing happens until
 * Confirm; the server refuses a confirm whose settings moved since.
 */
export function BrevoSyncConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  changes,
  warnings,
  impact,
  confirmLabel,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  changes?: BrevoSyncChangeRow[];
  warnings: string[];
  impact: BrevoListPlan[];
  confirmLabel: string;
  pending: boolean;
  onConfirm: (reason: string | undefined) => void;
}) {
  const [reason, setReason] = useState("");

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        // Held open while the request is in flight, so its outcome is seen.
        if (pending) return;
        if (!next) setReason("");
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {changes && changes.length > 0 && (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-gray-900">Changes</h3>
            <ul className="divide-y rounded-md border text-sm">
              {changes.map((change) => (
                <li key={change.label} className="space-y-1 px-3 py-2">
                  <div className="font-medium text-gray-900">
                    {change.label}
                  </div>
                  <div className="text-gray-500">
                    <span className="line-through">{change.from}</span>
                    {" → "}
                    <span className="text-gray-900">{change.to}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {warnings.length > 0 && (
          <section className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
              <AlertTriangle className="h-4 w-4" />
              Before you confirm
            </h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-amber-900">
              {warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </section>
        )}

        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-gray-900">
            What the sync will do
          </h3>
          <BrevoSyncImpactTable plans={impact} mode="preview" />
        </section>

        <div className="space-y-2">
          <Label htmlFor="brevo-sync-reason">Reason (optional)</Label>
          <Textarea
            id="brevo-sync-reason"
            value={reason}
            maxLength={REASON_MAX}
            onChange={(event) => setReason(event.target.value)}
            placeholder="Kept in the audit log, e.g. the ticket or who approved it"
            disabled={pending}
          />
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button
            onClick={() => onConfirm(reason.trim() || undefined)}
            disabled={pending}
          >
            {pending && <Loader2 className="h-4 w-4 animate-spin" />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
