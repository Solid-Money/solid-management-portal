"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  Download,
  Eye,
  Info,
  Loader2,
  RotateCcw,
  ScanSearch,
  ShieldAlert,
  Square,
} from "lucide-react";
import { toast } from "sonner";

import { Stat } from "@/components/config/rain-sunset-bulk-cancel";
import { FallbackNote, SourceBadge } from "@/components/config/rain-rtf-config";
import { Button } from "@/components/ui/button";
import ConfirmationModal from "@/components/ui/confirmation-modal";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useDebounce } from "@/hooks/use-debounce";
import {
  DORMANT_CARDS_QUERY_KEY,
  fetchAllDormantCardItems,
  previewDormantCardSettings,
  saveDormantCardSettings,
  useConfirmDormantCards,
  useDormantCardCancel,
  useDormantCardCancelItems,
  usePreviewDormantCards,
  useStopDormantCards,
} from "@/hooks/use-dormant-card-cancel";
import {
  confirmPhrase,
  DAYS_TOKEN,
  describeCriteria,
  dormantCardEdit,
  dormantItemsToCsv,
  draftInactiveDays,
  dormantRunProgress,
  fillDays,
  isDormantRunActive,
  isDormantRunWorking,
  isPreviewExpired,
  itemFilters,
  itemResultLabel,
  KEEP_REASON_LABEL,
  keptTotal,
  phraseMatches,
  RUN_STATUS_LABEL,
  SETTING_GROUPS,
  type DormantCardDraft,
} from "@/lib/dormant-card-cancel";
import { formatDateTime, formatNumber, formatUsd } from "@/lib/utils";
import { settingsSaveWarning } from "@/lib/wirex-recheck";
import type {
  DormantCardCancelItem,
  DormantCardCancelItemFilter,
  DormantCardCancelOverview,
  DormantCardCancelRun,
  DormantCardCancelSetting,
  DormantCardCancelSettingsPreview,
  DormantCardCancelSettingsSaved,
  DormantCardKeepReason,
  UpdateDormantCardCancelConfig,
} from "@/types";

const PAGE_SIZE = 50;

const count = (n: number) => formatNumber(n, 0, 0);

/**
 * Dormant Wirex cards, on Config → General.
 *
 * Closes Wirex cards nobody uses, in two steps: a preview lists every card it
 * would close and why each other card is kept, and changes nothing; confirming
 * closes the picked cards at Wirex, each re-checked just before. Every rule —
 * how long unused, who is spared, how many a run, how fast — is a setting
 * here, saved only after its own preview. Closing is permanent at Wirex; the
 * holder can order a new card from the app.
 */
export function DormantCardCancelSection() {
  const { data, error } = useDormantCardCancel();
  const [draftDirty, setDraftDirty] = useState(false);

  if (!data) {
    if (error) {
      return (
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {describeError(error, "Could not load the dormant card settings.")}
        </div>
      );
    }
    return (
      <div className="flex h-32 items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-gray-400" aria-hidden />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Could not refresh the dormant cards. Showing the last loaded state.
        </div>
      ) : null}
      <DormantCardSettings config={data} onDirtyChange={setDraftDirty} />
      <DormantCardRun overview={data} settingsDirty={draftDirty} />
      {data.recentRuns.length > 1 ? <RecentRuns overview={data} /> : null}
    </div>
  );
}

// ─── Settings ────────────────────────────────────────────────────────────────

