"use client";

import { useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";

import { Checkbox } from "@/components/ui/checkbox";
import ConfirmationModal from "@/components/ui/confirmation-modal";
import { useAppVersionConfig, useUpdateAppVersionConfig } from "@/hooks/use-app-version";
import { describeApiError } from "@/lib/api";
import {
  type AppPlatform,
  type AppVersionConfig,
  describeMinimumChange,
  type MinimumChange,
  parseMinimumInput,
  PLATFORM_LABEL,
  planMinimumChange,
  planStatus,
  reviewAfterRead,
  STORE_NAME,
  type UpdateAppVersion,
} from "@/lib/app-version";

/**
 * Minimum app version, on Config → General: the oldest iOS and Android build
 * allowed to run. Below it the app shows only "Update Solid" with a button to
 * the store. For builds an over-the-air update can't reach.
 *
 * Only builds that contain the gate (from the release after it shipped)
 * honour it; older ones ignore it. A minimum above what the store offers
 * locks those users out, so raising one asks the admin to confirm the version
 * is live in that store first.
 */
export function MinAppVersionSection() {
  const { data, error } = useAppVersionConfig();

  if (!data) {
    if (error) {
      return (
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Could not load the minimum app version.
        </div>
      );
    }
    return (
      <div className="flex h-24 items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-gray-400" aria-hidden />
      </div>
    );
  }
  return <MinAppVersionForm config={data} />;
}

function MinAppVersionForm({ config }: { config: AppVersionConfig }) {
  const update = useUpdateAppVersionConfig();
  const [drafts, setDrafts] = useState<Partial<Record<AppPlatform, string>>>({});
  const [pending, setPending] = useState<{
    changes: MinimumChange[];
    update: UpdateAppVersion;
  } | null>(null);
  const [checkedStores, setCheckedStores] = useState(false);
  const [moved, setMoved] = useState(false);
  const saving = update.isPending;

  // Another admin's save, read while the confirmation is open, can make it a
  // different change from the one reviewed (a lowering into a raise that
  // needs the store check). The review is dropped then, during this render,
  // and Save plans again against what is stored now. The note is for a
  // minimum that moved elsewhere; one already at the reviewed target needs
  // none, as "Now" shows it.
  const kept = saving ? pending : reviewAfterRead(pending, config);
  if (pending && kept !== pending) {
    setMoved(planStatus(config, pending.changes) === "moved");
    setPending(kept);
  }

  const valueFor = (platform: AppPlatform) =>
    drafts[platform] ?? config.minimum[platform] ?? "";
  const problemFor = (platform: AppPlatform) => {
    const draft = drafts[platform];
    if (draft === undefined) return null;
    const parsed = parseMinimumInput(draft);
    return parsed.ok ? null : parsed.message;
  };

  const review = () => {
    const plan = planMinimumChange(config, drafts);
    if (!plan.ok) {
      toast.error(`${PLATFORM_LABEL[plan.platform]}: ${plan.message}`);
      return;
    }
    if (plan.changes.length === 0) {
      toast.info("Nothing to save.");
      return;
    }
    setCheckedStores(false);
    setMoved(false);
    setPending({ changes: plan.changes, update: plan.update });
  };

  const save = () => {
    if (!pending || planStatus(config, pending.changes) !== "holds") return;
    update.mutate(pending.update, {
      onSuccess: () => {
        setDrafts({});
        setPending(null);
        toast.success("Minimum app version saved. Apps pick it up within a minute.");
      },
      // The API layer has already shown the server's reason as a toast.
      onError: (err) => console.warn(describeApiError(err)),
    });
  };

  const raising = pending?.changes.filter((change) => change.blocksMore) ?? [];

  return (
    <div className="space-y-4">
      <p className="text-xs leading-relaxed text-gray-500">
        Builds below the minimum show only &ldquo;Update Solid&rdquo;, with a button to the
        store. Leave a platform empty for no minimum. Only builds released after the gate shipped
        honour this; older builds ignore it. Web is never blocked.
      </p>

      <div className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
        {(["ios", "android"] as const).map((platform) => {
          const problem = problemFor(platform);
          return (
            <div key={platform} className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div className="min-w-0 flex-1">
                <span className="text-sm font-medium text-gray-900">
                  {PLATFORM_LABEL[platform]}
                </span>
                <p className="mt-1 text-xs text-gray-500">
                  Now: {config.minimum[platform] ?? "no minimum"}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={`Minimum ${PLATFORM_LABEL[platform]} version`}
                  placeholder="none — e.g. 2.2.2"
                  value={valueFor(platform)}
                  disabled={saving}
                  onChange={(event) =>
                    setDrafts((current) => ({ ...current, [platform]: event.target.value }))
                  }
                  className="w-40 rounded border border-gray-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                />
                {problem ? <span className="text-xs text-red-600">{problem}</span> : null}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-end gap-3">
        {moved ? (
          <p className="text-xs text-amber-700" role="status">
            The minimum was changed while you were reviewing. Check &ldquo;Now&rdquo; and save
            again.
          </p>
        ) : null}
        <button
          type="button"
          onClick={review}
          disabled={saving || Object.keys(drafts).length === 0}
          className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Save className="h-4 w-4" aria-hidden />
          )}
          Save
        </button>
      </div>

      <ConfirmationModal
        isOpen={pending !== null}
        title="Change the minimum app version?"
        isDestructive={raising.length > 0}
        confirmText={saving ? "Saving…" : "Save"}
        confirmDisabled={saving || (raising.length > 0 && !checkedStores)}
        onCancel={() => setPending(null)}
        onConfirm={save}
        message={
          <div className="space-y-3 text-sm">
            <ul className="list-disc space-y-1 pl-5">
              {pending?.changes.map((change) => (
                <li key={change.platform}>{describeMinimumChange(change)}</li>
              ))}
            </ul>
            {raising.length > 0 ? (
              <label className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
                <Checkbox
                  checked={checkedStores}
                  onCheckedChange={(checked) => setCheckedStores(checked === true)}
                  className="mt-0.5"
                />
                <span>
                  {raising
                    .map((change) => `${change.to} is live in ${STORE_NAME[change.platform]}`)
                    .join(", and ")}
                  . A minimum the store doesn&apos;t offer yet locks those users out.
                </span>
              </label>
            ) : null}
          </div>
        }
      />
    </div>
  );
}
