"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Clock,
  Filter,
  Loader2,
  RotateCcw,
  Save,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";

import { ConfigSection, InputField, ToggleField } from "@/components/config/config-fields";
import ConfirmationModal from "@/components/ui/confirmation-modal";
import { useUpdateAddressPoisoningConfig } from "@/hooks/use-address-poisoning";
import {
  ADDRESS_POISONING_SECTIONS,
  type AddressPoisoningFieldInfo,
  diffSettings,
  withSetting,
} from "@/lib/address-poisoning";
import { formatDateTime } from "@/lib/utils";
import type {
  AddressPoisoningConfig,
  AddressPoisoningSettings,
} from "@/types/address-poisoning";

const SECTION_ICONS: Record<string, React.ReactNode> = {
  "indexer-filters": <Filter className="h-5 w-5 text-red-600" />,
  "scheduled-cleanup": <Clock className="h-5 w-5 text-amber-600" />,
  "send-screen": <Smartphone className="h-5 w-5 text-indigo-600" />,
};

/** The backend's own reason for a refused request, when it gave one. */
function describeError(error: Error, fallback: string): string {
  const message = (
    error as Error & { response?: { data?: { message?: string | string[] } } }
  ).response?.data?.message;
  if (Array.isArray(message)) return message.join(" ");
  if (typeof message === "string" && message.trim()) return message;
  return fallback;
}

/**
 * Config → Address poisoning.
 *
 * One draft, saved together after a confirmation that lists every change,
 * with the ones that weaken the protection called out. The draft is an
 * overlay — null until the first edit — so a refetch while nobody is editing
 * shows the live values. Number inputs are held as text while typed, so an
 * operator can clear a field and type a new value without it snapping back.
 */
