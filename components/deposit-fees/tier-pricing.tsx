"use client";

import { isAxiosError } from "axios";
import { AlertTriangle, Loader2 } from "lucide-react";
import { RefObject, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useConfirmDepositFeeTierPricing,
  usePreviewDepositFeeTierPricing,
} from "@/hooks/use-deposit-fees";
import {
  dollarsToCents,
  formatCents,
  formatUsd,
  describeTierPricingValue,
} from "@/lib/deposit-fee-tier-pricing";
import { sameDraft } from "@/lib/editor-draft";
import { formatRate, percentToPpm, ppmToPercent } from "@/lib/fee-rate";
import { previewSection, returnFocusAfterPreview } from "@/lib/preview-focus";
import {
  DEPOSIT_FEE_TIER_KEYS,
  DepositFeeMatrix,
  DepositFeeTierKey,
  DepositFeeTierPricingPreview,
  DepositFeeTierPricingSettings,
} from "@/types/deposit-fees";

interface Draft {
  flat: Record<DepositFeeTierKey, string>;
  pays: Record<DepositFeeTierKey, boolean>;
  cap: string;
}

function draftFrom(settings: DepositFeeTierPricingSettings): Draft {
  return {
    flat: {
      tier1: (settings.tiers.tier1.flatFeeCents / 100).toFixed(2),
      tier2: (settings.tiers.tier2.flatFeeCents / 100).toFixed(2),
      tier3: (settings.tiers.tier3.flatFeeCents / 100).toFixed(2),
    },
    pays: {
      tier1: settings.tiers.tier1.chargesRouteRate,
      tier2: settings.tiers.tier2.chargesRouteRate,
      tier3: settings.tiers.tier3.chargesRouteRate,
    },
    cap: ppmToPercent(settings.maxFlatSharePpm),
  };
}

/**
 * The flat fee each tier pays per bridged deposit, whether it also pays the
 * route rate, and the cap that keeps the flat fee from eating small deposits.
 *
 * Saving is two steps: Preview asks the backend what would change (with
 * examples and the last 30 days re-priced) and returns a fingerprint; Confirm
 * saves only those values, and is refused if anything changed since.
 *
 * Mount it with `key={matrix.version}` so a save elsewhere resets the draft.
 */
