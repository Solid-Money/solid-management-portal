"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { isAxiosError } from "axios";
import { AlertCircle, CheckCircle, Eye, Wrench } from "lucide-react";
import api from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import {
  DEPOSIT_REPAIR_KIND_LABELS,
  isDepositActivityRepairPreview,
  parseDepositActivityRepairResult,
  repairTotal,
} from "@/lib/deposit-activity-repair";
import type {
  DepositActivityRepairKind,
  DepositActivityRepairPreview,
  DepositActivityRepairResult,
} from "@/types/deposit-activity-repair";

const USER_ID = /^[a-f0-9]{24}$/i;

function errorMessage(error: unknown) {
  if (isAxiosError<{ message?: string }>(error)) {
    if (error.response?.status === 404) {
      return "The repair is not available on the server yet. Deploy the backend update, then preview again.";
    }
    return (
      error.response?.data?.message ||
      "The request did not finish. Preview again to check the current state before retrying."
    );
  }
  return "The request did not finish. Preview again to check the current state before retrying.";
}

/**
 * "Repair deposit activity": puts right the deposit rows written before the fixes that stop new
 * ones, so a deposit shows once and with its amount.
 *
 * - Savings deposits stuck on "Confirming amount..." get their vault transaction and the shares
 *   that reached the Safe.
 * - USDC.e minted on Fuse for a swap, written as "Deposit soUSD to Savings", becomes the receive it
 *   was (the app shows it under its swap).
 * - Share mints written as a second deposit beside a direct deposit are named as its delivery,
 *   which the app leaves out.
 *
 * The backend decides which rows qualify; this previews and confirms its batch.
 */
