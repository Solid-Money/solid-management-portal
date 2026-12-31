"use client";

import { useState } from "react";
import { AlertTriangle, Loader2, Play, ScanSearch } from "lucide-react";
import { toast } from "sonner";

import { Stat } from "@/components/config/rain-sunset-bulk-cancel";
import ConfirmationModal from "@/components/ui/confirmation-modal";
import {
  useConfirmWirexQuestionnaireAction,
  usePreviewWirexQuestionnaireAction,
} from "@/hooks/use-wirex-questionnaire";
import { formatNumber } from "@/lib/utils";
import { ACTION_COPY, outcomeLabel } from "@/lib/wirex-questionnaire";
import type {
  WirexQuestionnaireAction,
  WirexQuestionnaireActionPreview,
  WirexQuestionnaireActionResult,
} from "@/types";

const count = (value: number) => formatNumber(value, 0, 0);

const ACTIONS: WirexQuestionnaireAction[] = ["retry", "backfill", "reminders"];

/**
 * The runs an operator starts by hand: each previews how many users it would
 * reach, then runs one batch (the batch size setting) once confirmed. A run is
 * refused if more users qualify than the preview showed.
 */
export function WirexQuestionnaireActions() {
  return (
    <div className="space-y-2">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">Actions</h3>
        <p className="text-xs text-gray-500">
          Preview first: it counts the users a run would reach and changes
          nothing. Each run handles one batch; run it again for the rest.
        </p>
      </div>
      <div className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
        {ACTIONS.map((action) => (
          <ActionRow key={action} action={action} />
        ))}
      </div>
    </div>
  );
}

function ActionRow({ action }: { action: WirexQuestionnaireAction }) {
  const copy = ACTION_COPY[action];
  const preview = usePreviewWirexQuestionnaireAction();
  const confirm = useConfirmWirexQuestionnaireAction();
  const [shown, setShown] = useState<WirexQuestionnaireActionPreview | null>(
    null,
  );
  const [result, setResult] = useState<WirexQuestionnaireActionResult | null>(
    null,
  );
  const [confirming, setConfirming] = useState(false);

  const runPreview = () =>
    preview.mutate(action, {
      onSuccess: (data) => {
        setShown(data);
        setResult(null);
      },
    });

  const run = () => {
    if (!shown) return;
    confirm.mutate(
      { action, expectedCount: shown.count },
      {
        onSuccess: (data) => {
          setConfirming(false);
          setShown(null);
          setResult(data);
          toast.success(`${copy.title}: ${count(data.processed)} handled.`);
        },
        // Refused (the count grew, or a blocker appeared): the preview no
        // longer holds, so it goes; the reason is in the error toast.
        onError: () => {
          setConfirming(false);
          setShown(null);
        },
      },
    );
  };

  const canRun =
    !!shown && shown.blockers.length === 0 && shown.willProcess > 0;

  return (
    <div className="space-y-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <span className="text-sm font-medium text-gray-900">
            {copy.title}
          </span>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-gray-500">
            {copy.description}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={preview.isPending || confirm.isPending}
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
            disabled={!canRun || confirm.isPending}
            onClick={() => setConfirming(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {confirm.isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            ) : (
              <Play className="h-3.5 w-3.5" aria-hidden />
            )}
            {copy.confirm}
          </button>
        </div>
      </div>

      {shown ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Stat
              label={`Qualifying ${copy.noun}`}
              value={count(shown.count)}
            />
            <Stat
              label="This run"
              value={count(shown.willProcess)}
              hint={`Batch size ${count(shown.batchSize)}`}
            />
            <Stat
              label="Left after it"
              value={count(Math.max(0, shown.count - shown.willProcess))}
            />
          </div>
          {shown.blockers.length > 0 ? (
            <ul className="space-y-1 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {shown.blockers.map((blocker) => (
                <li key={blocker} className="flex items-start gap-2">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden
                  />
                  {blocker}
                </li>
              ))}
            </ul>
          ) : null}
          {shown.push ? <PushPreview push={shown.push} /> : null}
        </div>
      ) : null}

      {result ? <RunResult result={result} /> : null}

      <ConfirmationModal
        isOpen={confirming}
        title={`${copy.title}?`}
        confirmText={confirm.isPending ? "Running…" : copy.confirm}
        confirmDisabled={confirm.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={run}
        message={
          shown ? (
            <div className="space-y-3 text-sm">
              <p>
                Up to <strong>{count(shown.willProcess)}</strong> of{" "}
                {count(shown.count)} {copy.noun} in this run. Refused if more
                qualify by then than this preview counted.
              </p>
              {shown.push ? <PushPreview push={shown.push} /> : null}
            </div>
          ) : null
        }
      />
    </div>
  );
}

function PushPreview({ push }: { push: { title: string; body: string } }) {
  return (
    <div className="rounded-md border border-gray-100 bg-gray-50 px-3 py-2">
      <div className="text-xs text-gray-500">The push reads</div>
      <div className="text-sm font-semibold text-gray-900">{push.title}</div>
      <div className="text-sm text-gray-600">{push.body}</div>
    </div>
  );
}

function RunResult({ result }: { result: WirexQuestionnaireActionResult }) {
  const outcomes = Object.entries(result.outcomes).filter(([, n]) => n > 0);
  return (
    <div className="space-y-2 rounded-md border border-gray-200 p-3">
      <div className="text-xs text-gray-500">
        Handled <strong>{count(result.processed)}</strong>;{" "}
        <strong>{count(result.remaining)}</strong> left.
      </div>
      {outcomes.length > 0 ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {outcomes.map(([outcome, n]) => (
            <Stat
              key={outcome}
              label={outcomeLabel(outcome)}
              value={count(n)}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
