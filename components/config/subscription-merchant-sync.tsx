"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";

import {
  applySubscriptionMerchantSync,
  previewSubscriptionMerchantSync,
} from "@/lib/api";
import type {
  SubscriptionMerchantSyncChange,
  SubscriptionMerchantSyncResult,
} from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const KIND_LABEL: Record<SubscriptionMerchantSyncChange["kind"], string> = {
  "alias-added": "Add",
  "alias-moved": "Move",
  "code-added": "Code",
};

const KIND_VARIANT: Record<
  SubscriptionMerchantSyncChange["kind"],
  "info" | "warning" | "muted"
> = {
  "alias-added": "info",
  "alias-moved": "warning",
  "code-added": "muted",
};

/**
 * Bring this environment's merchant aliases in line with the shipped list.
 *
 * A decision like "Amazon Prime counts as Streaming" lands in code as a change
 * to the shipped category list, but the stored list is owned by the database
 * once seeded, so nothing changes here until someone writes it. This previews
 * exactly what would — aliases to add, aliases filed under the wrong category
 * to move, codes to add — and writes only what the operator keeps ticked.
 *
 * It touches the merchant lists only: rates, labels, the on/off switches and
 * hand-added aliases stay as they are. Cashback that already accrued is not
 * repriced; that is the category re-check on Config → Bulk.
 */
