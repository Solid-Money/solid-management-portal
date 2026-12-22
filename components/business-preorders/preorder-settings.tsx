"use client";

import { useMemo, useState } from "react";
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
import {
  useBusinessPreorderSettings,
  useConfirmBusinessPreorderSettings,
  usePreviewBusinessPreorderSettings,
} from "@/hooks/use-business-preorders";
import { describeApiError } from "@/lib/api";
import {
  BUSINESS_PREORDER_SETTING_FIELDS,
  type BusinessPreorderDraft,
  sameSettings,
  settingInputValue,
  settingsFromDraft,
} from "@/lib/business-preorders";
import { cn, formatDateTime } from "@/lib/utils";
import type {
  BusinessPreorderSettings,
  BusinessPreorderSettingsPreview,
} from "@/types/business-preorders";

/**
 * The pre-order offer: on or off, price, launch, refund deadline, the form's
 * volume choices, the confirmation email and the testers. Each is an app
 * config key the accounts service reads on every request. Nothing is saved
 * until the server's preview is confirmed, and a save prepared against
 * settings someone else changed since is refused (409) and previewed again.
 */
export default function BusinessPreorderSettingsCard() {
  const { data, isLoading, error } = useBusinessPreorderSettings();
  const [draft, setDraft] = useState<BusinessPreorderDraft>({});
  const [preview, setPreview] = useState<{
    settings: BusinessPreorderSettings;
    result: BusinessPreorderSettingsPreview;
  } | null>(null);
  const previewMutation = usePreviewBusinessPreorderSettings();

  const proposed = useMemo(
    () => (data ? settingsFromDraft(data.settings, draft) : null),
    [data, draft],
  );
  const hasErrors = !!proposed && Object.keys(proposed.errors).length > 0;
  const changed =
    !!data && !!proposed && !sameSettings(data.settings, proposed.settings);
  const canEdit = data?.canEdit === true;
  const locked = previewMutation.isPending || !!preview || !canEdit;

  const lastChanged = useMemo(() => {
    const dates = Object.values(data?.updatedAt ?? {})
      .filter((value): value is string => !!value)
      .sort();
    return dates.at(-1) ?? null;
  }, [data]);

  const set = (field: keyof BusinessPreorderSettings, value: string | boolean) =>
    setDraft((current) => ({ ...current, [field]: value }));

  const runPreview = () => {
    if (!proposed) return;
    const settings = proposed.settings;
    previewMutation.mutate(
      { settings },
      { onSuccess: (result) => setPreview({ settings, result }) },
    );
  };

  return (
    <Card id="business-preorder-settings">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Settings2 className="h-4 w-4 text-gray-500" />
          Offer settings
        </CardTitle>
        <CardDescription>
          What the app offers and charges.{" "}
          {lastChanged
            ? `Last changed ${formatDateTime(lastChanged)}.`
            : "Still on the defaults."}
          {data && !canEdit && (
            <>
              {" "}
              Read-only for you: changes need BUSINESS_PREORDER_ADMIN_EMAILS (or
              DEPOSIT_FEE_ADMIN_EMAILS).
            </>
          )}
        </CardDescription>
        {canEdit && (
          <CardAction className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDraft({})}
              disabled={Object.keys(draft).length === 0 || locked}
              className="cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
            <Button
              size="sm"
              onClick={runPreview}
              disabled={!changed || hasErrors || locked}
              className="cursor-pointer"
            >
              {previewMutation.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              Preview changes
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
          </div>
        ) : !data || !proposed ? (
          <p className="text-sm text-red-600">
            Could not load the settings: {describeApiError(error)}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {BUSINESS_PREORDER_SETTING_FIELDS.map(
              ({ field, label, kind, help, placeholder }) => {
                const id = `business-preorder-${field}`;
                const value =
                  draft[field] ?? settingInputValue(data.settings, field);
                const fieldError = proposed.errors[field];
                const isDefault =
                  JSON.stringify(data.settings[field]) ===
                  JSON.stringify(data.defaults[field]);
                if (kind === "switch") {
                  return (
                    <div
                      key={field}
                      className="flex items-start justify-between gap-3 rounded-md border border-gray-200 p-3 md:col-span-2"
                    >
                      <div className="space-y-1">
                        <Label htmlFor={id}>{label}</Label>
                        <p id={`${id}-help`} className="text-xs text-gray-500">
                          {help}
                        </p>
                      </div>
                      <Switch
                        id={id}
                        checked={value === true}
                        onCheckedChange={(next) => set(field, next)}
                        disabled={locked}
                        aria-describedby={`${id}-help`}
                      />
                    </div>
                  );
                }
                return (
                  <div key={field} className="space-y-1.5">
                    <Label htmlFor={id}>
                      {label}
                      {!isDefault && draft[field] === undefined && (
                        <span className="ml-2 text-xs font-normal text-gray-400">
                          changed from default
                        </span>
                      )}
                    </Label>
                    {kind === "lines" ? (
                      <Textarea
                        id={id}
                        value={String(value)}
                        onChange={(event) => set(field, event.target.value)}
                        disabled={locked}
                        rows={field === "monthlyVolumeOptions" ? 5 : 3}
                        placeholder={placeholder}
                        aria-describedby={`${id}-help`}
                      />
                    ) : (
                      <div className="flex items-center gap-2">
                        {kind === "usd" && (
                          <span className="text-sm text-gray-500">$</span>
                        )}
                        <Input
                          id={id}
                          type={
                            kind === "date"
                              ? "date"
                              : kind === "text"
                                ? "text"
                                : "number"
                          }
                          inputMode={
                            kind === "usd"
                              ? "decimal"
                              : kind === "integer"
                                ? "numeric"
                                : undefined
                          }
                          step={kind === "usd" ? "0.01" : kind === "integer" ? "1" : undefined}
                          min={kind === "usd" || kind === "integer" ? 0 : undefined}
                          value={String(value)}
                          onChange={(event) => set(field, event.target.value)}
                          disabled={locked}
                          placeholder={placeholder}
                          aria-invalid={fieldError ? true : undefined}
                          aria-describedby={`${id}-help`}
                        />
                      </div>
                    )}
                    <p
                      id={`${id}-help`}
                      className={cn(
                        "text-xs",
                        fieldError ? "text-red-600" : "text-gray-500",
                      )}
                    >
                      {fieldError ?? help}
                    </p>
                  </div>
                );
              },
            )}
          </div>
        )}
      </CardContent>
      {preview && (
        <ConfirmSettingsDialog
          settings={preview.settings}
          preview={preview.result}
          onClose={() => setPreview(null)}
          onSaved={() => {
            setPreview(null);
            setDraft({});
          }}
        />
      )}
    </Card>
  );
}

