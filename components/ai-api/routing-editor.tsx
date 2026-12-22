"use client";

import { isAxiosError } from "axios";
import { AlertTriangle, Loader2 } from "lucide-react";
import { RefObject, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import {
  useAiApiRouting,
  useConfirmAiApiRouting,
  usePreviewAiApiRouting,
} from "@/hooks/use-ai-api";
import { sameDraft } from "@/lib/editor-draft";
import {
  describeRoutingValue,
  draftFrom,
  mergeRoutingDraft,
  PERCENT_FIELDS,
  parseRoutingDraft,
  ROUTING_GROUPS,
  savedSinceEditing,
  type RoutingDraft,
  type RoutingEdits,
} from "@/lib/ai-api-routing";
import { previewSection, returnFocusAfterPreview } from "@/lib/preview-focus";
import type {
  AiApiRouteCounts,
  AiApiRoutingField,
  AiApiRoutingFieldSpec,
  AiApiRoutingPreview,
  AiApiRoutingView,
} from "@/types/ai-api";

/**
 * Seller routing and key limits (`ai_api.routing`): every value the gateway
 * reads, with its range, saved only through Preview and Confirm.
 */
export default function AiApiRoutingEditor() {
  const { data, isPending, isFetching, refetch } = useAiApiRouting();

  if (isPending) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
      </div>
    );
  }
  if (!data) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
      >
        <span>
          Routing settings could not be loaded, so they cannot be shown or
          changed.
        </span>
        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-2 rounded-md border border-red-300 bg-white px-3 py-1 text-sm font-medium text-red-800 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
        >
          {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Retry
        </button>
      </div>
    );
  }
  // Not keyed on the settings: a refetch keeps the edits, an open Preview and
  // its note. The editor follows a save made elsewhere for fields left alone.
  return (
    <RoutingEditor
      view={data.data}
      canEdit={data.canEdit}
      onConflict={() => void refetch()}
    />
  );
}

