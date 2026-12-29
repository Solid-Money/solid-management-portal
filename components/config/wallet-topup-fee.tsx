"use client";

import { isAxiosError } from "axios";
import { AlertTriangle, Loader2 } from "lucide-react";
import { RefObject, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { LoadFailed } from "@/components/config/card-fx-pricing";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  useConfirmWalletTopupFee,
  usePreviewWalletTopupFee,
  useWalletTopupFee,
  useWalletTopupFeeHistory,
} from "@/hooks/use-wallet-topup-fee";
import { fractionToPercent, percentToFraction } from "@/lib/card-fx-pricing";
import { formatUsd } from "@/lib/deposit-fee-tier-pricing";
import { sameDraft } from "@/lib/editor-draft";
import { previewSection, returnFocusAfterPreview } from "@/lib/preview-focus";
import {
  describeTopupFeeFrom,
  describeTopupFeeValue,
} from "@/lib/wallet-topup-fee";
import {
  WALLET_TOPUP_FEE_TIER_KEYS,
  WalletTopupFeePreview,
  WalletTopupFeeSettings,
  WalletTopupFeeTierKey,
  WalletTopupFeeView,
} from "@/types/wallet-topup-fee";

interface Draft {
  enabled: boolean;
  rates: Record<WalletTopupFeeTierKey, string>;
}

function draftFrom(settings: WalletTopupFeeSettings): Draft {
  return {
    enabled: settings.enabled,
    rates: {
      tier1: fractionToPercent(settings.rates.tier1),
      tier2: fractionToPercent(settings.rates.tier2),
      tier3: fractionToPercent(settings.rates.tier3),
    },
  };
}

const sameSettings = (a: WalletTopupFeeSettings, b: WalletTopupFeeSettings) =>
  a.enabled === b.enabled &&
  WALLET_TOPUP_FEE_TIER_KEYS.every((t) => a.rates[t] === b.rates[t]);

/**
 * Solid's own fee on Apple Pay / Google Pay top-ups
 * (`card_fees.wallet_topup.*`): whether it is charged, and each tier's rate.
 *
 * Saved in two steps, as Card FX pricing is: Preview asks the backend what
 * would change and what the last 30 days would have paid, and returns a
 * fingerprint of the proposal and of what is stored; Confirm saves only that,
 * and is refused if anything changed since.
 */
export default function WalletTopupFeeSection() {
  const { data: view, isPending, isFetching, refetch } = useWalletTopupFee();

  if (isPending) {
    return (
      <div className="flex justify-center py-8">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
      </div>
    );
  }
  if (!view) {
    return (
      <LoadFailed
        what="The Apple Pay / Google Pay top-up fee could not be loaded, so it cannot be shown or changed."
        retrying={isFetching}
        onRetry={() => void refetch()}
      />
    );
  }
  // A save (here or elsewhere) remounts the editor on the new values.
  return (
    <WalletTopupFeeEditor
      key={JSON.stringify(view.settings)}
      view={view}
      onConflict={() => void refetch()}
    />
  );
}

