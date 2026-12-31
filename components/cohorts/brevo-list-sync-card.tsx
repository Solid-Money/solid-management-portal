"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Eye,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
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
  SelectGroup,
  SelectItem,
  SelectLabel,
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
import {
  BrevoSyncConfirmDialog,
  type BrevoSyncChangeRow,
} from "@/components/cohorts/brevo-sync-confirm-dialog";
import { BrevoSyncImpactTable } from "@/components/cohorts/brevo-sync-impact-table";
import {
  getBrevoListSync,
  previewBrevoListSync,
  previewBrevoListSyncRun,
  runBrevoListSync,
  saveBrevoListSync,
} from "@/lib/api";
import {
  BREVO_PURPOSE_LABELS,
  BREVO_SYNC_FIELD_LABELS,
  BREVO_SYNC_RULES,
  brevoMappingErrors,
  brevoRunState,
  brevoSyncPatch,
  describeBrevoSyncValue,
  newMapping,
} from "@/lib/brevo-sync";
import { formatDateTime } from "@/lib/utils";
import { COHORT_GROUP_META, type CohortGroup } from "@/types";
import type {
  BrevoListMapping,
  BrevoListPurpose,
  BrevoListSyncConfig,
  BrevoListSyncOverview,
  BrevoListSyncPatch,
  BrevoListSyncPreview,
  BrevoListSyncRunPreview,
} from "@/types/brevo-sync";

export const BREVO_LIST_SYNC_KEY = ["brevo-list-sync"] as const;

/** How often the card checks on a run in progress. */
const RUN_POLL_MS = 5_000;

const GROUP_ORDER: CohortGroup[] = ["general", "rain", "wirex", "inactive"];

/**
 * Cohorts → Brevo list sync: which cohorts feed which Brevo lists every
 * night, and who may be on them. Every change goes Preview → Confirm: the
 * server shows what it would add to and remove from each list, and saves
 * only what was previewed. A run can be previewed and started the same way.
 */
export function BrevoListSyncCard() {
  const queryClient = useQueryClient();
  const overview = useQuery({
    queryKey: BREVO_LIST_SYNC_KEY,
    queryFn: async () => (await getBrevoListSync()).data.data,
    retry: false,
    // A run started here finishes in the background: check on it until it does.
    refetchInterval: (query) =>
      query.state.data?.running ? RUN_POLL_MS : false,
  });

  if (overview.isPending) {
    return (
      <Card>
        <CardContent className="flex justify-center py-10">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        </CardContent>
      </Card>
    );
  }
  // A failed background refresh keeps the last overview: the editor stays, so
  // an unsaved draft or an open preview is not lost.
  if (!overview.data) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Brevo list sync</CardTitle>
        </CardHeader>
        <CardContent className="py-6 text-sm text-gray-600">
          The sync settings could not be loaded.{" "}
          <Button
            variant="link"
            className="px-0"
            onClick={() => overview.refetch()}
          >
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }
  return (
    <BrevoListSyncEditor
      // A new revision (another admin saved) starts the form from it.
      key={overview.data.revision}
      overview={overview.data}
      refreshFailed={overview.isRefetchError}
      onRetryRefresh={() => void overview.refetch()}
      onSaved={(next) => queryClient.setQueryData(BREVO_LIST_SYNC_KEY, next)}
      onRefresh={() =>
        void queryClient.invalidateQueries({ queryKey: BREVO_LIST_SYNC_KEY })
      }
    />
  );
}

