"use client";

import { useState } from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";

import ConfirmationModal from "@/components/ui/confirmation-modal";
import {
  useResetWirexQuestionnaireSubmission,
  useWirexQuestionnaireSubmissions,
  type WirexQuestionnaireSubmissionsQuery,
} from "@/hooks/use-wirex-questionnaire";
import { formatDateTime, formatNumber } from "@/lib/utils";
import {
  SUBMISSION_STATUS_LABEL,
  SUBMISSION_STATUS_TONE,
} from "@/lib/wirex-questionnaire";
import type {
  WirexQuestionnaireSubmission,
  WirexQuestionnaireSubmissionStatus,
} from "@/types";

const count = (value: number) => formatNumber(value, 0, 0);
const PAGE_SIZE = 25;

const FILTERS: Array<{
  value: WirexQuestionnaireSubmissionsQuery["status"];
  label: string;
}> = [
  { value: "all", label: "All" },
  ...(
    Object.keys(SUBMISSION_STATUS_LABEL) as WirexQuestionnaireSubmissionStatus[]
  ).map((status) => ({
    value: status,
    label: SUBMISSION_STATUS_LABEL[status],
  })),
];

/**
 * Every user the questionnaire has a record for: answered (and where the send
 * to Wirex stands), or reminded without answering yet. Answers held but not
 * accepted by Wirex can be reset so the app asks the user again.
 */
export function WirexQuestionnaireSubmissions() {
  const [status, setStatus] =
    useState<WirexQuestionnaireSubmissionsQuery["status"]>("all");
  const [page, setPage] = useState(1);
  const [resetting, setResetting] =
    useState<WirexQuestionnaireSubmission | null>(null);
  const reset = useResetWirexQuestionnaireSubmission();

  const { data, isFetching, isError, isPlaceholderData, refetch } =
    useWirexQuestionnaireSubmissions(
      { status, page, pageSize: PAGE_SIZE },
      true,
    );
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  // A completed response can leave the current page past the end (a retry
  // shrank the list): step back to the last page that exists.
  if (data && !isPlaceholderData && page > pages) setPage(pages);

  const confirmReset = () => {
    if (!resetting) return;
    reset.mutate(resetting.id, {
      onSuccess: () => {
        setResetting(null);
        toast.success("Answers reset. The app asks this user again.");
      },
      onError: () => setResetting(null),
    });
  };

  return (
    <div className="space-y-2">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">Users</h3>
        <p className="text-xs text-gray-500">
          Answers and reminders on record, newest first.
        </p>
      </div>

      <div className="flex flex-wrap gap-1">
        {FILTERS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => {
              setStatus(option.value);
              setPage(1);
            }}
            className={`cursor-pointer rounded-full px-2.5 py-1 text-xs transition-colors ${
              status === option.value
                ? "bg-indigo-600 text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>

      {isError && !data ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          Could not load the users.
          <button
            type="button"
            onClick={() => void refetch()}
            className="cursor-pointer rounded border border-red-300 bg-white px-2 py-0.5 text-xs font-medium text-red-800 hover:bg-red-100"
          >
            Retry
          </button>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-md border border-gray-200 bg-white">
          <table className="w-full text-xs">
            <thead className="bg-gray-50 text-left text-gray-500">
              <tr>
                <th className="px-3 py-2 font-medium">User</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Answered in</th>
                <th className="px-3 py-2 text-right font-medium">Attempts</th>
                <th className="px-3 py-2 font-medium">Last error</th>
                <th className="px-3 py-2 font-medium">Reminders</th>
                <th className="px-3 py-2 font-medium">Updated</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(data?.items ?? []).map((row) => (
                <SubmissionRow
                  key={row.id}
                  row={row}
                  disabled={reset.isPending}
                  onReset={() => setResetting(row)}
                />
              ))}
              {data && data.items.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-3 py-6 text-center text-gray-400"
                  >
                    No users match.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>
          {data ? `${count(total)} users` : "Users unavailable"}
          {isFetching ? " · updating…" : ""}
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

      <ConfirmationModal
        isOpen={!!resetting}
        title="Reset this user's answers?"
        isDestructive
        confirmText={reset.isPending ? "Resetting…" : "Reset answers"}
        confirmDisabled={reset.isPending}
        onCancel={() => setResetting(null)}
        onConfirm={confirmReset}
        message={
          <p className="text-sm">
            Their answers are deleted, nothing is sent to Wirex, and the app
            asks them to answer again. The reset is recorded under your name.
          </p>
        }
      />
    </div>
  );
}

function SubmissionRow({
  row,
  disabled,
  onReset,
}: {
  row: WirexQuestionnaireSubmission;
  disabled: boolean;
  onReset: () => void;
}) {
  const resettable = row.status === "pending" || row.status === "failed";
  const error = row.lastError
    ? [row.lastError.status, row.lastError.message ?? row.lastError.reason]
        .filter((part) => part !== undefined && part !== "")
        .join(" · ")
    : null;
  return (
    <tr className="align-top">
      <td className="px-3 py-2">
        <Link
          href={`/users/${row.userId}`}
          className="font-mono text-indigo-600 hover:underline"
        >
          {row.userId}
        </Link>
      </td>
      <td className="px-3 py-2">
        <span
          className={`rounded px-1.5 py-0.5 font-medium ${SUBMISSION_STATUS_TONE[row.status]}`}
        >
          {SUBMISSION_STATUS_LABEL[row.status]}
        </span>
        {row.submittedAt ? (
          <div className="mt-1 text-gray-400">
            {formatDateTime(row.submittedAt)}
          </div>
        ) : null}
      </td>
      <td className="px-3 py-2 text-gray-600">
        {row.source === "app"
          ? "App"
          : row.source === "sumsub"
            ? "Sumsub"
            : "—"}
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{row.attempts}</td>
      <td className="max-w-xs px-3 py-2 break-words text-gray-600">
        {error ?? "—"}
        {row.lastAttemptAt ? (
          <div className="text-gray-400">
            {formatDateTime(row.lastAttemptAt)}
          </div>
        ) : null}
      </td>
      <td className="px-3 py-2 text-gray-600">
        {row.remindersSent}
        {row.lastReminderAt ? (
          <div className="text-gray-400">
            last {formatDateTime(row.lastReminderAt)}
          </div>
        ) : null}
      </td>
      <td className="px-3 py-2 text-gray-500">
        {formatDateTime(row.updatedAt)}
        {row.lastAdminAction ? (
          <div className="text-gray-400">
            {row.lastAdminAction.action} by {row.lastAdminAction.by}
          </div>
        ) : null}
      </td>
      <td className="px-3 py-2 text-right">
        {resettable ? (
          <button
            type="button"
            title="Delete these answers so the app asks again"
            disabled={disabled}
            onClick={onReset}
            className="cursor-pointer rounded p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
          </button>
        ) : null}
      </td>
    </tr>
  );
}