function RoutingEditor({
  view,
  canEdit,
  onConflict,
}: {
  view: AiApiRoutingView;
  canEdit: boolean;
  onConflict: () => void;
}) {
  // What is saved now, as inputs.
  const saved = useMemo(
    () => draftFrom(view.settings, view.fields),
    [view.settings, view.fields],
  );
  // Only the inputs the admin touched, null until the first: every other
  // field shows what is saved, a save made elsewhere included.
  const [edits, setEdits] = useState<RoutingEdits | null>(null);
  // The inputs as saved when editing began, to tell what was saved since.
  const [editBase, setEditBase] = useState<RoutingDraft | null>(null);
  const draft = useMemo(() => mergeRoutingDraft(saved, edits), [saved, edits]);
  const savedElsewhere = useMemo(
    () => savedSinceEditing(saved, edits, editBase),
    [saved, edits, editBase],
  );
  const setField = (field: AiApiRoutingField, value: string | boolean) => {
    setEditBase((base) => base ?? saved);
    setEdits((current) => ({ ...current, [field]: value }));
  };
  const discard = () => {
    setEdits(null);
    setEditBase(null);
  };
  const [preview, setPreview] = useState<AiApiRoutingPreview | null>(null);
  const previewMutation = usePreviewAiApiRouting();
  const previewButton = useRef<HTMLButtonElement>(null);

  const parsed = useMemo(
    () => parseRoutingDraft(draft, view.fields, view.settings),
    [draft, view.fields, view.settings],
  );

  const edited = !sameDraft(draft, saved);
  const labelOf = (field: AiApiRoutingField) =>
    (view.fields.find((f) => f.field === field)?.label ?? field).toLowerCase();
  const unreadable = view.fields.filter((f) => f.unreadable);
  const hasErrors = Object.keys(parsed.errors).length > 0;
  // Saving also rewrites a value the gateway cannot read, so that is worth a
  // save with nothing edited.
  const canPreview =
    canEdit && (parsed.dirty || unreadable.length > 0) && !hasErrors;

  const runPreview = async () => {
    try {
      setPreview(await previewMutation.mutateAsync(parsed.settings));
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 409) onConflict();
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
        <p>
          How the gateway picks an AntSeed seller for each model and how hard it
          limits a key. Every server picks a save up within{" "}
          {view.propagationMinutes} minutes.
          {view.updatedAt
            ? ` Last saved ${new Date(view.updatedAt).toLocaleString()}.`
            : " Nothing is saved yet: every value below is the default."}
        </p>
      </div>

      {!canEdit ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          You can see these settings but not change them. Ask an AI API admin.
        </div>
      ) : null}

      {unreadable.length > 0 ? (
        <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>
            What is saved for{" "}
            {unreadable.map((f) => f.label.toLowerCase()).join(", ")} cannot be
            read, so the default is used. Preview and confirm to rewrite it.
          </span>
        </div>
      ) : null}

      {edited && savedElsewhere.changed.length > 0 ? (
        <div
          role="status"
          className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        >
          <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>
            Saved elsewhere while you were editing:{" "}
            {savedElsewhere.changed.map(labelOf).join(", ")}. Fields you left
            alone now show what is saved.
            {savedElsewhere.overridden.length > 0
              ? ` Your ${savedElsewhere.overridden.map(labelOf).join(", ")} would replace what was just saved.`
              : ""}{" "}
            Preview shows every change against what is saved now.
          </span>
        </div>
      ) : null}

      {ROUTING_GROUPS.map(({ group, title }) => {
        const fields = view.fields.filter((f) => f.group === group);
        if (fields.length === 0) return null;
        return (
          <div key={group}>
            <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
            <div className="mt-2 divide-y divide-gray-100 rounded-md border border-gray-200">
              {fields.map((spec) => (
                <FieldRow
                  key={spec.field}
                  spec={spec}
                  value={draft[spec.field]}
                  defaultValue={view.defaults[spec.field]}
                  error={parsed.errors[spec.field]}
                  disabled={!canEdit}
                  onChange={(value) => setField(spec.field, value)}
                />
              ))}
            </div>
          </div>
        );
      })}

      {canEdit ? (
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={discard}
            // Not `!edited`: a value typed back to what is saved still counts
            // as an edit, and outranks a later save until discarded.
            disabled={edits === null}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
          >
            Discard
          </button>
          <button
            ref={previewButton}
            type="button"
            onClick={runPreview}
            disabled={!canPreview || previewMutation.isPending}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            {previewMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : null}
            Preview changes
          </button>
        </div>
      ) : null}

      {preview ? (
        <RoutingPreviewDialog
          preview={preview}
          fields={view.fields}
          propagationMinutes={view.propagationMinutes}
          returnFocusTo={previewButton}
          onDone={() => setPreview(null)}
          onSaved={() => {
            setPreview(null);
            discard();
          }}
          onConflict={() => {
            setPreview(null);
            onConflict();
          }}
        />
      ) : null}
    </div>
  );
}

function FieldRow({
  spec,
  value,
  defaultValue,
  error,
  disabled,
  onChange,
}: {
  spec: AiApiRoutingFieldSpec;
  value: string | boolean;
  defaultValue: number | boolean;
  error?: string;
  disabled: boolean;
  onChange: (value: string | boolean) => void;
}) {
  const id = `ai-api-routing-${spec.field}`;
  const percent = PERCENT_FIELDS.has(spec.field);
  const unit = percent ? "%" : spec.unit;
  const source = spec.unreadable
    ? "Unreadable: default used"
    : spec.stored === null
      ? "Default"
      : "Saved";
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
      <div className="min-w-0 flex-1 basis-72">
        <label htmlFor={id} className="text-sm font-medium text-gray-800">
          {spec.label}
        </label>
        <p className="mt-0.5 text-xs text-gray-500">{spec.hint}</p>
        <p className="mt-0.5 text-xs text-gray-400">
          {source} · default{" "}
          {describeRoutingValue(spec.field, defaultValue, spec.unit)}
        </p>
      </div>
      <div className="flex flex-col items-end gap-1">
        {spec.kind === "boolean" ? (
          <Switch
            id={id}
            checked={value === true}
            onCheckedChange={onChange}
            disabled={disabled}
          />
        ) : (
          <div className="flex items-center gap-2">
            <input
              id={id}
              type="text"
              inputMode={spec.kind === "integer" ? "numeric" : "decimal"}
              value={String(value)}
              onChange={(e) => onChange(e.target.value)}
              disabled={disabled}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
              className={`w-28 rounded-md border px-2 py-1 text-right text-sm disabled:bg-gray-50 ${
                error ? "border-red-400" : "border-gray-300"
              }`}
            />
            {unit ? (
              <span className="w-16 text-xs text-gray-500">{unit}</span>
            ) : (
              <span className="w-16" />
            )}
          </div>
        )}
        {error ? (
          <span id={`${id}-error`} className="text-xs text-red-600">
            {error}
          </span>
        ) : null}
      </div>
    </div>
  );
}

