"use client";

import { ReactNode, useState } from "react";
import { UseMutationResult } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

import { WalletTreasurySettings } from "@/types";

type Save = UseMutationResult<
  WalletTreasurySettings,
  Error,
  Partial<WalletTreasurySettings>,
  unknown
>;

/**
 * Every number that decides how the Treasury page judges a wallet and when
 * Slack hears about it.
 *
 * They are settings rather than constants because none of them is a property
 * of the code. How many days of cover is "urgent", or how much a wallet should
 * carry, depends on how fast this team can actually move money — which
 * exchange, whose approval, what time zone — and how often an alert is welcome
 * depends on who is reading the channel. Both were discovered to be wrong only
 * once the alerts were live, and neither should need a deploy to correct.
 *
 * Only red reaches Slack: a token is red at or under "Critical at", yellow at
 * or under "Low at", and nothing short of red is ever sent.
 */
export default function AlertSettings({
  settings,
  save,
}: {
  settings?: WalletTreasurySettings;
  save: Save;
}) {
  return (
    <div
      id="wallet-alert-settings"
      className="flex flex-col items-end gap-1.5 text-xs text-gray-600"
    >
      <SettingGroup label="Colours">
        <NumberSetting
          label="Critical (red) at"
          suffix="days"
          value={settings?.criticalDays}
          step={0.5}
          min={0.25}
          max={30}
          title="Days of cover at or below which a token is red and critical. The only level that reaches Slack. Must be below Low."
          onCommit={(criticalDays) => save.mutate({ criticalDays })}
          saving={save.isPending}
        />
        <NumberSetting
          label="Low (yellow) at"
          suffix="days"
          value={settings?.lowDays}
          step={0.5}
          min={0.5}
          max={60}
          title="Days of cover at or below which a token is yellow: fund it this week. Shown on the page; never sent to Slack."
          onCommit={(lowDays) => save.mutate({ lowDays })}
          saving={save.isPending}
        />
        <NumberSetting
          label="No cost yet: red under"
          suffix="% of threshold"
          value={settings?.configuredCriticalPercent}
          step={1}
          min={1}
          max={99}
          integer
          title="For a token whose daily cost has not been measured yet, so there are no days of cover to judge: red below this share of its fixed threshold, yellow between it and the threshold."
          onCommit={(configuredCriticalPercent) =>
            save.mutate({ configuredCriticalPercent })
          }
          saving={save.isPending}
        />
      </SettingGroup>
      <SettingGroup label="Cover">
        <NumberSetting
          label="Floor"
          suffix="days"
          value={settings?.floorDays}
          step={0.5}
          min={0.5}
          max={60}
          title="Days of measured cost every wallet should hold at least. 'Send at least' is sized to reach it. A minimum set on a token with the pencil can only raise it."
          onCommit={(floorDays) => save.mutate({ floorDays })}
          saving={save.isPending}
        />
        <NumberSetting
          label="Target"
          suffix="days"
          value={settings?.targetDays}
          step={1}
          min={1}
          max={120}
          title="Days of measured cost a refill brings a wallet back up to. Must be above the floor."
          onCommit={(targetDays) => save.mutate({ targetDays })}
          saving={save.isPending}
        />
        <NumberSetting
          label="Heads-up within"
          suffix="days"
          value={settings?.headsUpDays}
          step={1}
          min={1}
          max={60}
          title="A healthy token heading for its floor within this many days gets a heads-up note, and its runway turns amber. Never red, never sent to Slack."
          onCommit={(headsUpDays) => save.mutate({ headsUpDays })}
          saving={save.isPending}
        />
      </SettingGroup>
      <SettingGroup label="Slack">
        <NumberSetting
          label="Alert at most every"
          suffix="min"
          value={settings?.alertIntervalMinutes}
          step={15}
          min={15}
          max={1440}
          integer
          title="The shortest gap between two Slack digests of critical tokens. The check runs every 15 minutes, so that is as fast as this goes."
          onCommit={(alertIntervalMinutes) =>
            save.mutate({ alertIntervalMinutes })
          }
          saving={save.isPending}
        />
      </SettingGroup>
    </div>
  );
}

/** One labelled row of settings, so seven numbers read as three decisions. */
function SettingGroup({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
      <span className="font-medium uppercase tracking-wide text-gray-400">
        {label}
      </span>
      {children}
    </div>
  );
}

function NumberSetting({
  label,
  suffix,
  value,
  step,
  min,
  max,
  title,
  onCommit,
  saving,
  integer = false,
}: {
  label: string;
  suffix: string;
  value?: number;
  step: number;
  min: number;
  max: number;
  title: string;
  onCommit: (value: number) => void;
  saving: boolean;
  /** Whole numbers only, as the API requires for this setting. */
  integer?: boolean;
}) {
  /**
   * Null except while somebody is typing.
   *
   * Derived rather than synced from the server value in an effect, which is
   * the same thing said in one fewer place: with no draft the field simply
   * shows what the server last said, so an answer arriving mid-edit cannot
   * overwrite what is being entered, and a save needs no reconciliation after
   * it lands.
   */
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value?.toString() ?? "";

  /** Committed on blur and on Enter, never per keystroke: each save is a write and an audit row. */
  const commit = () => {
    if (draft === null) return;
    const parsed = Number.parseFloat(draft);
    setDraft(null);
    if (!Number.isFinite(parsed) || parsed < min || parsed > max) return;
    if (integer && !Number.isInteger(parsed)) return;
    if (parsed === value) return;
    onCommit(parsed);
  };

  return (
    <label className="flex items-center gap-1.5" title={title}>
      <span>{label}</span>
      <input
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        max={max}
        value={shown}
        disabled={saving || value === undefined}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") setDraft(null);
        }}
        className="w-16 rounded border-gray-300 px-1 py-0.5 text-right text-xs shadow-sm focus:border-indigo-500 focus:ring-indigo-500 disabled:opacity-50"
      />
      <span className="text-gray-500">{suffix}</span>
      {saving && <Loader2 className="h-3 w-3 animate-spin" />}
    </label>
  );
}
