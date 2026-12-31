"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";

import { FallbackNote, SourceBadge } from "@/components/config/rain-rtf-config";
import RecheckWirexDialog from "@/components/user/recheck-wirex-dialog";
import { useSettingsReview } from "@/components/settings-review/settings-review-provider";
import { Badge } from "@/components/ui/badge";
import {
  useUpdateWirexRecheckConfig,
  useWirexRecheckConfig,
} from "@/hooks/use-general-config";
import { describeApiError } from "@/lib/api";
import { layeredSettingChanges } from "@/lib/setting-changes";
import { formatDateTime } from "@/lib/utils";
import { formatWaitMinutes as formatWait } from "@/lib/wirex-recheck";
import type {
  UpdateWirexRecheckConfig,
  WirexRecheckConfig,
  WirexRecheckSetting,
} from "@/types";

type NumberField = keyof Required<UpdateWirexRecheckConfig>;

interface RowSpec {
  name: string;
  field: NumberField;
  min: number;
  max: number;
}

/** The same names and ranges the server checks against. */
const ROWS: RowSpec[] = [
  {
    name: "WIREX_RECHECK_WAITING_AFTER_MINUTES",
    field: "waitingAfterMinutes",
    min: 0,
    max: 43_200,
  },
  { name: "WIREX_RECHECK_LIST_LIMIT", field: "listLimit", min: 1, max: 500 },
];

/** "under_review" -> "Under review". */
function humanize(value: string | null | undefined): string {
  if (!value) return "—";
  const spaced = value.replace(/_/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * Waiting on Wirex, on Config → General.
 *
 * Users we registered with Wirex (their Sumsub check passed) who still have no
 * decision. Wirex can post its first update before our registration is saved
 * and never resends it, so a user can sit here while Wirex has long moved on.
 * The list is read from our records; each row previews Wirex's live answer and
 * records it on confirmation, so nobody needs engineering to unstick them.
 */
export function WirexRecheckSection() {
  const { data, error } = useWirexRecheckConfig();

  if (!data) {
    if (error) {
      return (
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Could not load the users waiting on Wirex.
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
          Could not refresh the users waiting on Wirex. Showing the last loaded
          list.
        </div>
      ) : null}
      <WirexRecheckSettings config={data} />
      <WirexWaitingList config={data} />
    </div>
  );
}

function WirexRecheckSettings({ config }: { config: WirexRecheckConfig }) {
  const update = useUpdateWirexRecheckConfig();
  const [edits, setEdits] = useState<UpdateWirexRecheckConfig>({});
  const review = useSettingsReview();
  const saving = update.isPending;
  const hasChanges = Object.keys(edits).length > 0;

  const settingFor = (name: string): WirexRecheckSetting | undefined =>
    config.settings.find((setting) => setting.name === name);

  const numberValue = (spec: RowSpec): string => {
    const edited = edits[spec.field];
    if (edited === null) return "";
    if (edited !== undefined) return String(edited);
    return settingFor(spec.name)?.effective ?? "";
  };

  const save = async () => {
    if (!hasChanges) {
      toast.info("Nothing to save.");
      return;
    }
    const confirmed = await review({
      title: "Waiting on Wirex",
      changes: layeredSettingChanges(
        config.settings,
        ROWS.map(({ name, field }) => ({ name, value: edits[field] })),
      ),
    });
    if (!confirmed) return;
    update.mutate(edits, {
      // The hook says whether it was saved, and warns of a missing audit
      // entry, even if this editor has unmounted by then.
      onSuccess: () => setEdits({}),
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
        In force: users are listed once they have waited{" "}
        <strong>{formatWait(resolved.waitingAfterMinutes)}</strong> since we
        registered them with Wirex, up to <strong>{resolved.listLimit}</strong>{" "}
        at a time, longest waiting first.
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
                <input
                  type="number"
                  min={spec.min}
                  max={spec.max}
                  step={1}
                  aria-label={setting.label}
                  value={numberValue(spec)}
                  disabled={saving}
                  onChange={(event) => {
                    const raw = event.target.value;
                    const value = Number(raw);
                    // Empty hands it back to the environment; anything that is
                    // not a whole number is ignored rather than saved. The
                    // server checks the range and says why if it refuses.
                    if (raw !== "" && !Number.isInteger(value)) return;
                    setEdits((prev) => ({
                      ...prev,
                      [spec.field]: raw === "" ? null : value,
                    }));
                  }}
                  className="w-28 rounded border border-gray-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                />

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

function WirexWaitingList({ config }: { config: WirexRecheckConfig }) {
  const { waiting, resolved } = config;
  const looping = waiting.filter((user) => user.sendsUserBackToVerify).length;

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">
          Users waiting on Wirex ({waiting.length}
          {waiting.length >= resolved.listLimit ? "+" : ""})
        </h3>
        <p className="mt-1 text-xs text-gray-500">
          Registered with Wirex after their Sumsub check passed, and still
          without a decision.{" "}
          {looping
            ? `${looping} of them ${looping === 1 ? "is" : "are"} shown "verify your identity" by the app though their check passed. `
            : ""}
          Re-check each to read what Wirex says now and bring our record up to
          date; the list itself is read from our records only.
        </p>
      </div>

      {waiting.length === 0 ? (
        <p className="rounded-md border border-gray-200 bg-gray-50 p-4 text-sm text-gray-500">
          Nobody has been waiting on Wirex longer than{" "}
          {formatWait(resolved.waitingAfterMinutes)}.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-md border border-gray-200">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500">
              <tr>
                <th className="px-3 py-2 font-medium">User</th>
                <th className="px-3 py-2 font-medium">Registered</th>
                <th className="px-3 py-2 font-medium">Waiting</th>
                <th className="px-3 py-2 font-medium">Our status</th>
                <th className="px-3 py-2 font-medium">Wirex said</th>
                <th className="px-3 py-2 font-medium" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {waiting.map((user) => (
                <tr key={user.rowId} className="align-top">
                  <td className="px-3 py-2">
                    <Link
                      href={`/users/${user.userId}`}
                      className="text-indigo-600 hover:underline"
                    >
                      {user.username ?? user.userId}
                    </Link>
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-600">
                    {user.registeredAt ? (
                      <>
                        {formatDateTime(user.registeredAt)}
                        {user.registeredAtEstimated ? (
                          <span
                            className="ml-1 text-gray-400"
                            title="Registered before the time was kept: this is when the record was created, so the registration was at this time or later."
                          >
                            (or later)
                          </span>
                        ) : null}
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-600">
                    {formatWait(user.waitingMinutes)}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    <div className="space-y-1">
                      <Badge
                        variant={
                          user.sendsUserBackToVerify ? "warning" : "muted"
                        }
                      >
                        {humanize(user.kycStatus)}
                      </Badge>
                      {user.sendsUserBackToVerify ? (
                        <p className="text-amber-700">
                          App asks them to verify again
                        </p>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-600">
                    {user.wirexVerificationStatus ?? "—"}
                    {user.heldUpdate ? (
                      <p className="mt-1 text-amber-700">
                        Held update: {user.heldUpdate.verificationStatus}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <RecheckWirexDialog
                      userId={user.userId}
                      username={user.username}
                      label="Re-check"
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
