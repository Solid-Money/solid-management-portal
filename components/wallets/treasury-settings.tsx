"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Settings } from "lucide-react";
import { toast } from "sonner";

import { useSettingsReview } from "@/components/settings-review/settings-review-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import {
  ALERT_SETTING_FIELDS,
  AUTO_REFILL_SETTING_FIELDS,
  FORECAST_SETTING_FIELDS,
  formatAmount,
  formatDateTime,
  getForecastPreview,
  getTreasurySettings,
  hoursText,
  NumericSettingField,
  NumericSettingKey,
  TreasurySettingsUpdate,
  updateTreasurySettings,
} from "@/lib/wallets";
import { settingChanges } from "@/lib/setting-changes";
import {
  WalletForecastPreview,
  WalletForecastReading,
  WalletTreasurySettings,
} from "@/types";

type Draft = Record<NumericSettingKey, string> & {
  pingOnUrgent: boolean;
  autoRefillEnabled: boolean;
  forecastEnabled: boolean;
};

/**
 * Whether these settings carry the payout estimate fields. A backend that
 * predates them leaves them out, and the sheet then leaves them be rather
 * than send values it would reject.
 */
const hasForecast = (settings: WalletTreasurySettings): boolean =>
  typeof settings.forecastHours === "number";

const numericFields = (settings: WalletTreasurySettings) => [
  ...ALERT_SETTING_FIELDS,
  ...AUTO_REFILL_SETTING_FIELDS,
  ...(hasForecast(settings) ? FORECAST_SETTING_FIELDS : []),
];

/** What each setting is called, on its input and in the review before a save. */
const SETTING_LABELS = {
  pingOnUrgent: "Mention Mark Smargon on red alerts",
  autoRefillEnabled: "Auto-refill on",
  forecastEnabled: "Estimate what payout wallets need",
  ...(Object.fromEntries(
    [
      ...ALERT_SETTING_FIELDS,
      ...AUTO_REFILL_SETTING_FIELDS,
      ...FORECAST_SETTING_FIELDS,
    ].map((field) => [field.key, field.label])
  ) as Record<NumericSettingKey, string>),
};

const toDraft = (settings: WalletTreasurySettings): Draft => ({
  pingOnUrgent: settings.pingOnUrgent,
  autoRefillEnabled: settings.autoRefillEnabled,
  forecastEnabled: settings.forecastEnabled ?? true,
  ...(Object.fromEntries(
    numericFields(settings).map((field) => [
      field.key,
      String(settings[field.key]),
    ])
  ) as Record<NumericSettingKey, string>),
});

/** What the admin changed, or the first field that is out of range. */
function changesOf(
  draft: Draft,
  saved: WalletTreasurySettings
): { changes: TreasurySettingsUpdate; error?: string } {
  const changes: TreasurySettingsUpdate = {};
  if (draft.pingOnUrgent !== saved.pingOnUrgent) {
    changes.pingOnUrgent = draft.pingOnUrgent;
  }
  if (draft.autoRefillEnabled !== saved.autoRefillEnabled) {
    changes.autoRefillEnabled = draft.autoRefillEnabled;
  }
  if (hasForecast(saved) && draft.forecastEnabled !== saved.forecastEnabled) {
    changes.forecastEnabled = draft.forecastEnabled;
  }
  for (const field of numericFields(saved)) {
    const text = draft[field.key].trim();
    const value = Number(text);
    if (text === "" || !Number.isFinite(value)) {
      return { changes, error: `${field.label} must be a number` };
    }
    if (value < field.min || value > field.max) {
      return {
        changes,
        error: `${field.label} must be between ${field.min} and ${field.max}`,
      };
    }
    if (field.integer && !Number.isInteger(value)) {
      return { changes, error: `${field.label} must be a whole number` };
    }
    if (value !== saved[field.key]) changes[field.key] = value;
  }
  // The same cross-field rules the backend applies, said before the round trip.
  const red = Number(draft.redPercent);
  const yellow = Number(draft.yellowPercent);
  if (red >= yellow) {
    return { changes, error: "Red must be below yellow" };
  }
  if (Number(draft.refillBelowPercent) < yellow) {
    return { changes, error: "Refill below must be at least the yellow line" };
  }
  if (Number(draft.maxPerDayUsd) < Number(draft.maxPerRunUsd)) {
    return { changes, error: "Max per day must be at least max per run" };
  }
  return { changes };
}

/**
 * Every number the page colours by, Slack alerts on and auto-refill spends
 * against, in one sheet. Nothing here is hardcoded on the backend either: the
 * same values are read on every status read, alert and run.
 */
