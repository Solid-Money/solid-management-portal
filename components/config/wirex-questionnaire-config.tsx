"use client";

import { useState } from "react";
import { AlertTriangle, Loader2, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";

import { AnalyticsKpiCard } from "@/components/analytics/kpi-card";
import { FallbackNote, SourceBadge } from "@/components/config/rain-rtf-config";
import { WirexQuestionnaireActions } from "@/components/config/wirex-questionnaire-actions";
import { WirexQuestionnaireDefinitionPanel } from "@/components/config/wirex-questionnaire-definition";
import { WirexQuestionnaireSubmissions } from "@/components/config/wirex-questionnaire-submissions";
import { NudgeReviewDialog } from "@/components/nudges/nudge-review-dialog";
import { useUpdateWirexQuestionnaireSettings } from "@/hooks/use-wirex-questionnaire";
import { formatNumber } from "@/lib/utils";
import {
  applyEdit,
  applyReset,
  draftValue,
  editErrors,
  editsToPayload,
  pendingChanges,
  SETTING_GROUPS,
  SETTING_NAME,
  splitStatuses,
  turnsOn,
  type WirexQuestionnaireEdits,
} from "@/lib/wirex-questionnaire";
import type {
  WirexQuestionnaireOverview,
  WirexQuestionnaireSetting,
} from "@/types";

/** Whole numbers, grouped: counts of users. */
const count = (value: number) => formatNumber(value, 0, 0);

const INPUT_CLASS =
  "rounded border border-gray-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50";

interface WirexQuestionnaireConfigProps {
  overview: WirexQuestionnaireOverview;
}

/**
 * Wirex's KYC questionnaire: Wirex requires it for every card user, new users
 * from its mandatory date and existing users within the grace period after it,
 * or Wirex blocks them.
 *
 * New applicants answer it inside the Sumsub verification, and those answers
 * are forwarded to Wirex. Existing users answer it in the app, from a notice
 * on the card screen. Everything that steers that is here: the questionnaire
 * itself (imported, never typed in code), the rollout settings, and the
 * actions an operator runs after a preview.
 */
export function WirexQuestionnaireConfigSection({
  overview,
}: WirexQuestionnaireConfigProps) {
  const update = useUpdateWirexQuestionnaireSettings();
  const [edits, setEdits] = useState<WirexQuestionnaireEdits>({});
  const [reviewing, setReviewing] = useState(false);

  const { settings: settingsBlock, definition, stats, readiness } = overview;
  const settings = settingsBlock.settings;
  const resolved = settingsBlock.resolved;
  const errors = editErrors(settings, edits);
  const changes = pendingChanges(settings, edits);
  const hasChanges = changes.length > 0;
  const hasErrors = Object.keys(errors).length > 0;
  // While a save is in flight its success handler clears the edits, so no
  // control may take a newer edit that would be lost with them.
  const saving = update.isPending;

  const switchedOn = (name: string) => turnsOn(settings, edits, name);
  const reviewWarnings = [
    switchedOn(SETTING_NAME.ENABLED) && !definition.questionnaire
      ? "No questionnaire is imported yet: switching it on does nothing until one is."
      : null,
    switchedOn(SETTING_NAME.PROMPT_ENABLED)
      ? `Every covered user who has not answered sees the notice on the card screen${
          stats ? ` (${count(stats.outstanding)} now)` : ""
        }.`
      : null,
    switchedOn(SETTING_NAME.REMINDERS_ENABLED)
      ? "Automatic reminders start with the next hourly run."
      : null,
  ].filter((warning): warning is string => warning !== null);

  const save = () => {
    update.mutate(editsToPayload(edits), {
      onSuccess: () => {
        setEdits({});
        setReviewing(false);
        toast.success("Wirex questionnaire settings saved.");
      },
    });
  };

  return (
    <div className="space-y-6">
      {stats ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <AnalyticsKpiCard
            title="Not answered"
            value={count(stats.outstanding)}
            scope="Covered users, no answers"
          />
          <AnalyticsKpiCard
            title="Sending"
            value={count(stats.counts.pending)}
            scope="Answered, not with Wirex yet"
          />
          <AnalyticsKpiCard
            title="Sent to Wirex"
            value={count(stats.counts.submitted)}
            scope="Accepted by Wirex"
          />
          <AnalyticsKpiCard
            title="Send failed"
            value={count(stats.counts.failed)}
            scope="Refused by Wirex"
          />
          <AnalyticsKpiCard
            title="To retry"
            value={count(stats.retryable)}
            scope="Failed or out of retries"
          />
        </div>
      ) : null}

      <p className="text-xs text-gray-500">
        In force: questionnaire{" "}
        <strong>{resolved.enabled ? "on" : "off"}</strong>, asking existing
        users <strong>{resolved.promptEnabled ? "on" : "off"}</strong>, deadline{" "}
        <strong>{resolved.deadline ?? "none"}</strong>, covers Wirex status{" "}
        <strong>{resolved.targetStatuses.join(", ") || "none"}</strong>,
        reminders <strong>{resolved.remindersEnabled ? "on" : "off"}</strong>.
      </p>

      {readiness.length > 0 ? (
        <ul className="space-y-1 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {readiness.map((note) => (
            <li key={note} className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              {note}
            </li>
          ))}
        </ul>
      ) : null}

      <WirexQuestionnaireDefinitionPanel definition={definition} />

      {SETTING_GROUPS.map((group) => {
        const rows = settings.filter((setting) => setting.group === group.key);
        if (rows.length === 0) return null;
        return (
          <div key={group.key} className="space-y-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">
                {group.title}
              </h3>
              <p className="text-xs text-gray-500">{group.description}</p>
            </div>
            <div className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
              {rows.map((setting) => (
                <SettingRow
                  key={setting.name}
                  setting={setting}
                  value={draftValue(setting, edits)}
                  error={errors[setting.name]}
                  disabled={saving}
                  onChange={(value) =>
                    setEdits((prev) => applyEdit(prev, setting, value))
                  }
                  onReset={() => setEdits((prev) => applyReset(prev, setting))}
                />
              ))}
            </div>
          </div>
        );
      })}

      <div className="flex items-center justify-end gap-3">
        {hasChanges ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => setEdits({})}
            className="cursor-pointer text-sm text-gray-500 transition-colors hover:text-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Discard changes
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => setReviewing(true)}
          disabled={saving || !hasChanges || hasErrors}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Save className="h-4 w-4" aria-hidden />
          )}
          Review and save
        </button>
      </div>

      <CopyPreview overview={overview} />

      <WirexQuestionnaireActions />

      {definition.questionnaire ? <WirexQuestionnaireSubmissions /> : null}

      <NudgeReviewDialog
        open={reviewing}
        onOpenChange={setReviewing}
        title="Save Wirex questionnaire settings?"
        description="These apply to the app, the Wirex sends and the reminders at once on the server that saves them, and everywhere within about 5 minutes."
        changes={changes}
        warnings={reviewWarnings}
        hideReason
        saving={saving}
        confirmLabel="Save"
        onConfirm={save}
      />
    </div>
  );
}

