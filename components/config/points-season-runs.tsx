"use client";

import { useId, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Loader2,
  Play,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";

import { FieldHelp } from "@/components/config/config-fields";
import { NotAvailableYet } from "@/components/referral-v4/not-available";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useMinuteClock } from "@/hooks/use-minute-clock";
import {
  usePointsSeasonStatus,
  useRunPointsSeasonJob,
} from "@/hooks/use-points-season";
import {
  SEASON_JOB_LABELS,
  addUtcDays,
  balancePartLabel,
  lastDayBefore,
  pointsProgramPayload,
  pointsProgramRefusal,
  rewardTypeLabel,
  seasonRunKey,
  seasonRunRefusal,
  seasonRunRequest,
  seasonState,
  utcDayKey,
  type SeasonRunParams,
} from "@/lib/points-program";
import { formatUtc, formatUtcDay, isNotAvailable } from "@/lib/referral-v4";
import { formatNumber } from "@/lib/utils";
import type {
  PointsProgramConfig,
  PointsSeasonJob,
  PointsSeasonRunResult,
  PointsSeasonStatus,
} from "@/types/points-program";

const INPUT_CLASS =
  "w-full rounded-md border border-gray-300 px-3 py-2 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-gray-100";

const count = (value: number) => formatNumber(Number(value) || 0, 0, 0);
const points = (value: number) => formatNumber(Number(value) || 0, 2, 0);

/** "0x12ab…9f3c" */
function shortAddress(address: string): string {
  return address.length > 12
    ? `${address.slice(0, 6)}…${address.slice(-4)}`
    : address;
}