export default function TierPricingEditor({
  matrix,
  onConflict,
}: {
  matrix: DepositFeeMatrix;
  /** Someone saved first: reload the page's data. */
  onConflict: () => void;
}) {
  const pricing = matrix.tierPricing;
  const disabled = !matrix.canEdit;
  const [draft, setDraft] = useState<Draft>(() => draftFrom(pricing));
  const [preview, setPreview] = useState<DepositFeeTierPricingPreview | null>(
    null,
  );
  const previewMutation = usePreviewDepositFeeTierPricing();
  const previewButton = useRef<HTMLButtonElement>(null);

  const parsed = useMemo(() => {
    const errors: Partial<Record<DepositFeeTierKey | "cap", string>> = {};
    const tiers = {} as DepositFeeTierPricingSettings["tiers"];
    for (const tier of DEPOSIT_FEE_TIER_KEYS) {
      const cents = dollarsToCents(draft.flat[tier]);
      if (cents === null || cents > pricing.maxFlatFeeCents) {
        errors[tier] = `A dollar amount from $0 to ${formatCents(pricing.maxFlatFeeCents)}`;
      }
      tiers[tier] = {
        flatFeeCents: cents ?? 0,
        chargesRouteRate: draft.pays[tier],
      };
    }
    const cap = percentToPpm(draft.cap);
    const bounds = pricing.flatSharePpmBounds;
    if (cap === null || cap < bounds.min || cap > bounds.max) {
      errors.cap = `From ${ppmToPercent(bounds.min)}% to ${ppmToPercent(bounds.max)}%`;
    }
    const settings: DepositFeeTierPricingSettings = {
      tiers,
      maxFlatSharePpm: cap ?? pricing.maxFlatSharePpm,
    };
    const dirty =
      DEPOSIT_FEE_TIER_KEYS.some(
        (tier) =>
          tiers[tier].flatFeeCents !== pricing.tiers[tier].flatFeeCents ||
          tiers[tier].chargesRouteRate !== pricing.tiers[tier].chargesRouteRate,
      ) || settings.maxFlatSharePpm !== pricing.maxFlatSharePpm;
    return { settings, errors, dirty };
  }, [draft, pricing]);
  // Discard compares the inputs as typed: an emptied cap falls back to the
  // saved cap in `parsed`, yet its input still needs clearing.
  const edited = useMemo(
    () => !sameDraft(draft, draftFrom(pricing)),
    [draft, pricing],
  );

  const hasErrors = Object.keys(parsed.errors).length > 0;
  // The hint under the cap uses the largest flat fee, or $1 while none is set.
  const exampleFlatCents = Math.max(
    100,
    ...DEPOSIT_FEE_TIER_KEYS.map((t) => parsed.settings.tiers[t].flatFeeCents),
  );

  const runPreview = async () => {
    try {
      setPreview(
        await previewMutation.mutateAsync({
          version: matrix.version,
          tierPricing: parsed.settings,
        }),
      );
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 409) onConflict();
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-md bg-gray-50 px-4 py-3 text-sm text-gray-600">
        A bridged deposit pays the route rate above (if its tier pays it) plus
        its tier&apos;s flat fee. The flat fee is capped at a share of the
        deposit, so a small deposit is never mostly fee. A route set to 0%
        stays free: no flat fee either. Same-chain deposits are never charged.
        {pricing.source === "default" ? (
          <span className="block mt-1">
            Nothing saved yet: these are the defaults, which charge no flat fee.
          </span>
        ) : pricing.updatedByEmail ? (
          <span className="block mt-1">
            Last saved by {pricing.updatedByEmail}
            {pricing.updatedAt
              ? ` on ${new Date(pricing.updatedAt).toLocaleString()}`
              : ""}
            .
          </span>
        ) : null}
      </div>

      <table className="min-w-full text-sm">
        <thead>
          <tr className="text-left text-gray-500 border-b border-gray-200">
            <th className="py-2 font-medium">Tier</th>
            <th className="py-2 font-medium">Flat fee per deposit</th>
            <th className="py-2 font-medium">Pays the route rate</th>
          </tr>
        </thead>
        <tbody>
          {DEPOSIT_FEE_TIER_KEYS.map((tier) => {
            const changed =
              parsed.settings.tiers[tier].flatFeeCents !==
                pricing.tiers[tier].flatFeeCents ||
              draft.pays[tier] !== pricing.tiers[tier].chargesRouteRate;
            return (
              <tr key={tier} className="border-b border-gray-100">
                <td className="py-2 font-medium text-gray-900">
                  {pricing.tierLabels[tier]}
                  {changed ? (
                    <span className="ml-2 text-xs font-normal text-indigo-600">
                      edited
                    </span>
                  ) : null}
                </td>
                <td className="py-2">
                  <div className="flex items-center gap-1">
                    <span className="text-gray-500">$</span>
                    <input
                      aria-label={`${pricing.tierLabels[tier]} flat fee in dollars`}
                      value={draft.flat[tier]}
                      disabled={disabled}
                      inputMode="decimal"
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          flat: { ...d.flat, [tier]: e.target.value },
                        }))
                      }
                      className={`w-24 rounded-md border px-2 py-1 text-sm disabled:bg-gray-50 ${
                        parsed.errors[tier]
                          ? "border-red-400"
                          : "border-gray-300"
                      }`}
                    />
                  </div>
                  {parsed.errors[tier] ? (
                    <p className="mt-1 text-xs text-red-600">
                      {parsed.errors[tier]}
                    </p>
                  ) : null}
                </td>
                <td className="py-2">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      aria-label={`${pricing.tierLabels[tier]} pays the route rate`}
                      checked={draft.pays[tier]}
                      disabled={disabled}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          pays: { ...d.pays, [tier]: e.target.checked },
                        }))
                      }
                      className="h-4 w-4"
                    />
                    <span className="text-gray-700">
                      {draft.pays[tier] ? "Yes" : "No"}
                    </span>
                  </label>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div>
        <label className="block text-sm font-medium text-gray-700">
          Flat fee cap (share of the deposit)
        </label>
        <div className="mt-1 flex items-center gap-1">
          <input
            aria-label="Flat fee cap in percent"
            value={draft.cap}
            disabled={disabled}
            inputMode="decimal"
            onChange={(e) => setDraft((d) => ({ ...d, cap: e.target.value }))}
            className={`w-24 rounded-md border px-2 py-1 text-sm disabled:bg-gray-50 ${
              parsed.errors.cap ? "border-red-400" : "border-gray-300"
            }`}
          />
          <span className="text-gray-500">%</span>
        </div>
        {parsed.errors.cap ? (
          <p className="mt-1 text-xs text-red-600">{parsed.errors.cap}</p>
        ) : (
          <p className="mt-1 text-xs text-gray-500">
            At {draft.cap}%, a {formatCents(exampleFlatCents)} flat fee is
            charged in full on deposits of{" "}
            {formatUsd(
              exampleFlatCents / 100 / (parsed.settings.maxFlatSharePpm / 1_000_000),
            )}{" "}
            or more; smaller deposits pay {draft.cap}% of the deposit instead.
          </p>
        )}
      </div>

      {!disabled ? (
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={() => setDraft(draftFrom(pricing))}
            disabled={!edited}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
          >
            Discard
          </button>
          <button
            ref={previewButton}
            type="button"
            onClick={runPreview}
            disabled={!parsed.dirty || hasErrors || previewMutation.isPending}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            {previewMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : null}
            Preview changes
          </button>
        </div>
      ) : null}

      {preview ? (
        <TierPricingPreviewDialog
          preview={preview}
          labels={pricing.tierLabels}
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

function TierPricingPreviewDialog({
  preview,
  labels,
  returnFocusTo,
  onDone,
  onConflict,
}: {
  preview: DepositFeeTierPricingPreview;
  labels: Record<DepositFeeTierKey, string>;
  /** The Preview button that opened this dialog. */
  returnFocusTo: RefObject<HTMLButtonElement | null>;
  onDone: () => void;
  onConflict: () => void;
}) {
  const [note, setNote] = useState("");
  const confirm = useConfirmDepositFeeTierPricing();
  // Saved, or refused as stale: either way the editor reloads and remounts.
  const reloading = useRef(false);
  // The section card around the editor, taken while the Preview button is on
  // the page: a reload can remount the editor, and null that ref, before
  // Radix returns focus.
  const section = useRef<HTMLElement | null>(null);
  useEffect(() => {
    section.current = previewSection(returnFocusTo.current);
  }, [returnFocusTo]);
  const delta = preview.impact.totalProposedFeeUsd - preview.impact.totalCurrentFeeUsd;
  const depositSizes = [...new Set(preview.examples.map((e) => e.depositUsd))];

  const handleConfirm = async () => {
    try {
      const saved = await confirm.mutateAsync({
        version: preview.version,
        tierPricing: preview.proposed,
        previewHash: preview.previewHash,
        note: note.trim() || undefined,
      });
      toast.success("Deposit flat fees saved", {
        description: "New deposits pick them up within 30 seconds.",
      });
      // Saved and live, but missing from the history below.
      if (saved.historyWarning) {
        toast.warning(saved.historyWarning, { duration: 15000 });
      }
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
            Preview flat fee changes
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
                <li key={`${c.field}:${c.tier ?? ""}`}>
                  {c.label}: {describeTierPricingValue(c.field, c.from)} →{" "}
                  <span className="font-medium">
                    {describeTierPricingValue(c.field, c.to)}
                  </span>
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
              Fee on a deposit, at the {formatRate(preview.exampleRatePpm)}{" "}
              route rate
            </h3>
            <table className="mt-2 min-w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500">
                  <th className="py-1 font-medium">Tier</th>
                  {depositSizes.map((size) => (
                    <th key={size} className="py-1 font-medium">
                      {formatUsd(size)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(Object.keys(labels) as DepositFeeTierKey[]).map((tier) => (
                  <tr key={tier} className="border-t border-gray-100">
                    <td className="py-1">{labels[tier]}</td>
                    {depositSizes.map((size) => {
                      const ex = preview.examples.find(
                        (e) => e.tier === tier && e.depositUsd === size,
                      );
                      if (!ex) return <td key={size} />;
                      const changed = ex.currentFeeUsd !== ex.proposedFeeUsd;
                      return (
                        <td key={size} className="py-1 whitespace-nowrap">
                          {changed ? (
                            <>
                              <span className="text-gray-400 line-through">
                                {formatUsd(ex.currentFeeUsd)}
                              </span>{" "}
                              <span className="font-medium">
                                {formatUsd(ex.proposedFeeUsd)}
                              </span>
                            </>
                          ) : (
                            formatUsd(ex.proposedFeeUsd)
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-gray-900">
              The last {preview.impact.days} days, re-priced
            </h3>
            <p className="text-xs text-gray-500">
              The same deposits at the current and the proposed settings. An
              estimate: deposits booked at 0% are re-priced at the default
              route rate.
              {preview.impact.truncated
                ? " Only the most recent deposits fit; older ones are left out."
                : ""}
            </p>
            <table className="mt-2 min-w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500">
                  <th className="py-1 font-medium">Tier</th>
                  <th className="py-1 font-medium">Deposits</th>
                  <th className="py-1 font-medium">Volume</th>
                  <th className="py-1 font-medium">Fees now</th>
                  <th className="py-1 font-medium">Fees after</th>
                </tr>
              </thead>
              <tbody>
                {preview.impact.rows.map((row) => (
                  <tr key={row.tier} className="border-t border-gray-100">
                    <td className="py-1">{labels[row.tier]}</td>
                    <td className="py-1">{row.deposits.toLocaleString()}</td>
                    <td className="py-1">{formatUsd(row.volumeUsd)}</td>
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
              placeholder="Why this changed, for the history and the Slack notice"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </label>

          <p className="text-xs text-gray-500">
            Saves exactly what is shown here. Applies to new deposits within 30
            seconds; deposits already detected keep the fee they were assessed.
            The app shows the new fee on its deposit screens.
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
