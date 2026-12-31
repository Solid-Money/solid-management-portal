"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { isAxiosError } from "axios";
import { AlertCircle, CheckCircle, EyeOff, Eye, RotateCcw } from "lucide-react";
import api from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { CHAIN_NAMES } from "@/types/deposit-fees";
import {
  isPoisonedActivityCleanupPreview,
  POISONED_REASON_LABELS,
  reasonSummary,
  shortAddress,
} from "@/lib/address-poisoning";
import type {
  PoisonedActivityCleanupMode,
  PoisonedActivityCleanupPreview,
  PoisonedActivityCleanupResult,
} from "@/types/address-poisoning";

const USER_ID = /^[a-f0-9]{24}$/i;

const MODE_COPY: Record<
  PoisonedActivityCleanupMode,
  { label: string; help: string; verb: string; done: string; none: string }
> = {
  hide: {
    label: "Hide poisoned rows",
    help: "Planted transfers the current rules flag: fake-token sends, zero-value transfers and lookalikes of a known recipient. Only rows the indexers wrote; sends made in the app are never touched.",
    verb: "Hide",
    done: "hidden",
    none: "No poisoned rows to hide",
  },
  restore: {
    label: "Restore rows the rules no longer flag",
    help: "Rows an address-poisoning rule hid that the current settings would keep — after a rule was switched off or its thresholds raised. Rows still flagged, or already shown by another row, stay hidden.",
    verb: "Restore",
    done: "restored",
    none: "Nothing to restore",
  },
};

function errorMessage(error: unknown) {
  if (isAxiosError<{ message?: string }>(error)) {
    if (error.response?.status === 404) {
      return "The cleanup is not available on the server yet. Deploy the backend update, then preview again.";
    }
    return (
      error.response?.data?.message ||
      "The request did not finish. Preview again to check the current state before retrying."
    );
  }
  return "The request did not finish. Preview again to check the current state before retrying.";
}

/**
 * Scripts → Poisoned activity: hide the planted transfers already in
 * customers' Activity, or put back rows the rules no longer flag. The backend
 * decides which rows qualify, on Config → Address poisoning; this previews
 * and confirms its batch.
 *
 * With `userId` it works on that one account (the user page); without, on
 * every account, with an optional account filter.
 */
