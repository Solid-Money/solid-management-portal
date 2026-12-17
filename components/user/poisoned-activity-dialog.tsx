"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";

import { PoisonedActivityCleanup } from "@/components/scripts/poisoned-activity-cleanup";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

/**
 * "There's a send I never made": planted (address-poisoning) transfers in
 * this user's Activity — a fake token, a zero-value transfer, or a lookalike
 * of someone they pay. Previews them and hides them, or puts back rows the
 * rules no longer flag; the server decides, and records it on the user's
 * audit trail.
 */
export default function PoisonedActivityDialog({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="cursor-pointer">
          <ShieldAlert className="h-3.5 w-3.5" />
          Poisoned activity
        </Button>
      </DialogTrigger>
      {open && (
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle>Poisoned activity</DialogTitle>
            <DialogDescription>
              Planted transfers in this user&apos;s Activity that imitate
              someone they pay, on the rules in Config → Address poisoning.
            </DialogDescription>
          </DialogHeader>
          <PoisonedActivityCleanup
            userId={userId}
            onApplySettled={() => {
              void queryClient.invalidateQueries({
                queryKey: ["user-activity", userId],
              });
              void queryClient.invalidateQueries({
                queryKey: ["user-audit-log", userId],
              });
            }}
          />
        </DialogContent>
      )}
    </Dialog>
  );
}
