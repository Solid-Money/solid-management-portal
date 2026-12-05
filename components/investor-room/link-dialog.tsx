"use client";

import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { CopyableValue } from "@/components/ui/copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useCreateInvestorLink, useUpdateInvestorLink } from "@/hooks/use-investor-room";
import { isEmail } from "@/lib/investor-room";
import type { InvestorRoomLink, InvestorRoomLinkInput } from "@/types/investor-room";

const NOTE_MAX = 1000;

interface LinkDialogProps {
  /** The link to edit, or null to create one. */
  link: InvestorRoomLink | null;
  onClose: () => void;
}

/** `2026-12-31` → the end of that day (UTC), when the link stops working. */
function expiryOf(day: string): string | null {
  return day ? new Date(`${day}T23:59:59.000Z`).toISOString() : null;
}

/**
 * A new investor link, or the details of one. A new link is shown once
 * created, ready to copy; it can be copied again from the table at any time.
 */
export function LinkDialog({ link, onClose }: LinkDialogProps) {
  const create = useCreateInvestorLink();
  const update = useUpdateInvestorLink();
  const pending = create.isPending || update.isPending;
  const [investorName, setInvestorName] = useState(link?.investorName ?? "");
  const [firm, setFirm] = useState(link?.firm ?? "");
  const [email, setEmail] = useState(link?.email ?? "");
  const [note, setNote] = useState(link?.note ?? "");
  const [expires, setExpires] = useState(link?.expiresAt?.slice(0, 10) ?? "");
  const [attempted, setAttempted] = useState(false);
  const [created, setCreated] = useState<InvestorRoomLink | null>(null);
  const inFlight = useRef(false);

  // Editing a note on an expired link mustn't touch its expiry: it is only
  // checked, and only sent, when it was changed here.
  const expiryChanged = expires !== (link?.expiresAt?.slice(0, 10) ?? "");
  const problem = !investorName.trim()
    ? "Give the investor's name."
    : email.trim() && !isEmail(email.trim())
      ? "That email doesn't look right."
      : expiryChanged && expires && expiryOf(expires)! <= new Date().toISOString()
        ? "The expiry date has passed."
        : null;

  const submit = () => {
    if (inFlight.current) return;
    setAttempted(true);
    if (problem) return;
    const input: InvestorRoomLinkInput = {
      investorName: investorName.trim(),
      firm: firm.trim() || null,
      email: email.trim() || null,
      note: note.trim() || null,
      ...(!link || expiryChanged ? { expiresAt: expiryOf(expires) } : {}),
    };
    inFlight.current = true;
    const onSettled = () => {
      inFlight.current = false;
    };
    if (link) {
      update.mutate(
        { id: link.id, input },
        {
          onSuccess: () => {
            toast.success(`Saved ${input.investorName}`);
            onClose();
          },
          onSettled,
        },
      );
    } else {
      create.mutate(input, {
        onSuccess: (saved) => {
          toast.success(`Link created for ${saved.investorName}`);
          setCreated(saved);
        },
        onSettled,
      });
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {created ? "Link ready" : link ? `Edit ${link.investorName}` : "New investor link"}
          </DialogTitle>
          <DialogDescription>
            {created
              ? "Send this link to the investor. It opens the room for them only; you'll be told when they open it."
              : "One link per investor. The name is what Slack and the emails say when they open it."}
          </DialogDescription>
        </DialogHeader>

        {created ? (
          <div className="rounded-md border border-gray-200 bg-gray-50 p-3">
            <CopyableValue value={created.url} label="Link" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="ir-name">Investor name</Label>
              <Input
                id="ir-name"
                value={investorName}
                maxLength={120}
                onChange={(event) => setInvestorName(event.target.value)}
                placeholder="e.g. Jane Doe"
                autoComplete="off"
                autoFocus
                disabled={pending}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="ir-firm">Firm (optional)</Label>
                <Input
                  id="ir-firm"
                  value={firm}
                  maxLength={120}
                  onChange={(event) => setFirm(event.target.value)}
                  placeholder="e.g. Example Ventures"
                  autoComplete="off"
                  disabled={pending}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ir-email">Email (optional)</Label>
                <Input
                  id="ir-email"
                  type="email"
                  value={email}
                  maxLength={200}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="For your reference"
                  autoComplete="off"
                  disabled={pending}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ir-expires">Stops working after (optional)</Label>
              <Input
                id="ir-expires"
                type="date"
                value={expires}
                onChange={(event) => setExpires(event.target.value)}
                disabled={pending}
              />
              <p className="text-muted-foreground text-xs">
                Empty: it works until you revoke it.
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ir-note">Note (optional)</Label>
              <Textarea
                id="ir-note"
                value={note}
                maxLength={NOTE_MAX}
                onChange={(event) => setNote(event.target.value)}
                placeholder="e.g. Intro from Mark, follow-up call on Friday"
                rows={3}
                disabled={pending}
              />
              <p className="text-muted-foreground text-xs">
                {note.length}/{NOTE_MAX}
              </p>
            </div>
          </div>
        )}

        {attempted && problem && !created && <p className="text-xs text-red-600">{problem}</p>}

        <DialogFooter>
          {created ? (
            <Button onClick={onClose} className="cursor-pointer">
              Done
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={onClose} disabled={pending} className="cursor-pointer">
                Cancel
              </Button>
              <Button onClick={submit} disabled={pending} className="cursor-pointer">
                {pending && <Loader2 className="h-4 w-4 animate-spin" />}
                {link ? "Save" : "Create link"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
