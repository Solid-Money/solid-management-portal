"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Eye, Loader2, RotateCcw, Settings2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { previewTierRefundConfig, updateTierRefundConfig } from "@/lib/api";
import {
  formatTierRefundValue,
  TIER_REFUND_BOOLEAN_FIELDS,
  TIER_REFUND_FIELDS,
  TIER_REFUND_NUMBER_FIELDS,
  type TierRefundNumberField,
} from "@/lib/tier-refunds";
import { cn, formatDateTime } from "@/lib/utils";
import type {
  TierRefundConfig,
  TierRefundConfigPreview,
  TierRefundOverview,
} from "@/types/tier-refunds";

type Draft = Partial<Record<keyof TierRefundConfig, string | boolean>>;

/** The draft's value for a field, or the saved one. */
function shown(
  draft: Draft,
  config: TierRefundConfig,
  field: keyof TierRefundConfig,
): string | boolean {
  const value = draft[field];
  if (value !== undefined) return value;
  const saved = config[field];
  return typeof saved === "boolean" ? saved : String(saved);
}

/**
 * The refund settings. Every value is an app config key the backend reads
 * fresh on every refund; nothing is saved until the server's preview of the
 * change is confirmed, and a save prepared against settings someone else has
 * changed since is refused (409) and previewed again.
 */
