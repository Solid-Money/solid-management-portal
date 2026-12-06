"use client";

import { useState } from "react";
import { AlertTriangle, History, Loader2 } from "lucide-react";

import { formatDateTime } from "@/lib/utils";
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

/**
 * The review step and change log shared by the settings sections that save
 * through a server preview: what the server says would change, its warnings,
 * a required reason, then Save.
 */

export interface SettingsFieldChange {
  field: string;
  before: string;
  after: string;
}

export interface SettingsHistoryEntry {
  at: string;
  by: string;
  reason: string | null;
  changes: SettingsFieldChange[];
}

export function SettingsChangeList({
  changes,
  fieldLabel,
}: {
  changes: SettingsFieldChange[];
  fieldLabel: (field: string) => string;
}) {
  if (changes.length === 0) {
    return <p className="text-xs text-gray-500">Nothing would change.</p>;
  }
  return (
    <ul className="divide-y divide-gray-100 rounded-md border border-gray-200 text-xs">
      {changes.map((change) => (
        <li key={change.field} className="space-y-0.5 px-3 py-2">
          <div className="font-medium text-gray-900">
            {fieldLabel(change.field)}
          </div>
          <div className="whitespace-pre-line break-words text-gray-500 line-through">
            {change.before || "—"}
          </div>
          <div className="whitespace-pre-line break-words text-gray-900">
            {change.after || "—"}
          </div>
        </li>
      ))}
    </ul>
  );
}

/**
 * Review a previewed settings change and save it with a reason. Mounted only
 * while open, so the reason starts empty every time.
 */
export function SettingsReviewDialog({
  title,
  description,
  changes,
  warnings,
  fieldLabel,
  pending,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  description: string;
  changes: SettingsFieldChange[];
  warnings: string[];
  fieldLabel: (field: string) => string;
  pending: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
  /** Extra preview content, e.g. a sample of the text the app will show. */
  children?: React.ReactNode;
}) {
  const [reason, setReason] = useState("");
  const close = () => {
    if (!pending) onClose();
  };
  const canSave = !pending && changes.length > 0 && reason.trim().length >= 3;

  return (
    <Dialog open onOpenChange={(open) => (open ? null : close())}>
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <SettingsChangeList changes={changes} fieldLabel={fieldLabel} />

        {warnings.length > 0 && (
          <ul className="space-y-1 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            {warnings.map((warning) => (
              <li key={warning} className="flex gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{warning}</span>
              </li>
            ))}
          </ul>
        )}

        {children}

        <div className="space-y-2">
          <Label htmlFor="settings-review-reason">Reason</Label>
          <Textarea
            id="settings-review-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            disabled={pending}
          />
          <p className="text-muted-foreground text-xs">
            Required. Kept in this setting&apos;s change log with your name.
          </p>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={close}
            disabled={pending}
            className="cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            onClick={() => onConfirm(reason.trim())}
            disabled={!canSave}
            className="cursor-pointer"
          >
            {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Who changed what, newest first. */
export function SettingsHistory({
  history,
  fieldLabel,
}: {
  history: SettingsHistoryEntry[];
  fieldLabel: (field: string) => string;
}) {
  if (history.length === 0) return null;
  return (
    <details className="rounded-md border border-gray-200">
      <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-xs font-medium text-gray-700">
        <History className="h-3.5 w-3.5" />
        Change log ({history.length})
      </summary>
      <ul className="divide-y divide-gray-100 border-t border-gray-100 text-xs">
        {history.map((entry, index) => (
          <li key={`${entry.at}-${index}`} className="space-y-1 px-3 py-2">
            <div className="text-gray-500">
              {formatDateTime(entry.at)} · {entry.by}
              {entry.reason ? ` — ${entry.reason}` : ""}
            </div>
            <ul className="space-y-0.5">
              {entry.changes.map((change) => (
                <li key={change.field} className="break-words text-gray-900">
                  <span className="font-medium">{fieldLabel(change.field)}:</span>{" "}
                  <span className="text-gray-500">{change.before || "—"}</span> →{" "}
                  {change.after || "—"}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </details>
  );
}