export function AddressPoisoningConfigEditor({
  config,
}: {
  config: AddressPoisoningConfig;
}) {
  const update = useUpdateAddressPoisoningConfig();
  const [edits, setEdits] = useState<AddressPoisoningSettings | null>(null);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  // The draft as it is now, read when a save answers.
  const latestEdits = useRef(edits);
  useEffect(() => {
    latestEdits.current = edits;
  }, [edits]);

  const draft = edits ?? config.settings;
  const changes = useMemo(
    () => diffSettings(config.settings, draft, config.limits),
    [config.settings, draft, config.limits],
  );
  const hasChanges = changes.summary.length > 0 || changes.problems.length > 0;

  const setField = <K extends keyof AddressPoisoningSettings>(
    field: K,
    value: AddressPoisoningSettings[K],
  ) => setEdits((current) => withSetting(current ?? config.settings, field, value));

  const discard = () => {
    setEdits(null);
    setTyped({});
  };

  const restoreDefaults = () => {
    setEdits({ ...config.defaults });
    setTyped({});
  };

  const commit = () => {
    if (!changes.payload) return;
    // Each edit makes a new draft object, so an edit made while the save is
    // in flight leaves `edits` pointing elsewhere: keep that one, and clear
    // only the draft this request carried.
    const submitted = edits;
    update.mutate(changes.payload, {
      onSuccess: () => {
        if (latestEdits.current === submitted) discard();
        toast.success(
          "Address-poisoning settings saved. Servers apply them within 5 minutes; apps on their next load.",
        );
      },
      onError: (error) =>
        toast.error(describeError(error, "The settings were not saved.")),
    });
  };

  const renderField = (info: AddressPoisoningFieldInfo) => {
    const value = draft[info.field];
    const changed = value !== config.settings[info.field];
    const range = config.limits[info.field];
    return (
      <div
        key={info.field}
        className={`rounded-md border p-4 ${
          changed ? "border-indigo-300 bg-indigo-50/40" : "border-gray-200"
        }`}
      >
        {info.kind === "boolean" ? (
          <ToggleField
            label={info.label}
            value={value as boolean}
            onChange={(next) =>
              setField(info.field, next as AddressPoisoningSettings[typeof info.field])
            }
          />
        ) : (
          <InputField
            label={info.label}
            type="number"
            min={range?.min}
            max={range?.max}
            step="1"
            suffix={
              range ? `${info.unit ?? ""} (${range.min}–${range.max})` : info.unit
            }
            value={typed[info.field] ?? String(value)}
            onChange={(text) => {
              setTyped((current) => ({ ...current, [info.field]: text }));
              const parsed = text.trim() === "" ? Number.NaN : Number(text);
              setField(
                info.field,
                parsed as AddressPoisoningSettings[typeof info.field],
              );
            }}
          />
        )}
        <p className="mt-2 text-xs text-gray-500">{info.description}</p>
        {changed ? (
          <p className="mt-1 text-xs text-indigo-700">
            Saved:{" "}
            {info.kind === "boolean"
              ? config.settings[info.field]
                ? "on"
                : "off"
              : String(config.settings[info.field])}
            {" · "}Default:{" "}
            {info.kind === "boolean"
              ? config.defaults[info.field]
                ? "on"
                : "off"
              : String(config.defaults[info.field])}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-24">
      {ADDRESS_POISONING_SECTIONS.map((section) => (
        <ConfigSection
          key={section.id}
          id={section.id}
          title={section.title}
          description={section.description}
          icon={SECTION_ICONS[section.id]}
          defaultOpen
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {section.fields.map(renderField)}
          </div>
          {section.id === "indexer-filters" ? (
            <p className="mt-4 text-sm text-gray-600">
              Rows already in customers&apos; Activity are not changed here.{" "}
              <Link
                href="/scripts#poisoned-activity-cleanup"
                className="text-indigo-700 underline"
              >
                Preview and hide them in Scripts → Poisoned activity
              </Link>
              .
            </p>
          ) : null}
        </ConfigSection>
      ))}

      {changes.problems.length > 0 ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden />
          <ul className="space-y-1">
            {changes.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <p className="text-sm text-gray-600">
            {changes.summary.length > 0
              ? `${changes.summary.length} unsaved change${
                  changes.summary.length === 1 ? "" : "s"
                }`
              : config.lastUpdate
                ? `Last changed ${formatDateTime(config.lastUpdate.at)}${
                    config.lastUpdate.by ? ` by ${config.lastUpdate.by}` : ""
                  }`
                : "Using the shipped defaults"}
          </p>
          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={restoreDefaults}
              className="inline-flex cursor-pointer items-center gap-1 text-sm text-gray-500 transition-colors hover:text-gray-700"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              Defaults
            </button>
            {hasChanges ? (
              <button
                type="button"
                onClick={discard}
                className="cursor-pointer text-sm text-gray-500 transition-colors hover:text-gray-700"
              >
                Discard changes
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setConfirming(true)}
              disabled={update.isPending || !changes.payload}
              className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {update.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Save className="h-4 w-4" aria-hidden />
              )}
              Review and save
            </button>
          </div>
        </div>
      </div>

      <ConfirmationModal
        isOpen={confirming}
        title="Save these address-poisoning changes?"
        isDestructive={changes.risky.length > 0}
        confirmText="Save changes"
        confirmDisabled={!changes.payload || update.isPending}
        onCancel={() => setConfirming(false)}
        onConfirm={() => {
          setConfirming(false);
          commit();
        }}
        message={
          <div className="space-y-3 text-sm">
            <ul className="list-disc space-y-1 pl-5">
              {changes.summary.map((line) => (
                <li
                  key={line}
                  className={changes.risky.includes(line) ? "text-red-700" : ""}
                >
                  {line}
                </li>
              ))}
            </ul>
            {changes.risky.length > 0 ? (
              <p className="font-medium text-red-700">
                The changes in red weaken the protection against address
                poisoning.
              </p>
            ) : null}
            <p className="text-gray-500">
              Servers apply them within 5 minutes; apps on their next load of
              the setting. Rows already stored are not changed.
            </p>
          </div>
        }
      />
    </div>
  );
}
