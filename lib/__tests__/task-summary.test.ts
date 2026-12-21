import { describe, expect, it } from "vitest";
import { quietDaysSince, summaryByline } from "@/lib/task-summary";
import type { TaskSummary, TaskUpdate } from "@/types/tasks";

const now = new Date(2026, 11, 2, 15, 0);
const people = [{ email: "musab@fuse.io", name: "Musab Shakil" }];

describe("quietDaysSince", () => {
  it("counts whole days and hides anything under a day", () => {
    expect(quietDaysSince(new Date(2026, 10, 28, 14, 0).toISOString(), now)).toBe(4);
    expect(quietDaysSince(new Date(2026, 11, 2, 9, 0).toISOString(), now)).toBeNull();
    expect(quietDaysSince(null, now)).toBeNull();
  });
});

describe("summaryByline", () => {
  const summary: TaskSummary = {
    standing: "The PR is up.",
    nextStep: "Review it.",
    at: new Date(2026, 11, 2, 13, 6).toISOString(),
    basedOnUpdateId: "u1",
    editedBy: null,
  };
  const updates = [
    { id: "u1", author: { email: "musab@fuse.io" }, replies: [] },
  ] as unknown as TaskUpdate[];

  it("says after whose update it was written", () => {
    expect(summaryByline(summary, updates, people, now)).toBe("Solid AI · after Musab Shakil's update · Today, 13:06");
  });

  it("shows who corrected it, and copes with an update that is gone", () => {
    expect(summaryByline({ ...summary, editedBy: "musab@fuse.io", basedOnUpdateId: "gone" }, updates, people, now)).toBe(
      "Solid AI · Today, 13:06 · edited by Musab Shakil",
    );
  });
});
