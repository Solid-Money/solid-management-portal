"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { useSettingsReview } from "@/components/settings-review/settings-review-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  getStuckTransfersSettings,
  settingsChanges,
  updateStuckTransfersSettings,
} from "@/lib/stuck-transfers";
import { settingChanges as changesToReview } from "@/lib/setting-changes";
import { formatUsd } from "@/lib/utils";
import type { StuckTransfersSettingKey } from "@/types/stuck-transfers";

type Draft = Partial<Record<StuckTransfersSettingKey, string | boolean>>;

/**
 * The limits every payout on this page is checked against, stored in the
 * runtime config (no deploy to change them). The fields and their ranges come
 * from the backend, so a new limit appears here without a portal change.
 */
export default function SettingsPanel({ canOperate }: { canOperate: boolean }) {
  const queryClient = useQueryClient();
  const review = useSettingsReview();
  const { data, isLoading, error } = useQuery({
    queryKey: ["stuck-transfers", "settings"],
    queryFn: getStuckTransfersSettings,
  });
  // Only the fields the admin edited; the rest show what is stored.
  const [draft, setDraft] = useState<Draft>({});

  const { changes, errors } = useMemo(
    () => settingsChanges(data?.fields ?? [], draft),
    [data, draft]
  );
  const dirty = Object.keys(changes).length > 0;
  const invalid = Object.keys(errors).length > 0;
  // Discard also clears edits that are invalid and so not yet a change.
  const edited = Object.keys(draft).length > 0;

  const save = useMutation({
    mutationFn: updateStuckTransfersSettings,
    onSuccess: (next) => {
      queryClient.setQueryData(["stuck-transfers", "settings"], next);
      setDraft({});
      void queryClient.invalidateQueries({ queryKey: ["stuck-transfers"] });
      toast.success("Saved. Applies to the next preview.");
    },
  });

  const reviewAndSave = async () => {
    const edited = (data?.fields ?? []).filter((field) => field.key in changes);
    const confirmed = await review({
      title: "Payout limits",
      changes: changesToReview(
        Object.fromEntries(edited.map((field) => [field.key, field.value])),
        changes,
        { labels: Object.fromEntries(edited.map((field) => [field.key, field.label])) },
      ),
      note: "Applies to the next preview.",
    });
    // What was shown, not what a refetch meanwhile made of the draft.
    if (confirmed) save.mutate(changes);
  };

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-10 text-sm text-gray-500">
        <Loader2 className="size-4 animate-spin" /> Loading…
      </div>
    );
  }
  if (error || !data) {
    return <p className="py-10 text-sm text-red-600">Could not load settings.</p>;
  }

  return (
    <div className="max-w-3xl space-y-4">
      <p className="text-sm text-gray-600">
        Sent by bank-deposit payouts today (UTC): <strong>{formatUsd(data.spentTodayUsd)}</strong>.
        Every change is recorded in the admin audit log.
        {!canOperate && " You can view these but not change them."}
      </p>
      <div className="divide-y rounded-md border bg-white">
        {data.fields.map((field) => {
          const value =
            draft[field.key] ??
            (typeof field.value === "boolean" ? field.value : String(field.value));
          const fieldError = errors[field.key];
          const labelId = `stuck-setting-${field.key}-label`;
          const descriptionId = `stuck-setting-${field.key}-description`;
          const errorId = `stuck-setting-${field.key}-error`;
          // Editors are locked while a save is in flight, so nothing typed
          // then is cleared when it completes.
          const locked = !canOperate || save.isPending;
          return (
            <div key={field.key} className="flex flex-wrap items-start justify-between gap-4 p-4">
              <div className="min-w-0 flex-1">
                <p id={labelId} className="text-sm font-medium text-gray-900">
                  {field.label}
                </p>
                <p id={descriptionId} className="mt-0.5 text-xs text-gray-500">
                  {field.description}
                </p>
                <p className="mt-0.5 text-xs text-gray-400">
                  Default {String(field.defaultValue)}
                  {field.unit ? ` ${field.unit}` : ""}
                  {field.min !== undefined && field.max !== undefined
                    ? ` · allowed ${field.min}–${field.max}`
                    : ""}
                </p>
              </div>
              {typeof field.value === "boolean" ? (
                <Switch
                  aria-labelledby={labelId}
                  aria-describedby={descriptionId}
                  checked={value === true}
                  disabled={locked}
                  onCheckedChange={(checked) =>
                    setDraft((current) => ({ ...current, [field.key]: checked }))
                  }
                />
              ) : (
                <div className="w-44">
                  <div className="flex items-center gap-2">
                    <Input
                      inputMode="decimal"
                      aria-labelledby={labelId}
                      aria-describedby={fieldError ? `${errorId} ${descriptionId}` : descriptionId}
                      aria-invalid={fieldError ? true : undefined}
                      value={typeof value === "string" ? value : ""}
                      disabled={locked}
                      onChange={(event) =>
                        setDraft((current) => ({ ...current, [field.key]: event.target.value }))
                      }
                    />
                    {field.unit && <span className="text-xs text-gray-500">{field.unit}</span>}
                  </div>
                  {fieldError && (
                    <p id={errorId} className="mt-1 text-xs text-red-600">
                      {fieldError}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {canOperate && (
        <div className="flex gap-2">
          <Button disabled={!dirty || invalid || save.isPending} onClick={() => void reviewAndSave()}>
            {save.isPending && <Loader2 className="size-4 animate-spin" />}
            Save changes
          </Button>
          <Button
            variant="outline"
            disabled={!edited || save.isPending}
            onClick={() => setDraft({})}
          >
            <RotateCcw className="size-4" /> Discard
          </Button>
        </div>
      )}
    </div>
  );
}
