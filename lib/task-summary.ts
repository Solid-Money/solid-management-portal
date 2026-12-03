import type { TaskSummary, TaskUpdate } from "@/types/tasks";
import { formatWhen, personName } from "@/lib/task-format";
import type { TaskPerson } from "@/types/tasks";

const DAY_MS = 24 * 60 * 60_000;

/** Whole days since a person last wrote on the task; null when unknown. */
export function quietDaysSince(lastPersonUpdateAt: string | null | undefined, now = new Date()): number | null {
  if (!lastPersonUpdateAt) return null;
  const days = Math.floor((now.getTime() - new Date(lastPersonUpdateAt).getTime()) / DAY_MS);
  return days >= 1 ? days : null;
}

/**
 * The summary card's small print: who wrote it and after whose update, e.g.
 * "Solid AI · after Musab Shakil's update · Today, 13:06". A person's
 * correction shows as "edited by <name>" until the next summary.
 */
export function summaryByline(
  summary: TaskSummary,
  updates: TaskUpdate[],
  people: TaskPerson[],
  now = new Date(),
): string {
  const all = updates.flatMap((update) => [update, ...update.replies]);
  const based = summary.basedOnUpdateId ? all.find((update) => update.id === summary.basedOnUpdateId) : null;
  const by = based
    ? based.author.bot === "claude"
      ? "Claude"
      : (based.author.name ?? (based.author.email ? personName(based.author.email, people) : null))
    : null;
  return [
    "Solid AI",
    by ? `after ${by}'s update` : null,
    formatWhen(summary.at, now),
    summary.editedBy ? `edited by ${personName(summary.editedBy, people)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
