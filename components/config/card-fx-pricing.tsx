"use client";

import { isAxiosError } from "axios";
import { AlertTriangle, Loader2 } from "lucide-react";
import { RefObject, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  useCardFxPricing,
  useCardFxPricingHistory,
  useConfirmCardFxPricing,
  usePreviewCardFxPricing,
} from "@/hooks/use-card-fx-pricing";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  describeFxFrom,
  describeFxValue,
  fractionToPercent,
  isTrackFromDay,
  percentToFraction,
  todayUtc,
  proposedTrackFrom,
  trackFromDay,
} from "@/lib/card-fx-pricing";
import { formatUsd } from "@/lib/deposit-fee-tier-pricing";
import { sameDraft } from "@/lib/editor-draft";
import { previewSection, returnFocusAfterPreview } from "@/lib/preview-focus";
import {
  CARD_FX_TIER_KEYS,
  CardFxPricingMode,
  CardFxPricingPreview,
  CardFxPricingSettings,
  CardFxPricingView,
  CardFxTierKey,
} from "@/types/card-fx-pricing";

const MODES: { value: CardFxPricingMode; label: string; help: string }[] = [
  {
    value: "on",
    label: "On",
    help: "Users pay Visa's price at the market rate plus their tier's fee, charged at settle. The tier screen quotes these rates.",
  },
  {
    value: "shadow",
    label: "Shadow",
    help: "Recorded only: the FX ledger shows what each tier would pay, and users keep paying Wirex's rate.",
  },
  {
    value: "off",
    label: "Off",
    help: "Nothing is recorded and users pay Wirex's rate.",
  },
];

interface Draft {
  mode: CardFxPricingMode;
  rates: Record<CardFxTierKey, string>;
  guard: string;
  chargeGuard: string;
  trackFrom: string;
}

function draftFrom(settings: CardFxPricingSettings): Draft {
  return {
    mode: settings.mode,
    rates: {
      tier1: fractionToPercent(settings.rates.tier1),
      tier2: fractionToPercent(settings.rates.tier2),
      tier3: fractionToPercent(settings.rates.tier3),
    },
    guard: fractionToPercent(settings.guardThreshold),
    chargeGuard: fractionToPercent(settings.chargeGuardThreshold),
    // A cutoff stored at an exact instant is edited as its day.
    trackFrom: trackFromDay(settings.trackFrom),
  };
}

const sameSettings = (a: CardFxPricingSettings, b: CardFxPricingSettings) =>
  a.mode === b.mode &&
  CARD_FX_TIER_KEYS.every((t) => a.rates[t] === b.rates[t]) &&
  a.guardThreshold === b.guardThreshold &&
  a.chargeGuardThreshold === b.chargeGuardThreshold &&
  a.trackFrom === b.trackFrom;

/**
 * Wirex card FX tier pricing (`card_fees.fx_pricing.*`): the mode, each
 * tier's FX fee, the two guards and the ledger's start date.
 *
 * Saving is two steps, as on the Deposit fees page: Preview asks the backend
 * what would change and what the last 30 days would have charged, and returns
 * a fingerprint of the proposal and of what is stored; Confirm saves only
 * that, and is refused if anything changed since.
 */
export default function CardFxPricingSection() {
  const { data: view, isPending, isFetching, refetch } = useCardFxPricing();

  if (isPending) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
      </div>
    );
  }
  // No data and not loading: the load failed. (A failed background refetch
  // keeps the editor on the values it has.)
  if (!view) {
    return (
      <LoadFailed
        what="Card FX pricing could not be loaded, so it cannot be shown or changed."
        retrying={isFetching}
        onRetry={() => void refetch()}
      />
    );
  }
  // A save (here or elsewhere) remounts the editor on the new values.
  return (
    <CardFxPricingEditor
      key={JSON.stringify(view.settings)}
      view={view}
      onConflict={() => void refetch()}
    />
  );
}