function BrevoListSyncEditor({
  overview,
  refreshFailed,
  onRetryRefresh,
  onSaved,
  onRefresh,
}: {
  overview: BrevoListSyncOverview;
  refreshFailed: boolean;
  onRetryRefresh: () => void;
  onSaved: (overview: BrevoListSyncOverview) => void;
  onRefresh: () => void;
}) {
  const saved = overview.config;
  const [draft, setDraft] = useState<BrevoListSyncConfig>(() =>
    cloneConfig(saved),
  );
  const [preview, setPreview] = useState<{
    patch: BrevoListSyncPatch;
    result: BrevoListSyncPreview;
  } | null>(null);
  const [runPreview, setRunPreview] = useState<BrevoListSyncRunPreview | null>(
    null,
  );
  const [newerSaved, setNewerSaved] = useState(false);

  const cohortName = useMemo(() => {
    const names = new Map(
      overview.cohorts.map((cohort) => [cohort.cohortId, cohort.cohortName]),
    );
    return (cohortId: string) => names.get(cohortId) ?? cohortId;
  }, [overview.cohorts]);
  const knownCohorts = useMemo(
    () => new Set(overview.cohorts.map((cohort) => cohort.cohortId)),
    [overview.cohorts],
  );

  const patch = useMemo(() => brevoSyncPatch(saved, draft), [saved, draft]);
  const dirty = Object.keys(patch).length > 0;
  const rowErrors = useMemo(
    () => brevoMappingErrors(draft.lists, knownCohorts),
    [draft.lists, knownCohorts],
  );
  // A save while the deployment's lists or unreadable settings apply pins
  // them, so it is allowed with nothing edited.
  const canPreview =
    rowErrors.size === 0 &&
    (dirty || overview.usingDeploymentDefaults || overview.unreadable);

  const previewMutation = useMutation({
    mutationFn: async (body: BrevoListSyncPatch) =>
      (await previewBrevoListSync(body)).data.data,
    onSuccess: (result, body) => {
      // A newer revision (another admin saved) is not loaded here: that would
      // start the form afresh and drop this draft. The preview already shows
      // the result on top of their save, and Confirm sends its revision.
      setPreview({ patch: body, result });
      if (result.revision !== overview.revision) setNewerSaved(true);
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (reason: string | undefined) => {
      if (!preview) throw new Error("Preview first");
      return (
        await saveBrevoListSync({
          ...preview.patch,
          reason,
          expectedRevision: preview.result.revision,
          confirmation: preview.result.confirmation,
        })
      ).data.data;
    },
    onSuccess: (next) => {
      toast.success("Brevo list sync settings saved");
      setPreview(null);
      onSaved(next);
    },
    onError: () => {
      // The settings moved or the change differs: the dialog's numbers are stale.
      setPreview(null);
      onRefresh();
    },
  });

  const runPreviewMutation = useMutation({
    mutationFn: async () => (await previewBrevoListSyncRun()).data.data,
    onSuccess: (result) => {
      setRunPreview(result);
      if (result.revision !== overview.revision) setNewerSaved(true);
    },
  });

  const runMutation = useMutation({
    mutationFn: async (reason: string | undefined) => {
      if (!runPreview) throw new Error("Preview first");
      return (
        await runBrevoListSync({
          reason,
          expectedRevision: runPreview.revision,
          confirmation: runPreview.confirmation,
        })
      ).data.data;
    },
    onSuccess: (next) => {
      toast.success("Sync started. Its outcome shows here when it finishes.");
      setRunPreview(null);
      onSaved(next);
    },
    onError: () => {
      setRunPreview(null);
      onRefresh();
    },
  });

  const busy =
    previewMutation.isPending ||
    saveMutation.isPending ||
    runPreviewMutation.isPending ||
    runMutation.isPending;

  const setField = (
    field: keyof Omit<BrevoListSyncConfig, "lists">,
    value: boolean,
  ) => setDraft((current) => ({ ...current, [field]: value }));
  const setMapping = (index: number, change: Partial<BrevoListMapping>) =>
    setDraft((current) => ({
      ...current,
      lists: current.lists.map((mapping, i) =>
        i === index ? { ...mapping, ...change } : mapping,
      ),
    }));

  const changeRows: BrevoSyncChangeRow[] =
    preview?.result.changes.map((change) => ({
      label: BREVO_SYNC_FIELD_LABELS[change.field],
      from: describeBrevoSyncValue(change.field, change.from, cohortName),
      to: describeBrevoSyncValue(change.field, change.to, cohortName),
    })) ?? [];

  const runState = brevoRunState(overview.lastRun, overview.running);

  return (
    <Card id="brevo-list-sync">
      <CardHeader>
        <div className="space-y-1">
          <CardTitle className="text-base">Brevo list sync</CardTitle>
          <CardDescription>
            Which cohorts feed which Brevo contact lists, and who may be on
            them. Saved changes apply from the next sync.
          </CardDescription>
        </div>
        <div className="flex flex-wrap justify-end gap-1">
          <Badge variant={saved.syncEnabled ? "success" : "muted"}>
            Nightly sync {saved.syncEnabled ? "on" : "off"}
          </Badge>
          {overview.usingDeploymentDefaults && (
            <Badge variant="info">Deployment list ids</Badge>
          )}
          {overview.unreadable && (
            <Badge variant="danger">Stored settings unreadable</Badge>
          )}
          {dirty && <Badge variant="warning">Unsaved changes</Badge>}
        </div>
      </CardHeader>

      <CardContent className="space-y-6 py-4">
        {refreshFailed && (
          <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="flex-1">
              The latest sync status could not be loaded. What is shown may be
              out of date; your edits are kept.
            </span>
            <Button size="sm" variant="outline" onClick={onRetryRefresh}>
              Try again
            </Button>
          </div>
        )}
        {newerSaved && (
          <div className="flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="flex-1">
              Another admin saved these settings after you opened them. Previews
              include their save. Reload to start from the latest settings (this
              drops your unsaved edits).
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={onRefresh}
            >
              Reload
            </Button>
          </div>
        )}
        <fieldset disabled={busy} className="space-y-3">
          <legend className="mb-2 text-sm font-semibold text-gray-900">
            Rules
          </legend>
          {BREVO_SYNC_RULES.map((rule) => {
            const inactive =
              rule.field === "includeUsersWithoutConsentRecord" &&
              !draft.requireMarketingConsent;
            const id = `brevo-rule-${rule.field}`;
            return (
              <div
                key={rule.field}
                className="flex items-start justify-between gap-4 rounded-md border px-3 py-2"
              >
                <div className="space-y-0.5">
                  <Label htmlFor={id} className="text-sm font-medium">
                    {rule.label}
                  </Label>
                  <p className="text-xs text-gray-500">
                    {rule.description}
                    {inactive &&
                      " Only applies while marketing lists require agreement."}
                  </p>
                </div>
                <Switch
                  id={id}
                  checked={draft[rule.field]}
                  onCheckedChange={(value) => setField(rule.field, value)}
                  disabled={busy || inactive}
                  aria-label={rule.label}
                />
              </div>
            );
          })}
        </fieldset>

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-900">
              Synced lists
            </h3>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() =>
                setDraft((current) => ({
                  ...current,
                  lists: [...current.lists, newMapping()],
                }))
              }
            >
              <Plus className="h-4 w-4" />
              Add list
            </Button>
          </div>
          <p className="text-xs text-gray-500">
            Each list is fully managed: the sync removes anyone on it who is not
            an eligible member of its cohort, including contacts added by hand
            in Brevo.
          </p>
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cohort</TableHead>
                  <TableHead className="w-36">Brevo list id</TableHead>
                  <TableHead className="w-40">Purpose</TableHead>
                  <TableHead className="w-20">Synced</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {draft.lists.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="py-6 text-center text-sm text-gray-500"
                    >
                      No lists are synced.
                    </TableCell>
                  </TableRow>
                )}
                {draft.lists.map((mapping, index) => (
                  <TableRow key={index}>
                    <TableCell className="align-top">
                      <Select
                        value={mapping.cohortId || undefined}
                        onValueChange={(cohortId) =>
                          setMapping(index, { cohortId })
                        }
                        disabled={busy}
                      >
                        <SelectTrigger
                          className="w-64"
                          aria-label={`Cohort for row ${index + 1}`}
                        >
                          <SelectValue placeholder="Pick a cohort" />
                        </SelectTrigger>
                        <SelectContent>
                          {GROUP_ORDER.map((group) => {
                            const options = overview.cohorts.filter(
                              (cohort) =>
                                (cohort.active ? cohort.group : "inactive") ===
                                group,
                            );
                            if (options.length === 0) return null;
                            return (
                              <SelectGroup key={group}>
                                <SelectLabel>
                                  {COHORT_GROUP_META[group].label}
                                </SelectLabel>
                                {options.map((cohort) => (
                                  <SelectItem
                                    key={cohort.cohortId}
                                    value={cohort.cohortId}
                                  >
                                    {cohort.cohortName}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            );
                          })}
                        </SelectContent>
                      </Select>
                      {rowErrors.get(index) && (
                        <p className="mt-1 max-w-64 whitespace-normal text-xs text-red-600">
                          {rowErrors.get(index)}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="align-top">
                      <Input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        step={1}
                        value={mapping.listId > 0 ? String(mapping.listId) : ""}
                        onChange={(event) =>
                          setMapping(index, {
                            listId:
                              event.target.value === ""
                                ? 0
                                : Number(event.target.value),
                          })
                        }
                        aria-label={`Brevo list id for row ${index + 1}`}
                        aria-invalid={rowErrors.has(index)}
                        disabled={busy}
                      />
                    </TableCell>
                    <TableCell className="align-top">
                      <Select
                        value={mapping.purpose}
                        onValueChange={(purpose) =>
                          setMapping(index, {
                            purpose: purpose as BrevoListPurpose,
                          })
                        }
                        disabled={busy}
                      >
                        <SelectTrigger
                          className="w-36"
                          aria-label={`Purpose for row ${index + 1}`}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(
                            Object.keys(
                              BREVO_PURPOSE_LABELS,
                            ) as BrevoListPurpose[]
                          ).map((purpose) => (
                            <SelectItem key={purpose} value={purpose}>
                              {BREVO_PURPOSE_LABELS[purpose].label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="mt-1 max-w-[10rem] whitespace-normal text-xs text-gray-500">
                        {BREVO_PURPOSE_LABELS[mapping.purpose].description}
                      </p>
                    </TableCell>
                    <TableCell className="align-top">
                      <Switch
                        checked={mapping.enabled}
                        onCheckedChange={(enabled) =>
                          setMapping(index, { enabled })
                        }
                        disabled={busy}
                        aria-label={`Sync row ${index + 1}`}
                      />
                    </TableCell>
                    <TableCell className="align-top">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        disabled={busy}
                        onClick={() =>
                          setDraft((current) => ({
                            ...current,
                            lists: current.lists.filter((_, i) => i !== index),
                          }))
                        }
                        aria-label={`Remove row ${index + 1}`}
                      >
                        <Trash2 className="h-4 w-4 text-gray-500" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>

        <section className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-gray-900">Last sync</h3>
            <Badge variant={runState.tone}>{runState.label}</Badge>
            {overview.lastRun && (
              <span className="text-xs text-gray-500">
                {overview.lastRun.trigger === "cron"
                  ? "Nightly run"
                  : `Started by ${overview.lastRun.trigger}`}{" "}
                · {formatDateTime(overview.lastRun.startedAt)}
                {overview.lastRun.finishedAt &&
                  ` – ${formatDateTime(overview.lastRun.finishedAt)}`}
              </span>
            )}
          </div>
          {overview.lastRun?.error && (
            <p className="text-xs text-red-600">{overview.lastRun.error}</p>
          )}
          {overview.lastRun && overview.lastRun.lists.length > 0 && (
            <BrevoSyncImpactTable
              plans={overview.lastRun.lists}
              mode="result"
            />
          )}
        </section>
      </CardContent>

      <CardFooter className="flex flex-wrap justify-between gap-2 border-t px-4 py-3">
        <Button
          variant="outline"
          onClick={() => runPreviewMutation.mutate()}
          disabled={busy || dirty || overview.running || overview.unreadable}
          title={
            dirty
              ? "Save or discard your changes first: a run uses the saved settings"
              : undefined
          }
        >
          {runPreviewMutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Play className="h-4 w-4" />
          )}
          Preview sync now
        </Button>
        <div className="flex gap-2">
          {dirty && (
            <Button
              variant="ghost"
              onClick={() => setDraft(cloneConfig(saved))}
              disabled={busy}
            >
              <RotateCcw className="h-4 w-4" />
              Discard changes
            </Button>
          )}
          <Button
            onClick={() => previewMutation.mutate(patch)}
            disabled={busy || !canPreview}
          >
            {previewMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
            Preview changes
          </Button>
        </div>
      </CardFooter>

      {preview && (
        <BrevoSyncConfirmDialog
          open
          onOpenChange={(open) => !open && setPreview(null)}
          title="Save Brevo list sync settings?"
          description="These settings apply from the next sync, nightly or started here. Nothing changes in Brevo until then."
          changes={changeRows}
          warnings={preview.result.warnings}
          impact={preview.result.impact}
          confirmLabel="Confirm and save"
          pending={saveMutation.isPending}
          onConfirm={(reason) => saveMutation.mutate(reason)}
        />
      )}

      {runPreview && (
        <BrevoSyncConfirmDialog
          open
          onOpenChange={(open) => !open && setRunPreview(null)}
          title="Run the Brevo sync now?"
          description="Adds and removes these contacts in Brevo now, using the saved settings. It runs in the background and can take a few minutes."
          warnings={runPreview.warnings}
          impact={runPreview.impact}
          confirmLabel="Confirm and run"
          pending={runMutation.isPending}
          onConfirm={(reason) => runMutation.mutate(reason)}
        />
      )}
    </Card>
  );
}

function cloneConfig(config: BrevoListSyncConfig): BrevoListSyncConfig {
  return { ...config, lists: config.lists.map((mapping) => ({ ...mapping })) };
}