export default function TierRefundSettings({
  overview,
}: {
  overview: TierRefundOverview;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft>({});
  const [preview, setPreview] = useState<{
    changes: Partial<TierRefundConfig>;
    result: TierRefundConfigPreview;
  } | null>(null);
  const { config, ranges } = overview;

  const { changes, errors } = useMemo(() => {
    const next: Partial<TierRefundConfig> = {};
    const problems: Partial<Record<keyof TierRefundConfig, string>> = {};
    for (const field of TIER_REFUND_BOOLEAN_FIELDS) {
      const value = draft[field];
      if (typeof value === "boolean" && value !== config[field]) {
        next[field] = value;
      }
    }
    for (const field of TIER_REFUND_NUMBER_FIELDS) {
      const raw = draft[field];
      if (typeof raw !== "string") continue;
      const value = Number(raw);
      const range = ranges[field];
      if (raw.trim() === "" || !Number.isFinite(value)) {
        problems[field] = "Enter a number";
        continue;
      }
      if (field === "requestExpiryHours" && !Number.isInteger(value)) {
        problems[field] = "Whole hours only";
        continue;
      }
      if (range && (value < range[0] || value > range[1])) {
        problems[field] = `Between ${range[0].toLocaleString("en-US")} and ${range[1].toLocaleString("en-US")}`;
        continue;
      }
      if (value !== config[field]) next[field] = value;
    }
    return { changes: next, errors: problems };
  }, [config, draft, ranges]);

  const changeCount = Object.keys(changes).length;
  const hasErrors = Object.keys(errors).length > 0;

  const previewMutation = useMutation({
    mutationFn: async (patch: Partial<TierRefundConfig>) => ({
      changes: patch,
      result: (await previewTierRefundConfig(patch)).data.data,
    }),
    onSuccess: setPreview,
  });

  const setNumber = (field: TierRefundNumberField, value: string) =>
    setDraft((current) => ({ ...current, [field]: value }));
  const setBoolean = (field: keyof TierRefundConfig, value: boolean) =>
    setDraft((current) => ({ ...current, [field]: value }));

  return (
    <Card id="tier-refund-settings">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Settings2 className="h-4 w-4 text-gray-500" />
          Settings
        </CardTitle>
        <CardDescription>
          Read fresh on every refund.{" "}
          {overview.updatedAt
            ? `Last changed ${formatDateTime(overview.updatedAt)}${
                overview.lastChange ? ` — ${overview.lastChange}` : ""
              }.`
            : "Still on the defaults."}
        </CardDescription>
        <CardAction className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDraft({})}
            disabled={Object.keys(draft).length === 0}
            className="cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </Button>
          <Button
            size="sm"
            onClick={() => previewMutation.mutate(changes)}
            disabled={
              changeCount === 0 || hasErrors || previewMutation.isPending
            }
            className="cursor-pointer"
          >
            {previewMutation.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
            Preview {changeCount > 0 ? `${changeCount} change${changeCount === 1 ? "" : "s"}` : "changes"}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {TIER_REFUND_NUMBER_FIELDS.map((field) => {
            const id = `tier-refund-${field}`;
            const range = ranges[field];
            const error = errors[field];
            return (
              <div key={field} className="space-y-1.5">
                <Label htmlFor={id}>{TIER_REFUND_FIELDS[field].label}</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id={id}
                    type="number"
                    inputMode="decimal"
                    min={range?.[0]}
                    max={range?.[1]}
                    step={field === "requestExpiryHours" ? "1" : "any"}
                    value={String(shown(draft, config, field))}
                    onChange={(event) => setNumber(field, event.target.value)}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={`${id}-help`}
                  />
                  <span className="text-sm whitespace-nowrap text-gray-500">
                    {TIER_REFUND_FIELDS[field].suffix}
                  </span>
                </div>
                <p
                  id={`${id}-help`}
                  className={cn(
                    "text-xs",
                    error ? "text-red-600" : "text-gray-500",
                  )}
                >
                  {error ?? TIER_REFUND_FIELDS[field].help}
                </p>
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {TIER_REFUND_BOOLEAN_FIELDS.map((field) => {
            const id = `tier-refund-${field}`;
            return (
              <div
                key={field}
                className="flex items-start justify-between gap-3 rounded-md border border-gray-200 p-3"
              >
                <div className="space-y-1">
                  <Label htmlFor={id}>{TIER_REFUND_FIELDS[field].label}</Label>
                  <p id={`${id}-help`} className="text-xs text-gray-500">
                    {TIER_REFUND_FIELDS[field].help}
                  </p>
                </div>
                <Switch
                  id={id}
                  checked={shown(draft, config, field) === true}
                  onCheckedChange={(value) => setBoolean(field, value)}
                  aria-describedby={`${id}-help`}
                />
              </div>
            );
          })}
        </div>
      </CardContent>

      {preview && (
        <ConfirmSettingsDialog
          changes={preview.changes}
          preview={preview.result}
          onClose={() => setPreview(null)}
          onSaved={(next) => {
            queryClient.setQueryData(["tier-refunds"], next);
            setPreview(null);
            setDraft({});
          }}
          onStale={() => {
            setPreview(null);
            void queryClient.invalidateQueries({ queryKey: ["tier-refunds"] });
          }}
        />
      )}
    </Card>
  );
}

function ConfirmSettingsDialog({
  changes,
  preview,
  onClose,
  onSaved,
  onStale,
}: {
  changes: Partial<TierRefundConfig>;
  preview: TierRefundConfigPreview;
  onClose: () => void;
  onSaved: (next: TierRefundOverview) => void;
  onStale: () => void;
}) {
  const [reason, setReason] = useState("");
  const mutation = useMutation({
    mutationFn: async () =>
      (
        await updateTierRefundConfig({
          ...changes,
          expectedRevision: preview.revision,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        })
      ).data.data,
    onSuccess: (next) => {
      toast.success("Refund settings saved", {
        description: "They apply to the next refund.",
      });
      onSaved(next);
    },
    onError: (error) => {
      const status = (error as { response?: { status?: number } })?.response
        ?.status;
      if (status === 409) onStale();
    },
  });
  const close = () => {
    if (!mutation.isPending) onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? null : close())}>
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Review changes to the refund settings</DialogTitle>
          <DialogDescription>
            Checked by the server against the settings as they are now. Nothing
            is saved until you confirm.
          </DialogDescription>
        </DialogHeader>

        {preview.warnings.length > 0 && (
          <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <ul className="list-disc space-y-1 pl-4">
              {preview.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        )}

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Setting</TableHead>
              <TableHead>Now</TableHead>
              <TableHead>After</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {preview.changes.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="text-gray-500">
                  The server sees no change.
                </TableCell>
              </TableRow>
            ) : (
              preview.changes.map((change) => (
                <TableRow key={change.field}>
                  <TableCell className="font-medium">
                    {TIER_REFUND_FIELDS[change.field]?.label ?? change.field}
                  </TableCell>
                  <TableCell className="text-gray-500">
                    {formatTierRefundValue(change.field, change.from)}
                  </TableCell>
                  <TableCell>
                    {formatTierRefundValue(change.field, change.to)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>

        <div className="space-y-2">
          <Label htmlFor="tier-refund-settings-reason">Reason</Label>
          <Textarea
            id="tier-refund-settings-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            placeholder="e.g. Raise the ceiling for Ultra refunds"
            disabled={mutation.isPending}
          />
          <p className="text-muted-foreground text-xs">
            Optional. Saved with the change and your name.
          </p>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={close}
            disabled={mutation.isPending}
            className="cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending || preview.changes.length === 0}
            className="cursor-pointer"
          >
            {mutation.isPending && <Loader2 className="animate-spin" />}
            Confirm and save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
