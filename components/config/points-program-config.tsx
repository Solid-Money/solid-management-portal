"use client";

import { useId, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Save, Trophy } from "lucide-react";
import { toast } from "sonner";

import {
  ConfigGroup,
  ConfigSection,
  FieldHelp,
  InfoTooltip,
  InputField,
  ToggleField,
} from "@/components/config/config-fields";
import PointsSeasonRunPanel from "@/components/config/points-season-runs";
import { NotAvailableYet } from "@/components/referral-v4/not-available";
import { ChangeList } from "@/components/settings-review/change-list";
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
import type { ConfigEditor } from "@/hooks/use-config-editor";
import { useMinuteClock } from "@/hooks/use-minute-clock";
import { POINTS_SEASON_KEYS } from "@/hooks/use-points-season";
import { configSectionChanges } from "@/lib/config-changes";
import {
  BONUSES,
  POINTS_PROGRAM_NUMBER_BOUNDS,
  boundText,
  fractionToPercent,
  isSeasonStarted,
  pointsProgramPayload,
  pointsProgramRefusal,
  programBalanceParts,
  programNumber,
  seasonState,
  type PointsProgramNumericField,
} from "@/lib/points-program";
import { formatUtc, isoToUtcInput, utcInputToIso } from "@/lib/referral-v4";

const INPUT_CLASS =
  "w-full rounded-md border border-gray-300 px-3 py-2 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-gray-100";

const STATE_BADGE = {
  live: { label: "Live", variant: "success" },
  scheduled: { label: "Scheduled", variant: "info" },
  ended: { label: "Ended", variant: "muted" },
  off: { label: "Off — Season 1 rules apply", variant: "muted" },
} as const;

type Props = Pick<
  ConfigEditor,
  | "config"
  | "savedConfig"
  | "saving"
  | "hasChanges"
  | "updateConfig"
  | "handleNumericUpdate"
  | "saveSection"
>;

/**
 * Points Season 2: the scheduled points program (T-689).
 *
 * Nothing changes until it is switched on with a start (the cut-off). Before
 * the start, or while off, the Season 1 rules in "Points Earning" keep running;
 * from the start, balances earn per day on the lowest balance of the UTC day,
 * activity earns at the rates here, Prime and Ultra multiply, and first-time
 * bonuses start. Saved through its own endpoint (`points-program`), with the
 * admin jobs (preview → confirm) underneath.
 */