function DormantCardSettings({
  config,
  onDirtyChange,
}: {
  config: DormantCardCancelOverview;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraftState] = useState<DormantCardDraft>({});
  const [preview, setPreview] = useState<{
    changes: UpdateDormantCardCancelConfig;
    result: DormantCardCancelSettingsPreview;
  } | null>(null);

  const setDraft = (next: (prev: DormantCardDraft) => DormantCardDraft) =>
    setDraftState((prev) => {
      const value = next(prev);
      onDirtyChange(Object.keys(value).length > 0);
      return value;
    });

  const { changes, errors } = useMemo(
    () => dormantCardEdit(draft, config.settings, config.resolved),
    [config.resolved, config.settings, draft],
  );
  const changeCount = Object.keys(changes).length;
  const hasErrors = Object.keys(errors).length > 0;
  // `{days}` in the copy previews as the day count the draft would save.
  const previewDays = useMemo(
    () => draftInactiveDays(draft, config.settings, config.resolved),
    [config.resolved, config.settings, draft],
  );

  const previewMutation = useMutation({
    mutationFn: async (edit: UpdateDormantCardCancelConfig) => ({
      changes: edit,
      result: (await previewDormantCardSettings(edit)).data,
    }),
    onSuccess: setPreview,
    onError: (err) =>
      toast.error(describeError(err, "Could not preview the change.")),
  });
  const locked = previewMutation.isPending || preview !== null;

  const valueOf = (setting: DormantCardCancelSetting) => {
    const edited = draft[setting.field];
    if (edited === null) return setting.kind === "boolean" ? false : "";
    if (edited !== undefined) return edited;
    const current = config.resolved[setting.field];
    return setting.kind === "boolean" ? current === true : String(current);
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-500">
        In force: {describeCriteria(config.resolved)}
      </p>

      {SETTING_GROUPS.map(({ group, title, description }) => {
        const rows = config.settings.filter((setting) => setting.group === group);
        if (rows.length === 0) return null;
        return (
          <div key={group} className="space-y-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
              <p className="mt-0.5 text-xs text-gray-500">{description}</p>
            </div>
            <div className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
              {rows.map((setting) => (
                <SettingRow
                  key={setting.field}
                  setting={setting}
                  value={valueOf(setting)}
                  error={errors[setting.field]}
                  locked={locked}
                  days={previewDays}
                  onChange={(value) =>
                    setDraft((prev) => ({ ...prev, [setting.field]: value }))
                  }
                />
              ))}
            </div>
          </div>
        );
      })}

      <div className="flex items-center justify-end gap-3">
        {Object.keys(draft).length > 0 ? (
          <button
            type="button"
            disabled={locked}
            onClick={() => setDraft(() => ({}))}
            className="cursor-pointer text-sm text-gray-500 transition-colors hover:text-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Discard changes
          </button>
        ) : null}
        <Button
          onClick={() => previewMutation.mutate(changes)}
          disabled={changeCount === 0 || hasErrors || locked}
          className="cursor-pointer"
        >
          {previewMutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Eye className="h-4 w-4" aria-hidden />
          )}
          Preview{" "}
          {changeCount > 0
            ? `${changeCount} change${changeCount === 1 ? "" : "s"}`
            : "changes"}
        </Button>
      </div>

      {preview ? (
        <ConfirmSettingsDialog
          changes={preview.changes}
          preview={preview.result}
          onClose={() => setPreview(null)}
          onSaved={(saved) => {
            setPreview(null);
            setDraft(() => ({}));
            queryClient.setQueryData<DormantCardCancelOverview>(
              DORMANT_CARDS_QUERY_KEY,
              {
                settings: saved.settings,
                resolved: saved.resolved,
                run: saved.run,
                recentRuns: saved.recentRuns,
              },
            );
          }}
          onStale={() => {
            setPreview(null);
            void queryClient.invalidateQueries({
              queryKey: DORMANT_CARDS_QUERY_KEY,
            });
          }}
        />
      ) : null}
    </div>
  );
}

