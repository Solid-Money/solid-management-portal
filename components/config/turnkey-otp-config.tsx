"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Info,
  Loader2,
  RotateCcw,
  SearchCheck,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";

import { AnalyticsKpiCard } from "@/components/analytics/kpi-card";
import { FallbackNote, SourceBadge } from "@/components/config/rain-rtf-config";
import ConfirmationModal from "@/components/ui/confirmation-modal";
import {
  usePreviewTurnkeyOtp,
  useUpdateTurnkeyOtp,
} from "@/hooks/use-turnkey-otp";
import {
  buildEdit,
  criticalWarnings,
  displayValue,
  FLOW_LABEL,
  FLOWS,
  formatDuration,
  formatShare,
  olderBuildShare,
  switchShown,
  textShown,
  type TurnkeyOtpDraft,
  usageMeasured,
} from "@/lib/turnkey-otp";
import { formatNumber } from "@/lib/utils";
import type {
  TurnkeyOtpConfig,
  TurnkeyOtpPreview,
  TurnkeyOtpSetting,
  TurnkeyOtpUsage,
  TurnkeyOtpWarning,
  UpdateTurnkeyOtpSettings,
} from "@/types";

/** Whole numbers, grouped — counts of codes. */
const count = (value: number) => formatNumber(value, 0, 0);

const WARNING_STYLE: Record<TurnkeyOtpWarning["level"], string> = {
  critical: "border-red-200 bg-red-50 text-red-900",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  info: "border-gray-200 bg-gray-50 text-gray-700",
};

const WARNING_ICON: Record<TurnkeyOtpWarning["level"], React.ReactNode> = {
  critical: <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden />,
  warning: <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />,
  info: <Info className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" aria-hidden />,
};

interface TurnkeyOtpConfigEditorProps {
  config: TurnkeyOtpConfig;
}

/**
 * Sign-in codes: the email codes Turnkey sends for signup, passkey recovery
 * and email changes.
 *
 * Current app builds encrypt the code on the device before it leaves it. Older
 * builds send it as typed; while "Accept codes from older app builds" is on,
 * the server encrypts those on their behalf. The counts show how many codes
 * still arrive that way, which is what decides when the switch can go off.
 *
 * Nothing saves without a preview: "Review changes" asks the backend what the
 * edit would change and what it would put at risk, and only "Confirm and save"
 * on that preview stores it.
 */
