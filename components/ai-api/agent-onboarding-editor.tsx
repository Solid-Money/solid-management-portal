"use client";

import { isAxiosError } from "axios";
import { AlertTriangle, ArrowDown, ArrowUp, Loader2 } from "lucide-react";
import { RefObject, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyableValue, CopyButton } from "@/components/ui/copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  useAgentOnboarding,
  useConfirmAgentOnboarding,
  usePreviewAgentOnboarding,
} from "@/hooks/use-ai-api";
import { sameDraft } from "@/lib/editor-draft";
import {
  AGENT_ONBOARDING_GROUPS,
  agentRows,
  clipText,
  describeAgentOnboardingValue,
  draftFrom,
  mergeAgentOnboardingDraft,
  moveAgent,
  parseAgentOnboardingDraft,
  savedSinceEditing,
  toggleAgent,
  type AgentOnboardingDraft,
  type AgentOnboardingEdits,
  type AgentOnboardingInput,
} from "@/lib/ai-api-agent-onboarding";
import { previewSection, returnFocusAfterPreview } from "@/lib/preview-focus";
import { cn, formatDateTime } from "@/lib/utils";
import type {
  AiApiAgentId,
  AiApiAgentOnboardingChange,
  AiApiAgentOnboardingField,
  AiApiAgentOnboardingFieldSpec,
  AiApiAgentOnboardingPreview,
  AiApiAgentOnboardingView,
  AiApiAgentOption,
} from "@/types/ai-api";

/** "1 minute", "5 minutes". */
const minutes = (n: number) => `${n} minute${n === 1 ? "" : "s"}`;

/**
 * The public links the feature hands out: the setup file agents read, the
 * connector URL for ChatGPT and Claude, ChatGPT's own while its Get started
 * card is on, and the sign-in approval page. Shown once the settings have
 * loaded; the editor below says when they could not.
 */