function RoutingPreviewDialog({
  preview,
  fields,
  propagationMinutes,
  returnFocusTo,
  onDone,
  onSaved,
  onConflict,
}: {
  preview: AiApiRoutingPreview;
  fields: AiApiRoutingFieldSpec[];
  propagationMinutes: number;
  /** The Preview button that opened this dialog. */
  returnFocusTo: RefObject<HTMLButtonElement | null>;
  /** Closed without saving. */
  onDone: () => void;
  onSaved: () => void;
  /** Refused as stale, or not known to have saved: the editor reloads. */
  onConflict: () => void;
}) {
  const [note, setNote] = useState("");
  const confirm = useConfirmAiApiRouting();
  // Saved, refused as stale or not known to have saved: the editor reloads.
  const reloading = useRef(false);
  const section = useRef<HTMLElement | null>(null);
  useEffect(() => {
    section.current = previewSection(returnFocusTo.current);
  }, [returnFocusTo]);
  const unitOf = (field: AiApiRoutingField) =>
    fields.find((f) => f.field === field)?.unit;
  const { models, freeDailyCap } = preview.impact;

  const handleConfirm = async () => {
    try {
      await confirm.mutateAsync({
        settings: preview.proposed,
        previewHash: preview.previewHash,
        note: note.trim() || undefined,
      });
      toast.success("AI API routing saved", {
        description: `Every server picks it up within ${propagationMinutes} minutes.`,
      });
      reloading.current = true;
      onSaved();
    } catch (error) {
      // 409: saved elsewhere since this Preview. 503: the database stopped
      // answering, so it may have saved. Either way, reload what is saved;
      // the edits stay, checked against it.
      const status = isAxiosError(error) ? error.response?.status : undefined;
      if (status === 409 || status === 503) {
        reloading.current = true;
        onConflict();
      }
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        // Escape, the overlay and the close button, but not mid-save.
        if (!open && !confirm.isPending) onDone();
      }}
    >
      <DialogContent
        className="flex max-h-[90vh] flex-col gap-0 overflow-hidden bg-white p-0 sm:max-w-3xl"
        onCloseAutoFocus={(event) => {
          // Radix would focus a DialogTrigger, and Preview is not one.
          event.preventDefault();
          returnFocusAfterPreview(
            returnFocusTo.current,
            reloading.current,
            section.current,
          );
        }}
      >
        <DialogHeader className="border-b border-gray-100 px-6 py-4 pr-12">
          <DialogTitle className="text-lg font-bold text-gray-900">
            Preview AI API routing changes
          </DialogTitle>
          <DialogDescription>
            Nothing is saved until you confirm.
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 py-4 space-y-5 overflow-y-auto">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Changes</h3>
            <ul className="mt-2 space-y-1 text-sm">
              {preview.changes.map((c) => (
                <li key={c.field}>
                  {c.label}:{" "}
                  {describeRoutingValue(c.field, c.from, unitOf(c.field))} →{" "}
                  <span className="font-medium">
                    {describeRoutingValue(c.field, c.to, unitOf(c.field))}
                  </span>
                  {c.repair ? (
                    <span className="text-gray-500">
                      {" "}
                      (rewrites the stored value; the gateway already uses it)
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>

          {preview.warnings.length > 0 ? (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3">
              <ul className="space-y-1 text-sm text-amber-800">
                {preview.warnings.map((w) => (
                  <li key={w} className="flex gap-2">
                    <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div>
            <h3 className="text-sm font-semibold text-gray-900">Models</h3>
            {models ? (
              <>
                <p className="text-xs text-gray-500">
                  Worked out at{" "}
                  {new Date(models.checkedAt).toLocaleTimeString()} from the
                  seller lists the gateway last read. Sellers come and go, so
                  this is what the change does now, not a promise.
                </p>
                <table className="mt-2 min-w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500">
                      <th className="py-1 font-medium" />
                      <th className="py-1 font-medium">Served</th>
                      <th className="py-1 font-medium">Free</th>
                      <th className="py-1 font-medium">Paid</th>
                      <th className="py-1 font-medium">Hidden</th>
                    </tr>
                  </thead>
                  <tbody>
                    <CountsRow label="Now" counts={models.now} />
                    <CountsRow label="After" counts={models.after} strong />
                  </tbody>
                </table>
                <ModelList
                  title="Hidden by this change"
                  ids={models.hidden}
                  total={models.totals.hidden}
                  tone="text-red-700"
                />
                <ModelList
                  title="Served again"
                  ids={models.served}
                  total={models.totals.served}
                  tone="text-green-700"
                />
                <ModelList
                  title="Move to a free seller"
                  ids={models.toFree}
                  total={models.totals.toFree}
                  tone="text-gray-700"
                />
                <ModelList
                  title="Move from free to a paid seller"
                  ids={models.toPaid}
                  total={models.totals.toPaid}
                  tone="text-amber-700"
                />
                {models.sellerChanged > 0 ? (
                  <p className="mt-2 text-sm text-gray-700">
                    {models.sellerChanged} model
                    {models.sellerChanged === 1 ? "" : "s"} switch to another
                    seller on the same route.
                  </p>
                ) : null}
              </>
            ) : (
              <p className="text-sm text-gray-500">
                Not worked out: the gateway is on fixed prices, or the seller
                lists could not be read.
              </p>
            )}
          </div>

          {freeDailyCap ? (
            <div>
              <h3 className="text-sm font-semibold text-gray-900">
                Free daily cap today
              </h3>
              <ul className="mt-2 space-y-1 text-sm text-gray-700">
                <li>
                  {freeDailyCap.activeToday.toLocaleString()} account
                  {freeDailyCap.activeToday === 1 ? "" : "s"} used a free model
                  today (UTC).
                </li>
                {freeDailyCap.atCapNow !== null ? (
                  <li>
                    {freeDailyCap.atCapNow.toLocaleString()} reached the current
                    cap of {freeDailyCap.from.toLocaleString()}.
                  </li>
                ) : null}
                {freeDailyCap.pastProposedCap !== null ? (
                  <li>
                    {freeDailyCap.pastProposedCap.toLocaleString()} are already
                    past the new cap of {freeDailyCap.to.toLocaleString()} and
                    get no more free requests until midnight UTC.
                  </li>
                ) : null}
              </ul>
            </div>
          ) : null}

          <label className="block">
            <span className="text-sm font-medium text-gray-700">
              Note (optional)
            </span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={200}
              rows={2}
              placeholder="Why this changed, for the config history and the logs"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </label>

          <p className="text-xs text-gray-500">
            Saves exactly what is shown here, all of it or none of it, and is
            refused if anyone changed these settings since this preview. Every
            server picks it up within {propagationMinutes} minutes.
          </p>
        </div>

        <DialogFooter className="border-t border-gray-100 px-6 py-4 sm:gap-3">
          <button
            type="button"
            onClick={onDone}
            disabled={confirm.isPending}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={confirm.isPending}
            className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            {confirm.isPending ? "Saving…" : "Confirm and save"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CountsRow({
  label,
  counts,
  strong,
}: {
  label: string;
  counts: AiApiRouteCounts;
  strong?: boolean;
}) {
  return (
    <tr className={`border-t border-gray-100 ${strong ? "font-medium" : ""}`}>
      <td className="py-1 text-gray-500">{label}</td>
      <td className="py-1">{counts.served}</td>
      <td className="py-1">{counts.free}</td>
      <td className="py-1">{counts.paid}</td>
      <td className="py-1">{counts.hidden}</td>
    </tr>
  );
}

function ModelList({
  title,
  ids,
  total,
  tone,
}: {
  title: string;
  ids: string[];
  total: number;
  tone: string;
}) {
  if (total === 0) return null;
  return (
    <div className="mt-2">
      <p className={`text-sm font-medium ${tone}`}>
        {title} ({total})
      </p>
      <p className="mt-0.5 break-words font-mono text-xs text-gray-600">
        {ids.join(", ")}
        {total > ids.length ? `, and ${total - ids.length} more` : ""}
      </p>
    </div>
  );
}