function SettingRow({
  setting,
  value,
  error,
  disabled,
  onChange,
  onReset,
}: {
  setting: WirexQuestionnaireSetting;
  value: string;
  error?: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onReset: () => void;
}) {
  // Copy needs the row's width; the other controls sit beside the label.
  const wide =
    setting.kind === "text" ||
    setting.kind === "longText" ||
    setting.kind === "statuses";

  const resetButton =
    setting.source === "database" ? (
      <button
        type="button"
        title="Clear this and fall back to the environment or default"
        disabled={disabled}
        onClick={onReset}
        className="cursor-pointer rounded p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden />
      </button>
    ) : (
      <span className="w-[30px]" />
    );

  return (
    <div className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-gray-900">
              {setting.label}
            </span>
            <SourceBadge setting={setting} />
            <code className="rounded bg-gray-50 px-1.5 py-0.5 text-xs text-gray-400">
              {setting.name}
            </code>
          </div>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-gray-500">
            {setting.description}
          </p>
          <FallbackNote setting={setting} />
        </div>

        {wide ? (
          resetButton
        ) : (
          <div className="flex items-center gap-2">
            <SettingControl
              setting={setting}
              value={value}
              disabled={disabled}
              onChange={onChange}
            />
            {resetButton}
          </div>
        )}
      </div>

      {wide ? (
        <div className="mt-3">
          <SettingControl
            setting={setting}
            value={value}
            disabled={disabled}
            onChange={onChange}
          />
        </div>
      ) : null}

      {error ? <p className="mt-2 text-xs text-red-700">{error}</p> : null}
    </div>
  );
}