export function TurnkeyOtpConfigEditor({ config }: TurnkeyOtpConfigEditorProps) {
  const previewMutation = usePreviewTurnkeyOtp();
  const update = useUpdateTurnkeyOtp();

  const [draft, setDraft] = useState<TurnkeyOtpDraft>({});
  // The edit the preview was made for: what "Confirm and save" sends, so the
  // operator saves exactly what they reviewed.
  const [reviewed, setReviewed] = useState<{
    edit: UpdateTurnkeyOtpSettings;
    preview: TurnkeyOtpPreview;
  } | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);

  const { edit, problems } = buildEdit(config.settings, draft);
  const hasChanges = Object.keys(edit).length > 0;
  const busy = previewMutation.isPending || update.isPending;

  const setField = (field: TurnkeyOtpSetting["field"], value: string | boolean | null) =>
    setDraft((prev) => ({ ...prev, [field]: value }));

  const review = () => {
    if (problems.length) {
      toast.error(problems.join(" "));
      return;
    }
    if (!hasChanges) {
      toast.info("Nothing to change.");
      return;
    }
    previewMutation.mutate(edit, {
      onSuccess: (preview) => {
        setAcknowledged(false);
        setReviewed({ edit, preview });
      },
      onError: (error) => toast.error(describeError(error, "Could not preview these changes.")),
    });
  };

  const confirm = () => {
    if (!reviewed) return;
    update.mutate(reviewed.edit, {
      onSuccess: () => {
        setReviewed(null);
        setDraft({});
        toast.success("Sign-in code settings saved.");
      },
      onError: (error) => toast.error(describeError(error, "Could not save these changes.")),
    });
  };

  const { usage, resolved } = config;
  const share = olderBuildShare(usage);
  // Unreadable counts arrive as zeros; show them as unknown, never as none.
  const measured = usageMeasured(usage);
  const tally = (value: number) => (measured ? count(value) : "—");
  const trend = (pick: (day: TurnkeyOtpUsage["byDay"][number]) => number) =>
    measured ? usage.byDay.map(pick) : undefined;
  const critical = reviewed ? criticalWarnings(reviewed.preview.warnings) : [];

  return (
    <div className="space-y-6">
      {!measured && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
          The code counts could not be read, so how many codes came from older app builds is
          unknown. Reload the page to try again.
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <AnalyticsKpiCard
          title="Encrypted on the device"
          value={tally(usage.totals.encrypted)}
          scope={`Codes, last ${usage.days} days`}
          sparkline={trend((day) => day.encrypted)}
        />
        <AnalyticsKpiCard
          title="From older app builds"
          value={tally(usage.totals.bridged)}
          scope="Sent as typed, accepted"
          sparkline={trend((day) => day.bridged)}
        />
        <AnalyticsKpiCard
          title="Older builds turned away"
          value={tally(usage.totals.refused)}
          scope="Sent as typed, told to update"
          sparkline={trend((day) => day.refused)}
        />
        <AnalyticsKpiCard
          title="Share from older builds"
          value={formatShare(share)}
          scope="Accepted or turned away"
        />
      </div>

      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs font-medium text-gray-500">
            <tr>
              <th className="px-4 py-2">Codes by flow, last {usage.days} days</th>
              <th className="px-4 py-2 text-right">Encrypted</th>
              <th className="px-4 py-2 text-right">Older build, accepted</th>
              <th className="px-4 py-2 text-right">Older build, turned away</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-gray-700">
            {FLOWS.map((flow) => {
              const counts = usage.byFlow[flow];
              return (
                <tr key={flow}>
                  <td className="px-4 py-2">{FLOW_LABEL[flow]}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{tally(counts.encrypted)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{tally(counts.bridged)}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{tally(counts.refused)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-gray-500">
        In force: codes from older builds{" "}
        <strong>{resolved.plaintextBridgeEnabled ? "accepted" : "turned away"}</strong>, codes last{" "}
        <strong>{formatDuration(resolved.codeSeconds)}</strong>, recovery sessions last{" "}
        <strong>{formatDuration(resolved.recoverySessionSeconds)}</strong> under{" "}
        <strong>
          {resolved.recoverySessionProfileId ? "the recovery session profile" : "no session profile"}
        </strong>
        , email template <strong>{resolved.templateId ?? "Turnkey's latest"}</strong>.
      </p>

      <div className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
        {config.settings.map((setting) => (
          <SettingRow
            key={setting.field}
            setting={setting}
            draft={draft}
            disabled={busy}
            onChange={(value) => setField(setting.field, value)}
          />
        ))}
      </div>

      {problems.length ? (
        <ul className="space-y-1 text-sm text-red-700">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      ) : null}

      <div className="flex items-center justify-end gap-3">
        {Object.keys(draft).length ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => setDraft({})}
            className="cursor-pointer text-sm text-gray-500 transition-colors hover:text-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Discard changes
          </button>
        ) : null}
        <button
          type="button"
          onClick={review}
          disabled={busy || !hasChanges || problems.length > 0}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {previewMutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <SearchCheck className="h-4 w-4" aria-hidden />
          )}
          Review changes
        </button>
      </div>

      <ConfirmationModal
        isOpen={reviewed !== null}
        title="Save sign-in code settings?"
        isDestructive={critical.length > 0}
        confirmText={update.isPending ? "Saving…" : "Confirm and save"}
        confirmDisabled={update.isPending || (critical.length > 0 && !acknowledged)}
        onCancel={() => {
          if (!update.isPending) setReviewed(null);
        }}
        onConfirm={confirm}
        message={
          reviewed ? (
            <PreviewBody
              preview={reviewed.preview}
              settings={config.settings}
              needsAcknowledgement={critical.length > 0}
              acknowledged={acknowledged}
              onAcknowledge={setAcknowledged}
            />
          ) : null
        }
      />
    </div>
  );
}

function SettingRow({
  setting,
  draft,
  disabled,
  onChange,
}: {
  setting: TurnkeyOtpSetting;
  draft: TurnkeyOtpDraft;
  disabled: boolean;
  onChange: (value: string | boolean | null) => void;
}) {
  const pendingClear = draft[setting.field] === null;

  return (
    // Anchored by field, so the admin search can link straight to a setting.
    <div id={setting.field} className="scroll-mt-24 p-4 target:bg-indigo-50/40">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-gray-900">{setting.label}</span>
            <SourceBadge setting={setting} />
            <code className="rounded bg-gray-50 px-1.5 py-0.5 text-xs text-gray-400">
              {setting.name}
            </code>
          </div>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-gray-500">
            {setting.description}
          </p>
          <FallbackNote setting={setting} />
          {pendingClear ? (
            <p className="mt-1 text-xs text-indigo-600">
              Will be cleared and fall back to{" "}
              {displayValue(setting.kind, setting.environment ?? setting.publishedDefault)}.
            </p>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <SettingControl
            setting={setting}
            draft={draft}
            disabled={disabled}
            onChange={onChange}
          />
          {setting.source === "database" ? (
            <button
              type="button"
              title="Clear this and fall back to the environment"
              aria-label={`Clear ${setting.label}`}
              disabled={disabled}
              onClick={() => onChange(null)}
              className="cursor-pointer rounded p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            </button>
          ) : (
            <span className="w-[30px]" />
          )}
        </div>
      </div>
    </div>
  );
}

function SettingControl({
  setting,
  draft,
  disabled,
  onChange,
}: {
  setting: TurnkeyOtpSetting;
  draft: TurnkeyOtpDraft;
  disabled: boolean;
  onChange: (value: string | boolean) => void;
}) {
  if (setting.kind === "switch") {
    const on = switchShown(setting, draft);
    return (
      <button
        type="button"
        aria-label={setting.label}
        aria-pressed={on}
        disabled={disabled}
        onClick={() => onChange(!on)}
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

  const value = textShown(setting, draft);

  if (setting.kind === "seconds") {
    const seconds = Number(value);
    return (
      <div className="flex items-center gap-2">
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
          className="w-28 rounded border border-gray-300 px-2 py-1.5 text-right text-xs tabular-nums focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
        />
        <span className="w-28 text-xs text-gray-500">
          s{Number.isInteger(seconds) && seconds > 0 ? ` (${formatDuration(seconds)})` : ""}
          {setting.min !== undefined && setting.max !== undefined ? (
            <span className="block text-gray-400">
              {formatDuration(setting.min)}–{formatDuration(setting.max)}
            </span>
          ) : null}
        </span>
      </div>
    );
  }

  return (
    <input
      type={setting.kind === "url" ? "url" : "text"}
      aria-label={setting.label}
      value={value}
      placeholder={setting.kind === "url" ? "https://" : "none"}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      className={`${setting.kind === "url" ? "w-80" : "w-64"} rounded border border-gray-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50`}
    />
  );
}

function PreviewBody({
  preview,
  settings,
  needsAcknowledgement,
  acknowledged,
  onAcknowledge,
}: {
  preview: TurnkeyOtpPreview;
  settings: TurnkeyOtpSetting[];
  needsAcknowledgement: boolean;
  acknowledged: boolean;
  onAcknowledge: (value: boolean) => void;
}) {
  const kindOf = (field: TurnkeyOtpSetting["field"]) =>
    settings.find((setting) => setting.field === field)?.kind ?? "text";

  return (
    <div className="space-y-4 text-sm">
      <ul className="space-y-2">
        {preview.changes.map((change) => (
          <li key={change.field} className="rounded-md border border-gray-200 p-3">
            <p className="font-medium text-gray-900">{change.label}</p>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-600">
              <span className="break-all">
                {displayValue(kindOf(change.field), change.from)}{" "}
                <span className="text-gray-400">({change.fromSource})</span>
              </span>
              <ArrowRight className="h-3 w-3 shrink-0 text-gray-400" aria-hidden />
              <span className="break-all font-medium text-gray-900">
                {displayValue(kindOf(change.field), change.to)}{" "}
                <span className="font-normal text-gray-400">({change.toSource})</span>
              </span>
            </p>
          </li>
        ))}
      </ul>

      {preview.warnings.length ? (
        <ul className="space-y-2">
          {preview.warnings.map((warning) => (
            <li
              key={`${warning.field}:${warning.message}`}
              className={`flex items-start gap-2 rounded-md border p-3 text-xs ${WARNING_STYLE[warning.level]}`}
            >
              {WARNING_ICON[warning.level]}
              <span>{warning.message}</span>
            </li>
          ))}
        </ul>
      ) : null}

      {needsAcknowledgement ? (
        <label className="flex cursor-pointer items-start gap-2 text-xs text-gray-700">
          <input
            type="checkbox"
            checked={acknowledged}
            onChange={(event) => onAcknowledge(event.target.checked)}
            className="mt-0.5"
          />
          I have read the warnings in red and want to save anyway.
        </label>
      ) : null}

      <p className="text-xs text-gray-400">
        Takes effect within 5 minutes on every server.
      </p>
    </div>
  );
}

/** The backend's own reason, which names the setting and why it was refused. */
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
