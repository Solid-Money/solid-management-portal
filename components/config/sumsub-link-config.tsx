"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";

import { FallbackNote, SourceBadge } from "@/components/config/rain-rtf-config";
import LinkSumsubCheckDialog from "@/components/user/link-sumsub-check-dialog";
import { useSettingsReview } from "@/components/settings-review/settings-review-provider";
import { Badge } from "@/components/ui/badge";
import {
  useSumsubLinkConfig,
  useUpdateSumsubLinkConfig,
} from "@/hooks/use-general-config";
import { describeApiError } from "@/lib/api";
import { layeredSettingChanges } from "@/lib/setting-changes";
import { formatDateTime } from "@/lib/utils";
import type {
  SumsubLinkConfig,
  SumsubLinkSetting,
  UpdateSumsubLinkConfig,
} from "@/types";

const SETTING = {
  LINK_ON_SESSION: "SUMSUB_LINK_ON_SESSION",
  AUTO_FORWARD: "SUMSUB_LINK_AUTO_FORWARD",
  HOLD_RISK_LABELS: "SUMSUB_LINK_HOLD_RISK_LABELS",
  CARD_LEVELS: "SUMSUB_LINK_CARD_LEVELS",
  POA_MAX_AGE_DAYS: "SUMSUB_LINK_POA_MAX_AGE_DAYS",
} as const;

type SwitchField = "linkOnSession" | "autoForward";
type TextField = "holdRiskLabelCategories" | "cardLevels";

type RowSpec =
  | { name: string; kind: "switch"; field: SwitchField }
  | { name: string; kind: "text"; field: TextField; placeholder: string }
  | { name: string; kind: "days"; field: "proofOfAddressMaxAgeDays" };

const ROWS: RowSpec[] = [
  { name: SETTING.LINK_ON_SESSION, kind: "switch", field: "linkOnSession" },
  { name: SETTING.AUTO_FORWARD, kind: "switch", field: "autoForward" },
  {
    name: SETTING.HOLD_RISK_LABELS,
    kind: "text",
    field: "holdRiskLabelCategories",
    placeholder: "none — e.g. aml, crossCheck",
  },
  {
    name: SETTING.CARD_LEVELS,
    kind: "text",
    field: "cardLevels",
    placeholder: "the card level",
  },
  { name: SETTING.POA_MAX_AGE_DAYS, kind: "days", field: "proofOfAddressMaxAgeDays" },
];

