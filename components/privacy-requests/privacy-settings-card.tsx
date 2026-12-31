"use client";

import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, Eye, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { PrivacyActionDialog } from "@/components/privacy-requests/privacy-action-dialog";
import { previewPrivacySettings, savePrivacySettings } from "@/lib/api";
import {
  PRIVACY_GROUP_LABELS,
  PRIVACY_GROUP_ORDER,
  PRIVACY_VENDOR_LABELS,
  describePrivacyValue,
  effectivePrivacyActions,
  parsePrivacyList,
  privacyFieldLabel,
  privacySettingsErrors,
  privacySettingsPatch,
} from "@/lib/privacy-requests";
import type {
  PrivacyConfigPatch,
  PrivacyConfigPreview,
  PrivacyLocationAction,
  PrivacyRequestsConfig,
  PrivacyRequestsOverview,
  PrivacyVendorKey,
} from "@/types/privacy-requests";

/** The form: numbers and lists as typed, turned into settings on Preview. */
interface SettingsForm {
  appRequestsEnabled: boolean;
  responseDays: string;
  maxExtensionDays: string;
  dueSoonDays: string;
  requireSecondApproval: boolean;
  operators: string;
  holdRejectLabels: string;
  holdMinBalanceUsd: string;
  holdWhenBalanceUnknown: boolean;
  holdOnActiveCard: boolean;
  holdRecentActivityDays: string;
  stopMarketingOnRequest: boolean;
  completionEmailTemplateId: string;
  locations: Record<string, PrivacyLocationAction>;
  exportIncludeVendorData: boolean;
  exportMaxRecordsPerLocation: string;
}

function toForm(
  config: PrivacyRequestsConfig,
  actions: Record<string, PrivacyLocationAction>,
): SettingsForm {
  return {
    appRequestsEnabled: config.appRequestsEnabled,
    responseDays: String(config.responseDays),
    maxExtensionDays: String(config.maxExtensionDays),
    dueSoonDays: String(config.dueSoonDays),
    requireSecondApproval: config.requireSecondApproval,
    operators: config.operators.join("\n"),
    holdRejectLabels: config.holdRejectLabels.join(", "),
    holdMinBalanceUsd: String(config.holdMinBalanceUsd),
    holdWhenBalanceUnknown: config.holdWhenBalanceUnknown,
    holdOnActiveCard: config.holdOnActiveCard,
    holdRecentActivityDays: String(config.holdRecentActivityDays),
    stopMarketingOnRequest: config.stopMarketingOnRequest,
    completionEmailTemplateId:
      config.completionEmailTemplateId === null
        ? ""
        : String(config.completionEmailTemplateId),
    locations: { ...actions },
    exportIncludeVendorData: config.exportIncludeVendorData,
    exportMaxRecordsPerLocation: String(config.exportMaxRecordsPerLocation),
  };
}

/** A typed number; NaN for anything else, which the checks then name. */
function num(text: string): number {
  return text.trim() === "" ? Number.NaN : Number(text);
}

function toConfig(form: SettingsForm): PrivacyRequestsConfig {
  return {
    appRequestsEnabled: form.appRequestsEnabled,
    responseDays: num(form.responseDays),
    maxExtensionDays: num(form.maxExtensionDays),
    dueSoonDays: num(form.dueSoonDays),
    requireSecondApproval: form.requireSecondApproval,
    operators: parsePrivacyList(form.operators, true),
    holdRejectLabels: parsePrivacyList(form.holdRejectLabels).map((label) =>
      label.toUpperCase(),
    ),
    holdMinBalanceUsd: num(form.holdMinBalanceUsd),
    holdWhenBalanceUnknown: form.holdWhenBalanceUnknown,
    holdOnActiveCard: form.holdOnActiveCard,
    holdRecentActivityDays: num(form.holdRecentActivityDays),
    stopMarketingOnRequest: form.stopMarketingOnRequest,
    completionEmailTemplateId:
      form.completionEmailTemplateId.trim() === ""
        ? null
        : num(form.completionEmailTemplateId),
    locations: form.locations,
    exportIncludeVendorData: form.exportIncludeVendorData,
    exportMaxRecordsPerLocation: num(form.exportMaxRecordsPerLocation),
  };
}

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