export default function TreasurySettings() {
  const review = useSettingsReview();
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const {
    data: settings,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery<WalletTreasurySettings>({
    queryKey: ["treasury-settings"],
    queryFn: getTreasurySettings,
  });
  const [draft, setDraft] = useState<Draft | null>(null);
  /** The hours the admin asked to preview, if any since the sheet opened. */
  const [previewHours, setPreviewHours] = useState<number | null>(null);
  /**
   * The settings as they were when the sheet opened. Edits are measured
   * against these, not the live copy: if another admin switches auto-refill
   * off while this sheet is open, saving an unrelated field here must not
   * switch it back on.
   */
  const [baseline, setBaseline] = useState<WalletTreasurySettings | null>(
    null
  );

  // A fresh copy of the saved values each time the sheet opens, and only
  // then: a background refetch must not wipe what the admin is typing.
  const onOpenChange = (next: boolean) => {
    if (next && !settings) return;
    if (next && settings) {
      setDraft(toDraft(settings));
      setBaseline(settings);
      setPreviewHours(null);
    }
    setOpen(next);
  };

  const { changes, error } = useMemo(
    () =>
      draft && baseline
        ? changesOf(draft, baseline)
        : { changes: {}, error: undefined },
    [draft, baseline]
  );
  const changed = Object.keys(changes).length > 0;

  // A change of hours changes what the payout wallets are told to hold, so
  // the admin sees what it would say before saving it.
  const proposedHours = changes.forecastHours;
  const preview = useQuery<WalletForecastPreview[]>({
    // Keyed by the saved hours too: a preview's "now" is worked out at the
    // hours saved when it was read, so once another admin saves different
    // hours, the same proposed hours are previewed afresh.
    queryKey: ["forecast-preview", previewHours, baseline?.forecastHours],
    queryFn: () => getForecastPreview(previewHours as number),
    enabled: open && previewHours !== null,
    staleTime: 30 * 1000,
    retry: false,
  });
  const previewed =
    proposedHours === undefined ||
    (previewHours === proposedHours && !preview.isFetching && !preview.isPending);

  const save = useMutation({
    mutationFn: updateTreasurySettings,
    onSuccess: (next) => {
      queryClient.setQueryData(["treasury-settings"], next);
      // Colours, alerts and auto-refill all read these.
      void queryClient.invalidateQueries({ queryKey: ["wallets"] });
      void queryClient.invalidateQueries({ queryKey: ["auto-refill"] });
      void queryClient.invalidateQueries({ queryKey: ["wallet-audit"] });
      // Each preview's "now" was worked out at the hours saved before.
      queryClient.removeQueries({ queryKey: ["forecast-preview"] });
      toast.success("Settings saved");
      setOpen(false);
    },
    // Failures are toasted by the API client with the backend's reason.
  });

  const reviewAndSave = async () => {
    const saved = Object.fromEntries(
      Object.keys(changes).map((key) => [
        key,
        baseline?.[key as keyof WalletTreasurySettings],
      ])
    );
    const confirmed = await review({
      title: "Wallet settings",
      changes: settingChanges(saved, changes, { labels: SETTING_LABELS }),
    });
    // What was shown, not what a refetch meanwhile made of the draft.
    if (confirmed) save.mutate(changes);
  };

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => (current ? { ...current, [key]: value } : current));

  // Nothing to edit until the settings have loaded: say so, and let the
  // admin ask again rather than open an empty sheet.
  if (!settings) {
    return (
      <Button
        id="treasury-settings"
        variant="outline"
        size="sm"
        disabled={isLoading || isFetching}
        onClick={() => void refetch()}
        title={isError ? "The settings could not be loaded" : undefined}
      >
        {isLoading || isFetching ? (
          <Loader2 className="animate-spin" />
        ) : (
          <Settings />
        )}
        {isError && !isFetching ? "Settings · retry" : "Settings"}
      </Button>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button
          id="treasury-settings"
          data-search-open
          variant="outline"
          size="sm"
        >
          <Settings />
          Settings
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Treasury settings</SheetTitle>
          <SheetDescription>
            {settings?.updatedBy
              ? `Last changed by ${settings.updatedBy}, ${formatDateTime(settings.updatedAt)}`
              : "Every change is recorded in History."}
          </SheetDescription>
        </SheetHeader>

        {draft && (
          <div className="space-y-6 px-4">
            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-gray-900">Alerts</h3>
              {ALERT_SETTING_FIELDS.map((field) => (
                <NumberField
                  key={field.key}
                  field={field}
                  value={draft[field.key]}
                  onChange={(value) => set(field.key, value)}
                />
              ))}
              <SwitchField
                id="ping-on-urgent"
                label={SETTING_LABELS.pingOnUrgent}
                help="Off keeps the alert in the channel without a mention."
                checked={draft.pingOnUrgent}
                onChange={(value) => set("pingOnUrgent", value)}
              />
            </section>

            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-gray-900">
                Auto-refill
              </h3>
              <SwitchField
                id="auto-refill-enabled"
                label={SETTING_LABELS.autoRefillEnabled}
                help="Off, the Auto-refill button can still show the master wallet but can't preview or send."
                checked={draft.autoRefillEnabled}
                onChange={(value) => set("autoRefillEnabled", value)}
              />
              {AUTO_REFILL_SETTING_FIELDS.map((field) => (
                <NumberField
                  key={field.key}
                  field={field}
                  value={draft[field.key]}
                  onChange={(value) => set(field.key, value)}
                />
              ))}
            </section>

            {baseline && hasForecast(baseline) && (
              <section className="space-y-4">
                <h3 className="text-sm font-semibold text-gray-900">
                  Payout estimates
                </h3>
                <SwitchField
                  id="forecast-enabled"
                  label={SETTING_LABELS.forecastEnabled}
                  help="On, the Cashback Asset Payout Wallet's USDC and FUSE are judged by what users will claim, and the Card Refund Payout Wallet's USDC and EURC by the refunds waiting and the busiest stretch of the last 14 days. Their Refill amounts follow, and so does auto-refill (FUSE is sent by hand). Off, they are judged by their full amounts alone."
                  checked={draft.forecastEnabled}
                  onChange={(value) => set("forecastEnabled", value)}
                />
                {FORECAST_SETTING_FIELDS.map((field) => (
                  <NumberField
                    key={field.key}
                    field={field}
                    value={draft[field.key]}
                    onChange={(value) => set(field.key, value)}
                  />
                ))}
                {proposedHours !== undefined && !error && (
                  <ForecastPreview
                    savedHours={baseline.forecastHours}
                    proposedHours={proposedHours}
                    previewHours={previewHours}
                    previews={preview.data}
                    loading={preview.isFetching}
                    failed={preview.isError}
                    onPreview={() => {
                      // The same hours again (a retry after a failure)
                      // would not change the query key.
                      if (previewHours === proposedHours) {
                        void preview.refetch();
                      } else {
                        setPreviewHours(proposedHours);
                      }
                    }}
                  />
                )}
              </section>
            )}
          </div>
        )}

        <SheetFooter>
          {error && <p className="text-sm text-red-700">{error}</p>}
          {!error && !previewed && (
            <p className="text-sm text-gray-600">
              Preview the new hours before saving.
            </p>
          )}
          <Button
            onClick={() => void reviewAndSave()}
            disabled={
              !changed || Boolean(error) || !previewed || save.isPending
            }
          >
            {save.isPending && <Loader2 className="animate-spin" />}
            Save
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/**
 * What each payout estimate says now, and what it would say at the new
 * hours. Fetched on request, and required before a change of hours is saved.
 */
function ForecastPreview({
  savedHours,
  proposedHours,
  previewHours,
  previews,
  loading,
  failed,
  onPreview,
}: {
  savedHours: number;
  proposedHours: number;
  previewHours: number | null;
  previews?: WalletForecastPreview[];
  loading: boolean;
  failed: boolean;
  onPreview: () => void;
}) {
  const current = previewHours === proposedHours;
  return (
    <div className="space-y-2 rounded-md border bg-gray-50 p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span className="text-gray-700">
          {hoursText(savedHours)} → {hoursText(proposedHours)}
        </span>
        <Button
          variant="outline"
          size="xs"
          onClick={onPreview}
          disabled={loading || (current && !failed)}
        >
          {loading && <Loader2 className="animate-spin" />}
          Preview
        </Button>
      </div>
      {current && failed && (
        <p className="text-xs text-red-700">
          The preview couldn&apos;t be worked out just now. You can still save;
          the page falls back to full amounts until estimates work again.
        </p>
      )}
      {current && previews && previews.length === 0 && (
        <p className="text-xs text-gray-600">
          No token is judged by a payout estimate.
        </p>
      )}
      {current &&
        previews?.map((item) => (
          <div
            key={`${item.walletName}:${item.chainId}:${item.asset}`}
            className="space-y-1 border-t pt-2 text-xs"
          >
            <div className="font-medium text-gray-900">
              {item.walletName} · {item.symbol} on {item.chainName}
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
              <dt className="text-gray-500">Now</dt>
              <dd>{forecastSummary(item.current, item.symbol)}</dd>
              <dt className="text-gray-500">After saving</dt>
              <dd className="font-medium">
                {forecastSummary(item.proposed, item.symbol)}
              </dd>
            </dl>
          </div>
        ))}
    </div>
  );
}

/** One estimate as the page's own line says it. */
function forecastSummary(
  forecast: WalletForecastReading,
  symbol: string
): string {
  if (!forecast.available) return "Estimate unavailable";
  const hours = hoursText(forecast.hours);
  return Number(forecast.send) > 0
    ? `Send ${formatAmount(forecast.send)} ${symbol} to cover the next ${hours}`
    : `Enough for the next ${hours}`;
}

function NumberField({
  field,
  value,
  onChange,
}: {
  field: NumericSettingField;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = `setting-${field.key}`;
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{field.label}</Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          min={field.min}
          max={field.max}
          step={field.step}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="w-32"
        />
        {field.unit && (
          <span className="text-sm text-gray-500">{field.unit}</span>
        )}
      </div>
      <p className="text-xs text-gray-500">{field.help}</p>
    </div>
  );
}

function SwitchField({
  id,
  label,
  help,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  help: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="space-y-1">
        <Label htmlFor={id}>{label}</Label>
        <p className="text-xs text-gray-500">{help}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
