"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, ScanSearch, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

import ConfirmationModal from "@/components/ui/confirmation-modal";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Stat } from "@/components/config/rain-sunset-bulk-cancel";
import {
  useConfirmHoldingCorrection,
  useHoldingCorrectionItems,
  useHoldingCorrections,
  useStartHoldingCorrection,
} from "@/hooks/use-holding-corrections";
import {
  CORRECTION_REASON_LABEL,
  CORRECTION_STATUS_LABEL,
  correctionConfirmPhrase,
  correctionPhraseMatches,
  correctionProgress,
  correctionWindow,
  isCorrectionResuming,
  isCorrectionWorking,
  parseUserIds,
  skipLabel,
} from "@/lib/holding-points";
import { formatDateTime, formatNumber, formatUsd } from "@/lib/utils";
import type { HoldingCorrectionItem, HoldingCorrectionRun } from "@/types";

const count = (value: number) => formatNumber(value, 0, 0);
const PAGE_SIZE = 50;

/**
 * Config → Rewards → "Correct past holding points".
 *
 * Until the savings snapshot valued every vault at its Accountant rate, soFUSE
 * and soETH counted at one FUSE and one ETH per share, and a failed vault read
 * counted as nothing. This makes up what holding awards paid short, in two
 * steps:
 *
 * 1. **Preview** reads each holder's on-chain share history around every
 *    holding award in the window and works out what it should have paid.
 *    Nothing is credited; the list shows each award, why it was short and the
 *    points owed.
 * 2. **Confirm** credits those points as "holding savings correction"
 *    rewards, each award at most once, however many runs look at it.
 */
export function HoldingPointsCorrectionSection() {
  const { data: runs, isLoading, error } = useHoldingCorrections();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const latest = runs?.[0] ?? null;
  const run = runs?.find((r) => r.id === selectedId) ?? latest;
  const working = latest ? isCorrectionWorking(latest.status) : false;

  return (
    <div className="rounded-lg border border-gray-200 bg-white">
      <div className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-gray-900">
            Correct past holding points
          </span>
          {run ? <RunStatusBadge run={run} /> : null}
        </div>
        <p className="mt-1 max-w-3xl text-xs leading-relaxed text-gray-500">
          Holding points paid before the savings snapshot used each vault&apos;s
          rate valued soFUSE and soETH at one FUSE or ETH per share, and a
          failed vault read counted as nothing. Preview first: it rebuilds each
          holder&apos;s balance from on-chain share history on Ethereum, Fuse
          and Base and lists every award that paid short, changing nothing.
          Then confirm to credit the difference. Each award is corrected at
          most once.
        </p>
      </div>

      {!working ? <PreviewForm onStarted={setSelectedId} /> : null}

      {error ? (
        <div className="border-t border-gray-100 p-4 text-xs text-red-700">
          {describeError(error, "Could not load the corrections.")}
        </div>
      ) : null}

      {isLoading ? (
        <div className="flex h-24 items-center justify-center border-t border-gray-100">
          <Loader2 className="h-4 w-4 animate-spin text-gray-400" aria-hidden />
        </div>
      ) : null}

      {run ? (
        <div className="space-y-4 border-t border-gray-100 p-4">
          <RunSummary run={run} />
          {run.confirmable ? <ConfirmPanel key={run.id} run={run} /> : null}
          {run.status !== "failed" ? (
            <OwedAwards key={run.id} run={run} />
          ) : null}
        </div>
      ) : null}

      {runs && runs.length > 1 ? (
        <RecentRuns
          runs={runs}
          selectedId={run?.id ?? null}
          onSelect={setSelectedId}
        />
      ) : null}
    </div>
  );
}