export default function PointsProgramConfigSection({
  config,
  savedConfig,
  saving,
  hasChanges,
  updateConfig,
  handleNumericUpdate,
  saveSection,
}: Props) {
  const queryClient = useQueryClient();
  const now = useMinuteClock();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const startId = useId();
  const startHelpId = useId();
  const endId = useId();
  const endHelpId = useId();

  if (!config) return null;

  const program = config.pointsProgram;
  const saved = savedConfig?.pointsProgram;
  const started = !!saved && now !== null && isSeasonStarted(saved, now);
  const state = saved && now !== null ? seasonState(saved, now) : null;
  const unsaved = hasChanges("pointsProgram");

  const field = (
    key: PointsProgramNumericField,
    label: string,
    options: {
      suffix?: string;
      step?: string;
      tooltip?: string;
      help?: string;
    } = {},
  ) => (
    <div key={key}>
      <InputField
        label={label}
        value={
          program
            ? ((programNumber(program, key) as unknown as number | string) ??
              "")
            : ""
        }
        onChange={(value) => handleNumericUpdate("pointsProgram", key, value)}
        type="number"
        suffix={options.suffix}
        step={options.step ?? "1"}
        min={POINTS_PROGRAM_NUMBER_BOUNDS[key].min}
        max={POINTS_PROGRAM_NUMBER_BOUNDS[key].max}
        disabled={saving}
        tooltip={options.tooltip}
      />
      <FieldHelp>
        {options.help ? `${options.help} ` : ""}
        <span className="text-gray-400">({boundText(key)})</span>
      </FieldHelp>
    </div>
  );

  const turningOn = !!program?.enabled && !saved?.enabled;
  const turningOff = !program?.enabled && !!saved?.enabled;
  const datesMoved =
    !!program?.enabled &&
    !!saved?.enabled &&
    ((program.startAt || null) !== (saved.startAt || null) ||
      (program.endAt || null) !== (saved.endAt || null));

  // `reviewed` once the dialog below has shown what changes.
  const save = async (reviewed = false) => {
    if (!program) return;
    setConfirmOpen(false);
    // The baseline takes the program as published (trimmed id and name,
    // numbers parsed), so a later save compares against what is stored.
    const payload = pointsProgramPayload(program);
    await saveSection(
      "Points Season 2",
      "points-program",
      payload as unknown as Record<string, unknown>,
      "pointsProgram",
      { published: payload, reviewed },
    );
    // Live / scheduled and the first balance day follow the saved program.
    void queryClient.invalidateQueries({ queryKey: POINTS_SEASON_KEYS.status });
  };

  const requestSave = () => {
    if (!program) return;
    const refusal = pointsProgramRefusal(program, saved);
    if (refusal) {
      toast.error(refusal);
      return;
    }
    if (turningOn || turningOff || datesMoved) {
      setConfirmOpen(true);
      return;
    }
    void save();
  };

  const endBeforeStart =
    !!program?.startAt &&
    !!program.endAt &&
    Date.parse(program.endAt) <= Date.parse(program.startAt);

  return (
    <ConfigSection
      id="points-season-2"
      title="Points Season 2"
      description="The new points program, scheduled from a start date (the cut-off). Until then, or while it is off, the Season 1 rules above keep running. Every number here can change; a rate of 0 switches that source off."
      icon={<Trophy className="h-5 w-5 text-amber-600" />}
    >
      {!program ? (
        <NotAvailableYet what="Points Season 2" />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
            {state && (
              <Badge variant={STATE_BADGE[state].variant}>
                {STATE_BADGE[state].label}
              </Badge>
            )}
            {saved?.enabled && saved.startAt && (
              <span>
                {state === "scheduled" ? "Starts" : "Started"}{" "}
                {formatUtc(saved.startAt)}
                {saved.endAt ? `, ends ${formatUtc(saved.endAt)}` : ""}
              </span>
            )}
            {unsaved && <span className="text-amber-700">Not saved yet.</span>}
          </div>

          <ConfigGroup
            title="Season"
            tooltip="Season 2 rules apply from the start (the cut-off) while this is on. Everything before the start keeps its Season 1 points. Once the start has passed it is final."
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
              <div>
                <ToggleField
                  label="Season 2 on"
                  value={program.enabled}
                  onChange={(value) =>
                    updateConfig("pointsProgram", "enabled", value)
                  }
                  disabled={saving}
                />
                <FieldHelp>
                  Needs a start. Off: Season 1 rules only, whatever the dates.
                </FieldHelp>
              </div>
              <div className="flex flex-col">
                <InputField
                  label="Season id"
                  value={program.seasonId}
                  onChange={(value) =>
                    updateConfig("pointsProgram", "seasonId", value)
                  }
                  disabled={saving || started}
                  tooltip="Stamped on every Season 2 reward. Lowercase letters, digits and dashes. A later season gets a new id."
                />
                <FieldHelp>
                  {started ? "Fixed: the season has started." : "e.g. season-2"}
                </FieldHelp>
              </div>
              <div className="flex flex-col">
                <InputField
                  label="Season name"
                  value={program.seasonName}
                  onChange={(value) =>
                    updateConfig("pointsProgram", "seasonName", value)
                  }
                  disabled={saving}
                  tooltip="What the app and leaderboard call the season. Up to 40 characters."
                />
                <FieldHelp>Shown in the app.</FieldHelp>
              </div>
              <div className="flex flex-col">
                <label
                  htmlFor={startId}
                  className="mb-1 text-sm font-medium text-gray-700"
                >
                  Start / cut-off (UTC)
                  <InfoTooltip text="Typed and shown in UTC, not your local time. Hourly holding and card-balance points stop here and daily balance points start from the first full UTC day after it." />
                </label>
                <input
                  id={startId}
                  aria-describedby={startHelpId}
                  type="datetime-local"
                  value={isoToUtcInput(program.startAt)}
                  onChange={(event) =>
                    updateConfig(
                      "pointsProgram",
                      "startAt",
                      utcInputToIso(event.target.value),
                    )
                  }
                  disabled={saving || started}
                  className={INPUT_CLASS}
                />
                <FieldHelp id={startHelpId}>
                  {started
                    ? "The season has started: the cut-off can no longer move."
                    : program.startAt
                      ? formatUtc(program.startAt)
                      : "Not set: Season 2 is not scheduled."}
                </FieldHelp>
              </div>
              <div className="flex flex-col">
                <label
                  htmlFor={endId}
                  className="mb-1 text-sm font-medium text-gray-700"
                >
                  End (UTC)
                  <InfoTooltip text="Optional. Season 2 stops earning at this moment. Leave empty for no end." />
                </label>
                <input
                  id={endId}
                  aria-invalid={endBeforeStart || undefined}
                  aria-describedby={endHelpId}
                  type="datetime-local"
                  value={isoToUtcInput(program.endAt)}
                  onChange={(event) =>
                    updateConfig(
                      "pointsProgram",
                      "endAt",
                      utcInputToIso(event.target.value),
                    )
                  }
                  disabled={saving}
                  className={INPUT_CLASS}
                />
                <FieldHelp id={endHelpId} error={endBeforeStart}>
                  {endBeforeStart
                    ? "Must be after the start."
                    : program.endAt
                      ? formatUtc(program.endAt)
                      : "Empty: no end."}
                </FieldHelp>
              </div>
            </div>
          </ConfigGroup>

          <ConfigGroup
            title="Activity — points per $1"
            tooltip="Points for each dollar of activity from the start. 0 switches that source off. Prime and Ultra multiply these."
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {field("cardSpendPerUsd", "Card spend", {
                suffix: "pts / $1",
                help: "Skips the merchants excluded from cashback.",
              })}
              {field(
                "cardSpendFuseCashbackPerUsd",
                "Card spend, cashback in FUSE",
                {
                  suffix: "pts / $1",
                  help: "Used instead of the card rate while the user takes cashback in FUSE.",
                },
              )}
              {field("swapPerUsd", "Swaps (stock buys included)", {
                suffix: "pts / $1",
                help: "Only swaps we booked a fee for, on any chain. Ultra pays no swap fee, so Ultra swaps earn no swap points.",
              })}
              {field("swapDailyCapUsd", "Swap daily cap", {
                suffix: "$ / user / day",
                step: "100",
                help: "Swap volume per user per UTC day that earns points. 0 = no cap.",
              })}
              {field("aiApiPerUsd", "AI API spend", {
                suffix: "pts / $1",
                help: "Per dollar charged for the AI API.",
              })}
              {field("membershipPerUsd", "Membership payments", {
                suffix: "pts / $1",
                help: "Per dollar paid for Prime or Ultra.",
              })}
            </div>
          </ConfigGroup>

          <ConfigGroup
            title="Balances — points per $1 per day"
            tooltip="Each part earns on the user's lowest balance of the UTC day, counted once the day is over. This replaces the hourly holding and card-balance points of Season 1."
          >
            <p className="mb-3 text-xs text-gray-500">
              Uses the lowest balance of each UTC day, so moving money in and
              out during the day doesn&apos;t earn extra. Stocks count at their
              own lowest of the day. 0 switches a part off.
            </p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {programBalanceParts(program).map(({ key, label, help }) =>
                field(`balanceRates.${key}`, label, {
                  suffix: "pts / $1 / day",
                  step: "0.1",
                  help,
                }),
              )}
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {field("balanceMinUsd", "Balance minimum", {
                suffix: "$",
                step: "0.5",
                help: "A part with less than this earns nothing that day.",
              })}
              {field("balanceDailyCapPoints", "Balance daily cap", {
                suffix: "pts / user / day",
                step: "100",
                help: "Most balance points one user earns in a day. 0 = no cap.",
              })}
            </div>
          </ConfigGroup>

          <ConfigGroup
            title="Prime & Ultra multipliers"
            tooltip="Applied to activity and balance points, by the tier the user had that day (the daily tier snapshot). Core earns ×1."
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
              {field("primeMultiplier", "Prime", {
                suffix: "×",
                step: "0.1",
                help: "1 = no boost.",
              })}
              {field("ultraMultiplier", "Ultra", {
                suffix: "×",
                step: "0.1",
                help: "1 = no boost.",
              })}
              <div>
                <ToggleField
                  label="Also multiply membership points"
                  value={program.multiplyMembershipPoints}
                  onChange={(value) =>
                    updateConfig(
                      "pointsProgram",
                      "multiplyMembershipPoints",
                      value,
                    )
                  }
                  disabled={saving}
                />
                <FieldHelp>
                  Off: membership points are never multiplied.
                </FieldHelp>
              </div>
              <div>
                <ToggleField
                  label="Also multiply bonuses"
                  value={program.multiplyBonusPoints}
                  onChange={(value) =>
                    updateConfig("pointsProgram", "multiplyBonusPoints", value)
                  }
                  disabled={saving}
                />
                <FieldHelp>
                  Off: first-time bonuses are never multiplied.
                </FieldHelp>
              </div>
            </div>
          </ConfigGroup>

          <ConfigGroup
            title="Referrals"
            tooltip="The referrer's share and the friend's boost are switched and sized in “Referral System — points” above; the share is worked out on the friend's points as awarded."
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {field("referralBoostWindowDays", "Friend's boost window", {
                suffix: "days after signup",
                help: "A referred friend's boost only applies for this many days after they sign up, while Season 2 is live. 0 = no limit.",
              })}
            </div>
            <FieldHelp>
              Today: referrer share{" "}
              {config.referral.recurringEnabled
                ? `${fractionToPercent(config.referral.recurringPercentage)}%`
                : "off"}
              , friend&apos;s boost{" "}
              {config.referral.boostEnabled
                ? `${fractionToPercent(config.referral.boostPercentage)}%`
                : "off"}
              .
            </FieldHelp>
          </ConfigGroup>

          <ConfigGroup
            title="First-time bonuses"
            tooltip="One-off points for a user's first-ever action, once per user per season."
          >
            <p className="mb-3 text-xs text-gray-500">
              Only for a user&apos;s first-ever action, and only when it happens
              on or after the start: someone who already had a card, deposit or
              swap before Season 2 doesn&apos;t get that bonus. 0 switches a
              bonus off.
            </p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-4">
              {BONUSES.map(({ key, label }) =>
                field(`bonuses.${key}`, label, { suffix: "pts", step: "50" }),
              )}
              {field("firstEarnDepositMinUsd", "First Earn deposit minimum", {
                suffix: "$",
                help: "What the user must hold in Earn for the First Earn deposit bonus.",
              })}
            </div>
          </ConfigGroup>

          <ConfigGroup
            title="Leaderboard"
            tooltip="Season 1 points always stay on the account as the all-time total; this only decides how the leaderboard ranks."
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <ToggleField
                  label="Rank by season points only"
                  value={program.leaderboardSeasonOnly}
                  onChange={(value) =>
                    updateConfig(
                      "pointsProgram",
                      "leaderboardSeasonOnly",
                      value,
                    )
                  }
                  disabled={saving}
                />
                <FieldHelp>
                  On: a fresh start from the season start. Off: all-time points.
                </FieldHelp>
              </div>
              <div>
                <InputField
                  label="Season 1 carry-over"
                  value={fractionToPercent(program.carryOverShare)}
                  onChange={(value) =>
                    handleNumericUpdate(
                      "pointsProgram",
                      "carryOverShare",
                      value,
                      true,
                    )
                  }
                  type="number"
                  suffix="%"
                  step="1"
                  min={0}
                  max={100}
                  disabled={saving || !program.leaderboardSeasonOnly}
                  tooltip="Shown as a percent, stored as a fraction (10% = 0.1)."
                />
                <FieldHelp>
                  Share of a user&apos;s Season 1 points counted in the season
                  ranking. 0% = everyone starts from zero.{" "}
                  <span className="text-gray-400">
                    ({boundText("carryOverShare")})
                  </span>
                </FieldHelp>
              </div>
            </div>
          </ConfigGroup>

          <button
            onClick={requestSave}
            disabled={saving || !unsaved}
            className="mt-2 inline-flex cursor-pointer items-center rounded-md bg-indigo-600 px-4 py-2 text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save className="mr-2 h-4 w-4" />
            Save Points Season 2 Config
          </button>

          <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
            <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>
                  {turningOn
                    ? `Switch ${program.seasonName || "Season 2"} on?`
                    : turningOff
                      ? `Switch ${saved?.seasonName || "Season 2"} off?`
                      : "Move the season dates?"}
                </DialogTitle>
                <DialogDescription>
                  {turningOff
                    ? "Points go back to the Season 1 rules from the moment this is saved. Points already earned stay."
                    : `Season 2 rules apply from ${formatUtc(program.startAt)}${
                        program.endAt
                          ? ` until ${formatUtc(program.endAt)}`
                          : ""
                      }.`}
                </DialogDescription>
              </DialogHeader>
              {!turningOff && (
                <ul className="space-y-1.5 text-xs text-gray-600">
                  <li>
                    From the start, the Season 1 hourly holding and card-balance
                    points stop; balances earn once a day, on the lowest balance
                    of the day.
                  </li>
                  <li>
                    Card spend, swaps, AI API spend and memberships earn at the
                    Season 2 rates, and first-time bonuses start.
                  </li>
                  <li>
                    {program.leaderboardSeasonOnly
                      ? `The leaderboard ranks season points only${
                          Number(program.carryOverShare) > 0
                            ? `, plus ${fractionToPercent(program.carryOverShare)}% of Season 1 points`
                            : ""
                        }. Season 1 points stay on every account.`
                      : "The leaderboard keeps ranking all-time points."}
                  </li>
                  <li>
                    Once the start has passed it can&apos;t be moved. The app
                    picks the change up within 5 minutes (or clear the cache).
                  </li>
                  {datesMoved && saved?.startAt && (
                    <li>Was {formatUtc(saved.startAt)}.</li>
                  )}
                </ul>
              )}
              <div className="max-h-[40vh] overflow-y-auto">
                <ChangeList
                  changes={configSectionChanges(
                    "pointsProgram",
                    saved,
                    pointsProgramPayload(program),
                  )}
                />
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setConfirmOpen(false)}
                  className="cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  onClick={() => void save(true)}
                  disabled={saving}
                  className="cursor-pointer"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {turningOn
                    ? "Switch on"
                    : turningOff
                      ? "Switch off"
                      : "Save dates"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {saved && (
            <PointsSeasonRunPanel
              saved={saved}
              draft={program}
              hasUnsaved={unsaved}
            />
          )}
        </>
      )}
    </ConfigSection>
  );
}