function SettingRow({
  setting,
  value,
  error,
  locked,
  days,
  onChange,
}: {
  setting: DormantCardCancelSetting;
  value: string | boolean;
  error?: string;
  locked: boolean;
  days: number;
  onChange: (value: string | boolean | null) => void;
}) {
  const id = `dormant-card-${setting.field}`;
  const longText =
    setting.kind === "text" && (setting.maxLength ?? 0) > 100;
  const text = typeof value === "string" ? value : "";
  return (
    <div className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Label htmlFor={id} className="text-sm font-medium text-gray-900">
              {setting.label}
            </Label>
            <SourceBadge setting={setting} />
            <code className="rounded bg-gray-50 px-1.5 py-0.5 text-xs text-gray-400">
              {setting.name}
            </code>
          </div>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-gray-500">
            {setting.description}
          </p>
          <FallbackNote setting={setting} />
          {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : null}
        </div>

        <div className="flex items-center gap-2">
          {setting.kind === "boolean" ? (
            <Switch
              id={id}
              checked={value === true}
              disabled={locked}
              onCheckedChange={(checked) => onChange(checked)}
            />
          ) : setting.kind === "number" ? (
            <input
              id={id}
              type="number"
              min={setting.min}
              max={setting.max}
              step={1}
              value={text}
              disabled={locked}
              aria-invalid={error ? true : undefined}
              onChange={(event) => onChange(event.target.value)}
              className="w-28 rounded border border-gray-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />
          ) : null}
          {setting.source === "database" ? (
            <button
              type="button"
              title="Clear this and fall back to the environment or default"
              disabled={locked}
              onClick={() => onChange(null)}
              className="cursor-pointer rounded p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : (
            <span className="w-[30px]" />
          )}
        </div>
      </div>

      {setting.kind === "text" ? (
        <div className="mt-2 space-y-1">
          {longText ? (
            <Textarea
              id={id}
              rows={2}
              value={text}
              maxLength={setting.maxLength}
              disabled={locked}
              aria-invalid={error ? true : undefined}
              onChange={(event) =>
                onChange(event.target.value.replace(/[\r\n]+/g, " "))
              }
              className="text-xs"
            />
          ) : (
            <input
              id={id}
              type="text"
              value={text}
              maxLength={setting.maxLength}
              disabled={locked}
              aria-invalid={error ? true : undefined}
              onChange={(event) => onChange(event.target.value)}
              className="w-full rounded border border-gray-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            />
          )}
          <div className="flex flex-wrap justify-between gap-2 text-[11px] text-gray-400">
            <span>
              {text.includes(DAYS_TOKEN)
                ? `Reads: “${fillDays(text, days)}”`
                : null}
            </span>
            {setting.maxLength ? (
              <span>
                {text.length} / {setting.maxLength}
              </span>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ConfirmSettingsDialog({
  changes,
  preview,
  onClose,
  onSaved,
  onStale,
}: {
  changes: UpdateDormantCardCancelConfig;
  preview: DormantCardCancelSettingsPreview;
  onClose: () => void;
  onSaved: (saved: DormantCardCancelSettingsSaved) => void;
  onStale: () => void;
}) {
  const [reason, setReason] = useState("");
  const mutation = useMutation({
    mutationFn: async () =>
      (
        await saveDormantCardSettings(
          changes,
          preview.previewToken,
          reason.trim() || undefined,
        )
      ).data,
    onSuccess: (saved) => {
      const warning = settingsSaveWarning(saved);
      if (warning) {
        toast.warning(warning, {
          duration: Number.POSITIVE_INFINITY,
          closeButton: true,
        });
      } else {
        toast.success("Dormant card settings saved.");
      }
      onSaved(saved);
    },
    onError: (error) => {
      // A stale preview (409) closes this and reloads, so the next Preview
      // is against the settings as they are now.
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
          <DialogTitle>Review changes to dormant cards</DialogTitle>
          <DialogDescription>
            Worked out by the server against the settings as they are now.
            Nothing is saved until you confirm.
          </DialogDescription>
        </DialogHeader>

        {preview.notes.length > 0 ? (
          <div className="flex gap-2 rounded-md border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <ul className="space-y-1">
              {preview.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="overflow-x-auto rounded-md border border-gray-200">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500">
              <tr>
                <th className="px-3 py-2 font-medium">Setting</th>
                <th className="px-3 py-2 font-medium">Now</th>
                <th className="px-3 py-2 font-medium">After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {preview.changes.map((change) => (
                <tr key={change.field} className="align-top">
                  <td className="px-3 py-2 font-medium">{change.label}</td>
                  <td className="px-3 py-2 break-words text-gray-500">
                    {change.before}
                  </td>
                  <td className="px-3 py-2 break-words">
                    {change.after}
                    {change.cleared ? (
                      <span className="ml-1 text-xs text-gray-400">
                        (from the environment or default)
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-xs text-gray-500">
          After saving: {describeCriteria(preview.after)}
        </p>

        <div className="space-y-2">
          <Label htmlFor="dormant-card-reason">Note (optional)</Label>
          <Textarea
            id="dormant-card-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            placeholder="e.g. Agreed with finance to close cards unused for 90 days"
            disabled={mutation.isPending}
          />
          <p className="text-xs text-gray-500">
            Kept on the audit trail with your name and the change.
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
            disabled={mutation.isPending}
            className="cursor-pointer"
          >
            {mutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : null}
            Confirm and save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Run: preview, confirm, stop ─────────────────────────────────────────────

function DormantCardRun({
  overview,
  settingsDirty,
}: {
  overview: DormantCardCancelOverview;
  settingsDirty: boolean;
}) {
  const preview = usePreviewDormantCards();
  const stop = useStopDormantCards();
  const [confirmingStop, setConfirmingStop] = useState(false);

  const run = overview.run;
  const busy = preview.isPending || stop.isPending;
  const canPreview = !run || run.status !== "previewing";
  const blockedByRun = run?.status === "cancelling";

  const startPreview = () =>
    preview.mutate(undefined, {
      onSuccess: () => toast.success("Preview started. Scanning cards…"),
      onError: (err) =>
        toast.error(describeError(err, "Could not start the preview.")),
    });

  const stopRun = () => {
    if (!run) return;
    stop.mutate(run.id, {
      onSuccess: (stopped) =>
        toast.success(
          stopped.status === "stopped"
            ? "Stopped. Cards already closed stay closed."
            : "Preview discarded.",
        ),
      onError: (err) => toast.error(describeError(err, "Could not stop the run.")),
    });
  };

  return (
    <div className="rounded-lg border border-gray-200 bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-gray-900">
              Close dormant cards
            </span>
            {run ? <RunStatusBadge run={run} /> : null}
          </div>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-gray-500">
            Preview first: it scans every Wirex card by the settings above,
            lists the ones it would close and why every other card is kept,
            and changes nothing. Confirm to close them at Wirex. Each card is
            checked again just before it closes, and kept if it was used,
            topped up or replaced since. Closing is permanent; the holder can
            order a new card from the app.
          </p>
          {settingsDirty ? (
            <p className="mt-1 text-xs text-amber-700">
              You have unsaved setting changes. A preview uses the settings in
              force: save or discard them first.
            </p>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {run && isDormantRunActive(run.status) ? (
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                run.status === "cancelling" ? setConfirmingStop(true) : stopRun()
              }
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Square className="h-3.5 w-3.5" aria-hidden />
              {run.status === "cancelling" ? "Stop" : "Discard preview"}
            </button>
          ) : null}
          {canPreview && !blockedByRun ? (
            <button
              type="button"
              disabled={busy || settingsDirty}
              title={
                settingsDirty
                  ? "Save or discard your setting changes first"
                  : undefined
              }
              onClick={startPreview}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {preview.isPending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              ) : (
                <ScanSearch className="h-3.5 w-3.5" aria-hidden />
              )}
              {run ? "Preview again" : "Preview"}
            </button>
          ) : null}
        </div>
      </div>

      {run ? (
        <div className="space-y-4 border-t border-gray-100 p-4">
          <RunSummary run={run} />
          {run.status === "ready" ? <ConfirmPanel run={run} /> : null}
          {/* Keyed on the run: a new preview starts the list afresh. */}
          {run.status !== "discarded" ? (
            <RunCards key={run.id} run={run} />
          ) : null}
        </div>
      ) : null}

      <ConfirmationModal
        isOpen={confirmingStop}
        title="Stop closing dormant cards?"
        confirmText="Stop"
        onCancel={() => setConfirmingStop(false)}
        onConfirm={() => {
          setConfirmingStop(false);
          stopRun();
        }}
        message={
          <p className="text-sm">
            The cards being closed right now finish; no more are closed after
            them. Cards already closed stay closed. Preview again to pick up
            the ones left.
          </p>
        }
      />
    </div>
  );
}

function RunStatusBadge({ run }: { run: DormantCardCancelRun }) {
  const progress = dormantRunProgress(run);
  const tone =
    run.status === "cancelling"
      ? "bg-red-50 text-red-700 ring-red-200"
      : run.status === "ready"
        ? "bg-amber-50 text-amber-700 ring-amber-200"
        : run.status === "previewing"
          ? "bg-indigo-50 text-indigo-700 ring-indigo-200"
          : "bg-gray-50 text-gray-600 ring-gray-200";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tone}`}
    >
      {RUN_STATUS_LABEL[run.status]}
      {run.status === "cancelling" && progress !== null ? ` · ${progress}%` : ""}
    </span>
  );
}

const KEEP_REASONS: DormantCardKeepReason[] = [
  "recent_purchase",
  "recent_app_open",
  "balance",
  "credit",
  "run_limit",
];

function RunSummary({ run }: { run: DormantCardCancelRun }) {
  const { preview, execution } = run;
  const progress = dormantRunProgress(run);
  const expired = usePreviewExpired(run);
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500">
        Previewed by <strong>{run.createdBy}</strong>{" "}
        {formatDateTime(run.createdAt)}
        {run.confirmedBy ? (
          <>
            {" "}
            · confirmed by <strong>{run.confirmedBy}</strong>{" "}
            {run.confirmedAt ? formatDateTime(run.confirmedAt) : ""}
          </>
        ) : null}
        {run.stoppedBy ? (
          <>
            {" "}
            · {run.status === "discarded" ? "discarded" : "stopped"} by{" "}
            <strong>{run.stoppedBy}</strong>
          </>
        ) : null}
        {run.finishedAt && run.status === "completed" ? (
          <> · finished {formatDateTime(run.finishedAt)}</>
        ) : null}
      </p>
      <p className="text-xs text-gray-500">
        This run: {describeCriteria(run.criteria)} No purchase since{" "}
        {formatDateTime(run.cutoffs.inactiveSince)}.{" "}
        {run.criteria.notifyUser
          ? "Each holder gets a push when their card closes."
          : "No push is sent."}
      </p>

      {run.status === "previewing" ? (
        <div>
          <div className="mb-1 flex justify-between text-xs text-gray-500">
            <span>Scanning cards: {count(preview.scanned)} read so far</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-gray-100">
            <div className="h-full w-1/3 animate-pulse bg-indigo-500" />
          </div>
        </div>
      ) : null}
      {run.status === "cancelling" && progress !== null ? (
        <div>
          <div className="mb-1 flex justify-between text-xs text-gray-500">
            <span>
              Closing cards: {count(execution?.processed ?? 0)} of{" "}
              {count(preview.toClose)}
            </span>
            <span>{progress}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-gray-100">
            <div
              className="h-full bg-red-500 transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat
          label="Cards scanned"
          value={count(preview.scanned)}
          hint={
            preview.tooNew !== null
              ? `${count(preview.tooNew)} more too new to consider`
              : undefined
          }
        />
        <Stat
          label="To close"
          value={count(preview.toClose)}
          hint={`${count(preview.users)} holders`}
        />
        <Stat label="Kept open" value={count(keptTotal(run))} />
        <Stat
          label="Confirmable until"
          value={
            run.previewExpiresAt ? formatDateTime(run.previewExpiresAt) : "—"
          }
          hint={expired ? "Expired: preview again" : undefined}
        />
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        {KEEP_REASONS.map((reason) => (
          <span
            key={reason}
            className="rounded-full bg-gray-100 px-2.5 py-1 text-gray-600"
          >
            {KEEP_REASON_LABEL[reason]}: {count(preview.kept[reason] ?? 0)}
          </span>
        ))}
      </div>

      {execution ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <Stat
            label="Closed"
            value={count(execution.closed)}
            hint={`of ${count(preview.toClose)} picked`}
          />
          <Stat
            label="Already closed"
            value={count(execution.alreadyClosed)}
            hint="Closed at Wirex before this run"
          />
          <Stat
            label="Kept on re-check"
            value={count(execution.keptOnRecheck + execution.skippedChanged)}
            hint="In use again or card changed"
          />
          <Stat label="Failed" value={count(execution.failed)} />
          <Stat
            label="Not closed yet"
            value={count(execution.pending)}
            hint={
              run.status === "cancelling"
                ? "Waiting or retrying"
                : execution.pending > 0
                  ? "Not reached"
                  : undefined
            }
          />
        </div>
      ) : null}

      {execution && execution.failed > 0 && !isDormantRunWorking(run.status) ? (
        <p className="text-xs text-amber-700">
          Cards that failed stay open. Preview again to retry them.
        </p>
      ) : null}
    </div>
  );
}

/** The longest delay `setTimeout` takes (about 24.8 days). */
const MAX_TIMEOUT_MS = 2_147_483_647;

/**
 * Whether a ready preview has expired, re-rendering the moment it does, so
 * an idle page stops offering to confirm it without waiting for a refetch.
 */
function usePreviewExpired(
  run: Pick<DormantCardCancelRun, "status" | "previewExpiresAt">,
): boolean {
  const [, setTick] = useState(0);
  const expiresAt =
    run.status === "ready" && run.previewExpiresAt
      ? new Date(run.previewExpiresAt).getTime()
      : null;
  useEffect(() => {
    if (expiresAt === null) return;
    const wait = expiresAt - Date.now();
    if (wait <= 0) return;
    const timer = setTimeout(
      () => setTick((tick) => tick + 1),
      Math.min(wait + 50, MAX_TIMEOUT_MS),
    );
    return () => clearTimeout(timer);
  }, [expiresAt]);
  return isPreviewExpired(run);
}

function ConfirmPanel({ run }: { run: DormantCardCancelRun }) {
  const confirm = useConfirmDormantCards();
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const toClose = run.preview.toClose;
  const expired = usePreviewExpired(run);

  const submit = () => {
    // The server refuses an expired preview too; this keeps the dialog honest.
    if (expired || !phraseMatches(typed, toClose)) return;
    confirm.mutate(
      { runId: run.id, expectedCount: toClose },
      {
        onSuccess: () => {
          setConfirming(false);
          setTyped("");
          toast.success(`Closing ${count(toClose)} dormant cards.`);
        },
        onError: (err) =>
          toast.error(describeError(err, "Could not start closing the cards.")),
      },
    );
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-gray-200 p-3">
      <p className="text-xs text-gray-500">
        {toClose === 0
          ? "This preview picked no card to close."
          : expired
            ? "This preview has expired. Preview again to confirm."
            : `Review the list below, then confirm. Confirmable until ${
                run.previewExpiresAt ? formatDateTime(run.previewExpiresAt) : "—"
              }.`}
      </p>
      <button
        type="button"
        disabled={toClose === 0 || expired || confirm.isPending}
        onClick={() => setConfirming(true)}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {confirm.isPending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
        ) : (
          <Ban className="h-3.5 w-3.5" aria-hidden />
        )}
        Close {count(toClose)} cards
      </button>

      <ConfirmationModal
        isOpen={confirming}
        title={`Close ${count(toClose)} dormant Wirex cards?`}
        isDestructive
        confirmText={confirm.isPending ? "Starting…" : "Close cards"}
        confirmDisabled={
          expired || !phraseMatches(typed, toClose) || confirm.isPending
        }
        onCancel={() => {
          setConfirming(false);
          setTyped("");
        }}
        onConfirm={submit}
        message={
          <div className="space-y-3 text-sm">
            {expired ? (
              <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-800">
                This preview has expired and can no longer be confirmed.
                Cancel, then preview again.
              </p>
            ) : null}
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-red-900">
              <ShieldAlert
                className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                aria-hidden
              />
              <p>
                Closing is permanent at Wirex. A closed card stops working at
                once and cannot be reopened; its holder can order a new card
                from the app.
              </p>
            </div>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <strong>{count(toClose)}</strong> cards close, held by{" "}
                {count(run.preview.users)} users.
              </li>
              <li>
                Each is checked again first and kept if it was used, topped up
                or replaced since the preview.
              </li>
              <li>
                {run.criteria.notifyUser
                  ? `Each holder gets a push: “${fillDays(run.criteria.notifyTitle, run.criteria.inactiveDays)}”.`
                  : "No push is sent."}
              </li>
              <li>
                Every closed card is recorded in its holder&apos;s admin trail
                under your name.
              </li>
            </ul>
            <label className="block">
              <span className="text-xs text-gray-600">
                Type <code className="font-semibold">{confirmPhrase(toClose)}</code>{" "}
                to confirm
              </span>
              <input
                type="text"
                value={typed}
                autoFocus
                onChange={(event) => setTyped(event.target.value)}
                className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5 text-sm focus:border-red-500 focus:ring-2 focus:ring-red-500 focus:outline-none"
              />
            </label>
          </div>
        }
      />
    </div>
  );
}

// ─── Cards in a run ──────────────────────────────────────────────────────────

function RunCards({ run }: { run: DormantCardCancelRun }) {
  const [filter, setFilter] = useState<DormantCardCancelItemFilter>(
    run.confirmedAt ? "all" : "close",
  );
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const debouncedSearch = useDebounce(search, 300);
  const working = isDormantRunWorking(run.status);

  const { data, isFetching, error } = useDormantCardCancelItems(
    run.id,
    run.status,
    { filter, search: debouncedSearch, page, limit: PAGE_SIZE },
    working,
  );
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const exportCsv = async () => {
    setExporting(true);
    try {
      // The list as shown: the same tab and the same search.
      const term = debouncedSearch.trim();
      const items = await fetchAllDormantCardItems(run.id, filter, term);
      const blob = new Blob([dormantItemsToCsv(items, run)], {
        type: "text/csv;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `dormant-cards-${run.id}-${filter}${term ? "-search" : ""}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(describeError(err as Error, "Could not export the list."));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {itemFilters(run).map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                setFilter(option.value);
                setPage(1);
              }}
              className={`cursor-pointer rounded-full px-2.5 py-1 text-xs transition-colors ${
                filter === option.value
                  ? "bg-indigo-600 text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input
            type="search"
            placeholder="Email, username, user or card id"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            className="w-60 rounded border border-gray-300 px-2 py-1 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          />
          <button
            type="button"
            disabled={exporting || total === 0}
            onClick={() => void exportCsv()}
            title="Export every card under this filter"
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-gray-300 px-2 py-1 text-xs text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {exporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden />
            )}
            CSV
          </button>
        </div>
      </div>

      {error ? (
        <p className="text-xs text-red-700">
          {describeError(error, "Could not load the cards.")}
        </p>
      ) : null}

      <div className="overflow-x-auto rounded-md border border-gray-200">
        <table className="w-full text-xs">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr>
              <th className="px-3 py-2 font-medium">User</th>
              <th className="px-3 py-2 font-medium">Card</th>
              <th className="px-3 py-2 font-medium">Last purchase</th>
              <th className="px-3 py-2 font-medium">Last app open</th>
              <th className="px-3 py-2 text-right font-medium">Balance</th>
              <th className="px-3 py-2 text-right font-medium">Credit</th>
              <th className="px-3 py-2 font-medium">Result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {(data?.items ?? []).map((item) => (
              <ItemRow key={item.id} item={item} run={run} />
            ))}
            {data && data.items.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-gray-400">
                  {run.status === "previewing"
                    ? "Scanning… cards appear here as they are read."
                    : "No cards match."}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>
          {count(total)} cards{isFetching ? " · updating…" : ""}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="cursor-pointer rounded border border-gray-300 px-2 py-0.5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Previous
          </button>
          <span>
            Page {page} of {pages}
          </span>
          <button
            type="button"
            disabled={page >= pages}
            onClick={() => setPage((p) => Math.min(pages, p + 1))}
            className="cursor-pointer rounded border border-gray-300 px-2 py-0.5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}

function ItemRow({
  item,
  run,
}: {
  item: DormantCardCancelItem;
  run: DormantCardCancelRun;
}) {
  const result = itemResultLabel(item, run);
  const tone =
    item.outcome === "failed"
      ? "text-red-700"
      : item.outcome === "closed" || item.outcome === "already_closed"
        ? "text-gray-900"
        : item.decision === "close"
          ? "text-red-700"
          : "text-gray-500";
  return (
    <tr className="align-top">
      <td className="px-3 py-2">
        <Link
          href={`/users/${item.userId}`}
          className="font-medium text-indigo-600 hover:underline"
        >
          {item.username ?? item.userId}
        </Link>
        {item.email ? <div className="text-gray-400">{item.email}</div> : null}
        {item.accountDeleted ? (
          <div className="text-gray-400">Account closed</div>
        ) : null}
      </td>
      <td className="px-3 py-2">
        <div className="font-mono text-gray-600">{item.cardId}</div>
        <div className="text-gray-400">
          {item.cardStatus}
          {item.cardCreatedAt
            ? ` · issued ${formatDateTime(item.cardCreatedAt)}`
            : ""}
        </div>
      </td>
      <td className="px-3 py-2 text-gray-600">
        {item.lastPurchaseAt ? formatDateTime(item.lastPurchaseAt) : "Never"}
      </td>
      <td className="px-3 py-2 text-gray-600">
        {item.lastAppOpenAt ? formatDateTime(item.lastAppOpenAt) : "—"}
      </td>
      <td className="px-3 py-2 text-right tabular-nums">
        {item.balanceUsd === null ? "—" : formatUsd(item.balanceUsd)}
      </td>
      <td className="px-3 py-2 text-right tabular-nums text-gray-500">
        {item.creditUsd === null ? "—" : formatUsd(item.creditUsd)}
      </td>
      <td className={`px-3 py-2 ${tone}`}>
        <span title={item.outcomeError ?? undefined}>{result}</span>
        {item.outcomeError ? (
          <div className="max-w-xs text-gray-400">{item.outcomeError}</div>
        ) : null}
        {item.attempts > 0 && !item.outcome ? (
          <div className="text-gray-400">
            {item.attempts} attempt{item.attempts === 1 ? "" : "s"} so far
          </div>
        ) : null}
        {item.notifiedAt ? (
          <div className="text-gray-400">Push sent</div>
        ) : null}
      </td>
    </tr>
  );
}

// ─── History ─────────────────────────────────────────────────────────────────

function RecentRuns({ overview }: { overview: DormantCardCancelOverview }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-gray-900">Recent runs</h3>
      <div className="overflow-x-auto rounded-md border border-gray-200">
        <table className="w-full text-xs">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr>
              <th className="px-3 py-2 font-medium">Previewed</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Confirmed by</th>
              <th className="px-3 py-2 text-right font-medium">Picked</th>
              <th className="px-3 py-2 text-right font-medium">Closed</th>
              <th className="px-3 py-2 text-right font-medium">Kept on re-check</th>
              <th className="px-3 py-2 text-right font-medium">Failed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {overview.recentRuns.map((run) => (
              <tr key={run.id}>
                <td className="px-3 py-2">
                  {formatDateTime(run.createdAt)}
                  <div className="text-gray-400">{run.createdBy}</div>
                </td>
                <td className="px-3 py-2">{RUN_STATUS_LABEL[run.status]}</td>
                <td className="px-3 py-2 text-gray-600">
                  {run.confirmedBy ?? "—"}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {count(run.toClose)}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {run.results ? count(run.results.closed) : "—"}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {run.results
                    ? count(run.results.keptOnRecheck + run.results.skippedChanged)
                    : "—"}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">
                  {run.results ? count(run.results.failed) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** The backend's own reason (a 409 says why), else `fallback`. */
function describeError(error: Error, fallback: string): string {
  const response = (
    error as Error & {
      response?: { data?: { message?: string | string[] } };
    }
  ).response;
  const message = response?.data?.message;
  if (Array.isArray(message)) return message.join(" ");
  if (typeof message === "string" && message.trim()) return message;
  return fallback;
}