/** Rows and points per reward type, largest first. */
function TypeTable({
  rows,
}: {
  rows: Array<{ type: string; rows: number; points: number }>;
}) {
  if (rows.length === 0) {
    return <p className="text-xs text-gray-500">No points by type yet.</p>;
  }
  const sorted = [...rows].sort((a, b) => b.points - a.points);
  return (
    <div className="overflow-x-auto rounded-md border border-gray-200">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-left text-xs text-gray-500">
          <tr>
            <th className="px-3 py-2 font-medium">Type</th>
            <th className="px-3 py-2 text-right font-medium">Rows</th>
            <th className="px-3 py-2 text-right font-medium">Points</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {sorted.map((row) => (
            <tr key={row.type}>
              <td className="px-3 py-1.5 text-gray-700">
                {rewardTypeLabel(row.type)}
              </td>
              <td className="px-3 py-1.5 text-right text-gray-600 tabular-nums">
                {count(row.rows)}
              </td>
              <td className="px-3 py-1.5 text-right font-medium text-gray-900 tabular-nums">
                {points(row.points)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-base font-semibold text-gray-900 tabular-nums">
        {value}
      </div>
    </div>
  );
}

function Warnings({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="space-y-1 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
      {items.map((item) => (
        <li key={item} className="flex gap-1.5">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** What a preview found, or what a confirmed run wrote. */
function RunResultView({
  result,
  draft,
}: {
  result: PointsSeasonRunResult;
  draft: boolean;
}) {
  const byType = Object.entries(result.byType ?? {}).map(([type, value]) => ({
    type,
    rows: value.rows,
    points: value.points,
  }));
  const byPart = Object.entries(result.byPart ?? {}).sort(
    ([, a], [, b]) => b - a,
  );
  const top = result.top ?? [];

  return (
    <div className="space-y-3 rounded-md border border-gray-200 bg-white p-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600">
        {result.dryRun ? (
          <Badge variant="info">
            <Eye className="h-3 w-3" />
            Preview — nothing written
          </Badge>
        ) : (
          <Badge variant="success">
            <CheckCircle2 className="h-3 w-3" />
            Done — points written
          </Badge>
        )}
        {draft && <Badge variant="warning">With unsaved changes</Badge>}
        {result.window && (
          <span>
            {formatUtc(result.window.from)} → {formatUtc(result.window.to)}
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Stat label="Users" value={count(result.users)} />
        <Stat
          label={result.dryRun ? "Rows to write" : "Rows written"}
          value={count(result.rows)}
        />
        <Stat
          label={result.dryRun ? "Points to award" : "Points awarded"}
          value={points(result.points)}
        />
        <Stat
          label="Already awarded (skipped)"
          value={count(result.alreadyAwarded)}
        />
      </div>

      <Warnings items={result.warnings ?? []} />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="space-y-1">
          <h5 className="text-xs font-semibold text-gray-700">By type</h5>
          <TypeTable rows={byType} />
        </div>
        {byPart.length > 0 && (
          <div className="space-y-1">
            <h5 className="text-xs font-semibold text-gray-700">
              By balance part
            </h5>
            <div className="overflow-x-auto rounded-md border border-gray-200">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs text-gray-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">Part</th>
                    <th className="px-3 py-2 text-right font-medium">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {byPart.map(([part, value]) => (
                    <tr key={part}>
                      <td className="px-3 py-1.5 text-gray-700">
                        {balancePartLabel(part)}
                      </td>
                      <td className="px-3 py-1.5 text-right font-medium text-gray-900 tabular-nums">
                        {points(value)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {top.length > 0 && (
        <div className="space-y-1">
          <h5 className="text-xs font-semibold text-gray-700">
            Top {top.length} users
          </h5>
          <div className="overflow-x-auto rounded-md border border-gray-200">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs text-gray-500">
                <tr>
                  <th className="px-3 py-2 font-medium">User</th>
                  <th className="px-3 py-2 font-medium">Wallet</th>
                  <th className="px-3 py-2 text-right font-medium">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {top.map((row) => (
                  <tr key={row.userId}>
                    <td className="px-3 py-1.5">
                      <Link
                        href={`/users/${row.userId}`}
                        className="font-mono text-xs text-indigo-600 hover:underline"
                      >
                        {row.userId}
                      </Link>
                    </td>
                    <td
                      className="px-3 py-1.5 font-mono text-xs text-gray-600"
                      title={row.walletAddress}
                    >
                      {row.walletAddress
                        ? shortAddress(row.walletAddress)
                        : "—"}
                    </td>
                    <td className="px-3 py-1.5 text-right font-medium text-gray-900 tabular-nums">
                      {points(row.points)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

interface JobSpec {
  job: PointsSeasonJob;
  help: string;
  /** Balances only: preview the unsaved rates. */
  draftPreview?: boolean;
}

const JOBS: JobSpec[] = [
  {
    job: "balances",
    help: "Balance points for one finished UTC day, on each user's lowest balance of that day. It runs every night by itself; use this to try rates before saving them, or to re-run a day that was missed. Users who already have the day are skipped.",
    draftPreview: true,
  },
  {
    job: "activity",
    help: "Swaps (fee-booked, any chain, capped per day), AI API charges, membership payments and first-time bonuses for a window of UTC days. It runs every 10 minutes by itself; use this to catch up a window after an outage. Anything already awarded is skipped.",
  },
  {
    job: "season1-missed-holding",
    help: "Credits Season 1 holding points users missed, from their daily Earn balances at the Season 1 rate (24 points per $1 per day × the holding multiplier in Points Earning), minus holding points already credited in the window. The window must end before the Season 2 start; a window overlapping an earlier confirmed credit is refused.",
  },
];

interface LastRun {
  key: string;
  draft: boolean;
  result: PointsSeasonRunResult;
}

/** One job: its day or window, Preview, the result, and Confirm. */
function SeasonJobCard({
  spec,
  status,
  saved,
  draft,
  hasUnsaved,
}: {
  spec: JobSpec;
  status: PointsSeasonStatus;
  saved: PointsProgramConfig;
  draft: PointsProgramConfig;
  hasUnsaved: boolean;
}) {
  const { job } = spec;
  const run = useRunPointsSeasonJob();
  const now = useMinuteClock();
  const startAt = status.config?.startAt ?? saved.startAt;

  const [params, setParams] = useState<SeasonRunParams>(() => {
    const today = utcDayKey();
    const yesterday = addUtcDays(today, -1);
    if (job === "balances") return { day: yesterday };
    if (job === "activity") return { from: yesterday, to: today };
    const lastDay = lastDayBefore(startAt);
    return { from: "", to: lastDay && lastDay < today ? lastDay : yesterday };
  });
  const [lastRun, setLastRun] = useState<LastRun | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Per card: From and To appear in two cards at once.
  const fieldId = useId();
  const dayId = `${fieldId}-day`;
  const fromId = `${fieldId}-from`;
  const toId = `${fieldId}-to`;

  const today = now === null ? undefined : utcDayKey(now);
  const key = seasonRunKey(job, params, saved);
  // A confirm is bound to the stored settings its preview priced with: the
  // backend refuses it if another admin has changed them since.
  const confirmable =
    !!lastRun &&
    !lastRun.draft &&
    lastRun.result.dryRun &&
    !!lastRun.result.settingsVersion &&
    lastRun.key === key;
  const busy = run.isPending;

  const refusal = (asDraft: boolean) =>
    seasonRunRefusal(job, params, {
      today: utcDayKey(),
      firstBalanceDay: status.firstBalanceDay,
      startAt,
      draft: asDraft,
    });

  const preview = (withDraft: boolean) => {
    const blocked = refusal(withDraft);
    if (blocked) {
      toast.error(blocked);
      return;
    }
    let draftConfig: PointsProgramConfig | undefined;
    if (withDraft) {
      const invalid = pointsProgramRefusal(draft, saved);
      if (invalid) {
        toast.error(invalid);
        return;
      }
      draftConfig = pointsProgramPayload(draft);
    }
    const runKey = key;
    run.mutate(seasonRunRequest(job, params, true, draftConfig), {
      onSuccess: (result) =>
        setLastRun({ key: runKey, draft: withDraft, result }),
      // The API layer has shown the backend's reason; a failed preview
      // confirms nothing.
      onError: () => setLastRun(null),
    });
  };

  const confirm = () => {
    if (!confirmable) return;
    const runKey = key;
    run.mutate(
      seasonRunRequest(
        job,
        params,
        false,
        undefined,
        lastRun?.result.settingsVersion,
      ),
      {
        onSuccess: (result) => {
          setConfirmOpen(false);
          setLastRun({ key: runKey, draft: false, result });
          toast.success(`${SEASON_JOB_LABELS[job]}: done`, {
            description: `${count(result.rows)} rows, ${points(result.points)} points for ${count(result.users)} users.`,
          });
        },
        // The API layer has shown the backend's reason (settings changed since
        // the preview, among others): nothing was written, so preview again.
        onError: () => {
          setConfirmOpen(false);
          setLastRun(null);
        },
      },
    );
  };

  const setParam = (field: keyof SeasonRunParams, value: string) =>
    setParams((prev) => ({ ...prev, [field]: value }));

  const lastS1Day =
    job === "season1-missed-holding" ? lastDayBefore(startAt) : null;
  const windowMax =
    job === "season1-missed-holding"
      ? lastS1Day && today && lastS1Day < today
        ? lastS1Day
        : today && addUtcDays(today, -1)
      : today;

  let confirmHint: string | null = null;
  if (!confirmable) {
    if (lastRun?.draft) {
      confirmHint =
        "That preview used unsaved changes. Save them (or preview without them) before confirming.";
    } else if (lastRun && !lastRun.result.dryRun && lastRun.key === key) {
      confirmHint = "Done. Preview again before running it another time.";
    } else if (lastRun && lastRun.key !== key) {
      confirmHint =
        "The day, window or saved settings changed since the preview. Preview again.";
    } else if (lastRun?.result.dryRun && !lastRun.result.settingsVersion) {
      confirmHint =
        "The server did not say which settings that preview used, so it cannot be confirmed. Preview again once the backend is updated.";
    } else {
      confirmHint =
        "Preview first: Confirm runs exactly what the preview showed.";
    }
  }

  return (
    <div className="space-y-3 rounded-lg border-2 border-gray-200 bg-white p-4 shadow-sm">
      <div>
        <h4 className="font-semibold text-gray-800">
          {SEASON_JOB_LABELS[job]}
        </h4>
        <p className="mt-1 text-xs text-gray-500">{spec.help}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {job === "balances" ? (
          <div className="flex flex-col">
            <label
              htmlFor={dayId}
              className="mb-1 text-sm font-medium text-gray-700"
            >
              Day (UTC)
            </label>
            <input
              id={dayId}
              type="date"
              value={params.day ?? ""}
              max={today ? addUtcDays(today, -1) : undefined}
              onChange={(event) => setParam("day", event.target.value)}
              disabled={busy}
              className={INPUT_CLASS}
            />
            <FieldHelp>
              {status.firstBalanceDay
                ? `From ${status.firstBalanceDay} to yesterday.`
                : "No balance day yet: the season has no start."}
            </FieldHelp>
          </div>
        ) : (
          <>
            <div className="flex flex-col">
              <label
                htmlFor={fromId}
                className="mb-1 text-sm font-medium text-gray-700"
              >
                From (UTC day)
              </label>
              <input
                id={fromId}
                type="date"
                value={params.from ?? ""}
                max={params.to || windowMax || undefined}
                onChange={(event) => setParam("from", event.target.value)}
                disabled={busy}
                className={INPUT_CLASS}
              />
              <FieldHelp>First day, included.</FieldHelp>
            </div>
            <div className="flex flex-col">
              <label
                htmlFor={toId}
                className="mb-1 text-sm font-medium text-gray-700"
              >
                To (UTC day)
              </label>
              <input
                id={toId}
                type="date"
                value={params.to ?? ""}
                min={params.from || undefined}
                max={windowMax || undefined}
                onChange={(event) => setParam("to", event.target.value)}
                disabled={busy}
                className={INPUT_CLASS}
              />
              <FieldHelp>
                {job === "season1-missed-holding" && lastS1Day
                  ? `Last day, included. Must be ${lastS1Day} or earlier (before the Season 2 start).`
                  : "Last day, included."}
              </FieldHelp>
            </div>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => preview(false)}
          disabled={busy}
          className="inline-flex cursor-pointer items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy && !confirmOpen ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Eye className="mr-2 h-4 w-4" />
          )}
          Preview
        </button>
        {spec.draftPreview && (
          <button
            onClick={() => preview(true)}
            disabled={busy || !hasUnsaved}
            title={
              hasUnsaved
                ? "Preview this day with the values typed above, before saving them"
                : "No unsaved changes in Points Season 2"
            }
            className="inline-flex cursor-pointer items-center rounded-md border border-gray-300 bg-white px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Eye className="mr-2 h-4 w-4" />
            Preview with unsaved changes
          </button>
        )}
        <button
          onClick={() => setConfirmOpen(true)}
          disabled={busy || !confirmable}
          className="inline-flex cursor-pointer items-center rounded-md bg-amber-600 px-4 py-2 text-white transition-colors hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Play className="mr-2 h-4 w-4" />
          Confirm
        </button>
        {confirmHint && (
          <span className="text-xs text-gray-500">{confirmHint}</span>
        )}
      </div>

      {lastRun && (
        <RunResultView result={lastRun.result} draft={lastRun.draft} />
      )}

      <Dialog
        open={confirmOpen}
        onOpenChange={(open) => !busy && setConfirmOpen(open)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Run {SEASON_JOB_LABELS[job].toLowerCase()}?
            </DialogTitle>
            <DialogDescription>
              {job === "balances"
                ? `Writes balance points for ${params.day}.`
                : `Writes points for ${params.from} to ${params.to} (UTC days, both included).`}{" "}
              This credits real points to users and can&apos;t be undone from
              here.
            </DialogDescription>
          </DialogHeader>
          {lastRun && (
            <ul className="space-y-1.5 text-sm text-gray-700">
              <li>
                The preview found{" "}
                <strong>{points(lastRun.result.points)} points</strong> in{" "}
                {count(lastRun.result.rows)} rows for{" "}
                {count(lastRun.result.users)} users.
              </li>
              <li className="text-xs text-gray-500">
                Rows that already exist are skipped (
                {count(lastRun.result.alreadyAwarded)} in the preview), so the
                result can be smaller if the scheduled job got there first.
              </li>
              {(lastRun.result.warnings ?? []).length > 0 && (
                <li className="text-xs text-amber-700">
                  The preview had {lastRun.result.warnings.length} warning(s):
                  read them before confirming.
                </li>
              )}
            </ul>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmOpen(false)}
              disabled={busy}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              onClick={confirm}
              disabled={busy || !confirmable}
              className="cursor-pointer"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm and write points
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const STATE_BADGE = {
  live: { label: "Live", variant: "success" },
  scheduled: { label: "Scheduled", variant: "info" },
  ended: { label: "Ended", variant: "muted" },
  off: { label: "Off — Season 1 rules", variant: "muted" },
} as const;

/** Where the season stands, from the backend. */
function SeasonStatusView({ status }: { status: PointsSeasonStatus }) {
  const now = Date.parse(status.now);
  const state = status.live
    ? "live"
    : status.scheduled
      ? "scheduled"
      : status.config
        ? seasonState(status.config, Number.isFinite(now) ? now : undefined)
        : "off";
  const badge = STATE_BADGE[state];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
        <Badge variant={badge.variant}>{badge.label}</Badge>
        {status.config?.startAt && (
          <span>
            {state === "scheduled" ? "Starts" : "Started"}{" "}
            {formatUtc(status.config.startAt)}
          </span>
        )}
        {status.config?.endAt && (
          <span>Ends {formatUtc(status.config.endAt)}</span>
        )}
        <span>
          First balance day:{" "}
          <strong>
            {status.firstBalanceDay
              ? formatUtcDay(`${status.firstBalanceDay}T00:00:00Z`)
              : "—"}
          </strong>
        </span>
        <span className="text-gray-400">
          Server time {formatUtc(status.now)}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Stat
          label="Users with season points"
          value={count(status.totals?.users ?? 0)}
        />
        <Stat
          label="Season points awarded"
          value={points(status.totals?.points ?? 0)}
        />
      </div>

      <TypeTable rows={status.totals?.byType ?? []} />

      {(status.openItems ?? []).length > 0 && (
        <div className="space-y-1">
          <h5 className="text-xs font-semibold text-gray-700">Open items</h5>
          <Warnings items={status.openItems} />
        </div>
      )}
    </div>
  );
}

/**
 * Season 2 status and its three admin jobs, each previewed before it runs.
 *
 * Confirm is offered only for the exact day or window, and the exact saved
 * settings, of the last preview — and never after a preview with unsaved
 * changes, which the backend computes but cannot write.
 */
export default function PointsSeasonRunPanel({
  saved,
  draft,
  hasUnsaved,
}: {
  saved: PointsProgramConfig;
  draft: PointsProgramConfig;
  hasUnsaved: boolean;
}) {
  const status = usePointsSeasonStatus();

  return (
    <div className="space-y-4 border-t border-gray-200 pt-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-gray-900">
            Run &amp; preview
          </h3>
          <p className="mt-1 text-xs text-gray-500">
            Every job runs on its own schedule. These buttons preview what a job
            would award (nothing is written) and, after a preview, run it for
            real. Jobs use the saved settings above.
          </p>
        </div>
        <button
          onClick={() => void status.refetch()}
          disabled={status.isFetching}
          title="Reload the season status"
          className="inline-flex cursor-pointer items-center rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw
            className={`mr-1.5 h-3.5 w-3.5 ${status.isFetching ? "animate-spin" : ""}`}
          />
          Refresh
        </button>
      </div>

      {status.isLoading ? (
        <div className="flex h-24 items-center justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
        </div>
      ) : !status.data ? (
        status.error && isNotAvailable(status.error) ? (
          <NotAvailableYet what="The Season 2 status and jobs" />
        ) : (
          <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            Couldn&apos;t load the Season 2 status. Use Refresh to try again.
          </p>
        )
      ) : (
        <>
          <SeasonStatusView status={status.data} />
          {JOBS.map((spec) => (
            <SeasonJobCard
              key={spec.job}
              spec={spec}
              status={status.data}
              saved={saved}
              draft={draft}
              hasUnsaved={hasUnsaved}
            />
          ))}
        </>
      )}
    </div>
  );
}