export function LoadFailed({
  what,
  retrying,
  onRetry,
}: {
  what: string;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
    >
      <span>{what}</span>
      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        className="inline-flex items-center gap-2 rounded-md border border-red-300 bg-white px-3 py-1 text-sm font-medium text-red-800 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
      >
        {retrying ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Retry
      </button>
    </div>
  );
}

function CardFxPricingEditor({
  view,
  onConflict,
}: {
  view: CardFxPricingView;
  onConflict: () => void;
}) {
  const disabled = !view.canEdit;
  const { bounds } = view;
  const [draft, setDraft] = useState<Draft>(() => draftFrom(view.settings));
  const [preview, setPreview] = useState<CardFxPricingPreview | null>(null);
  const previewMutation = usePreviewCardFxPricing();
  const previewButton = useRef<HTMLButtonElement>(null);
  const today = todayUtc();

  const parsed = useMemo(() => {
    const errors: Partial<Record<string, string>> = {};
    const rates = {} as Record<CardFxTierKey, number>;
    for (const tier of CARD_FX_TIER_KEYS) {
      const rate = percentToFraction(draft.rates[tier]);
      if (rate === null || rate >= bounds.maxFeeRateExclusive) {
        errors[tier] = `From 0% to under ${fractionToPercent(bounds.maxFeeRateExclusive)}%`;
      }
      rates[tier] = rate ?? 0;
    }
    const guard = percentToFraction(draft.guard);
    if (guard === null || guard <= 0 || guard > bounds.maxGuardThreshold) {
      errors.guard = `Above 0% and at most ${fractionToPercent(bounds.maxGuardThreshold)}%`;
    }
    const chargeGuard = percentToFraction(draft.chargeGuard);
    if (
      chargeGuard === null ||
      chargeGuard <= 0 ||
      chargeGuard > bounds.maxChargeGuardThreshold
    ) {
      errors.chargeGuard = `Above 0% and at most ${fractionToPercent(bounds.maxChargeGuardThreshold)}%`;
    }
    // Left on its day, the stored cutoff is sent as it is (an exact instant
    // included), and the backend does not check it as a new one either.
    const trackFrom = proposedTrackFrom(draft.trackFrom, view.settings.trackFrom);
    if (
      trackFrom !== view.settings.trackFrom &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(draft.trackFrom) ||
        draft.trackFrom < bounds.minTrackFrom ||
        draft.trackFrom > today)
    ) {
      errors.trackFrom = `A date from ${bounds.minTrackFrom} to today`;
    }
    const settings: CardFxPricingSettings = {
      mode: draft.mode,
      rates,
      guardThreshold: guard ?? view.settings.guardThreshold,
      chargeGuardThreshold: chargeGuard ?? view.settings.chargeGuardThreshold,
      trackFrom,
    };
    return {
      settings,
      errors,
      dirty: !sameSettings(settings, view.settings),
    };
  }, [draft, bounds, view.settings, today]);

  // Discard compares the inputs as typed: an emptied guard falls back to the
  // saved value in `parsed`, yet its input still needs clearing.
  const edited = useMemo(
    () => !sameDraft(draft, draftFrom(view.settings)),
    [draft, view.settings],
  );
  const hasErrors = Object.keys(parsed.errors).length > 0;
  const fallbacks = view.fields.filter((f) => f.fallback);
  const exactTrackFrom = !isTrackFromDay(view.settings.trackFrom);
  // Saving also rewrites what the engine cannot read, so that is worth a save
  // with nothing edited.
  const canPreview = (parsed.dirty || fallbacks.length > 0) && !hasErrors;

  const runPreview = async () => {
    try {
      setPreview(
        await previewMutation.mutateAsync({ settings: parsed.settings }),
      );
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 409) onConflict();
    }
  };

  const inputClass = (error?: string) =>
    `w-24 rounded-md border px-2 py-1 text-sm disabled:bg-gray-50 ${
      error ? "border-red-400" : "border-gray-300"
    }`;

  return (
    <div className="space-y-5">
      <div className="rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
        <p>
          Wirex card purchases in another currency are priced at Visa&apos;s
          rate plus the tier&apos;s FX fee below, which replaces Wirex&apos;s
          own fee. The app&apos;s tier screen quotes these rates while mode is
          on. Every server picks a save up within {view.propagationMinutes}{" "}
          minutes.
        </p>
        <p className="mt-1">
          The &quot;FX Conversion&quot; fee above is a separate charge on top
          of this one: keep it at 0 for Wirex, or a tier pays more than its
          tier screen says.
        </p>
      </div>

      {disabled ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          You can view FX pricing but not change it. Editing is limited to the
          admins in CARD_FX_PRICING_ADMIN_EMAILS (or DEPOSIT_FEE_ADMIN_EMAILS
          while that is unset).
        </div>
      ) : null}

      {fallbacks.length > 0 ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {fallbacks.map((f) => (
            <p key={f.field}>
              {f.label}: the stored value &quot;{f.stored}&quot; cannot be
              read, so the safe fallback shown here is in use. Saving writes a
              readable value.
            </p>
          ))}
        </div>
      ) : null}

      {exactTrackFrom ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Track from is stored as the exact time {view.settings.trackFrom},
          which this editor shows as its day. Saving keeps that time while the
          day is left as it is; another day starts at its UTC midnight.
        </div>
      ) : null}

      <div>
        <span className="block text-sm font-medium text-gray-700">Mode</span>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {MODES.map((mode) => (
            <label
              key={mode.value}
              className={`flex cursor-pointer gap-2 rounded-md border px-3 py-2 text-sm ${
                draft.mode === mode.value
                  ? "border-indigo-500 bg-indigo-50"
                  : "border-gray-200"
              } ${disabled ? "cursor-not-allowed opacity-70" : ""}`}
            >
              <input
                type="radio"
                name="card-fx-mode"
                value={mode.value}
                checked={draft.mode === mode.value}
                disabled={disabled}
                onChange={() => setDraft((d) => ({ ...d, mode: mode.value }))}
                className="mt-1"
              />
              <span>
                <span className="font-medium text-gray-900">{mode.label}</span>
                <span className="block text-xs text-gray-500">{mode.help}</span>
              </span>
            </label>
          ))}
        </div>
      </div>

      <div>
        <span className="block text-sm font-medium text-gray-700">
          FX fee by tier
        </span>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          {CARD_FX_TIER_KEYS.map((tier) => {
            const rate = parsed.settings.rates[tier];
            return (
              <div key={tier}>
                <label className="block text-sm text-gray-600">
                  {view.tierLabels[tier]}
                </label>
                <div className="mt-1 flex items-center gap-1">
                  <input
                    aria-label={`${view.tierLabels[tier]} FX fee in percent`}
                    value={draft.rates[tier]}
                    disabled={disabled}
                    inputMode="decimal"
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        rates: { ...d.rates, [tier]: e.target.value },
                      }))
                    }
                    className={inputClass(parsed.errors[tier])}
                  />
                  <span className="text-gray-500">%</span>
                </div>
                {parsed.errors[tier] ? (
                  <p className="mt-1 text-xs text-red-600">
                    {parsed.errors[tier]}
                  </p>
                ) : rate > bounds.warnFeeRate ? (
                  <p className="mt-1 text-xs text-amber-700">
                    Above {fractionToPercent(bounds.warnFeeRate)}%
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-gray-500">
                    {formatUsd(100 * rate)} on a $100 purchase
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className="block text-sm text-gray-600">Ledger guard</label>
          <div className="mt-1 flex items-center gap-1">
            <input
              aria-label="Ledger guard in percent"
              value={draft.guard}
              disabled={disabled}
              inputMode="decimal"
              onChange={(e) => setDraft((d) => ({ ...d, guard: e.target.value }))}
              className={inputClass(parsed.errors.guard)}
            />
            <span className="text-gray-500">%</span>
          </div>
          <p
            className={`mt-1 text-xs ${parsed.errors.guard ? "text-red-600" : "text-gray-500"}`}
          >
            {parsed.errors.guard ??
              "A market rate further than this from Wirex's is not trusted: the ledger prices that row at Wirex's rate."}
          </p>
        </div>
        <div>
          <label className="block text-sm text-gray-600">Charge guard</label>
          <div className="mt-1 flex items-center gap-1">
            <input
              aria-label="Charge guard in percent"
              value={draft.chargeGuard}
              disabled={disabled}
              inputMode="decimal"
              onChange={(e) =>
                setDraft((d) => ({ ...d, chargeGuard: e.target.value }))
              }
              className={inputClass(parsed.errors.chargeGuard)}
            />
            <span className="text-gray-500">%</span>
          </div>
          <p
            className={`mt-1 text-xs ${parsed.errors.chargeGuard ? "text-red-600" : "text-gray-500"}`}
          >
            {parsed.errors.chargeGuard ??
              "In mode on, a purchase whose market rate is further than this from Wirex's is charged Wirex's rate instead. It compares rates, not the fee."}
          </p>
        </div>
        <div>
          <label className="block text-sm text-gray-600">Track from</label>
          <input
            type="date"
            aria-label="Track from"
            value={draft.trackFrom}
            min={bounds.minTrackFrom}
            max={today}
            disabled={disabled}
            onChange={(e) =>
              setDraft((d) => ({ ...d, trackFrom: e.target.value }))
            }
            className={`mt-1 rounded-md border px-2 py-1 text-sm disabled:bg-gray-50 ${
              parsed.errors.trackFrom ? "border-red-400" : "border-gray-300"
            }`}
          />
          <p
            className={`mt-1 text-xs ${parsed.errors.trackFrom ? "text-red-600" : "text-gray-500"}`}
          >
            {parsed.errors.trackFrom ??
              "The FX ledger records settlements from this day. Changing it re-prices the ledger from the new day."}
          </p>
        </div>
      </div>

      {!disabled ? (
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={() => setDraft(draftFrom(view.settings))}
            disabled={!edited}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
          >
            Discard
          </button>
          <button
            ref={previewButton}
            type="button"
            onClick={runPreview}
            disabled={!canPreview || previewMutation.isPending}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            {previewMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : null}
            Preview changes
          </button>
        </div>
      ) : null}

      <CardFxPricingHistory />

      {preview ? (
        <CardFxPricingPreviewDialog
          preview={preview}
          labels={view.tierLabels}
          propagationMinutes={view.propagationMinutes}
          returnFocusTo={previewButton}
          onDone={() => setPreview(null)}
          onConflict={() => {
            setPreview(null);
            onConflict();
          }}
        />
      ) : null}
    </div>
  );
}

