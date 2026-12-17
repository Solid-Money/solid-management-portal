"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ScanSearch,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";

import { InputField } from "@/components/config/config-fields";
import { Stat } from "@/components/config/rain-sunset-bulk-cancel";
import ConfirmationModal from "@/components/ui/confirmation-modal";
import {
  useConfirmLegacyCardProviderRepair,
  useLegacyCardProviderRepair,
  usePreviewLegacyCardProviderRepair,
} from "@/hooks/use-legacy-card-provider-repair";
import {
  CATEGORY_COPY,
  LEGACY_CARD_PROVIDER_CATEGORIES,
  REPAIRABLE_CATEGORIES,
  describeCounts,
  describeStatuses,
  formErrors,
  sameOptions,
  toRepairOptions,
  type LegacyCardProviderRepairForm,
} from "@/lib/legacy-card-provider-repair";
import { formatDateTime, formatNumber } from "@/lib/utils";
import type {
  LegacyCardProviderCategory,
  LegacyCardProviderCategorySummary,
  LegacyCardProviderRepairOverview,
  LegacyCardProviderRepairPreview,
  LegacyCardProviderRepairResult,
  LegacyCardProviderRepairRunSummary,
} from "@/types";

const count = (value: number) => formatNumber(value, 0, 0);

/**
 * Config → General → Legacy card provider repair.
 *
 * About 1,200 card rows predate the `provider` field. Card routing reads the
 * bridge.xyz ones as Bridge, but the database reads them all as nothing, so
 * card revenue counts ~300 retired bridge.xyz cards as Rain. A run writes the
 * value down. Preview first; Confirm runs exactly what was previewed, and is
 * refused if the count changed meanwhile.
 */
export function LegacyCardProviderRepairSection() {
  const { data, error, isLoading } = useLegacyCardProviderRepair();

  if (data) return <RepairTool overview={data} />;
  if (error) {
    return (
      <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
        Could not load the card provider repair.
      </div>
    );
  }
  return isLoading ? (
    <div className="flex h-24 items-center justify-center">
      <Loader2 className="h-4 w-4 animate-spin text-gray-400" aria-hidden />
    </div>
  ) : null;
}