export function PoisonedActivityCleanup({
  userId: fixedUserId,
  onApplySettled,
}: {
  userId?: string;
  /** Called after every apply attempt, whatever its outcome. */
  onApplySettled?: () => void;
}) {
  const [mode, setMode] = useState<PoisonedActivityCleanupMode>("hide");
  const [userFilter, setUserFilter] = useState("");
  const [preview, setPreview] = useState<PoisonedActivityCleanupPreview | null>(
    null,
  );
  const [result, setResult] = useState<PoisonedActivityCleanupResult | null>(
    null,
  );
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState<"preview" | "apply" | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The older-row cursor whose preview failed, to retry from it. */
  const [retryAfter, setRetryAfter] = useState<string | null>(null);
  const inFlight = useRef(false);

  const scope = fixedUserId ?? (userFilter.trim() || undefined);
  const filterInvalid = !fixedUserId && !!scope && !USER_ID.test(scope);
  const copy = MODE_COPY[mode];

  const reset = () => {
    setPreview(null);
    setResult(null);
    setConfirmed(false);
    setRetryAfter(null);
  };

  /** `after`: a previous preview's `nextCursor`, to check the older rows past those it read. */
  async function loadPreview(after?: string) {
    if (inFlight.current || filterInvalid) return;
    inFlight.current = true;
    setPending("preview");
    reset();
    setError(null);
    try {
      const response = await api.get<PoisonedActivityCleanupPreview>(
        "/admin/v1/activities/poisoning-cleanup/preview",
        {
          params: {
            mode,
            ...(scope ? { userId: scope } : {}),
            ...(after ? { after } : {}),
          },
          quietErrors: true,
        },
      );
      if (!isPoisonedActivityCleanupPreview(response.data)) {
        throw new Error("Invalid preview response");
      }
      setPreview(response.data);
    } catch (error: unknown) {
      setError(errorMessage(error));
      // The failed request took the earlier preview and its cursor with it:
      // keep the cursor, so a retry carries on from the older rows instead of
      // starting over at the newest. Apply stays unavailable until a preview
      // succeeds; Preview still starts over on purpose.
      if (after) setRetryAfter(after);
    } finally {
      inFlight.current = false;
      setPending(null);
    }
  }

  async function apply() {
    if (inFlight.current || !preview?.canApply || !confirmed) return;
    inFlight.current = true;
    setPending("apply");
    setConfirmed(false);
    setResult(null);
    setError(null);
    try {
      const response = await api.post<PoisonedActivityCleanupResult>(
        "/admin/v1/activities/poisoning-cleanup/apply",
        {
          // The mode, scope and cursor the preview was read with: the server
          // refuses a token previewed for anything else.
          mode: preview.mode,
          ...(preview.userId ? { userId: preview.userId } : {}),
          ...(preview.after ? { after: preview.after } : {}),
          previewToken: preview.previewToken,
          confirm: true,
        },
        { quietErrors: true },
      );
      const data = response.data;
      if (
        typeof data?.changed !== "number" ||
        (data.mode !== "hide" && data.mode !== "restore")
      ) {
        setPreview(null);
        setError(
          "The server did not return the cleanup state. Preview again to check whether the rows changed.",
        );
        return;
      }
      const after = isPoisonedActivityCleanupPreview(data.preview)
        ? data.preview
        : null;
      setResult({ ...data, preview: after });
      setPreview(after);
    } catch (error: unknown) {
      // An interrupted response can follow a successful commit: force a new
      // read so the operator sees the actual state before any retry.
      setPreview(null);
      setError(errorMessage(error));
    } finally {
      inFlight.current = false;
      setPending(null);
      onApplySettled?.();
    }
  }

  const reasons = preview ? reasonSummary(preview.byReason) : [];
  const rulesOff = preview
    ? Object.entries(preview.rules)
        .filter(([, on]) => !on)
        .map(
          ([reason]) =>
            POISONED_REASON_LABELS[
              reason as keyof typeof POISONED_REASON_LABELS
            ] ?? reason,
        )
    : [];

  return (
    <div className="space-y-5">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-gray-800">Action</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(MODE_COPY) as PoisonedActivityCleanupMode[]).map(
            (option) => (
              <label
                key={option}
                className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${
                  mode === option
                    ? "border-indigo-500 bg-indigo-50 text-indigo-900"
                    : "border-gray-300 text-gray-700"
                }`}
              >
                <input
                  type="radio"
                  name={`poisoning-mode-${fixedUserId ?? "all"}`}
                  value={option}
                  checked={mode === option}
                  disabled={pending !== null}
                  onChange={() => {
                    setMode(option);
                    reset();
                  }}
                />
                {MODE_COPY[option].label}
              </label>
            ),
          )}
        </div>
        <p className="max-w-3xl text-xs text-gray-600">{copy.help}</p>
      </fieldset>

      {!fixedUserId && (
        <div className="max-w-md space-y-1">
          <label
            htmlFor="poisoning-cleanup-user"
            className="text-sm font-medium text-gray-800"
          >
            Limit to one account (optional)
          </label>
          <input
            id="poisoning-cleanup-user"
            value={userFilter}
            onChange={(event) => {
              setUserFilter(event.target.value);
              reset();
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
      )}

      <button
        type="button"
        onClick={() => loadPreview()}
        disabled={pending !== null || filterInvalid}
        className="inline-flex items-center gap-2 rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50"
      >
        <Eye className="h-4 w-4" aria-hidden="true" />
        {pending === "preview" ? "Checking activity…" : "Preview"}
      </button>

      {error && (
        <div
          role="alert"
          className="space-y-3 rounded-md bg-red-50 p-4 text-sm text-red-800"
        >
          <p className="flex items-start gap-2">
            <AlertCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
            {error}
          </p>
          {retryAfter && (
            <button
              type="button"
              onClick={() => loadPreview(retryAfter)}
              disabled={pending !== null}
              className="inline-flex items-center gap-2 rounded-md border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-900 hover:bg-red-100 disabled:opacity-50"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              Retry the older rows
            </button>
          )}
        </div>
      )}

      {result && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-md bg-green-50 p-4 text-sm text-green-800"
        >
          <CheckCircle className="h-5 w-5" aria-hidden="true" />
          {result.changed} row{result.changed === 1 ? "" : "s"}{" "}
          {MODE_COPY[result.mode].done} for {result.accounts} account
          {result.accounts === 1 ? "" : "s"}.
          {!result.preview
            ? " Preview again to see what is left."
            : result.preview.hasMore
              ? " More remain — the next batch is previewed below."
              : ""}
        </p>
      )}

      {preview && (
        <div className="space-y-4" aria-live="polite">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              [`Ready to ${copy.verb.toLowerCase()}`, preview.eligible],
              ["Accounts", preview.accounts],
              ...(preview.mode === "restore"
                ? [
                    ["Still flagged", preview.stillFlagged],
                    ["Already shown", preview.duplicates],
                  ]
                : [["Rows checked", preview.scanned]]),
            ].map(([label, count]) => (
              <div key={String(label)} className="rounded-md bg-gray-50 p-4">
                <dt className="text-sm text-gray-600">{label}</dt>
                <dd className="mt-1 text-2xl font-semibold text-gray-900">
                  {count}
                </dd>
              </div>
            ))}
          </dl>

          {reasons.length > 0 && (
            <div className="rounded-md border border-gray-200 p-4 text-sm">
              <p className="font-medium text-gray-900">
                {preview.mode === "hide"
                  ? "Why they would be hidden"
                  : "Why they were hidden"}
              </p>
              <ul className="mt-2 grid gap-1 text-gray-700 sm:grid-cols-3">
                {reasons.map(({ reason, label, count }) => (
                  <li key={reason}>
                    {label}: <span className="font-semibold">{count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {rulesOff.length > 0 && (
            <p className="rounded-md bg-gray-50 p-3 text-xs text-gray-600">
              Switched off in{" "}
              <Link
                href="/address-poisoning"
                className="text-indigo-700 underline"
              >
                Config → Address poisoning
              </Link>
              : {rulesOff.join(", ")}.
            </p>
          )}

          {preview.scanTruncated ? (
            <div className="space-y-3 rounded-md bg-blue-50 p-4 text-sm text-blue-900">
              <p>
                The preview stopped at the most rows it reads at once, so older
                rows were not checked yet.
                {preview.canApply
                  ? ` ${copy.verb} this batch, or check the older rows first.`
                  : " Check the older rows."}
              </p>
              {preview.nextCursor && (
                <button
                  type="button"
                  onClick={() => loadPreview(preview.nextCursor ?? undefined)}
                  disabled={pending !== null}
                  className="inline-flex items-center gap-2 rounded-md border border-blue-300 bg-white px-3 py-1.5 text-sm font-medium text-blue-900 hover:bg-blue-100 disabled:opacity-50"
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  Check the older rows
                </button>
              )}
            </div>
          ) : (
            preview.hasMore && (
              <p className="rounded-md bg-blue-50 p-4 text-sm text-blue-900">
                More rows qualify than one batch changes ({preview.batchLimit}).
                Apply this batch, then the next one is previewed for you.
              </p>
            )
          )}

          {!preview.canApply ? (
            <p
              role="status"
              className="flex items-center gap-2 rounded-md bg-green-50 p-4 text-sm text-green-800"
            >
              <CheckCircle className="h-5 w-5" aria-hidden="true" />
              {copy.none}
              {preview.userId ? " for this account" : ""}
              {preview.scanTruncated ? " in the rows read" : ""}.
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
                  I reviewed the preview and want to{" "}
                  {preview.mode === "hide" ? "hide these" : "put these"}{" "}
                  {preview.eligible} row{preview.eligible === 1 ? "" : "s"}{" "}
                  {preview.mode === "hide" ? "from" : "back in"}{" "}
                  {preview.accounts === 1 ? "the customer’s" : "customers’"}{" "}
                  Activity.
                </span>
              </label>
              <button
                type="button"
                onClick={apply}
                disabled={!confirmed || pending !== null}
                className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {preview.mode === "hide" ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                )}
                {pending === "apply"
                  ? "Applying…"
                  : `${copy.verb} ${preview.eligible} row${preview.eligible === 1 ? "" : "s"}`}
              </button>
              <p className="text-xs text-gray-600">
                Balances are not touched. Rows are hidden, not deleted: the
                server checks the preview again (settings included) before
                applying, saves each row as it was on the account’s audit trail,
                and open apps drop or show them right away.
              </p>
            </div>
          )}

          {preview.entries.length > 0 && (
            <details className="rounded-md border border-gray-200">
              <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-gray-900">
                Review rows ({preview.entries.length})
              </summary>
              <div className="max-h-96 overflow-auto border-t border-gray-200">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-gray-50 text-gray-700">
                    <tr>
                      {[
                        ...(fixedUserId ? [] : ["Account"]),
                        "Created",
                        "Type",
                        "Amount",
                        "Other side",
                        "Imitates",
                        "Chain",
                        "Rule",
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
                        {!fixedUserId && (
                          <td className="px-4 py-3">
                            {entry.userId ? (
                              <Link
                                href={`/users/${entry.userId}`}
                                className="font-mono text-indigo-700 underline"
                              >
                                {entry.userId}
                              </Link>
                            ) : (
                              "Missing account"
                            )}
                          </td>
                        )}
                        <td className="px-4 py-3 whitespace-nowrap">
                          {entry.createdAt
                            ? formatDateTime(entry.createdAt)
                            : "—"}
                        </td>
                        <td className="px-4 py-3">{entry.type}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {entry.amount} {entry.symbol}
                        </td>
                        <td
                          className="px-4 py-3 font-mono"
                          title={entry.counterparty ?? ""}
                        >
                          {shortAddress(entry.counterparty)}
                        </td>
                        <td
                          className="px-4 py-3 font-mono"
                          title={entry.imitates ?? ""}
                        >
                          {entry.imitates ? shortAddress(entry.imitates) : "—"}
                        </td>
                        <td className="px-4 py-3">
                          {entry.chainId === null
                            ? "—"
                            : (CHAIN_NAMES[entry.chainId] ??
                              `Chain ${entry.chainId}`)}
                        </td>
                        <td className="px-4 py-3">
                          {POISONED_REASON_LABELS[entry.reason] ?? entry.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