export default function SubscriptionMerchantSync({
  hasUnsavedChanges,
  onApplied,
}: {
  /** Applying reloads the config, which would replace unsaved edits. */
  hasUnsavedChanges: boolean;
  /** Pull the written config back into the page. */
  onApplied: () => Promise<void> | void;
}) {
  const [preview, setPreview] = useState<SubscriptionMerchantSyncResult | null>(
    null,
  );
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [lastApplied, setLastApplied] = useState<
    SubscriptionMerchantSyncChange[] | null
  >(null);

  const changes = useMemo(() => preview?.changes ?? [], [preview]);
  const chosen = changes.filter((change) => selected.has(change.id));
  const allChecked =
    changes.length > 0 && chosen.length === changes.length
      ? true
      : chosen.length > 0
        ? "indeterminate"
        : false;

  const runPreview = async () => {
    setLoading(true);
    try {
      const { data } = await previewSubscriptionMerchantSync();
      setPreview(data);
      // Everything ticked: the shipped list is the decision already made.
      setSelected(new Set(data.changes.map((change) => change.id)));
      setLastApplied(null);
    } catch (error) {
      console.error("Failed to preview the merchant sync:", error);
    } finally {
      setLoading(false);
    }
  };

  const apply = async () => {
    setApplying(true);
    try {
      const { data } = await applySubscriptionMerchantSync(
        chosen.map((change) => change.id),
      );
      const written = data.appliedChanges ?? [];
      setLastApplied(written);
      setPreview(data);
      setSelected(new Set(data.changes.map((change) => change.id)));
      setIsConfirmOpen(false);

      if (written.length > 0) {
        toast.success(
          `${written.length} merchant change${written.length === 1 ? "" : "s"} written`,
          { description: "The config cache has been cleared." },
        );
        await onApplied();
      } else {
        toast.warning("Nothing written — the list had already changed", {
          description: "Preview again to see what is left.",
        });
      }
    } catch (error) {
      // The API layer shows the server's message; keep the dialog open.
      console.error("Failed to apply the merchant sync:", error);
    } finally {
      setApplying(false);
    }
  };

  const toggle = (id: string, checked: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <div className="mt-6 rounded-md border border-indigo-200 bg-indigo-50/50 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold text-gray-800">
            <Wand2 className="h-4 w-4 text-indigo-500" />
            Sync merchants with the shipped list
          </p>
          <p className="mt-1 text-xs text-gray-600">
            Adds the merchant aliases and codes the shipped list has and this
            environment lacks, and moves aliases filed under a different
            category than the shipped list puts them in. Rates, labels, switches
            and aliases you added by hand are left alone. Preview first — it
            writes nothing.
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void runPreview()}
          disabled={loading || applying}
          className="cursor-pointer"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          {preview ? "Preview again" : "Preview changes"}
        </Button>
      </div>

      {lastApplied && lastApplied.length > 0 && (
        <div className="mt-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          <p className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Wrote {lastApplied.length} change
            {lastApplied.length === 1 ? "" : "s"}. New purchases match the new
            list from now on.
          </p>
          <p className="mt-1">
            Purchases that already accrued keep the rate they were given. To
            correct the ones still held, run the{" "}
            <Link
              href="/bulk#category-cashback-recheck"
              className="font-medium text-indigo-700 underline underline-offset-2"
            >
              category cashback re-check
            </Link>{" "}
            on Config → Bulk.
          </p>
        </div>
      )}

      {preview && preview.inSync && (
        <p className="mt-3 flex items-center gap-2 text-sm font-medium text-emerald-700">
          <CheckCircle2 className="h-4 w-4" />
          In sync — every shipped alias and code is already where it belongs.
        </p>
      )}

      {preview && preview.missingCategories.length > 0 && (
        <p className="mt-3 text-xs text-gray-600">
          Shipped categories this environment does not have (
          {preview.missingCategories.map((c) => c.label).join(", ")}) are not
          added here: the category-rates migration below adds them, paused.
        </p>
      )}

      {preview && changes.length > 0 && (
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-gray-700">
              <Checkbox
                checked={allChecked}
                onCheckedChange={(value) =>
                  setSelected(
                    value === true
                      ? new Set(changes.map((change) => change.id))
                      : new Set(),
                  )
                }
                aria-label="Select every change"
              />
              {chosen.length} of {changes.length} change
              {changes.length === 1 ? "" : "s"} selected
            </label>
            <Button
              size="sm"
              onClick={() => setIsConfirmOpen(true)}
              disabled={
                chosen.length === 0 || applying || loading || hasUnsavedChanges
              }
              className="cursor-pointer"
            >
              Apply {chosen.length}
            </Button>
          </div>
          {hasUnsavedChanges && (
            <p className="text-xs text-amber-700">
              Save the unsaved changes on this page first (or reload it to
              discard them): applying reloads the whole config.
            </p>
          )}
          <ul className="divide-y divide-indigo-100 rounded-md border border-indigo-100 bg-white">
            {changes.map((change) => (
              <li key={change.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm">
                  <Checkbox
                    checked={selected.has(change.id)}
                    onCheckedChange={(value) => toggle(change.id, value === true)}
                    aria-label={change.detail}
                  />
                  <Badge variant={KIND_VARIANT[change.kind]}>
                    {KIND_LABEL[change.kind]}
                  </Badge>
                  <span className="font-medium text-gray-900">
                    {change.value}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-gray-500">
                    {change.fromCategoryLabel && (
                      <>
                        {change.fromCategoryLabel}
                        <ArrowRight className="h-3 w-3" />
                      </>
                    )}
                    {change.categoryLabel}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <p className="text-xs text-gray-500">Nothing has been written yet.</p>
        </div>
      )}

      <Dialog
        open={isConfirmOpen}
        onOpenChange={(next) => !applying && setIsConfirmOpen(next)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Write {chosen.length} merchant change
              {chosen.length === 1 ? "" : "s"}
            </DialogTitle>
            <DialogDescription>
              Charges that settle from now on are matched against the updated
              list. Every cardholder&apos;s next matching purchase earns its
              category rate.
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-60 space-y-1 overflow-auto text-sm text-gray-700">
            {chosen.map((change) => (
              <li key={change.id}>• {change.detail}</li>
            ))}
          </ul>
          <p className="text-xs text-gray-500">
            Rates, labels and switches are not touched. The backend re-checks
            the list first and skips anything already done since the preview.
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsConfirmOpen(false)}
              disabled={applying}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              onClick={() => void apply()}
              disabled={applying || chosen.length === 0}
              className="cursor-pointer"
            >
              {applying && <Loader2 className="h-4 w-4 animate-spin" />}
              Write {chosen.length}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