export function DepositActivityRepair() {
  const [userFilter, setUserFilter] = useState("");
  const [preview, setPreview] = useState<DepositActivityRepairPreview | null>(
    null,
  );
  const [result, setResult] = useState<DepositActivityRepairResult | null>(
    null,
  );
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState<"preview" | "apply" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const scope = userFilter.trim() || undefined;
  const filterInvalid = !!scope && !USER_ID.test(scope);

  /** `after`: a previous preview's `nextCursor`, to check the rows past those it read. */
  async function loadPreview(after?: string) {
    if (inFlight.current || filterInvalid) return;
    inFlight.current = true;
    setPending("preview");
    setPreview(null);
    setResult(null);
    setConfirmed(false);
    setError(null);
    try {
      const response = await api.get<DepositActivityRepairPreview>(
        "/admin/v1/activities/deposit-repair/preview",
        {
          params: {
            ...(scope ? { userId: scope } : {}),
            ...(after ? { after } : {}),
          },
          quietErrors: true,
        },
      );
      if (!isDepositActivityRepairPreview(response.data)) {
        throw new Error("Invalid preview response");
      }
      setPreview(response.data);
    } catch (error: unknown) {
      setError(errorMessage(error));
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  async function repair() {
    if (inFlight.current || !preview?.canApply || !confirmed) return;
    inFlight.current = true;
    setPending("apply");
    setConfirmed(false);
    setResult(null);
    setError(null);
    try {
      const response = await api.post<unknown>(
        "/admin/v1/activities/deposit-repair/apply",
        {
          // The scope and window the preview was read with: the server
          // refuses a token previewed for another one.
          ...(preview.userId ? { userId: preview.userId } : {}),
          ...(preview.after ? { after: preview.after } : {}),
          previewToken: preview.previewToken,
          confirm: true,
        },
        { quietErrors: true },
      );
      const data = parseDepositActivityRepairResult(response.data);
      if (!data) {
        // The repair may have been written: only a new preview tells.
        setPreview(null);
        setError(
          "The server did not return the repair state. Preview again to check whether the rows were repaired.",
        );
        return;
      }
      setResult(data);
      setPreview(data.preview);
    } catch (error: unknown) {
      // An interrupted response can follow a repair that was written. Force a
      // new read so the operator sees the actual state before any retry.
      setPreview(null);
      setError(errorMessage(error));
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  const total = preview ? repairTotal(preview.counts) : 0;

  return (
    <div className="space-y-5">
      <div className="max-w-md space-y-1">
        <label
          htmlFor="deposit-repair-user"
          className="text-sm font-medium text-gray-800"
        >
          Limit to one account (optional)
        </label>
        <input
          id="deposit-repair-user"
          value={userFilter}
          onChange={(event) => {
            setUserFilter(event.target.value);
            setPreview(null);
            setResult(null);
            setConfirmed(false);
          }}
          placeholder="User id, e.g. 687e21b78b578d8b299c5485"
          disabled={pending !== null}
          className="w-full rounded-md border border-gray-300 px-3 py-2 font-mono text-sm"
        />
        {filterInvalid && (
          <p className="text-xs text-red-700">
            Enter a 24-character user id, or leave it empty for every account.
          </p>
        )}
      </div>

      <button
        type="button"
        onClick={() => loadPreview()}
        disabled={pending !== null || filterInvalid}
        className="inline-flex items-center gap-2 rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50"
      >
        <Eye className="h-4 w-4" aria-hidden="true" />
        {pending === "preview"
          ? "Checking deposit rows… (reads each savings transaction on chain)"
          : "Preview deposit rows"}
      </button>

      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-md bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      {result && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-md bg-green-50 p-4 text-sm text-green-800"
        >
          <CheckCircle className="h-5 w-5" aria-hidden="true" />
          {result.repaired} row{result.repaired === 1 ? "" : "s"} repaired for{" "}
          {result.accounts} account{result.accounts === 1 ? "" : "s"}.
          {!result.preview
            ? " Preview again to see what is left."
            : result.preview.hasMore
              ? " More remain — the next batch is previewed below."
              : ""}
        </p>
      )}

      {result && result.failed.length > 0 && (
        <div
          role="alert"
          className="space-y-2 rounded-md bg-red-50 p-4 text-sm text-red-800"
        >
          <p className="flex items-start gap-2">
            <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            {result.failed.length} row{result.failed.length === 1 ? "" : "s"}{" "}
            could not be written (the database did not take the change). They
            are as they were; preview again to retry them.
          </p>
          <ul className="max-h-40 overflow-auto pl-7 text-xs">
            {result.failed.map((failure) => (
              <li key={failure.clientTxId}>
                <span className="font-mono">{failure.clientTxId}</span> ·{" "}
                <Link href={`/users/${failure.userId}`} className="underline">
                  {failure.userId}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result && result.auditFailedUserIds.length > 0 && (
        <div
          role="alert"
          className="space-y-2 rounded-md bg-amber-50 p-4 text-sm text-amber-900"
        >
          <p className="flex items-start gap-2">
            <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            Repaired, but the audit entry was not saved for{" "}
            {result.auditFailedUserIds.length} account
            {result.auditFailedUserIds.length === 1 ? "" : "s"}. What those rows
            were before is in the accounts service log.
          </p>
          <ul className="max-h-40 overflow-auto pl-7 text-xs">
            {result.auditFailedUserIds.map((userId) => (
              <li key={userId}>
                <Link href={`/users/${userId}`} className="underline">
                  {userId}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {preview && (
        <div className="space-y-4" aria-live="polite">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              ...(
                Object.keys(
                  DEPOSIT_REPAIR_KIND_LABELS,
                ) as DepositActivityRepairKind[]
              ).map(
                (kind) =>
                  [
                    DEPOSIT_REPAIR_KIND_LABELS[kind],
                    preview.counts[kind],
                  ] as const,
              ),
              ["Accounts", preview.accounts] as const,
            ].map(([label, count]) => (
              <div key={label} className="rounded-md bg-gray-50 p-4">
                <dt className="text-sm text-gray-600">{label}</dt>
                <dd className="mt-1 text-2xl font-semibold text-gray-900">
                  {count}
                </dd>
              </div>
            ))}
          </dl>

          {preview.scanTruncated ? (
            <div className="space-y-3 rounded-md bg-blue-50 p-4 text-sm text-blue-900">
              <p>
                The preview stopped at the most rows it checks at once, so rows
                after those were not checked yet.
                {preview.canApply
                  ? " Repair this batch, or check the rows after these first."
                  : " None of these can be repaired: check the rows after them."}
              </p>
              {preview.nextCursor && (
                <button
                  type="button"
                  onClick={() => loadPreview(preview.nextCursor ?? undefined)}
                  disabled={pending !== null}
                  className="inline-flex items-center gap-2 rounded-md border border-blue-300 bg-white px-3 py-1.5 text-sm font-medium text-blue-900 hover:bg-blue-100 disabled:opacity-50"
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  Check the next rows
                </button>
              )}
            </div>
          ) : (
            preview.hasMore && (
              <p className="rounded-md bg-blue-50 p-4 text-sm text-blue-900">
                More rows qualify than one batch repairs ({preview.batchLimit}).
                Repair this batch, then the next one is previewed for you.
              </p>
            )
          )}

          {!preview.canApply ? (
            <p
              role="status"
              className="flex items-center gap-2 rounded-md bg-green-50 p-4 text-sm text-green-800"
            >
              <CheckCircle className="h-5 w-5" aria-hidden="true" />
              Nothing to repair{preview.userId ? " for this account" : ""}.
            </p>
          ) : (
            <div className="space-y-3 rounded-md border border-amber-200 bg-amber-50 p-4">
              <label className="flex items-start gap-3 text-sm text-gray-800">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={pending !== null}
                  onChange={(event) => setConfirmed(event.target.checked)}
                  className="mt-0.5 h-4 w-4"
                />
                <span>
                  I reviewed the preview and want to repair these {total} row
                  {total === 1 ? "" : "s"} in{" "}
                  {preview.accounts === 1 ? "the customer’s" : "customers’"}{" "}
                  Activity.
                </span>
              </label>
              <button
                type="button"
                onClick={repair}
                disabled={!confirmed || pending !== null}
                className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <Wrench className="h-4 w-4" aria-hidden="true" />
                {pending === "apply"
                  ? "Repairing…"
                  : `Repair ${total} row${total === 1 ? "" : "s"}`}
              </button>
              <p className="text-xs text-gray-600">
                No money moves: only how these rows read. The server checks the
                preview again before writing, writes each row only if it is
                unchanged, and saves the rows as they were on each account’s
                audit trail.
              </p>
            </div>
          )}

          {preview.entries.length > 0 && (
            <details className="rounded-md border border-gray-200">
              <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-gray-900">
                Review rows ({total})
              </summary>
              <div className="max-h-96 overflow-auto border-t border-gray-200">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-gray-50 text-gray-700">
                    <tr>
                      {[
                        "Activity",
                        "Account",
                        "Created",
                        "Repair",
                        "Now",
                        "After",
                      ].map((label) => (
                        <th
                          key={label}
                          scope="col"
                          className="px-4 py-3 font-medium"
                        >
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {preview.entries.map((entry) => (
                      <tr key={entry.id}>
                        <td className="px-4 py-3 font-mono">
                          {entry.clientTxId}
                        </td>
                        <td className="px-4 py-3">
                          <Link
                            href={`/users/${entry.userId}`}
                            className="text-indigo-700 underline"
                          >
                            {entry.userId}
                          </Link>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {entry.createdAt
                            ? formatDateTime(entry.createdAt)
                            : "—"}
                        </td>
                        <td className="px-4 py-3">
                          {DEPOSIT_REPAIR_KIND_LABELS[entry.kind]}
                          {entry.linkedClientTxId && (
                            <span className="block font-mono text-gray-500">
                              of {entry.linkedClientTxId}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {entry.titleBefore}
                          <span className="block text-gray-500">
                            {entry.amountBefore} {entry.symbol}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {entry.titleAfter}
                          <span className="block text-gray-500">
                            {entry.amountAfter} {entry.symbol}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}

          {preview.skipped.length > 0 && (
            <details className="rounded-md border border-gray-200">
              <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-gray-900">
                Left as they are (sample of {preview.skipped.length})
              </summary>
              <ul className="max-h-64 overflow-auto border-t border-gray-200 px-4 py-3 text-xs text-gray-700">
                {preview.skipped.map((skipped) => (
                  <li key={`${skipped.kind}:${skipped.clientTxId}`}>
                    <span className="font-mono">{skipped.clientTxId}</span>:{" "}
                    {skipped.reason}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
