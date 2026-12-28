"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, ScanSearch, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

import ConfirmationModal from "@/components/ui/confirmation-modal";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Stat } from "@/components/config/rain-sunset-bulk-cancel";
import {
  useConfirmHoldingBackfill,
  useHoldingBackfillItems,
  useHoldingBackfills,
  useStartHoldingBackfill,
} from "@/hooks/use-holding-backfills";
import { usePointsSeasonStatus } from "@/hooks/use-points-season";
import {
  BACKFILL_AUDIENCE_LABEL,
  CORRECTION_STATUS_LABEL,
  backfillConfirmPhrase,
  backfillPhraseMatches,
  backfillProgress,
  backfillWindow,
  isCorrectionResuming,
  isCorrectionWorking,
  lastBackfillDay,
  parseUserIds,
  seasonOneEndOf,
  skipLabel,
  vaultsLabel,
} from "@/lib/holding-points";
import { formatDateTime, formatNumber, formatUsd } from "@/lib/utils";
import type {
  HoldingBackfillAudience,
  HoldingBackfillItem,
  HoldingBackfillRun,
} from "@/types";

const count = (value: number) => formatNumber(value, 0, 0);
const PAGE_SIZE = 50;
const PICKABLE_AUDIENCES: Array<Exclude<HoldingBackfillAudience, "named">> = [
  "savers",
  "all_opted_in",
];

/**
 * Config → Rewards → "Pay missed holding points".
 *
 * Until the daily run found new savers from their measured savings, it only
 * found them from a vault deposit on an indexed subgraph: savings on Base and
 * savings paid in as cashback were never paid, and a saver found late was
 * only paid from that day. This pays those hours, in two steps:
 *
 * 1. **Preview** finds, for each opted-in user, the hours since they opted in
 *    that no holding award paid, and values them from on-chain share history
 *    of every counted vault, sampled at the interval set in Points Earning.
 *    Nothing is credited.
 * 2. **Confirm** credits those points as "holding savings (missed hours)"
 *    rewards. Each gap is paid at most once, and any hour paid since the
 *    preview is left out.
 */
