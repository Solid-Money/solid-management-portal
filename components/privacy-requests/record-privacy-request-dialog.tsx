"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createPrivacyRequest } from "@/lib/api";
import {
  PRIVACY_SOURCE_LABELS,
  PRIVACY_TYPE_LABELS,
} from "@/lib/privacy-requests";
import type {
  PrivacyRequestSource,
  PrivacyRequestType,
  PrivacyRequestView,
} from "@/types/privacy-requests";

const DAY_MS = 86_400_000;

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** The days a request can have arrived on: within the last year, up to today. */
function dayBounds(): { earliest: string; latest: string } {
  const now = new Date();
  return {
    earliest: new Date(now.getTime() - 365 * DAY_MS).toISOString().slice(0, 10),
    latest: now.toISOString().slice(0, 10),
  };
}

/**
 * Record a request that reached us by chat or email, so its deadline is
 * tracked. The deadline counts from the day it arrived, not the day it is
 * recorded. Recording changes nothing on the account (an erasure also stops
 * marketing at once, when Settings say so).
 */
export function RecordPrivacyRequestDialog({
  userId,
  open,
  onOpenChange,
  onRecorded,
}: {
  userId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRecorded: (request: PrivacyRequestView) => void;
}) {
  const [type, setType] = useState<PrivacyRequestType>("erasure");
  const [source, setSource] = useState<PrivacyRequestSource>("support_chat");
  const [receivedDay, setReceivedDay] = useState(today);
  const [conversationId, setConversationId] = useState("");
  const [taskRef, setTaskRef] = useState("");
  const [note, setNote] = useState("");
  const [bounds, setBounds] = useState(dayBounds);
  // Each opening starts from an empty draft dated today, so a page left open
  // past midnight (UTC) still offers today and a cancelled draft is gone.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) reset();
  }

  function reset() {
    setBounds(dayBounds());
    setType("erasure");
    setSource("support_chat");
    setReceivedDay(today());
    setConversationId("");
    setTaskRef("");
    setNote("");
  }

  const close = () => {
    if (record.isPending) return;
    reset();
    onOpenChange(false);
  };

  const record = useMutation({
    mutationFn: async () =>
      (
        await createPrivacyRequest({
          userId,
          type,
          source,
          // Today: the server's now (a time later today would be in the future).
          receivedAt:
            receivedDay === today()
              ? undefined
              : `${receivedDay}T00:00:00.000Z`,
          conversationId: conversationId.trim() || undefined,
          taskRef: taskRef.trim() || undefined,
          note: note.trim() || undefined,
        })
      ).data.data,
    onSuccess: (created) => {
      toast.success("Privacy request recorded");
      reset();
      onOpenChange(false);
      onRecorded(created);
    },
  });

  const dayValid =
    Boolean(receivedDay) &&
    receivedDay >= bounds.earliest &&
    receivedDay <= bounds.latest;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) onOpenChange(true);
        else close();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Record a privacy request</DialogTitle>
          <DialogDescription>
            For a request that came by chat or email. Its deadline counts from
            the day it arrived. It is then answered from Support → Privacy
            requests.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="privacy-request-type">They asked for</Label>
            <Select
              value={type}
              onValueChange={(v) => setType(v as PrivacyRequestType)}
            >
              <SelectTrigger id="privacy-request-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(PRIVACY_TYPE_LABELS) as PrivacyRequestType[]).map(
                  (key) => (
                    <SelectItem key={key} value={key}>
                      {PRIVACY_TYPE_LABELS[key]}
                    </SelectItem>
                  ),
                )}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="privacy-request-source">Came in by</Label>
            <Select
              value={source}
              onValueChange={(v) => setSource(v as PrivacyRequestSource)}
            >
              <SelectTrigger id="privacy-request-source">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(PRIVACY_SOURCE_LABELS) as PrivacyRequestSource[])
                  .filter((key) => key !== "app")
                  .map((key) => (
                    <SelectItem key={key} value={key}>
                      {PRIVACY_SOURCE_LABELS[key]}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="privacy-received">Arrived on</Label>
            <Input
              id="privacy-received"
              type="date"
              min={bounds.earliest}
              max={bounds.latest}
              value={receivedDay}
              onChange={(e) => setReceivedDay(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="privacy-task">Task</Label>
            <Input
              id="privacy-task"
              placeholder="e.g. T-489"
              maxLength={100}
              value={taskRef}
              onChange={(e) => setTaskRef(e.target.value)}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="privacy-conversation">
              Support conversation id
            </Label>
            <Input
              id="privacy-conversation"
              placeholder="The id after ?c= in the Inbox link"
              maxLength={100}
              value={conversationId}
              onChange={(e) => setConversationId(e.target.value)}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="privacy-note">Note</Label>
            <Textarea
              id="privacy-note"
              rows={3}
              maxLength={2000}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" disabled={record.isPending} onClick={close}>
            Cancel
          </Button>
          <Button
            disabled={record.isPending || !dayValid}
            onClick={() => record.mutate()}
          >
            {record.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Record request
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