function CardFxPricingPreviewDialog({
  preview,
  labels,
  propagationMinutes,
  returnFocusTo,
  onDone,
  onConflict,
}: {
  preview: CardFxPricingPreview;
  labels: Record<CardFxTierKey, string>;
  propagationMinutes: number;
  /** The Preview button that opened this dialog. */
  returnFocusTo: RefObject<HTMLButtonElement | null>;
  onDone: () => void;
  onConflict: () => void;
}) {
  const [note, setNote] = useState("");
  const confirm = useConfirmCardFxPricing();
  // Saved, or refused as stale: either way the editor reloads and remounts.
  const reloading = useRef(false);
  // The section card around the editor, taken while the Preview button is on
  // the page: a reload can remount the editor, and null that ref, before
  // Radix returns focus.
  const section = useRef<HTMLElement | null>(null);
  useEffect(() => {
    section.current = previewSection(returnFocusTo.current);
  }, [returnFocusTo]);
  const delta =
    preview.impact.totalProposedFeeUsd - preview.impact.totalCurrentFeeUsd;

  const handleConfirm = async () => {
    try {
      await confirm.mutateAsync({
        settings: preview.proposed,
        previewHash: preview.previewHash,
        note: note.trim() || undefined,
      });
      toast.success("Card FX pricing saved", {
        description: `Every server picks it up within ${propagationMinutes} minutes.`,
      });
      reloading.current = true;
      onDone();
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 409) {
        reloading.current = true;
        onConflict();
      }
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        // Escape, the overlay and the close button, but not mid-save.
        if (!open && !confirm.isPending) onDone();
      }}
    >
      <DialogContent
        className="flex max-h-[90vh] flex-col gap-0 overflow-hidden bg-white p-0 sm:max-w-3xl"
        onCloseAutoFocus={(event) => {
          // Radix would focus a DialogTrigger, and Preview is not one.
          event.preventDefault();
          returnFocusAfterPreview(
            returnFocusTo.current,
            reloading.current,
            section.current,
          );
        }}
      >
        <DialogHeader className="border-b border-gray-100 px-6 py-4 pr-12">
          <DialogTitle className="text-lg font-bold text-gray-900">
            Preview card FX pricing changes
          </DialogTitle>
          <DialogDescription>
            Nothing is saved until you confirm.
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 py-4 space-y-5 overflow-y-auto">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Changes</h3>
            <ul className="mt-2 space-y-1 text-sm">
              {preview.changes.map((c) => (
                <li key={c.field}>
                  {c.label}: {describeFxFrom(c)} →{" "}
                  <span className="font-medium">
                    {describeFxValue(c.field, c.to)}
                  </span>
                  {c.repair ? (
                    <span className="text-gray-500">
                      {" "}
                      (rewrites the stored value; the engine already uses it)
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>

          {preview.warnings.length > 0 ? (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3">
              <ul className="space-y-1 text-sm text-amber-800">
                {preview.warnings.map((w) => (
                  <li key={w} className="flex gap-2">
                    <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div>
            <h3 className="text-sm font-semibold text-gray-900">
              The last {preview.impact.days} days of Wirex conversions
            </h3>
            <p className="text-xs text-gray-500">
              Tier FX fees on the same purchases at the current and the
              proposed settings, refunds netted. An estimate: nothing is
              charged outside mode on, and purchases charged at Wirex&apos;s
              rate by a guard are left out.
            </p>
            <table className="mt-2 min-w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500">
                  <th className="py-1 font-medium">Tier</th>
                  <th className="py-1 font-medium">Purchases</th>
                  <th className="py-1 font-medium">Spend at market</th>
                  <th className="py-1 font-medium">Fees now</th>
                  <th className="py-1 font-medium">Fees after</th>
                </tr>
              </thead>
              <tbody>
                {preview.impact.rows.map((row) => (
                  <tr key={row.tier} className="border-t border-gray-100">
                    <td className="py-1">{labels[row.tier]}</td>
                    <td className="py-1">{row.purchases.toLocaleString()}</td>
                    <td className="py-1">{formatUsd(row.baseUsd)}</td>
                    <td className="py-1">{formatUsd(row.currentFeeUsd)}</td>
                    <td className="py-1 font-medium">
                      {formatUsd(row.proposedFeeUsd)}
                    </td>
                  </tr>
                ))}
                <tr className="border-t border-gray-200 font-medium">
                  <td className="py-1" colSpan={3}>
                    Total
                  </td>
                  <td className="py-1">
                    {formatUsd(preview.impact.totalCurrentFeeUsd)}
                  </td>
                  <td className="py-1">
                    {formatUsd(preview.impact.totalProposedFeeUsd)}{" "}
                    <span
                      className={
                        delta >= 0 ? "text-green-700" : "text-amber-700"
                      }
                    >
                      ({delta >= 0 ? "+" : "−"}
                      {formatUsd(Math.abs(delta))})
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <label className="block">
            <span className="text-sm font-medium text-gray-700">
              Note (optional)
            </span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder="Why this changed (and when users were told), for the history and the Slack notice"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </label>

          <p className="text-xs text-gray-500">
            Saves exactly what is shown here, all of it or none of it, and is
            refused if anyone changed FX pricing since this preview. Every
            server picks it up within{" "}
            {propagationMinutes} minutes. Purchases already settled keep the
            price they were charged.
          </p>
        </div>

        <DialogFooter className="border-t border-gray-100 px-6 py-4 sm:gap-3">
          <button
            type="button"
            onClick={onDone}
            disabled={confirm.isPending}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={confirm.isPending}
            className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            {confirm.isPending ? "Saving…" : "Confirm and save"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const HISTORY_PAGE = 10;
const HISTORY_MAX = 100;

function CardFxPricingHistory() {
  const [limit, setLimit] = useState(HISTORY_PAGE);
  const { data, isPending, isError, isFetching, refetch } =
    useCardFxPricingHistory(limit);

  return (
    <div id="fee-fx-pricing-history" className="border-t border-gray-100 pt-4">
      <h3 className="text-sm font-semibold text-gray-900">History</h3>
      {isError ? (
        // Rows already shown stay below; a failure is never "no saves yet".
        <LoadFailed
          what="The history could not be loaded."
          retrying={isFetching}
          onRetry={() => void refetch()}
        />
      ) : null}
      {isPending ? (
        <p className="mt-2 text-sm text-gray-500">Loading…</p>
      ) : !data ? null : data.length === 0 ? (
        <p className="mt-2 text-sm text-gray-500">
          No saves from this editor yet. Earlier changes are in the app config
          change log.
        </p>
      ) : (
        <table className="mt-2 min-w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b border-gray-200">
              <th className="py-2 font-medium">When</th>
              <th className="py-2 font-medium">Admin</th>
              <th className="py-2 font-medium">Changes</th>
              <th className="py-2 font-medium">Note</th>
            </tr>
          </thead>
          <tbody>
            {data.map((row) => (
              <tr key={row._id} className="border-b border-gray-100 align-top">
                <td className="py-2 whitespace-nowrap">
                  {new Date(row.createdAt).toLocaleString()}
                  {row.revision !== undefined ? (
                    <span className="block text-xs text-gray-500">
                      Save {row.revision}
                    </span>
                  ) : null}
                </td>
                <td className="py-2">{row.adminEmail}</td>
                <td className="py-2">
                  {row.changes.map((c) => (
                    <div key={c.field}>
                      {c.label}: {describeFxFrom(c)} →{" "}
                      {describeFxValue(c.field, c.to)}
                    </div>
                  ))}
                </td>
                <td className="py-2 text-gray-600">{row.note ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {data && data.length === limit && limit < HISTORY_MAX ? (
        <button
          onClick={() =>
            setLimit((l) => Math.min(l + HISTORY_PAGE, HISTORY_MAX))
          }
          className="mt-3 text-sm font-medium text-indigo-600 hover:text-indigo-800 cursor-pointer"
        >
          Load more
        </button>
      ) : null}
    </div>
  );
}