export function HoldingPointsBackfillSection() {
  const { data: runs, isLoading, error } = useHoldingBackfills();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const latest = runs?.[0] ?? null;
  const run = runs?.find((r) => r.id === selectedId) ?? latest;
  const working = latest ? isCorrectionWorking(latest.status) : false;

  return (
    <div className="rounded-lg border border-gray-200 bg-white">
      <div className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-gray-900">
            Pay missed holding points
          </span>
          {run ? <RunStatusBadge run={run} /> : null}
        </div>
        <p className="mt-1 max-w-3xl text-xs leading-relaxed text-gray-500">
          Savers whose savings arrived without a vault deposit — on Base, or
          paid in as cashback — were never found by the daily run and earned no
          holding points. Preview first: it finds every hour since each saver
          opted in that no holding award paid, and values it from on-chain share
          history of the vaults that earn holding points, changing nothing. Then
          confirm to credit those hours. No hour is paid twice.
        </p>
      </div>

      {!working ? <PreviewForm onStarted={setSelectedId} /> : null}

      {error ? (
        <div className="border-t border-gray-100 p-4 text-xs text-red-700">
          {describeError(error, "Could not load the backfills.")}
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
          {run.status !== "failed" ? <OwedGaps key={run.id} run={run} /> : null}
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
  const start = useStartHoldingBackfill();
  // Season 1's hourly holding points end where Points Season 2 starts: a
  // backfill pays hours up to then at most, and the backend refuses later.
  const season = usePointsSeasonStatus();
  const seasonOneEnd = seasonOneEndOf(season.data?.config);
  const lastDay = lastBackfillDay(seasonOneEnd);
  const seasonOneOver = !!seasonOneEnd && seasonOneEnd <= new Date();
  const [reason, setReason] = useState("");
  const [fromDay, setFromDay] = useState("");
  // Empty until picked: then the last day a backfill can reach.
  const [pickedToDay, setToDay] = useState("");
  const toDay = pickedToDay || lastDay;
  const [audience, setAudience] =
    useState<Exclude<HoldingBackfillAudience, "named">>("savers");
  const [users, setUsers] = useState("");

  const range = backfillWindow(fromDay, toDay, seasonOneEnd);
  const { ids, invalid } = parseUserIds(users);
  const problem = !reason.trim()
    ? "Say why this backfill is run; it is kept with the run."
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
        ...(ids.length ? { userIds: ids } : { audience }),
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
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <div className="space-y-1">
          <Label htmlFor="holding-backfill-from" className="text-xs">
            Hours from (UTC)
          </Label>
          <Input
            id="holding-backfill-from"
            type="date"
            value={fromDay}
            max={toDay || undefined}
            onChange={(event) => setFromDay(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="holding-backfill-to" className="text-xs">
            Hours to (UTC)
          </Label>
          <Input
            id="holding-backfill-to"
            type="date"
            value={toDay}
            min={fromDay || undefined}
            max={lastDay}
            onChange={(event) => setToDay(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="holding-backfill-audience" className="text-xs">
            Who
          </Label>
          <Select
            value={audience}
            disabled={ids.length > 0}
            onValueChange={(value) =>
              setAudience(value as Exclude<HoldingBackfillAudience, "named">)
            }
          >
            <SelectTrigger id="holding-backfill-audience" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PICKABLE_AUDIENCES.map((option) => (
                <SelectItem key={option} value={option}>
                  {BACKFILL_AUDIENCE_LABEL[option]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="holding-backfill-users" className="text-xs">
            Only these user ids (optional)
          </Label>
          <Textarea
            id="holding-backfill-users"
            value={users}
            rows={1}
            placeholder="Everyone picked under Who"
            onChange={(event) => setUsers(event.target.value)}
          />
        </div>
      </div>
      {seasonOneOver && seasonOneEnd ? (
        <p className="text-xs text-gray-500">
          Season 1&apos;s hourly holding points ended{" "}
          {formatDateTime(seasonOneEnd.toISOString())}, when Points Season 2
          started paying balances per day: a backfill pays hours up to then.
        </p>
      ) : null}
      <div className="space-y-1">
        <Label htmlFor="holding-backfill-reason" className="text-xs">
          Reason
        </Label>
        <Textarea
          id="holding-backfill-reason"
          value={reason}
          maxLength={500}
          placeholder="e.g. Savers on Base and cashback savers the daily run never found"
          onChange={(event) => setReason(event.target.value)}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-gray-500">
          {problem ??
            (ids.length
              ? `Previews ${count(ids.length)} named users. Credits nothing.`
              : `Previews ${BACKFILL_AUDIENCE_LABEL[audience].toLowerCase()}. Hours before each user's opt-in are never paid. Credits nothing.`)}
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

function RunStatusBadge({ run }: { run: HoldingBackfillRun }) {
  const tone =
    run.status === "failed"
      ? "bg-red-50 text-red-700"
      : run.status === "confirmed"
        ? "bg-emerald-50 text-emerald-700"
        : "bg-indigo-50 text-indigo-700";
  return (
    <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${tone}`}>
      {CORRECTION_STATUS_LABEL[run.status]}
      {isCorrectionWorking(run.status) ? ` · ${backfillProgress(run)}%` : ""}
    </span>
  );
}

function RunSummary({ run }: { run: HoldingBackfillRun }) {
  const skips = Object.entries(run.skips).filter(([, n]) => n > 0);
  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500">
        Previewed by <strong>{run.startedBy}</strong>{" "}
        {formatDateTime(run.startedAt)} · hours from {formatDateTime(run.from)}{" "}
        to {formatDateTime(run.to)} ·{" "}
        {run.userIds
          ? `${count(run.userIds.length)} named users`
          : BACKFILL_AUDIENCE_LABEL[run.audience]}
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

      {run.error ? <p className="text-xs text-red-700">{run.error}</p> : null}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Stat
          label="Users looked at"
          value={count(run.usersProcessed)}
          hint={`of ${count(run.usersTotal)}`}
        />
        <Stat
          label="Unpaid stretches"
          value={count(run.itemsOwed)}
          hint={`${count(run.usersOwed)} users`}
        />
        <Stat label="Hours owed" value={count(run.hoursOwed)} />
        <Stat label="Points owed" value={count(run.pointsOwed)} />
        <Stat
          label="Points credited"
          value={count(run.pointsCredited)}
          hint={
            run.itemsAlreadyCovered > 0 || run.pointsTrimmed > 0
              ? `${count(run.pointsTrimmed)} left out as paid since the preview`
              : `${count(run.itemsCredited)} stretches`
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
            {count(run.unreadable.length)} users could not be valued; they are
            left alone. Preview them again later.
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
        Counting {vaultsLabel(run.settings.countedVaults)} · sampled every{" "}
        {run.settings.sampleIntervalHours}h, each stretch paid on the lower of
        its two samples · {run.settings.pointsPerDollarPerHour} point per $ per
        hour at {run.settings.multiplier}x
        {run.expiresAt && run.status === "ready"
          ? ` · can be confirmed until ${formatDateTime(run.expiresAt)}`
          : ""}
      </p>
    </div>
  );
}

function ProgressBar({ run }: { run: HoldingBackfillRun }) {
  const percent = backfillProgress(run);
  const label =
    run.status === "running"
      ? `Reading share history: ${count(run.usersProcessed)} of ${count(run.usersTotal)} users`
      : `Crediting: ${count(run.itemsCredited + run.itemsAlreadyCovered)} of ${count(run.itemsOwed)} stretches`;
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

function ConfirmPanel({ run }: { run: HoldingBackfillRun }) {
  const confirm = useConfirmHoldingBackfill();
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const resuming = isCorrectionResuming(run);

  if (run.itemsOwed === 0) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-gray-500">
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
        No unpaid hours in this window.
      </p>
    );
  }

  const submit = () =>
    confirm.mutate(run.id, {
      onSuccess: () => {
        setConfirming(false);
        setTyped("");
        toast.success("Crediting the missed holding points…");
      },
      onError: (err) =>
        toast.error(describeError(err, "Could not confirm the backfill.")),
    });

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-gray-200 p-3">
      <p className="text-xs text-gray-500">
        {resuming
          ? "An earlier confirm credited part of this backfill. Confirm again to credit the rest; stretches it already credited are skipped."
          : `Credits up to ${count(run.pointsOwed)} points over ${count(run.itemsOwed)} stretches to ${count(run.usersOwed)} users.`}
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
        title="Credit these missed holding points?"
        confirmText="Credit points"
        confirmDisabled={
          confirm.isPending || !backfillPhraseMatches(typed, run.itemsOwed)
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
                {resuming ? "What is left of up to " : "Up to "}
                {count(run.pointsOwed)} points over {count(run.hoursOwed)}{" "}
                hours, to {count(run.usersOwed)} users
              </li>
              <li>
                Hours paid since the preview — by the daily run or another
                backfill — are left out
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
                  {backfillConfirmPhrase(run.itemsOwed)}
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

function OwedGaps({ run }: { run: HoldingBackfillRun }) {
  const [page, setPage] = useState(1);
  const { data, error, isFetching } = useHoldingBackfillItems(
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
          {describeError(error, "Could not load the unpaid hours.")}
        </p>
      ) : null}

      <div className="overflow-x-auto rounded-md border border-gray-200">
        <table className="w-full text-xs">
          <thead className="bg-gray-50 text-left text-gray-500">
            <tr>
              <th className="px-3 py-2 font-medium">User</th>
              <th className="px-3 py-2 font-medium">Unpaid stretch</th>
              <th className="px-3 py-2 text-right font-medium">Hours held</th>
              <th className="px-3 py-2 text-right font-medium">Held</th>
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
                <td colSpan={6} className="px-3 py-6 text-center text-gray-400">
                  {run.status === "running"
                    ? "Unpaid hours appear here as the preview runs."
                    : "No unpaid hours."}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>
          {count(total)} stretches{isFetching ? " · updating…" : ""}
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

function ItemRow({ item }: { item: HoldingBackfillItem }) {
  const statusLabel =
    item.status === "credited"
      ? item.creditedPoints !== null && item.creditedPoints < item.points
        ? `Credited ${count(item.creditedPoints)}`
        : "Credited"
      : item.status === "already_covered"
        ? "Paid since the preview"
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
        {formatDateTime(item.gapStart)} → {formatDateTime(item.gapEnd)}
      </td>
      <td className="px-3 py-2 text-right tabular-nums">
        {formatNumber(item.hours, 2, 0)}
      </td>
      <td className="px-3 py-2 text-right tabular-nums">
        {item.minUsd === item.maxUsd
          ? formatUsd(item.minUsd)
          : `${formatUsd(item.minUsd)} – ${formatUsd(item.maxUsd)}`}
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
  runs: HoldingBackfillRun[];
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
            {count(
              run.status === "confirmed" ? run.pointsCredited : run.pointsOwed,
            )}{" "}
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