function PreviewForm({
  onStarted,
}: {
  /** Called with the new run's id, so the section shows it. */
  onStarted: (runId: string) => void;
}) {
  const start = useStartHoldingCorrection();
  const [reason, setReason] = useState("");
  const [fromDay, setFromDay] = useState("");
  const [toDay, setToDay] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [users, setUsers] = useState("");

  const range = correctionWindow(fromDay, toDay);
  const { ids, invalid } = parseUserIds(users);
  const problem = !reason.trim()
    ? "Say why this correction is run; it is kept with the run."
    : !range
      ? "Pick a from day before the to day."
      : invalid.length
        ? `Not user ids: ${invalid.slice(0, 3).join(", ")}${invalid.length > 3 ? "…" : ""}`
        : null;

  const submit = () => {
    if (problem || !range) return;
    start.mutate(
      {
        reason: reason.trim(),
        from: range.from,
        to: range.to,
        ...(ids.length ? { userIds: ids } : {}),
      },
      {
        onSuccess: (started) => {
          onStarted(started.id);
          toast.success("Preview started. Reading share history…");
        },
        onError: (err) =>
          toast.error(describeError(err, "Could not start the preview.")),
      },
    );
  };

  return (
    <div className="space-y-3 border-t border-gray-100 p-4">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="holding-correction-from" className="text-xs">
            Awards paid from (UTC)
          </Label>
          <Input
            id="holding-correction-from"
            type="date"
            value={fromDay}
            max={toDay || undefined}
            onChange={(event) => setFromDay(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="holding-correction-to" className="text-xs">
            Awards paid to (UTC)
          </Label>
          <Input
            id="holding-correction-to"
            type="date"
            value={toDay}
            min={fromDay || undefined}
            onChange={(event) => setToDay(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="holding-correction-users" className="text-xs">
            Only these user ids (optional)
          </Label>
          <Textarea
            id="holding-correction-users"
            value={users}
            rows={1}
            placeholder="Everyone with a holding award in the window"
            onChange={(event) => setUsers(event.target.value)}
          />
        </div>
      </div>
      <div className="space-y-1">
        <Label htmlFor="holding-correction-reason" className="text-xs">
          Reason
        </Label>
        <Textarea
          id="holding-correction-reason"
          value={reason}
          maxLength={500}
          placeholder="e.g. soFUSE valued at the FUSE price instead of the vault rate"
          onChange={(event) => setReason(event.target.value)}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-gray-500">
          {problem ??
            (ids.length
              ? `Previews ${count(ids.length)} named users. Credits nothing.`
              : "Previews every holder with an award in the window. Credits nothing.")}
        </p>
        <button
          type="button"
          disabled={!!problem || start.isPending}
          onClick={submit}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {start.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          ) : (
            <ScanSearch className="h-3.5 w-3.5" aria-hidden />
          )}
          Preview
        </button>
      </div>
    </div>
  );
}

function RunStatusBadge({ run }: { run: HoldingCorrectionRun }) {
  const tone =
    run.status === "failed"
      ? "bg-red-50 text-red-700"
      : run.status === "confirmed"
        ? "bg-emerald-50 text-emerald-700"
        : "bg-indigo-50 text-indigo-700";
  return (
    <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${tone}`}>
      {CORRECTION_STATUS_LABEL[run.status]}
      {isCorrectionWorking(run.status) ? ` · ${correctionProgress(run)}%` : ""}
    </span>
  );
}

function RunSummary({ run }: { run: HoldingCorrectionRun }) {
  const skips = Object.entries(run.skips).filter(([, n]) => n > 0);
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500">
        Previewed by <strong>{run.startedBy}</strong>{" "}
        {formatDateTime(run.startedAt)} · awards from{" "}
        {formatDateTime(run.from)} to {formatDateTime(run.to)}
        {run.userIds ? ` · ${count(run.userIds.length)} named users` : ""}
        {run.confirmedBy ? (
          <>
            {" "}
            · confirmed by <strong>{run.confirmedBy}</strong>{" "}
            {run.confirmedAt
              ? formatDateTime(run.confirmedAt)
              : run.confirmStartedAt
                ? formatDateTime(run.confirmStartedAt)
                : ""}
          </>
        ) : null}
      </p>
      <p className="text-xs text-gray-500">
        Reason: <span className="text-gray-700">{run.reason}</span>
      </p>

      {isCorrectionWorking(run.status) ? <ProgressBar run={run} /> : null}

      {run.error ? (
        <p className="text-xs text-red-700">{run.error}</p>
      ) : null}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Stat
          label="Users looked at"
          value={count(run.usersProcessed)}
          hint={`of ${count(run.usersTotal)}`}
        />
        <Stat label="Awards looked at" value={count(run.rowsScanned)} />
        <Stat
          label="Awards paid short"
          value={count(run.itemsOwed)}
          hint={`${count(run.usersOwed)} users`}
        />
        <Stat label="Points owed" value={count(run.pointsOwed)} />
        <Stat
          label="Points credited"
          value={count(run.pointsCredited)}
          hint={
            run.itemsAlreadyCorrected > 0
              ? `${count(run.itemsAlreadyCorrected)} awards already corrected`
              : `${count(run.itemsCredited)} awards`
          }
        />
      </div>

      {skips.length ? (
        <p className="text-xs text-gray-500">
          Left alone:{" "}
          {skips
            .map(([reason, n]) => `${skipLabel(reason)} ${count(n)}`)
            .join(" · ")}
        </p>
      ) : null}

      {run.unreadable.length ? (
        <details className="text-xs text-amber-700">
          <summary className="cursor-pointer">
            {count(run.unreadable.length)} users&apos; history could not be read;
            their awards are left alone. Preview them again later.
          </summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-gray-600">
            {run.unreadable.map((user) => (
              <li key={user.userId}>
                <Link
                  href={`/users/${user.userId}`}
                  className="text-indigo-600 hover:underline"
                >
                  {user.username || user.userId}
                </Link>{" "}
                — {user.error}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <p className="text-xs text-gray-400">
        Failed-read tolerance {run.settings.failedReadTolerancePercent}% ·
        multiplier for awards too small to read it from{" "}
        {run.settings.configMultiplier}x
        {run.expiresAt && run.status === "ready"
          ? ` · can be confirmed until ${formatDateTime(run.expiresAt)}`
          : ""}
      </p>
    </div>
  );
}

function ProgressBar({ run }: { run: HoldingCorrectionRun }) {
  const percent = correctionProgress(run);
  const label =
    run.status === "running"
      ? `Reading share history: ${count(run.usersProcessed)} of ${count(run.usersTotal)} users`
      : `Crediting: ${count(run.itemsCredited + run.itemsAlreadyCorrected)} of ${count(run.itemsOwed)} awards`;
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-gray-500">
        <span>{label}</span>
        <span>{percent}%</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-gray-100">
        <div
          className="h-full bg-indigo-500 transition-all"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

function ConfirmPanel({ run }: { run: HoldingCorrectionRun }) {
  const confirm = useConfirmHoldingCorrection();
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const resuming = isCorrectionResuming(run);

  if (run.itemsOwed === 0) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-gray-500">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
        Nothing owed in this window.
      </p>
    );
  }

  const submit = () =>
    confirm.mutate(run.id, {
      onSuccess: () => {
        setConfirming(false);
        setTyped("");
        toast.success("Crediting the correction…");
      },
      onError: (err) =>
        toast.error(describeError(err, "Could not confirm the correction.")),
    });

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-gray-200 p-3">
      <p className="text-xs text-gray-500">
        {resuming
          ? "An earlier confirm credited part of this correction. Confirm again to credit the rest; awards it already credited are skipped."
          : `Credits ${count(run.pointsOwed)} points over ${count(run.itemsOwed)} awards to ${count(run.usersOwed)} users.`}
      </p>
      <button
        type="button"
        disabled={confirm.isPending}
        onClick={() => setConfirming(true)}
        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {confirm.isPending ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
        ) : (
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
        )}
        {resuming ? "Finish crediting" : "Confirm and credit"}
      </button>

      <ConfirmationModal
        isOpen={confirming}
        title="Credit this holding points correction?"
        confirmText="Credit points"
        confirmDisabled={
          confirm.isPending || !correctionPhraseMatches(typed, run.itemsOwed)
        }
        onCancel={() => {
          setConfirming(false);
          setTyped("");
        }}
        onConfirm={submit}
        message={
          <div className="space-y-3 text-sm">
            <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
              <ShieldAlert
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                aria-hidden
              />
              <p>
                Points are credited to users&apos; totals, the leaderboard and
                their tier progress, and cannot be taken back from here.
              </p>
            </div>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                {resuming ? "What is left of " : null}
                {count(run.pointsOwed)} points over {count(run.itemsOwed)}{" "}
                awards, to {count(run.usersOwed)} users
              </li>
              <li>
                {resuming
                  ? "Awards this run or another already credited are skipped"
                  : "Awards another run already corrected are skipped"}
              </li>
              <li>
                Whether these points count toward referral rewards follows the
                Points Earning setting
              </li>
            </ul>
            <label className="block">
              <span className="text-xs text-gray-600">
                Type{" "}
                <code className="font-semibold">
                  {correctionConfirmPhrase(run.itemsOwed)}
                </code>{" "}
                to confirm
              </span>
              <Input
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                className="mt-1"
                autoComplete="off"
              />
            </label>
          </div>
        }
      />
    </div>
  );
}

function OwedAwards({ run }: { run: HoldingCorrectionRun }) {
  const [page, setPage] = useState(1);
  const { data, error, isFetching } = useHoldingCorrectionItems(
    run.id,
    run.status,
    page,
    PAGE_SIZE,
  );
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-2">
      {error ? (
        <p className="text-xs text-red-700">
          {describeError(error, "Could not load the awards.")}
        </p>
      ) : null}

      <div className="overflow-x-auto rounded-md border border-gray-200">
        <table className="w-full text-xs">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr>
              <th className="px-3 py-2 font-medium">User</th>
              <th className="px-3 py-2 font-medium">Award period</th>
              <th className="px-3 py-2 text-right font-medium">Paid on</th>
              <th className="px-3 py-2 text-right font-medium">Should be</th>
              <th className="px-3 py-2 text-right font-medium">Missing</th>
              <th className="px-3 py-2 font-medium">Why</th>
              <th className="px-3 py-2 text-right font-medium">Points</th>
              <th className="px-3 py-2 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {(data?.items ?? []).map((item) => (
              <ItemRow key={item.id} item={item} />
            ))}
            {data && data.items.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-3 py-6 text-center text-gray-400">
                  {run.status === "running"
                    ? "Awards found short appear here as the preview runs."
                    : "No award paid short."}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>
          {count(total)} awards{isFetching ? " · updating…" : ""}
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
    </div>
  );
}

function ItemRow({ item }: { item: HoldingCorrectionItem }) {
  const statusLabel =
    item.status === "credited"
      ? "Credited"
      : item.status === "already_corrected"
        ? "Already corrected"
        : "Pending";
  return (
    <tr>
      <td className="px-3 py-2">
        <Link
          href={`/users/${item.userId}`}
          className="font-medium text-indigo-600 hover:underline"
        >
          {item.username || item.userId}
        </Link>
      </td>
      <td className="px-3 py-2 text-gray-600">
        {formatDateTime(item.periodStart)} → {formatDateTime(item.periodEnd)}
        <div className="text-gray-400">
          {formatNumber(item.hours, 2, 0)} h at {item.multiplier}x
        </div>
      </td>
      <td className="px-3 py-2 text-right tabular-nums">
        {formatUsd(item.recordedUsd)}
      </td>
      <td className="px-3 py-2 text-right tabular-nums">
        {formatUsd(item.correctUsd)}
      </td>
      <td className="px-3 py-2 text-right tabular-nums">
        {formatUsd(item.missingUsd)}
      </td>
      <td className="px-3 py-2 text-gray-600">
        {item.reasons.map((r) => CORRECTION_REASON_LABEL[r] ?? r).join(", ")}
      </td>
      <td className="px-3 py-2 text-right font-medium tabular-nums">
        {count(item.points)}
      </td>
      <td
        className={`px-3 py-2 ${item.status === "credited" ? "text-gray-900" : "text-gray-500"}`}
      >
        {statusLabel}
      </td>
    </tr>
  );
}

function RecentRuns({
  runs,
  selectedId,
  onSelect,
}: {
  runs: HoldingCorrectionRun[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="space-y-2 border-t border-gray-100 p-4">
      <div className="text-xs font-medium text-gray-700">Recent runs</div>
      <div className="flex flex-wrap gap-1">
        {runs.map((run) => (
          <button
            key={run.id}
            type="button"
            onClick={() => onSelect(run.id)}
            className={`cursor-pointer rounded-full px-2.5 py-1 text-xs transition-colors ${
              run.id === selectedId
                ? "bg-indigo-600 text-white"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}
          >
            {formatDateTime(run.startedAt)} ·{" "}
            {CORRECTION_STATUS_LABEL[run.status]} ·{" "}
            {count(run.status === "confirmed" ? run.pointsCredited : run.pointsOwed)}{" "}
            pts
          </button>
        ))}
      </div>
    </div>
  );
}

/** The backend's own reason (a 409 says why), else `fallback`. */
function describeError(error: Error, fallback: string): string {
  const response = (
    error as Error & {
      response?: { data?: { message?: string | string[] } };
    }
  ).response;
  const message = response?.data?.message;
  if (Array.isArray(message)) return message.join(" ");
  if (typeof message === "string" && message.trim()) return message;
  return fallback;
}
