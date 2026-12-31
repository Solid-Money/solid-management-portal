"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MapPin } from "lucide-react";
import { toast } from "sonner";

import { changeCardCountryException, getCardCountryException } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import type { CardCountryExceptionChange } from "@/types";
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
import { Textarea } from "@/components/ui/textarea";

type Props = { userId: string; username: string };

export default function CardCountryException({ userId, username }: Props) {
  const { data, isError, refetch, isFetching } = useQuery({
    queryKey: ["card-country-exception", userId],
    queryFn: async () => (await getCardCountryException(userId)).data.data,
    retry: false,
    refetchInterval: (query) => {
      const grant = query.state.data?.exception;
      if (grant?.status !== "active") return false;
      return Math.max(
        1000,
        Math.min(60000, Date.parse(grant.expiresAt) - Date.now()),
      );
    },
  });

  if (isError && !data) {
    return (
      <div className="flex items-center justify-between gap-2 text-sm text-gray-600">
        Couldn’t load the Wirex country exception.
        <Button
          variant="outline"
          size="sm"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          Retry
        </Button>
      </div>
    );
  }
  if (!data || (!data.canGrant && !data.exception)) return null;
  const grant = data.exception;
  const active = grant?.status === "active";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-gray-50 p-3">
      <div className="space-y-1">
        <h4 className="flex items-center gap-1.5 text-sm font-medium text-gray-900">
          <MapPin className="h-4 w-4 text-gray-500" /> Wirex country exception
        </h4>
        <p className="text-xs text-gray-600">
          {!grant
            ? "No exception for this application."
            : grant.status === "revoked"
              ? `${grant.countryCode} · Revoked`
              : `${grant.countryCode} · ${active ? "Expires" : "Expired"} ${formatDateTime(grant.expiresAt)}`}
        </p>
      </div>
      {(active || data.canGrant) && (
        <ExceptionDialog
          key={active ? grant.grantId : "grant"}
          userId={userId}
          username={username}
          revoke={active ? grant : undefined}
          warning={
            isError ? (
              <div
                role="alert"
                className="flex w-full items-center justify-between gap-2 text-sm text-amber-800"
              >
                Status may be out of date. Refresh before making changes.
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isFetching}
                  onClick={() => void refetch()}
                >
                  Retry
                </Button>
              </div>
            ) : null
          }
        />
      )}
    </div>
  );
}

function ExceptionDialog({
  userId,
  username,
  revoke,
  warning,
}: Props & {
  revoke?: { grantId: string; countryCode: string };
  warning: ReactNode;
}) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [days, setDays] = useState("7");
  const [reason, setReason] = useState("");
  const valid =
    !warning &&
    reason.trim() &&
    (revoke ||
      (/^[A-Z]{2}$/.test(code) &&
        Number.isInteger(Number(days)) &&
        Number(days) >= 1 &&
        Number(days) <= 30));

  const refresh = () =>
    client.invalidateQueries({ queryKey: ["card-country-exception", userId] });
  const mutation = useMutation({
    mutationFn: (change: CardCountryExceptionChange) =>
      changeCardCountryException(userId, change),
    onSuccess: async () => {
      toast.success(
        `Country exception ${revoke ? "revoked" : "granted"} for ${username}.`,
      );
      setOpen(false);
      for (const key of [
        "user-card",
        "user-card-audit-history",
        "user-audit-log",
      ]) {
        void client.invalidateQueries({ queryKey: [key, userId] });
      }
      await refresh();
    },
    onError: () => void refresh(),
  });
  const busy = mutation.isPending;

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        disabled={busy || !!warning}
        onClick={() => {
          setReason("");
          setCode("");
          setDays("7");
          setOpen(true);
        }}
      >
        {revoke ? "Revoke" : "Grant exception"}
      </Button>
      {!open && warning}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!busy) setOpen(next);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {revoke ? "Revoke" : "Grant"} Wirex country exception
            </DialogTitle>
            <DialogDescription>
              {revoke
                ? `Remove the ${revoke.countryCode} exception for ${username}. Existing cards stay unchanged.`
                : `Wirex must confirm ${username}’s residence and eligibility. This clears a matching country refusal for this application only. The user still activates the card.`}
            </DialogDescription>
          </DialogHeader>
          {warning}
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (busy || !valid) return;
              mutation.mutate(
                revoke
                  ? {
                      action: "revoke",
                      grantId: revoke.grantId,
                      reason: reason.trim(),
                    }
                  : {
                      action: "grant",
                      countryCode: code,
                      durationDays: Number(days),
                      reason: reason.trim(),
                    },
              );
            }}
          >
            {!revoke && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="wirex-country">Country code</Label>
                  <Input
                    id="wirex-country"
                    placeholder="ISO 2-letter code"
                    autoComplete="off"
                    required
                    disabled={busy}
                    maxLength={2}
                    value={code}
                    onChange={(event) =>
                      setCode(event.target.value.toUpperCase())
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="wirex-days">Days (1–30)</Label>
                  <Input
                    id="wirex-days"
                    type="number"
                    min={1}
                    max={30}
                    required
                    disabled={busy}
                    value={days}
                    onChange={(event) => setDays(event.target.value)}
                  />
                </div>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="wirex-reason">
                {revoke ? "Reason for revocation" : "Wirex approval reference"}
              </Label>
              <Textarea
                id="wirex-reason"
                value={reason}
                maxLength={500}
                disabled={busy}
                required
                onChange={(event) => setReason(event.target.value)}
                placeholder={
                  revoke
                    ? "Why are you revoking access?"
                    : "Ticket ID or approval reference"
                }
              />
              <p className="text-xs text-gray-500">
                Saved in the audit log. Leave out personal and card details.
              </p>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={revoke ? "destructive" : "default"}
                disabled={busy || !valid}
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                {revoke ? "Revoke exception" : "Grant exception"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
