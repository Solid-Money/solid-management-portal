"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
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

/** Longest reason or note the server keeps. */
const TEXT_MAX = 2000;

/**
 * The confirm step of every privacy request action. Nothing happens until
 * Confirm. The reason is written to the request and the audit log under the
 * signed-in admin.
 */
export function PrivacyActionDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  reasonLabel,
  reasonRequired = true,
  reasonPlaceholder,
  confirmLabel,
  destructive = false,
  confirmDisabled = false,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  /** Leave out for an action that takes no reason. */
  reasonLabel?: string;
  reasonRequired?: boolean;
  reasonPlaceholder?: string;
  confirmLabel: string;
  destructive?: boolean;
  confirmDisabled?: boolean;
  pending: boolean;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  // Every close clears the reason (Cancel, Escape, or the parent closing it
  // after a save), so a reopened dialog starts empty.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) setReason("");
  }
  const trimmed = reason.trim();
  const close = () => {
    // Held open while the request is in flight, so its outcome is seen.
    if (pending) return;
    setReason("");
    onOpenChange(false);
  };
  const missingReason = Boolean(reasonLabel) && reasonRequired && !trimmed;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) onOpenChange(true);
        else close();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        {children}

        {reasonLabel && (
          <div className="space-y-1.5">
            <Label htmlFor="privacy-action-reason">
              {reasonLabel}
              {!reasonRequired && (
                <span className="font-normal text-gray-500"> (optional)</span>
              )}
            </Label>
            <Textarea
              id="privacy-action-reason"
              aria-required={reasonRequired}
              value={reason}
              maxLength={TEXT_MAX}
              placeholder={reasonPlaceholder}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
            />
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={close} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={pending || missingReason || confirmDisabled}
            onClick={() => onConfirm(trimmed)}
          >
            {pending && <Loader2 className="h-4 w-4 animate-spin" />}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