export function AiApiAgentOnboardingLinks() {
  const { data } = useAgentOnboarding();
  if (!data) return null;
  const { links, settings } = data.data;
  const rows = [
    {
      label: "Setup file",
      value: links.setupFileUrl,
      href: links.setupFileUrl,
    },
    { label: "Connector", value: links.connectorUrl },
    ...(settings.connectorStartEnabled && links.chatgptConnectorUrl
      ? [{ label: "ChatGPT connector", value: links.chatgptConnectorUrl }]
      : []),
    { label: "Approval page", value: links.approvePageUrl },
  ];
  return (
    <dl className="divide-y divide-gray-100 rounded-md border border-gray-200 text-sm">
      {rows.map((row) => (
        <div
          key={row.label}
          className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2"
        >
          <dt className="w-36 shrink-0 text-gray-500">{row.label}</dt>
          <dd className="min-w-0 flex-1">
            <CopyableValue
              value={row.value}
              label={`${row.label} URL`}
              href={row.href}
            />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Onboarding through an agent (`ai_api.agent_onboarding`): the card's agents
 * and prompt, the setup file's models, agent sign-in and the ChatGPT and
 * Claude connector, saved only through Preview and Confirm.
 */
export default function AiApiAgentOnboardingEditor() {
  const { data, isPending, isFetching, refetch } = useAgentOnboarding();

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
          Agent onboarding settings could not be loaded, so they cannot be shown
          or changed.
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
    <AgentOnboardingEditor
      view={data.data}
      canEdit={data.canEdit}
      onConflict={() => void refetch()}
    />
  );
}

function AgentOnboardingEditor({
  view,
  canEdit,
  onConflict,
}: {
  view: AiApiAgentOnboardingView;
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
  const [edits, setEdits] = useState<AgentOnboardingEdits | null>(null);
  // The inputs as saved when editing began, to tell what was saved since.
  const [editBase, setEditBase] = useState<AgentOnboardingDraft | null>(null);
  const draft = useMemo(
    () => mergeAgentOnboardingDraft(saved, edits),
    [saved, edits],
  );
  const savedElsewhere = useMemo(
    () => savedSinceEditing(saved, edits, editBase),
    [saved, edits, editBase],
  );
  const setField = (
    field: AiApiAgentOnboardingField,
    value: AgentOnboardingInput,
  ) => {
    setEditBase((base) => base ?? saved);
    setEdits((current) => ({ ...current, [field]: value }));
  };
  const discard = () => {
    setEdits(null);
    setEditBase(null);
  };
  const [preview, setPreview] = useState<AiApiAgentOnboardingPreview | null>(
    null,
  );
  const previewMutation = usePreviewAgentOnboarding();
  const previewButton = useRef<HTMLButtonElement>(null);

  const parsed = useMemo(
    () => parseAgentOnboardingDraft(draft, view.fields, view.settings),
    [draft, view.fields, view.settings],
  );
  const agentLabels = useMemo(
    () =>
      Object.fromEntries(
        view.agentOptions.map((option) => [option.id, option.label]),
      ),
    [view.agentOptions],
  );

  const edited = !sameDraft(draft, saved);
  const labelOf = (field: AiApiAgentOnboardingField) =>
    (view.fields.find((f) => f.field === field)?.label ?? field).toLowerCase();
  const unreadable = view.fields.filter((f) => f.unreadable);
  const hasErrors = Object.keys(parsed.errors).length > 0;
  // Saving also rewrites a value that cannot be read, so that is worth a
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
          What the agent card offers, what the setup file tells the agent, and
          how sign-in and the connector work. Every server picks a save up
          within {minutes(view.propagationMinutes)}.
          {view.updatedAt
            ? ` Last saved ${formatDateTime(view.updatedAt)}.`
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

      {AGENT_ONBOARDING_GROUPS.map(({ group, title }) => {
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
                  agentOptions={view.agentOptions}
                  agentLabels={agentLabels}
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
        <AgentOnboardingPreviewDialog
          preview={preview}
          fields={view.fields}
          agentLabels={agentLabels}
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
  agentOptions,
  agentLabels,
  onChange,
}: {
  spec: AiApiAgentOnboardingFieldSpec;
  value: AgentOnboardingInput;
  defaultValue: unknown;
  error?: string;
  disabled: boolean;
  agentOptions: AiApiAgentOption[];
  agentLabels: Record<string, string>;
  onChange: (value: AgentOnboardingInput) => void;
}) {
  const id = `ai-api-agent-onboarding-${spec.field}`;
  const errorId = `${id}-error`;
  const source = spec.unreadable
    ? "Unreadable: default used"
    : spec.stored === null
      ? "Default"
      : "Saved";
  const defaultText = describeAgentOnboardingValue(defaultValue, {
    unit: spec.unit,
    agentLabels,
  });
  const shortDefault = clipText(defaultText.replace(/\s+/g, " "), 80);
  // Words and lists take the row's width; switches and numbers sit beside
  // their label, as in the routing editor.
  const stacked =
    spec.kind === "text" || spec.kind === "textarea" || spec.kind === "agents";
  const describedBy = error ? errorId : undefined;

  const label =
    spec.kind === "agents" ? (
      <p id={`${id}-label`} className="text-sm font-medium text-gray-800">
        {spec.label}
      </p>
    ) : (
      <label htmlFor={id} className="text-sm font-medium text-gray-800">
        {spec.label}
      </label>
    );

  const about = (
    <>
      <p className="mt-0.5 text-xs text-gray-500">{spec.hint}</p>
      <p
        className={cn(
          "mt-0.5 text-xs",
          spec.unreadable ? "text-amber-700" : "text-gray-400",
        )}
      >
        {source} · default{" "}
        <span title={shortDefault.clipped ? defaultText : undefined}>
          {shortDefault.text}
        </span>
      </p>
    </>
  );

  const errorLine = error ? (
    <span id={errorId} className="text-xs text-red-600">
      {error}
    </span>
  ) : null;

  if (stacked) {
    const text = typeof value === "string" ? value : "";
    const length = text.trim().length;
    // The count only once it nears the limit: a model name is far from it.
    const showCount =
      spec.maxLength !== undefined && length > spec.maxLength * 0.8;
    return (
      <div className="space-y-2 px-4 py-3">
        <div>
          {label}
          {about}
        </div>
        {spec.kind === "agents" ? (
          <AgentPicker
            labelledBy={`${id}-label`}
            describedBy={describedBy}
            picked={Array.isArray(value) ? value : []}
            options={agentOptions}
            disabled={disabled}
            onChange={onChange}
          />
        ) : spec.kind === "textarea" ? (
          <Textarea
            id={id}
            value={text}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            rows={4}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
          />
        ) : (
          <Input
            id={id}
            type="text"
            value={text}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className="max-w-2xl"
          />
        )}
        {spec.kind !== "agents" && (spec.placeholders?.length || showCount) ? (
          <div className="flex max-w-2xl flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
            {spec.placeholders?.length ? (
              <span>
                Placeholders:{" "}
                {spec.placeholders.map((placeholder, i) => (
                  <span key={placeholder}>
                    {i > 0 ? " " : null}
                    <code className="rounded bg-gray-100 px-1 font-mono text-gray-700">
                      {placeholder}
                    </code>
                  </span>
                ))}
              </span>
            ) : (
              <span />
            )}
            {showCount ? (
              <span
                className={cn(
                  "tabular-nums",
                  length > (spec.maxLength ?? 0) && "text-red-600",
                )}
              >
                {length}/{spec.maxLength}
              </span>
            ) : null}
          </div>
        ) : null}
        {errorLine}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
      <div className="min-w-0 flex-1 basis-72">
        {label}
        {about}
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
            <Input
              id={id}
              type="text"
              inputMode={spec.kind === "integer" ? "numeric" : "decimal"}
              value={typeof value === "string" ? value : ""}
              onChange={(e) => onChange(e.target.value)}
              disabled={disabled}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy}
              className={cn(
                "text-right",
                spec.kind === "numbers" ? "w-48" : "w-28",
              )}
            />
            <span className="w-16 text-xs text-gray-500">
              {spec.unit ?? ""}
            </span>
          </div>
        )}
        {spec.kind === "numbers" && !error ? (
          <span className="text-xs text-gray-500">Separate with commas</span>
        ) : null}
        {errorLine}
      </div>
    </div>
  );
}

/**
 * The agents the card offers, in order: switch one on to add it at the end,
 * off to take it out, and move the picked ones up or down.
 */
function AgentPicker({
  labelledBy,
  describedBy,
  picked,
  options,
  disabled,
  onChange,
}: {
  labelledBy: string;
  describedBy?: string;
  picked: AiApiAgentId[];
  options: AiApiAgentOption[];
  disabled: boolean;
  onChange: (picked: AiApiAgentId[]) => void;
}) {
  const rows = agentRows(picked, options);
  return (
    <ul
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      className="max-w-2xl divide-y divide-gray-100 rounded-md border border-gray-200"
    >
      {rows.map((row) => {
        const position = row.position;
        const on = position !== null;
        return (
          <li key={row.id} className="flex items-center gap-3 px-3 py-2">
            <Switch
              checked={on}
              onCheckedChange={() => onChange(toggleAgent(picked, row.id))}
              disabled={disabled}
              aria-label={`Offer ${row.label}`}
            />
            <span className="w-5 text-right text-xs tabular-nums text-gray-400">
              {on ? position + 1 : ""}
            </span>
            <span
              className={cn("text-sm", on ? "text-gray-900" : "text-gray-500")}
            >
              {row.label}
            </span>
            {row.kind === "connector" ? (
              <Badge variant="info">Connector</Badge>
            ) : row.kind === "prompt" ? (
              <Badge variant="muted">Prompt</Badge>
            ) : (
              <Badge variant="warning">No longer offered</Badge>
            )}
            {on ? (
              <div className="ml-auto flex gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => onChange(moveAgent(picked, position, -1))}
                  disabled={disabled || position === 0}
                  aria-label={`Move ${row.label} up`}
                  className="cursor-pointer"
                >
                  <ArrowUp />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => onChange(moveAgent(picked, position, 1))}
                  disabled={disabled || position === picked.length - 1}
                  aria-label={`Move ${row.label} down`}
                  className="cursor-pointer"
                >
                  <ArrowDown />
                </Button>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

function AgentOnboardingPreviewDialog({
  preview,
  fields,
  agentLabels,
  propagationMinutes,
  returnFocusTo,
  onDone,
  onSaved,
  onConflict,
}: {
  preview: AiApiAgentOnboardingPreview;
  fields: AiApiAgentOnboardingFieldSpec[];
  agentLabels: Record<string, string>;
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
  const confirm = useConfirmAgentOnboarding();
  // Saved, refused as stale or not known to have saved: the editor reloads.
  const reloading = useRef(false);
  const section = useRef<HTMLElement | null>(null);
  useEffect(() => {
    section.current = previewSection(returnFocusTo.current);
  }, [returnFocusTo]);
  const unitOf = (change: AiApiAgentOnboardingChange) =>
    change.unit ?? fields.find((f) => f.field === change.field)?.unit;
  const { prompts, setupFile } = preview.rendered;

  const handleConfirm = async () => {
    try {
      await confirm.mutateAsync({
        settings: preview.proposed,
        previewHash: preview.previewHash,
        note: note.trim() || undefined,
      });
      toast.success("Agent onboarding saved", {
        description: `Every server picks it up within ${minutes(propagationMinutes)}.`,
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
            Preview agent onboarding changes
          </DialogTitle>
          <DialogDescription>
            Nothing is saved until you confirm.
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 py-4 space-y-5 overflow-y-auto">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Changes</h3>
            {preview.changes.length === 0 ? (
              <p className="mt-2 text-sm text-gray-500">
                The server sees no change.
              </p>
            ) : (
              <ul className="mt-2 space-y-2 text-sm">
                {preview.changes.map((change) => (
                  <ChangeRow
                    key={change.field}
                    change={change}
                    unit={unitOf(change)}
                    agentLabels={agentLabels}
                  />
                ))}
              </ul>
            )}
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
            <h3 className="text-sm font-semibold text-gray-900">
              What the card copies
            </h3>
            {prompts.length === 0 ? (
              <p className="mt-1 text-sm text-gray-500">No agents offered.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {prompts.map((prompt) => (
                  <li
                    key={prompt.agent}
                    className="rounded-md border border-gray-200 px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-gray-700">
                        {prompt.label}
                      </span>
                      <CopyButton
                        value={prompt.text}
                        label={`${prompt.label} text`}
                      />
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words font-mono text-xs text-gray-800">
                      {prompt.text}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-gray-900">
                Setup file
              </h3>
              <CopyButton value={setupFile} label="Setup file" />
            </div>
            <p className="text-xs text-gray-500">
              What Claude Code reads after this change.
            </p>
            <pre
              tabIndex={0}
              aria-label="Setup file"
              className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md border border-gray-200 bg-gray-50 p-3 font-mono text-xs text-gray-800"
            >
              {setupFile}
            </pre>
          </div>

          <label className="block">
            <span className="text-sm font-medium text-gray-700">
              Note (optional)
            </span>
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={200}
              rows={2}
              placeholder="Why this changed, for the config history and the logs"
              className="mt-1"
            />
          </label>

          <p className="text-xs text-gray-500">
            Saves exactly what is shown here, all of it or none of it, and is
            refused if anyone changed these settings since this preview. Every
            server picks it up within {minutes(propagationMinutes)}.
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
            disabled={confirm.isPending || preview.changes.length === 0}
            className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            {confirm.isPending ? "Saving…" : "Confirm and save"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Values longer than this, or on several lines, are shown in boxes. */
const INLINE_MAX = 60;
/** A boxed value is cut to this until "Show all". */
const CLIP_AT = 240;

function ChangeRow({
  change,
  unit,
  agentLabels,
}: {
  change: AiApiAgentOnboardingChange;
  unit?: string;
  agentLabels: Record<string, string>;
}) {
  const from = describeAgentOnboardingValue(change.from, { unit, agentLabels });
  const to = describeAgentOnboardingValue(change.to, { unit, agentLabels });
  const repair = change.repair ? (
    <span className="text-gray-500">
      {" "}
      (rewrites the stored value; this one is already in use)
    </span>
  ) : null;
  const long = [from, to].some(
    (text) => text.length > INLINE_MAX || text.includes("\n"),
  );
  if (!long) {
    return (
      <li>
        {change.label}: {from} → <span className="font-medium">{to}</span>
        {repair}
      </li>
    );
  }
  return (
    <li>
      <p>
        {change.label}
        {repair}
      </p>
      <div className="mt-1 grid gap-2 sm:grid-cols-2">
        <LongValue title="Now" text={from} />
        <LongValue title="After" text={to} strong />
      </div>
    </li>
  );
}

function LongValue({
  title,
  text,
  strong,
}: {
  title: string;
  text: string;
  strong?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const clipped = clipText(text, CLIP_AT);
  return (
    <div className="min-w-0 rounded-md border border-gray-200 bg-gray-50 px-3 py-2">
      <div className="text-xs text-gray-500">{title}</div>
      <p
        className={cn(
          "mt-0.5 whitespace-pre-wrap break-words text-sm text-gray-800",
          strong && "font-medium",
        )}
      >
        {open ? text : clipped.text}
      </p>
      {clipped.clipped ? (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="mt-1 text-xs font-medium text-indigo-600 hover:underline cursor-pointer"
        >
          {open ? "Show less" : "Show all"}
        </button>
      ) : null}
    </div>
  );
}