function WalletTopupFeeEditor({
  view,
  onConflict,
}: {
  view: WalletTopupFeeView;
  onConflict: () => void;
}) {
  const disabled = !view.canEdit;
  const { bounds, program } = view;
  const [draft, setDraft] = useState<Draft>(() => draftFrom(view.settings));
  const [preview, setPreview] = useState<WalletTopupFeePreview | null>(null);
  const previewMutation = usePreviewWalletTopupFee();
  const previewButton = useRef<HTMLButtonElement>(null);

  const parsed = useMemo(() => {
    const errors: Partial<Record<WalletTopupFeeTierKey, string>> = {};
    const rates = {} as Record<WalletTopupFeeTierKey, number>;
    for (const tier of WALLET_TOPUP_FEE_TIER_KEYS) {
      const rate = percentToFraction(draft.rates[tier]);
      if (rate === null || rate >= bounds.maxRateExclusive) {
        errors[tier] = `From 0% to under ${fractionToPercent(bounds.maxRateExclusive)}%`;
      }
      rates[tier] = rate ?? 0;
    }
    const settings: WalletTopupFeeSettings = { enabled: draft.enabled, rates };
    return {
      settings,
      errors,
      dirty: !sameSettings(settings, view.settings),
    };
  }, [draft, bounds, view.settings]);

  const edited = useMemo(
    () => !sameDraft(draft, draftFrom(view.settings)),
    [draft, view.settings],
  );
  const hasErrors = Object.keys(parsed.errors).length > 0;
  const fallbacks = view.fields.filter((f) => f.fallback);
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
          Solid&apos;s own fee on a top-up with Apple Pay or Google Pay, on top
          of Wirex&apos;s checkout fee. It is priced when the user asks for a
          quote and shown on the review screen; the user pays the amount they
          asked for and receives it less this fee. App versions that do not
          show the fee are never charged it. Every server picks a save up
          within {view.propagationMinutes} minutes.
        </p>
        <p className="mt-1">
          A fee below the minimum charge ({formatUsd(program.minChargeUsd)}) is
          waived, and fee promotions and KOL perks do not apply to it.
        </p>
      </div>

      {!program.enabled ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          The fee program (card_fees.enabled) is off, so no product fee is
          charged, this one included, until it is switched on.
        </div>
      ) : null}

      {disabled ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          You can view the top-up fee but not change it. Editing is limited to
          the admins in DEPOSIT_FEE_ADMIN_EMAILS.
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

      <div className="flex items-start justify-between gap-3 max-w-xl">
        <div className="space-y-1">
          <Label htmlFor="wallet-topup-fee-enabled">Charged</Label>
          <p
            id="wallet-topup-fee-enabled-help"
            className="text-xs text-gray-500"
          >
            On: top-ups quoted from then on pay their tier&apos;s rate below.
            Off: top-ups are free, whatever the rates say.
          </p>
        </div>
        <Switch
          id="wallet-topup-fee-enabled"
          checked={draft.enabled}
          disabled={disabled}
          onCheckedChange={(enabled) => setDraft((d) => ({ ...d, enabled }))}
          aria-describedby="wallet-topup-fee-enabled-help"
        />
      </div>

      <div>
        <span className="block text-sm font-medium text-gray-700">
          Fee by tier
        </span>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          {WALLET_TOPUP_FEE_TIER_KEYS.map((tier) => {
            const rate = parsed.settings.rates[tier];
            return (
              <div key={tier}>
                <label className="block text-sm text-gray-600">
                  {view.tierLabels[tier]}
                </label>
                <div className="mt-1 flex items-center gap-1">
                  <input
                    aria-label={`${view.tierLabels[tier]} top-up fee in percent`}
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
                ) : rate > bounds.warnRate ? (
                  <p className="mt-1 text-xs text-amber-700">
                    Above {fractionToPercent(bounds.warnRate)}%
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-gray-500">
                    {formatUsd(100 * rate)} on a $100 top-up
                  </p>
                )}
              </div>
            );
          })}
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

      <WalletTopupFeeHistory />

      {preview ? (
        <WalletTopupFeePreviewDialog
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

function WalletTopupFeePreviewDialog({
  preview,
  labels,
  propagationMinutes,
  returnFocusTo,
  onDone,
  onConflict,
}: {
  preview: WalletTopupFeePreview;
  labels: Record<WalletTopupFeeTierKey, string>;
  propagationMinutes: number;
  /** The Preview button that opened this dialog. */
  returnFocusTo: RefObject<HTMLButtonElement | null>;
  onDone: () => void;
  onConflict: () => void;
}) {
  const [note, setNote] = useState("");
  const confirm = useConfirmWalletTopupFee();
  // Saved, or refused as stale: either way the editor reloads and remounts.
  const reloading = useRef(false);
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
      toast.success("Top-up fee saved", {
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
            Preview top-up fee changes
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
                  {c.label}: {describeTopupFeeFrom(c)} →{" "}
                  <span className="font-medium">
                    {describeTopupFeeValue(c.to)}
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
              The last {preview.impact.days} days of paid top-ups
            </h3>
            <p className="text-xs text-gray-500">
              Solid&apos;s fee on the same top-ups at the current and the
              proposed settings, by each user&apos;s tier today and EUR at
              today&apos;s rate. An estimate: nothing is charged while the fee
              or the fee program is off, fees under the minimum charge are
              waived, and older app versions are never charged.
              {preview.impact.eurLeftOut > 0
                ? ` ${preview.impact.eurLeftOut} EUR top-up${preview.impact.eurLeftOut === 1 ? " is" : "s are"} left out: the EUR rate could not be read.`
                : ""}
            </p>
            <table className="mt-2 min-w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500">
                  <th className="py-1 font-medium">Tier</th>
                  <th className="py-1 font-medium">Top-ups</th>
                  <th className="py-1 font-medium">Volume</th>
                  <th className="py-1 font-medium">Fees now</th>
                  <th className="py-1 font-medium">Fees after</th>
                </tr>
              </thead>
              <tbody>
                {preview.impact.rows.map((row) => (
                  <tr key={row.tier} className="border-t border-gray-100">
                    <td className="py-1">{labels[row.tier]}</td>
                    <td className="py-1">{row.topups.toLocaleString()}</td>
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
              placeholder="Why this changed (and when users were told), for the history and the Slack notice"
              className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </label>

          <p className="text-xs text-gray-500">
            Saves exactly what is shown here, all of it or none of it, and is
            refused if anyone changed the top-up fee since this preview. Every
            server picks it up within {propagationMinutes} minutes. Top-ups
            already quoted keep the fee the user was shown.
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

function WalletTopupFeeHistory() {
  const [limit, setLimit] = useState(HISTORY_PAGE);
  const { data, isPending, isError, isFetching, refetch } =
    useWalletTopupFeeHistory(limit);

  return (
    <div
      id="fee-wallet-topup-history"
      className="border-t border-gray-100 pt-4"
    >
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
          No saves from this editor yet.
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
                      {c.label}: {describeTopupFeeFrom(c)} →{" "}
                      {describeTopupFeeValue(c.to)}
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