function ConfirmSettingsDialog({
  settings,
  preview,
  onClose,
  onSaved,
}: {
  settings: BusinessPreorderSettings;
  preview: BusinessPreorderSettingsPreview;
  onClose: () => void;
  onSaved: () => void;
}) {
  const mutation = useConfirmBusinessPreorderSettings();
  const close = () => {
    if (!mutation.isPending) onClose();
  };
  const confirm = () =>
    mutation.mutate(
      { settings, previewHash: preview.previewHash },
      {
        onSuccess: () => {
          toast.success("Pre-order settings saved", {
            description: "The app shows them within a minute.",
          });
          onSaved();
        },
        onError: (error) => {
          const status = (error as { response?: { status?: number } })
            ?.response?.status;
          // Someone changed the settings after this preview: the dialog
          // closes on the reloaded settings, and the draft stays to preview
          // again.
          if (status === 409) onClose();
        },
      },
    );

  return (
    <Dialog open onOpenChange={(open) => (open ? null : close())}>
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Review changes to the pre-order offer</DialogTitle>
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
                  <TableCell className="font-medium">{change.label}</TableCell>
                  <TableCell className="whitespace-pre-wrap text-gray-500">
                    {change.from}
                  </TableCell>
                  <TableCell className="whitespace-pre-wrap">
                    {change.to}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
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
            onClick={confirm}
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