function RepairTool({
  overview,
}: {
  overview: LegacyCardProviderRepairOverview;
}) {
  const { bounds, defaults } = overview;
  const [form, setForm] = useState<LegacyCardProviderRepairForm>(() => ({
    categories: defaults.categories,
    limit: String(defaults.limit),
    batchSize: String(defaults.batchSize),
    userIds: "",
  }));
  const [shown, setShown] = useState<LegacyCardProviderRepairPreview | null>(
    null,
  );
  const [result, setResult] = useState<LegacyCardProviderRepairResult | null>(
    null,
  );
  const [confirming, setConfirming] = useState(false);
  const preview = usePreviewLegacyCardProviderRepair();
  const confirm = useConfirmLegacyCardProviderRepair();

  const errors = formErrors(form, bounds);
  const options = errors.length === 0 ? toRepairOptions(form) : null;
  const stale = !!shown && (!options || !sameOptions(options, shown.options));
  const canConfirm =
    !!shown && !stale && shown.willUpdate > 0 && !confirm.isPending;

  const update = (patch: Partial<LegacyCardProviderRepairForm>) =>
    setForm((current) => ({ ...current, ...patch }));

  const runPreview = () => {
    if (!options) return;
    preview.mutate(
      { ...options, pageSize: defaults.pageSize },
      {
        onSuccess: (data) => {
          setShown(data);
          setResult(null);
        },
      },
    );
  };

  /** Another kind or page of the sample, for the settings already previewed. */
  const browse = (sampleCategory: LegacyCardProviderCategory, page: number) => {
    if (!shown) return;
    preview.mutate(
      {
        ...shown.options,
        sampleCategory,
        page,
        pageSize: shown.sample.pageSize,
      },
      { onSuccess: setShown },
    );
  };

  const run = () => {
    if (!shown) return;
    confirm.mutate(
      { ...shown.options, expectedCount: shown.willUpdate },
      {
        onSuccess: (data) => {
          setConfirming(false);
          setShown(null);
          setResult(data);
          toast.success(
            `Card provider written on ${count(data.totalUpdated)} rows.`,
          );
        },
        // Refused (the count changed) or stopped part-way: the preview no
        // longer holds, so it goes; the reason is in the error toast.
        onError: () => {
          setConfirming(false);
          setShown(null);
        },
      },
    );
  };

  const summaries = shown?.categories ?? overview.categories;
  const scoped = !!shown && shown.options.userIds.length > 0;

  return (
    <div className="space-y-5">
      <p className="max-w-3xl text-sm leading-relaxed text-gray-600">
        Writes the card issuer on card rows saved before the issuer was stored.
        Card screens and card actions already read these rows correctly; what
        changes is everything that reads the database directly — card revenue
        and card counts move the bridge.xyz cards from Rain to Legacy, and
        statements label them Bridge. Nothing is changed at any card issuer, and
        a row that already has an issuer is never overwritten.
      </p>

      <CategoryTable summaries={summaries} scoped={scoped} />

      <div className="space-y-3 rounded-lg border border-gray-200 p-4">
        <h3 className="text-sm font-semibold text-gray-900">Run settings</h3>
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium text-gray-700">
            Rows to repair
          </legend>
          {REPAIRABLE_CATEGORIES.map((category) => (
            <label
              key={category}
              className="flex cursor-pointer items-start gap-2 text-sm text-gray-700"
            >
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 cursor-pointer rounded border-gray-300 text-indigo-600"
                checked={form.categories.includes(category)}
                onChange={(event) =>
                  update({
                    categories: event.target.checked
                      ? [...form.categories, category]
                      : form.categories.filter((c) => c !== category),
                  })
                }
              />
              <span>
                {CATEGORY_COPY[category].title}{" "}
                <span className="text-gray-400">
                  (
                  {count(
                    overview.categories.find((s) => s.category === category)
                      ?.total ?? 0,
                  )}{" "}
                  rows, writes <code>{category}</code>)
                </span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <InputField
            label="Rows per run"
            type="number"
            value={form.limit}
            min={bounds.limit.min}
            max={bounds.limit.max}
            onChange={(limit) => update({ limit })}
            tooltip={`The most rows one run writes, oldest first. ${count(bounds.limit.min)}–${count(bounds.limit.max)}. Run again for the rest.`}
          />
          <InputField
            label="Batch size"
            type="number"
            value={form.batchSize}
            min={bounds.batchSize.min}
            max={bounds.batchSize.max}
            onChange={(batchSize) => update({ batchSize })}
            tooltip={`Rows per database write. ${count(bounds.batchSize.min)}–${count(bounds.batchSize.max)}.`}
          />
        </div>
        <div className="flex flex-col">
          <label
            htmlFor="legacy-card-provider-user-ids"
            className="mb-1 text-sm font-medium text-gray-700"
          >
            Only these users{" "}
            <span className="font-normal text-gray-400">
              (optional, up to {count(bounds.userIds.max)} user ids)
            </span>
          </label>
          <textarea
            id="legacy-card-provider-user-ids"
            rows={2}
            value={form.userIds}
            onChange={(event) => update({ userIds: event.target.value })}
            placeholder="Leave empty for every user. User ids separated by spaces, commas or new lines."
            className="w-full rounded-md border border-gray-300 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
          />
        </div>
        {errors.length > 0 ? (
          <ul className="space-y-1 text-xs text-red-700">
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!options || preview.isPending || confirm.isPending}
            onClick={runPreview}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {preview.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              <ScanSearch className="h-3.5 w-3.5" aria-hidden />
            )}
            {shown ? "Preview again" : "Preview"}
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => setConfirming(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {confirm.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              <Wrench className="h-3.5 w-3.5" aria-hidden />
            )}
            {shown && !stale
              ? `Repair ${count(shown.willUpdate)} rows`
              : "Repair"}
          </button>
          {!shown ? (
            <span className="text-xs text-gray-500">
              Preview first: it counts and lists the rows and changes nothing.
            </span>
          ) : null}
        </div>
      </div>

      {shown ? (
        <PreviewPanel
          preview={shown}
          stale={stale}
          browsing={preview.isPending}
          onBrowse={browse}
        />
      ) : null}

      {result ? <RunResult result={result} /> : null}

      <RecentRuns runs={overview.recentRuns} />

      <ConfirmationModal
        isOpen={confirming}
        title="Repair legacy card rows?"
        confirmText={confirm.isPending ? "Repairing…" : "Repair"}
        confirmDisabled={confirm.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={run}
        message={
          shown ? (
            <div className="space-y-3 text-sm">
              <p>
                Writes the issuer on <strong>{count(shown.willUpdate)}</strong>{" "}
                card rows ({describeCounts(shown.willUpdateByCategory)}), in
                batches of {count(shown.options.batchSize)}
                {shown.options.userIds.length > 0
                  ? `, for ${count(shown.options.userIds.length)} users only`
                  : ""}
                .
              </p>
              <p className="text-gray-500">
                Refused, writing nothing, if that number has changed since this
                preview. Rows written are not undone automatically; the run is
                recorded on the audit trail and posted to Slack.
              </p>
            </div>
          ) : null
        }
      />
    </div>
  );
}

function CategoryTable({
  summaries,
  scoped,
}: {
  summaries: LegacyCardProviderCategorySummary[];
  scoped: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200">
      <table className="min-w-full divide-y divide-gray-200 text-sm">
        <thead className="bg-gray-50 text-left text-xs font-medium text-gray-500">
          <tr>
            <th className="px-3 py-2">
              Rows without a stored issuer{scoped ? " (listed users)" : ""}
            </th>
            <th className="px-3 py-2">A run writes</th>
            <th className="px-3 py-2 text-right">Rows</th>
            <th className="px-3 py-2">By card status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {LEGACY_CARD_PROVIDER_CATEGORIES.map((category) => {
            const summary = summaries.find((s) => s.category === category);
            return (
              <tr key={category} className="align-top">
                <td className="px-3 py-2">
                  <div className="font-medium text-gray-900">
                    {CATEGORY_COPY[category].title}
                  </div>
                  <div className="max-w-md text-xs text-gray-500">
                    {CATEGORY_COPY[category].description}
                  </div>
                </td>
                <td className="px-3 py-2 font-mono text-xs">
                  {summary?.provider ?? "nothing"}
                </td>
                <td className="px-3 py-2 text-right font-semibold">
                  {count(summary?.total ?? 0)}
                </td>
                <td className="px-3 py-2 text-xs text-gray-600">
                  {describeStatuses(summary?.byStatus ?? {})}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PreviewPanel({
  preview,
  stale,
  browsing,
  onBrowse,
}: {
  preview: LegacyCardProviderRepairPreview;
  stale: boolean;
  browsing: boolean;
  onBrowse: (category: LegacyCardProviderCategory, page: number) => void;
}) {
  const { sample } = preview;
  const pages = Math.max(1, Math.ceil(sample.total / sample.pageSize));
  return (
    <div className="space-y-3 rounded-lg border border-gray-200 p-4">
      <h3 className="text-sm font-semibold text-gray-900">Preview</h3>
      {stale ? (
        <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          The settings changed since this preview. Preview again to repair
          with them.
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="In the chosen kinds" value={count(preview.matched)} />
        <Stat
          label="This run"
          value={count(preview.willUpdate)}
          hint={describeCounts(preview.willUpdateByCategory)}
        />
        <Stat
          label="Left after it"
          value={count(preview.leftAfter)}
          hint={`Up to ${count(preview.options.limit)} per run`}
        />
        <Stat
          label="Batches"
          value={count(
            Math.ceil(preview.willUpdate / preview.options.batchSize),
          )}
          hint={`${count(preview.options.batchSize)} rows each`}
        />
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {LEGACY_CARD_PROVIDER_CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            disabled={browsing}
            onClick={() => onBrowse(category, 1)}
            className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium disabled:cursor-not-allowed ${
              sample.category === category
                ? "bg-indigo-50 text-indigo-700"
                : "text-gray-600 hover:bg-gray-50"
            }`}
          >
            {CATEGORY_COPY[category].title}
          </button>
        ))}
      </div>

      {sample.items.length === 0 ? (
        <p className="text-sm text-gray-500">No rows of this kind.</p>
      ) : (
        <div className="overflow-x-auto rounded-md border border-gray-100">
          <table className="min-w-full divide-y divide-gray-100 text-xs">
            <thead className="bg-gray-50 text-left font-medium text-gray-500">
              <tr>
                <th className="px-3 py-2">User</th>
                <th className="px-3 py-2">Card</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Created</th>
                <th className="px-3 py-2">Read today as</th>
                <th className="px-3 py-2">A run writes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sample.items.map((row) => (
                <tr key={row.cardRowId}>
                  <td className="px-3 py-2">
                    <Link
                      href={`/users/${row.userId}`}
                      className="text-indigo-600 hover:underline"
                    >
                      {row.username ?? row.userId}
                    </Link>
                  </td>
                  <td className="px-3 py-2 font-mono">{row.cardId}</td>
                  <td className="px-3 py-2">{row.status}</td>
                  <td className="px-3 py-2 text-gray-500">
                    {row.createdAt ? formatDateTime(row.createdAt) : "—"}
                  </td>
                  <td className="px-3 py-2 font-mono">{row.readTodayAs}</td>
                  <td className="px-3 py-2 font-mono">
                    {row.proposedProvider ?? "nothing"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 ? (
        <div className="flex items-center justify-between text-xs text-gray-500">
          <span>
            Page {count(sample.page)} of {count(pages)} ·{" "}
            {count(sample.total)} rows, oldest first
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={browsing || sample.page <= 1}
              onClick={() => onBrowse(sample.category, sample.page - 1)}
              className="cursor-pointer rounded-md border border-gray-300 px-2 py-1 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={browsing || sample.page >= pages}
              onClick={() => onBrowse(sample.category, sample.page + 1)}
              className="cursor-pointer rounded-md border border-gray-300 px-2 py-1 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function RunResult({ result }: { result: LegacyCardProviderRepairResult }) {
  return (
    <div className="space-y-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-900">
      <p className="flex items-center gap-2 font-medium">
        <CheckCircle2 className="h-4 w-4" aria-hidden />
        Wrote the issuer on {count(result.totalUpdated)} rows (
        {describeCounts(result.updated)}).
      </p>
      <p className="text-xs">
        Skipped {count(result.skipped)} (repaired meanwhile, or changed since
        the preview) · left in the chosen kinds:{" "}
        {describeCounts(result.remaining)} · {count(result.durationMs)} ms · run{" "}
        <code>{result.runId}</code>
      </p>
    </div>
  );
}

function RecentRuns({ runs }: { runs: LegacyCardProviderRepairRunSummary[] }) {
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold text-gray-900">Recent runs</h3>
      {runs.length === 0 ? (
        <p className="text-sm text-gray-500">No runs yet.</p>
      ) : (
        <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200 text-xs">
          {runs.map((run) => (
            <li key={run.runId} className="flex flex-wrap gap-x-3 px-3 py-2">
              <span className="text-gray-500">{formatDateTime(run.at)}</span>
              <span className="font-medium text-gray-900">
                {run.adminUsername}
              </span>
              <span className={run.success ? "text-gray-700" : "text-red-700"}>
                {run.success ? "Wrote" : "Failed after writing"}{" "}
                {describeCounts(run.updated)}
              </span>
              <span className="text-gray-500">
                {run.categories.join(", ")}
                {run.limit ? ` · up to ${count(run.limit)}` : ""}
                {run.batchSize ? ` · batches of ${count(run.batchSize)}` : ""}
                {run.userIdCount ? ` · ${count(run.userIdCount)} users` : ""}
                {run.skipped ? ` · ${count(run.skipped)} skipped` : ""}
              </span>
              {run.error ? (
                <span className="w-full text-red-700">{run.error}</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
