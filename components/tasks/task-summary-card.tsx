"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, BotAvatar } from "@/components/tasks/task-format";
import { personName } from "@/lib/task-format";
import { quietDaysSince, summaryByline } from "@/lib/task-summary";
import type { TaskDetail, TaskPatchInput, TaskPerson } from "@/types/tasks";

const box =
  "w-full resize-none rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm text-gray-900 outline-none focus:border-indigo-400";

/**
 * Solid AI's note at the top of a task's updates: where it stands, the next
 * step and who it is waiting on. Shown only once a summary was written. Edit
 * lets a person correct the words; they stay until the next summary.
 */
export default function TaskSummaryCard({
  task,
  people,
  onSave,
}: {
  task: TaskDetail;
  people: TaskPerson[];
  onSave: (input: TaskPatchInput) => Promise<unknown>;
}) {
  const summary = task.summary;
  const [editing, setEditing] = useState(false);
  const [standing, setStanding] = useState("");
  const [nextStep, setNextStep] = useState("");
  const [saving, setSaving] = useState(false);
  if (!summary) return null;
  const waiting = task.waitingOn ?? null;
  const quiet = quietDaysSince(task.lastPersonUpdateAt);

  const save = async () => {
    if (!standing.trim()) return;
    setSaving(true);
    try {
      await onSave({ summary: { standing: standing.trim(), nextStep: nextStep.trim() } });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-lg border border-indigo-100 bg-indigo-50/40 p-3">
      <div className="mb-2 flex items-center gap-2 text-xs text-gray-500">
        <BotAvatar size={16} />
        <span className="font-semibold text-gray-900">Summary</span>
        <span className="min-w-0 truncate">{summaryByline(summary, task.updates, people)}</span>
        {!editing && (
          <Button
            variant="ghost"
            size="xs"
            className="ml-auto shrink-0"
            onClick={() => {
              setStanding(summary.standing);
              setNextStep(summary.nextStep ?? "");
              setEditing(true);
            }}
          >
            <Pencil /> Edit
          </Button>
        )}
      </div>
      {editing ? (
        <div className="space-y-2">
          <label className="block text-xs font-medium text-gray-500">
            Where it stands
            <textarea
              className={`${box} mt-1`}
              rows={2}
              maxLength={600}
              value={standing}
              onChange={(event) => setStanding(event.target.value)}
              disabled={saving}
              autoFocus
            />
          </label>
          <label className="block text-xs font-medium text-gray-500">
            Next step
            <textarea
              className={`${box} mt-1`}
              rows={1}
              maxLength={300}
              value={nextStep}
              onChange={(event) => setNextStep(event.target.value)}
              disabled={saving}
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setEditing(false)} disabled={saving}>
              Cancel
            </Button>
            <Button size="sm" onClick={() => void save()} disabled={saving || !standing.trim()}>
              Save
            </Button>
          </div>
        </div>
      ) : (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[7rem_minmax(0,1fr)]">
          <dt className="text-xs font-medium text-gray-500 sm:pt-0.5">Where it stands</dt>
          <dd className="whitespace-pre-wrap break-words text-gray-900">{summary.standing}</dd>
          {summary.nextStep && (
            <>
              <dt className="text-xs font-medium text-gray-500 sm:pt-0.5">Next step</dt>
              <dd className="whitespace-pre-wrap break-words text-gray-900">{summary.nextStep}</dd>
            </>
          )}
          {waiting && (
            <>
              <dt className="text-xs font-medium text-gray-500 sm:pt-0.5">Waiting on</dt>
              <dd className="flex flex-wrap items-center gap-1.5 text-gray-900">
                <Avatar email={waiting.email} people={people} size={18} />
                <span className="font-medium">{personName(waiting.email, people)}</span>
                {waiting.reason && <span className="text-gray-600">· {waiting.reason}</span>}
                {quiet !== null && (
                  <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700">
                    Quiet {quiet} day{quiet === 1 ? "" : "s"}
                  </span>
                )}
              </dd>
            </>
          )}
        </dl>
      )}
    </div>
  );
}
