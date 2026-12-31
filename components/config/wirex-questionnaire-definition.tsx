"use client";

import { useRef, useState, type ChangeEvent } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Loader2,
  ScanSearch,
  Upload,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { Stat } from "@/components/config/rain-sunset-bulk-cancel";
import { NudgeReviewDialog } from "@/components/nudges/nudge-review-dialog";
import {
  useConfirmWirexQuestionnaireDefinition,
  usePreviewWirexQuestionnaireDefinition,
} from "@/hooks/use-wirex-questionnaire";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { describeCondition } from "@/lib/wirex-questionnaire";
import type {
  WirexQuestionnaireDefinition,
  WirexQuestionnaireDefinitionPreview,
  WirexQuestionnaireDefinitionSource,
  WirexQuestionnaireOverview,
} from "@/types";

const count = (value: number) => formatNumber(value, 0, 0);

const INPUT_CLASS =
  "rounded border border-gray-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50";

type SourceKind = WirexQuestionnaireDefinitionSource["source"];

const SOURCES: Array<{ value: SourceKind; label: string }> = [
  { value: "json", label: "From a file" },
  { value: "sumsub", label: "From Sumsub" },
];

/**
 * The questionnaire the app renders and the answers are checked against.
 * Imported from the file Wirex sends or read from Sumsub by id, previewed
 * (what it holds, what it changes, what is wrong with it), then saved. Saving
 * is refused if the source or the stored questionnaire changed after the
 * preview, so what is saved is always what was reviewed.
 */