function SettingControl({
  setting,
  value,
  disabled,
  onChange,
}: {
  setting: WirexQuestionnaireSetting;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  switch (setting.kind) {
    case "switch": {
      const on = value === "true";
      return (
        <button
          type="button"
          aria-label={setting.label}
          aria-pressed={on}
          disabled={disabled}
          onClick={() => onChange(on ? "false" : "true")}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
            on ? "bg-indigo-600" : "bg-gray-300"
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
              on ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      );
    }
    case "date":
      return (
        <input
          type="date"
          aria-label={setting.label}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className={`w-44 ${INPUT_CLASS}`}
        />
      );
    case "integer":
      return (
        <input
          type="number"
          inputMode="numeric"
          aria-label={setting.label}
          value={value}
          min={setting.min}
          max={setting.max}
          step={1}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          className={`w-28 text-right tabular-nums ${INPUT_CLASS}`}
        />
      );
    case "statuses": {
      const selected = splitStatuses(value);
      const options = setting.options ?? [];
      return (
        <div
          className="flex flex-wrap gap-1"
          role="group"
          aria-label={setting.label}
        >
          {options.map((option) => {
            const active = selected.includes(option);
            // An empty selection is not a setting: it would read as "clear the
            // override". Keep one chosen; the reset button is how to fall back.
            const lastSelected = active && selected.length === 1;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                disabled={disabled || lastSelected}
                title={
                  lastSelected
                    ? "At least one status is needed. Use reset to fall back to the environment or default."
                    : undefined
                }
                onClick={() =>
                  onChange(
                    options
                      .filter((candidate) =>
                        candidate === option
                          ? !active
                          : selected.includes(candidate),
                      )
                      .join(","),
                  )
                }
                className={`cursor-pointer rounded-full px-2.5 py-1 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  active
                    ? "bg-indigo-600 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {option}
              </button>
            );
          })}
        </div>
      );
    }
    case "longText":
      return (
        <div>
          <textarea
            aria-label={setting.label}
            value={value}
            rows={3}
            maxLength={setting.maxLength}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
            className={`w-full max-w-2xl ${INPUT_CLASS}`}
          />
          <CharacterCount value={value} max={setting.maxLength} />
        </div>
      );
    case "text":
    default:
      return (
        <div>
          <input
            type="text"
            aria-label={setting.label}
            value={value}
            maxLength={setting.maxLength}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
            className={`w-full max-w-2xl ${INPUT_CLASS}`}
          />
          <CharacterCount value={value} max={setting.maxLength} />
        </div>
      );
  }
}

function CharacterCount({ value, max }: { value: string; max?: number }) {
  if (max === undefined) return null;
  return (
    <p className="mt-1 text-xs text-gray-400">
      {value.trim().length}/{max}
    </p>
  );
}

/** The notice and the reminder as users read them with the saved settings. */
function CopyPreview({ overview }: { overview: WirexQuestionnaireOverview }) {
  const { copyPreview } = overview;
  return (
    <div className="space-y-2">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">What users see</h3>
        <p className="text-xs text-gray-500">
          With the saved settings, the deadline filled in. Save to see an edit
          here.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="text-xs font-medium text-gray-500">
            Card screen notice
          </div>
          <div className="mt-2 text-sm font-semibold text-gray-900">
            {copyPreview.promptTitle}
          </div>
          <p className="mt-1 text-sm text-gray-600">{copyPreview.promptBody}</p>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <div className="text-xs font-medium text-gray-500">Reminder push</div>
          <div className="mt-2 text-sm font-semibold text-gray-900">
            {copyPreview.reminderTitle}
          </div>
          <p className="mt-1 text-sm text-gray-600">
            {copyPreview.reminderBody}
          </p>
        </div>
      </div>
    </div>
  );
}