function Toggle({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-md border p-3">
      <div className="space-y-0.5">
        <Label htmlFor={id}>{label}</Label>
        {hint && <p className="text-xs text-gray-500">{hint}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

const VENDOR_LOCATION: Record<string, PrivacyVendorKey> = {
  "vendor.brevo": "brevo",
  "vendor.amplitude": "amplitude",
  "vendor.intercom": "intercom",
};

/**
 * Privacy requests → Settings: deadlines, who may erase, what holds an
 * erasure, and what is erased or kept. Every change goes Preview → Confirm;
 * the server saves only what was previewed, and only operators can change
 * who the operators are.
 */
export function PrivacySettingsCard({
  overview,
  onSaved,
}: {
  overview: PrivacyRequestsOverview;
  onSaved: (overview: PrivacyRequestsOverview) => void;
}) {
  const savedActions = useMemo(
    () => effectivePrivacyActions(overview.catalog, overview.config.locations),
    [overview.catalog, overview.config.locations],
  );
  const [form, setForm] = useState<SettingsForm>(() =>
    toForm(overview.config, savedActions),
  );
  const [preview, setPreview] = useState<{
    patch: PrivacyConfigPatch;
    result: PrivacyConfigPreview;
  } | null>(null);

  const draft = useMemo(() => toConfig(form), [form]);
  const errors = useMemo(() => privacySettingsErrors(draft), [draft]);
  const patch = useMemo(
    () => privacySettingsPatch(overview.config, draft, overview.catalog),
    [overview.config, draft, overview.catalog],
  );
  const dirty = Object.keys(patch).length > 0;
  // Unreadable settings are saved as shown to recover, with nothing edited.
  const canPreview = errors.length === 0 && (dirty || overview.unreadable);

  const set = <K extends keyof SettingsForm>(key: K, value: SettingsForm[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const previewMutation = useMutation({
    mutationFn: async (sent: PrivacyConfigPatch) =>
      (await previewPrivacySettings(sent)).data.data,
    onSuccess: (result, sent) => setPreview({ patch: sent, result }),
  });

  const saveMutation = useMutation({
    mutationFn: async (reason: string) => {
      if (!preview) throw new Error("Nothing previewed");
      return (
        await savePrivacySettings({
          patch: preview.patch,
          expectedRevision: preview.result.revision,
          confirmation: preview.result.confirmation,
          reason: reason || undefined,
        })
      ).data.data;
    },
    onSuccess: (next) => {
      toast.success("Privacy settings saved");
      setPreview(null);
      onSaved(next);
    },
  });

  const groups = PRIVACY_GROUP_ORDER.map((group) => ({
    group,
    entries: overview.catalog.filter((entry) => entry.group === group),
  })).filter((g) => g.entries.length > 0);

  const noOperators = overview.config.operators.length === 0;

  return (
    <Card id="privacy-settings">
      <CardHeader>
        <CardTitle>Settings</CardTitle>
        <CardDescription>
          Deadlines, who may erase, what puts an erasure on hold, and what is
          erased or kept. Every change is previewed first and written to the
          audit log.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {overview.unreadable && (
          <div className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            The saved settings could not be read. Defaults are shown and nobody
            can erase until they are saved again.
          </div>
        )}
        {noOperators && (
          <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            No operators yet: nobody can run an erasure, approve one or download
            a copy. Add the first operators below; after that only operators can
            change the list.
          </div>
        )}

        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-gray-900">Requests</h3>
          <Toggle
            id="privacy-app-requests"
            label="Customers can ask from the app"
            hint="Settings → Privacy in the app: ask for a copy or for erasure."
            checked={form.appRequestsEnabled}
            onChange={(v) => set("appRequestsEnabled", v)}
          />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field
              id="privacy-response-days"
              label="Days to answer"
              hint="GDPR: one month from the day it arrives."
            >
              <Input
                id="privacy-response-days"
                inputMode="numeric"
                value={form.responseDays}
                onChange={(e) => set("responseDays", e.target.value)}
              />
            </Field>
            <Field
              id="privacy-extension-days"
              label="Longest extension (days)"
              hint="GDPR allows two more months for complex requests."
            >
              <Input
                id="privacy-extension-days"
                inputMode="numeric"
                value={form.maxExtensionDays}
                onChange={(e) => set("maxExtensionDays", e.target.value)}
              />
            </Field>
            <Field
              id="privacy-due-soon"
              label="Due soon (days before)"
              hint="Shown amber this many days before the deadline."
            >
              <Input
                id="privacy-due-soon"
                inputMode="numeric"
                value={form.dueSoonDays}
                onChange={(e) => set("dueSoonDays", e.target.value)}
              />
            </Field>
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-gray-900">Who may erase</h3>
          <Field
            id="privacy-operators"
            label="Operators"
            hint="One email per line. Operators run and approve erasures, release checks and download copies."
          >
            <Textarea
              id="privacy-operators"
              rows={3}
              value={form.operators}
              onChange={(e) => set("operators", e.target.value)}
            />
          </Field>
          <Toggle
            id="privacy-second-approval"
            label="A second operator approves each erasure"
            hint="The second operator sees the same preview before it runs."
            checked={form.requireSecondApproval}
            onChange={(v) => set("requireSecondApproval", v)}
          />
          {!overview.youAreOperator && !noOperators && (
            <p className="text-xs text-gray-500">
              You are not an operator: you can change the other settings, not
              these two.
            </p>
          )}
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-gray-900">
            Hold an erasure when
          </h3>
          <Field
            id="privacy-reject-labels"
            label="The ID check was rejected with"
            hint="Sumsub and card-provider rejection labels, comma-separated. A hold can be released by an operator with a reason."
          >
            <Input
              id="privacy-reject-labels"
              value={form.holdRejectLabels}
              onChange={(e) => set("holdRejectLabels", e.target.value)}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              id="privacy-min-balance"
              label="Balances add up to at least (USD)"
              hint="Wallet, savings and card together. At 0 every erasure is held until an operator releases it."
            >
              <Input
                id="privacy-min-balance"
                inputMode="decimal"
                value={form.holdMinBalanceUsd}
                onChange={(e) => set("holdMinBalanceUsd", e.target.value)}
              />
            </Field>
            <Field
              id="privacy-recent-days"
              label="Money moved within (days)"
              hint="0 turns this check off."
            >
              <Input
                id="privacy-recent-days"
                inputMode="numeric"
                value={form.holdRecentActivityDays}
                onChange={(e) => set("holdRecentActivityDays", e.target.value)}
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle
              id="privacy-unknown-balance"
              label="A balance cannot be read"
              checked={form.holdWhenBalanceUnknown}
              onChange={(v) => set("holdWhenBalanceUnknown", v)}
            />
            <Toggle
              id="privacy-active-card"
              label="A card is still active"
              checked={form.holdOnActiveCard}
              onChange={(v) => set("holdOnActiveCard", v)}
            />
          </div>
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-gray-900">
            Customer emails and marketing
          </h3>
          <Toggle
            id="privacy-stop-marketing"
            label="Stop marketing as soon as an erasure is asked for"
            hint="Turns marketing off and takes them off Brevo marketing lists the moment the request is recorded."
            checked={form.stopMarketingOnRequest}
            onChange={(v) => set("stopMarketingOnRequest", v)}
          />
          <Field
            id="privacy-template"
            label="Brevo template emailed when an erasure is done"
            hint="Template number in Brevo. Empty sends nothing."
          >
            <Input
              id="privacy-template"
              inputMode="numeric"
              value={form.completionEmailTemplateId}
              onChange={(e) => set("completionEmailTemplateId", e.target.value)}
              className="max-w-xs"
            />
          </Field>
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-gray-900">Copy of data</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <Toggle
              id="privacy-export-vendors"
              label="Include provider data"
              hint="The Brevo contact and the Sumsub ID-check record."
              checked={form.exportIncludeVendorData}
              onChange={(v) => set("exportIncludeVendorData", v)}
            />
            <Field
              id="privacy-export-max"
              label="Most records per section"
              hint="Larger sections say how many more exist."
            >
              <Input
                id="privacy-export-max"
                inputMode="numeric"
                value={form.exportMaxRecordsPerLocation}
                onChange={(e) =>
                  set("exportMaxRecordsPerLocation", e.target.value)
                }
              />
            </Field>
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-gray-900">
              Where a customer&apos;s data is, and what an erasure does to it
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(PRIVACY_VENDOR_LABELS) as PrivacyVendorKey[]).map(
                (vendor) => (
                  <Badge
                    key={vendor}
                    variant={overview.vendors[vendor] ? "success" : "warning"}
                  >
                    {PRIVACY_VENDOR_LABELS[vendor]}:{" "}
                    {overview.vendors[vendor] ? "set up" : "no key"}
                  </Badge>
                ),
              )}
            </div>
          </div>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead className="w-36">On erasure</TableHead>
                  <TableHead>What it means</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {groups.map(({ group, entries }) => (
                  <GroupRows
                    key={group}
                    label={PRIVACY_GROUP_LABELS[group]}
                    entries={entries}
                    actions={form.locations}
                    vendors={overview.vendors}
                    onChange={(id, action) =>
                      set("locations", { ...form.locations, [id]: action })
                    }
                  />
                ))}
              </TableBody>
            </Table>
          </div>
        </section>

        {errors.length > 0 && (dirty || overview.unreadable) && (
          <ul className="list-disc space-y-1 rounded-md border border-red-200 bg-red-50 p-3 pl-7 text-sm text-red-800">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}
      </CardContent>

      <CardFooter className="flex flex-wrap justify-end gap-2">
        <Button
          variant="outline"
          disabled={!dirty || previewMutation.isPending}
          onClick={() => setForm(toForm(overview.config, savedActions))}
        >
          <RotateCcw className="h-4 w-4" />
          Reset
        </Button>
        <Button
          disabled={!canPreview || previewMutation.isPending}
          onClick={() => previewMutation.mutate(patch)}
        >
          {previewMutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Eye className="h-4 w-4" />
          )}
          {dirty ? "Preview changes" : "Preview saving these settings"}
        </Button>
      </CardFooter>

      <PrivacyActionDialog
        open={preview !== null}
        onOpenChange={(open) => !open && setPreview(null)}
        title="Save privacy settings?"
        description="These changes apply to every request from now on."
        reasonLabel="Why"
        reasonRequired={false}
        confirmLabel="Confirm and save"
        confirmDisabled={Boolean(preview?.result.refusal)}
        pending={saveMutation.isPending}
        onConfirm={(reason) => saveMutation.mutate(reason)}
      >
        {preview && (
          <div className="space-y-4">
            {preview.result.refusal && (
              <div className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {preview.result.refusal}
              </div>
            )}
            {preview.result.changes.length === 0 && (
              <p className="text-sm text-gray-600">
                No setting changes. Saving stores the settings shown, so they
                can be read again.
              </p>
            )}
            <ul className="divide-y rounded-md border text-sm empty:hidden">
              {preview.result.changes.map((change) => (
                <li key={change.field} className="space-y-0.5 px-3 py-2">
                  <div className="font-medium text-gray-900">
                    {privacyFieldLabel(change.field, overview.catalog)}
                  </div>
                  <div className="text-gray-600">
                    {describePrivacyValue(change.from)} →{" "}
                    <span className="font-medium text-gray-900">
                      {describePrivacyValue(change.to)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
            {preview.result.warnings.length > 0 && (
              <ul className="space-y-1 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                {preview.result.warnings.map((warning) => (
                  <li key={warning} className="flex gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    {warning}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </PrivacyActionDialog>
    </Card>
  );
}

function GroupRows({
  label,
  entries,
  actions,
  vendors,
  onChange,
}: {
  label: string;
  entries: PrivacyRequestsOverview["catalog"];
  actions: Record<string, PrivacyLocationAction>;
  vendors: PrivacyRequestsOverview["vendors"];
  onChange: (id: string, action: PrivacyLocationAction) => void;
}) {
  return (
    <>
      <TableRow className="bg-gray-50 hover:bg-gray-50">
        <TableCell
          colSpan={3}
          className="py-1.5 text-xs font-semibold tracking-wide text-gray-500 uppercase"
        >
          {label}
        </TableCell>
      </TableRow>
      {entries.map((entry) => {
        const action = actions[entry.id] ?? entry.defaultAction;
        const vendor = VENDOR_LOCATION[entry.id];
        const missingKey = vendor && action === "erase" && !vendors[vendor];
        return (
          <TableRow key={entry.id}>
            <TableCell className="align-top font-medium">
              {entry.label}
              {missingKey && (
                <Badge variant="danger" className="ml-2">
                  no key
                </Badge>
              )}
            </TableCell>
            <TableCell className="align-top">
              {entry.erasable ? (
                <Select
                  value={action}
                  onValueChange={(value) =>
                    onChange(entry.id, value as PrivacyLocationAction)
                  }
                >
                  <SelectTrigger className="h-8 w-28">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="erase">Erase</SelectItem>
                    <SelectItem value="keep">Keep</SelectItem>
                  </SelectContent>
                </Select>
              ) : (
                <Badge variant="muted">Always kept</Badge>
              )}
            </TableCell>
            <TableCell className="align-top text-xs whitespace-normal text-gray-600">
              {action === "keep"
                ? (entry.keepReason ?? "Kept.")
                : (entry.eraseNote ?? "Removed.")}
              {entry.manualStep && (
                <div className="mt-1 text-amber-700">
                  By hand: {entry.manualStep}
                </div>
              )}
              {missingKey && (
                <div className="mt-1 text-red-700">
                  This server has no key for it: an erasure is refused until the
                  key is added or this is set to keep.
                </div>
              )}
            </TableCell>
          </TableRow>
        );
      })}
    </>
  );
}