export function WirexQuestionnaireDefinitionPanel({
  definition,
}: {
  definition: WirexQuestionnaireOverview["definition"];
}) {
  const preview = usePreviewWirexQuestionnaireDefinition();
  const confirm = useConfirmWirexQuestionnaireDefinition();
  const [source, setSource] = useState<SourceKind>("json");
  const [json, setJson] = useState("");
  const [questionnaireId, setQuestionnaireId] = useState(
    definition.questionnaire?.id ?? "",
  );
  const [result, setResult] = useState<{
    request: WirexQuestionnaireDefinitionSource;
    preview: WirexQuestionnaireDefinitionPreview;
  } | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [showQuestions, setShowQuestions] = useState(false);
  // Bumped whenever the draft input or source changes, so a preview request or
  // file read that started earlier cannot overwrite what the admin sees now.
  const draftVersion = useRef(0);
  const invalidateDraft = () => {
    draftVersion.current += 1;
    setResult(null);
  };

  const request: WirexQuestionnaireDefinitionSource | null =
    source === "json"
      ? json.trim()
        ? { source: "json", json }
        : null
      : questionnaireId.trim()
        ? { source: "sumsub", questionnaireId: questionnaireId.trim() }
        : null;

  const runPreview = () => {
    if (!request) return;
    const startedAt = draftVersion.current;
    setResult(null);
    preview.mutate(request, {
      onSuccess: (data) => {
        if (draftVersion.current !== startedAt) return;
        setResult({ request, preview: data });
      },
    });
  };

  const readFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const startedAt = ++draftVersion.current;
    let text: string;
    try {
      text = await file.text();
    } catch {
      // Say so only if this file is still what the admin is waiting on.
      if (draftVersion.current === startedAt) {
        toast.error(`Could not read ${file.name}. Try the file again or paste its JSON.`);
      }
      return;
    }
    // Pasted text, another file or another source took over while reading.
    if (draftVersion.current !== startedAt) return;
    setJson(text);
    // The draft changes now, so a preview started during the read (of the
    // text this file replaces) is dropped when it returns.
    invalidateDraft();
  };

  const unchanged =
    !!result?.preview.hash &&
    result.preview.hash === result.preview.current?.hash;
  const canSave =
    !!result?.preview.definition &&
    !!result.preview.hash &&
    result.preview.errors.length === 0 &&
    !unchanged;

  const save = () => {
    if (!result?.preview.hash) return;
    confirm.mutate(
      {
        ...result.request,
        hash: result.preview.hash,
        expectedWriteId: result.preview.expectedWriteId,
      },
      {
        onSuccess: () => {
          setReviewing(false);
          setResult(null);
          setJson("");
          toast.success("Questionnaire saved.");
        },
        // A 409 means the preview is stale; drop it so the next step is a
        // fresh preview (the reason is already in the error toast).
        onError: () => {
          setReviewing(false);
          setResult(null);
        },
      },
    );
  };

  const current = definition.questionnaire;

  return (
    <div className="rounded-lg border border-gray-200 bg-white">
      <div className="flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-gray-900">
              Questionnaire
            </span>
            {current ? (
              <code className="rounded bg-gray-50 px-1.5 py-0.5 text-xs text-gray-600">
                {current.id}
              </code>
            ) : (
              <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-600">
                Not imported
              </span>
            )}
          </div>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-gray-500">
            The questions the app asks and checks answers against. Import the
            file Wirex sent, or read it from Sumsub by its id. Preview shows
            what it holds and what it changes; nothing is saved until you
            confirm.
          </p>
          {current && definition.updatedAt ? (
            <p className="mt-1 text-xs text-gray-400">
              Saved {formatDateTime(definition.updatedAt)}
              {definition.hash ? ` · ${definition.hash.slice(0, 12)}` : ""}
            </p>
          ) : null}
        </div>
      </div>

      {definition.error ? (
        <div className="mx-4 mb-4 flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {definition.error}
        </div>
      ) : null}

      {current ? (
        <div className="border-t border-gray-100 px-4 py-3">
          <button
            type="button"
            onClick={() => setShowQuestions((open) => !open)}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
          >
            {showQuestions ? (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            )}
            {showQuestions ? "Hide" : "Show"} the {current.sections.length}{" "}
            sections
          </button>
          {showQuestions ? <QuestionList definition={current} /> : null}
        </div>
      ) : null}

      <div className="space-y-3 border-t border-gray-100 p-4">
        <div className="flex flex-wrap gap-1">
          {SOURCES.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                setSource(option.value);
                invalidateDraft();
              }}
              className={`cursor-pointer rounded-full px-2.5 py-1 text-xs transition-colors ${
                source === option.value
                  ? "bg-indigo-600 text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {source === "json" ? (
          <div className="space-y-2">
            <label className="focus-within:ring-2 focus-within:ring-indigo-500 inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-50">
              <Upload className="h-3.5 w-3.5" aria-hidden />
              Choose a JSON file
              <input
                type="file"
                accept="application/json,.json"
                className="sr-only"
                onChange={(event) => void readFile(event)}
              />
            </label>
            <textarea
              aria-label="Questionnaire JSON"
              value={json}
              rows={6}
              placeholder="…or paste the questionnaire JSON here"
              onChange={(event) => {
                setJson(event.target.value);
                invalidateDraft();
              }}
              className={`w-full font-mono ${INPUT_CLASS}`}
            />
          </div>
        ) : (
          <input
            type="text"
            aria-label="Sumsub questionnaire id"
            value={questionnaireId}
            placeholder="Questionnaire id in Sumsub"
            onChange={(event) => {
              setQuestionnaireId(event.target.value);
              invalidateDraft();
            }}
            className={`w-full max-w-md ${INPUT_CLASS}`}
          />
        )}

        <div className="flex justify-end">
          <button
            type="button"
            disabled={!request || preview.isPending}
            onClick={runPreview}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {preview.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              <ScanSearch className="h-3.5 w-3.5" aria-hidden />
            )}
            Preview
          </button>
        </div>

        {result ? (
          <PreviewResult
            preview={result.preview}
            unchanged={unchanged}
            canSave={canSave && !preview.isPending}
            saving={confirm.isPending}
            onSave={() => setReviewing(true)}
          />
        ) : null}
      </div>

      <NudgeReviewDialog
        open={reviewing}
        onOpenChange={setReviewing}
        title={`Save questionnaire ${result?.preview.definition?.id ?? ""}?`}
        description="The app asks it and answers are checked against it from now on. Answers already sent to Wirex are kept."
        changes={result?.preview.changes ?? []}
        warnings={result?.preview.warnings ?? []}
        errors={result?.preview.errors ?? []}
        hideReason
        saving={confirm.isPending}
        confirmLabel="Save questionnaire"
        onConfirm={save}
      />
    </div>
  );
}

function PreviewResult({
  preview,
  unchanged,
  canSave,
  saving,
  onSave,
}: {
  preview: WirexQuestionnaireDefinitionPreview;
  unchanged: boolean;
  canSave: boolean;
  saving: boolean;
  onSave: () => void;
}) {
  return (
    <div className="space-y-3 rounded-md border border-gray-200 p-3">
      <div className="text-xs text-gray-500">
        Read {preview.sourceLabel}
        {preview.definition ? (
          <>
            {" "}
            · <code className="text-gray-700">{preview.definition.id}</code>
          </>
        ) : null}
      </div>

      {preview.summary ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Sections" value={count(preview.summary.sections)} />
          <Stat label="Questions" value={count(preview.summary.items)} />
          <Stat label="Required" value={count(preview.summary.required)} />
          <Stat
            label="Conditional"
            value={count(preview.summary.conditional)}
            hint="Shown only after some answers"
          />
        </div>
      ) : null}

      {preview.errors.length > 0 ? (
        <ul className="space-y-1 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {preview.errors.map((error) => (
            <li key={error} className="flex items-start gap-2">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {error}
            </li>
          ))}
        </ul>
      ) : null}

      {preview.warnings.length > 0 ? (
        <ul className="space-y-1 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {preview.warnings.map((warning) => (
            <li key={warning} className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {warning}
            </li>
          ))}
        </ul>
      ) : null}

      {preview.definition ? (
        unchanged ? (
          <p className="text-xs text-gray-500">
            Same as the questionnaire in force: nothing to save.
          </p>
        ) : (
          <p className="text-xs text-gray-500">
            {preview.current
              ? `${count(preview.changes.length)} change(s) from the questionnaire in force.`
              : "No questionnaire is in force yet: this becomes the first."}
          </p>
        )
      ) : null}

      {preview.definition ? (
        <QuestionList definition={preview.definition} />
      ) : null}

      <div className="flex justify-end">
        <button
          type="button"
          disabled={!canSave || saving}
          onClick={onSave}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          ) : null}
          Review and save
        </button>
      </div>
    </div>
  );
}

/** The sections and questions, as the app will ask them. */
function QuestionList({
  definition,
}: {
  definition: WirexQuestionnaireDefinition;
}) {
  return (
    <ol className="mt-3 max-h-96 space-y-3 overflow-y-auto">
      {definition.sections.map((section, index) => (
        <li
          key={section.id}
          className="rounded-md border border-gray-100 bg-gray-50 px-3 py-2"
        >
          <div className="text-xs font-medium text-gray-900">
            {index + 1}. {section.title || section.id}
          </div>
          {describeCondition(section.condition) ? (
            <div className="text-xs text-gray-400">
              {describeCondition(section.condition)}
            </div>
          ) : null}
          <ul className="mt-1 space-y-1">
            {section.items.map((item) => (
              <li key={item.id} className="text-xs text-gray-600">
                <span className="text-gray-800">{item.title || item.id}</span>{" "}
                <span className="text-gray-400">
                  · {item.type}
                  {item.required ? " · required" : " · optional"}
                  {item.options.length > 0
                    ? ` · ${item.options.length} options`
                    : ""}
                </span>
                {item.options.length > 0 ? (
                  <ul className="mt-0.5 ml-4 list-disc text-gray-500">
                    {item.options.map((option) => (
                      <li key={option.value}>
                        {option.title || option.value}
                        {option.title && option.title !== option.value ? (
                          <span className="text-gray-400">
                            {" "}
                            · <code>{option.value}</code>
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {describeCondition(item.condition) ? (
                  <div className="text-gray-400">
                    {describeCondition(item.condition)}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