/** "under_review" -> "Under review". */
function humanize(value: string | null | undefined): string {
  if (!value) return "—";
  const spaced = value.replace(/_/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * Existing Sumsub checks, on Config → General.
 *
 * Sumsub keeps one check per user. A Rain user who already passed it (for buy
 * crypto, say) gets that same check back when they start the move to Wirex:
 * nothing new is reviewed, no update reaches the move, and the app loops on
 * "your identity is being finalised". The settings say when the app links that
 * check by itself; the list shows the users still waiting on one, each with a
 * preview and a confirm, so nobody needs engineering to unstick them.
 */
export function SumsubLinkSection() {
  const { data, error } = useSumsubLinkConfig();

  if (!data) {
    if (error) {
      return (
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Could not load the Sumsub check settings.
        </div>
      );
    }
    return (
      <div className="flex h-32 items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-gray-400" aria-hidden />
      </div>
    );
  }
  // A failed background refresh keeps what is loaded on screen: unmounting
  // here would drop a half-made edit and close an open dialog with its
  // typed reason.
  return (
    <div className="space-y-6">
      {error ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Could not refresh the Sumsub check settings. Showing the last loaded values.
        </div>
      ) : null}
      <SumsubLinkSettings config={data} />
      <SumsubLinkCandidates config={data} />
    </div>
  );
}

function SumsubLinkSettings({ config }: { config: SumsubLinkConfig }) {
  const update = useUpdateSumsubLinkConfig();
  const [edits, setEdits] = useState<UpdateSumsubLinkConfig>({});
  const review = useSettingsReview();
  const saving = update.isPending;
  const hasChanges = Object.keys(edits).length > 0;

  const settingFor = (name: string): SumsubLinkSetting | undefined =>
    config.settings.find((setting) => setting.name === name);

  const boolValue = (name: string, field: SwitchField): boolean => {
    const edited = edits[field];
    if (edited === null) {
      // Pending reset: show what the environment (or default) will give back.
      const setting = settingFor(name);
      return (setting?.environment ?? setting?.publishedDefault) === "true";
    }
    return edited ?? settingFor(name)?.effective === "true";
  };

  const textValue = (name: string, field: TextField): string => {
    const edited = edits[field];
    if (edited === null) return "";
    return edited ?? settingFor(name)?.effective ?? "";
  };

  const daysValue = (): string => {
    const edited = edits.proofOfAddressMaxAgeDays;
    if (edited === null) return "";
    if (edited !== undefined) return String(edited);
    return settingFor(SETTING.POA_MAX_AGE_DAYS)?.effective ?? "";
  };

  const save = async () => {
    if (!hasChanges) {
      toast.info("Nothing to save.");
      return;
    }
    const confirmed = await review({
      title: "Existing Sumsub checks",
      changes: layeredSettingChanges(
        config.settings,
        ROWS.map(({ name, field }) => ({ name, value: edits[field] })),
      ),
    });
    if (!confirmed) return;
    update.mutate(edits, {
      onSuccess: () => {
        setEdits({});
        toast.success("Sumsub check settings saved.");
      },
      // The API layer has already shown the server's reason as a toast.
      onError: (err) => console.warn(describeApiError(err)),
    });
  };

  const rows = ROWS.flatMap((spec) => {
    const setting = settingFor(spec.name);
    return setting ? [{ spec, setting }] : [];
  });

  const { resolved } = config;

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-500">
        In force: linking on the app session{" "}
        <strong>{resolved.linkOnSession ? "on" : "off"}</strong>, automatic
        send to Wirex <strong>{resolved.autoForward ? "on" : "off"}</strong>,
        holds on risk labels{" "}
        <strong>
          {resolved.holdRiskLabelCategories.length
            ? resolved.holdRiskLabelCategories.join(", ")
            : "none"}
        </strong>
        , card levels{" "}
        <strong>
          {resolved.cardLevels?.join(", ") ?? "the card level"}
        </strong>
        , proof of address{" "}
        <strong>
          {resolved.proofOfAddressMaxAgeDays
            ? `up to ${resolved.proofOfAddressMaxAgeDays} days`
            : "not checked"}
        </strong>
        .
      </p>

      <div className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
        {rows.map(({ spec, setting }) => (
          <div key={setting.name} className="p-4">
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

              <div className="flex items-center gap-2">
                {spec.kind === "switch" ? (
                  (() => {
                    const on = boolValue(setting.name, spec.field);
                    return (
                      <button
                        type="button"
                        aria-label={setting.label}
                        aria-pressed={on}
                        disabled={saving}
                        onClick={() =>
                          setEdits((prev) => ({ ...prev, [spec.field]: !on }))
                        }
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
                  })()
                ) : spec.kind === "text" ? (
                  <input
                    type="text"
                    aria-label={setting.label}
                    value={textValue(setting.name, spec.field)}
                    placeholder={spec.placeholder}
                    maxLength={spec.field === "cardLevels" ? 500 : 200}
                    disabled={saving}
                    onChange={(event) =>
                      setEdits((prev) => ({
                        ...prev,
                        [spec.field]: event.target.value,
                      }))
                    }
                    className="w-56 rounded border border-gray-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                  />
                ) : (
                  <input
                    type="number"
                    min={0}
                    max={3650}
                    step={1}
                    aria-label={setting.label}
                    value={daysValue()}
                    disabled={saving}
                    onChange={(event) => {
                      const raw = event.target.value;
                      const days = Number(raw);
                      // Empty hands it back to the environment; anything that
                      // is not a whole number is ignored rather than saved.
                      if (raw !== "" && !Number.isInteger(days)) return;
                      setEdits((prev) => ({
                        ...prev,
                        proofOfAddressMaxAgeDays: raw === "" ? null : days,
                      }));
                    }}
                    className="w-24 rounded border border-gray-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                  />
                )}

                {setting.source === "database" ? (
                  <button
                    type="button"
                    title="Clear this and fall back to the environment"
                    disabled={saving}
                    onClick={() =>
                      setEdits((prev) => ({ ...prev, [spec.field]: null }))
                    }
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
        ))}
      </div>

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
          onClick={() => void save()}
          disabled={saving || !hasChanges}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Save className="h-4 w-4" aria-hidden />
          )}
          Save
        </button>
      </div>
    </div>
  );
}

function SumsubLinkCandidates({ config }: { config: SumsubLinkConfig }) {
  const { candidates } = config;

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">
          Users waiting on an existing check ({candidates.length})
        </h3>
        <p className="mt-1 text-xs text-gray-500">
          Rain users whose move to Wirex has no check of its own while another
          of their records has one, and linked approvals held for review.
          Preview each to see what Sumsub says now and what linking does; the
          list itself is read from our records only.
        </p>
      </div>

      {candidates.length === 0 ? (
        <p className="rounded-md border border-gray-200 bg-gray-50 p-4 text-sm text-gray-500">
          Nobody is waiting on an existing Sumsub check.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-md border border-gray-200">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500">
              <tr>
                <th className="px-3 py-2 font-medium">User</th>
                <th className="px-3 py-2 font-medium">Move started</th>
                <th className="px-3 py-2 font-medium">State</th>
                <th className="px-3 py-2 font-medium">Existing check</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {candidates.map((candidate) => (
                <tr key={candidate.moveRowId} className="align-top">
                  <td className="px-3 py-2">
                    <Link
                      href={`/users/${candidate.userId}`}
                      className="text-indigo-600 hover:underline"
                    >
                      {candidate.username ?? candidate.userId}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-600">
                    {candidate.moveStartedAt
                      ? formatDateTime(candidate.moveStartedAt)
                      : "—"}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {candidate.state === "held" ? (
                      <div className="space-y-1">
                        <Badge variant="warning">Held for review</Badge>
                        <ul className="list-disc pl-4 text-gray-600">
                          {candidate.holdReasons.map((hold) => (
                            <li key={hold}>{hold}</li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <Badge variant="muted">
                        {humanize(candidate.kycStatus)}
                      </Badge>
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-600">
                    {candidate.existingApplicantId ? (
                      <>
                        <span className="font-mono">
                          {candidate.existingApplicantId}
                        </span>
                        <span className="ml-1">
                          ({candidate.existingReviewAnswer ?? "no answer"},{" "}
                          {humanize(candidate.existingReviewStatus)})
                        </span>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <LinkSumsubCheckDialog
                      userId={candidate.userId}
                      username={candidate.username}
                      label="Preview"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
