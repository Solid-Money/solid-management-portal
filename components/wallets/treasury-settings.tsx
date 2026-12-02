"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Settings } from "lucide-react";
import { toast } from "sonner";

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
  formatDateTime,
  getTreasurySettings,
  NumericSettingField,
  NumericSettingKey,
  TreasurySettingsUpdate,
  updateTreasurySettings,
} from "@/lib/wallets";
import { WalletTreasurySettings } from "@/types";

type Draft = Record<NumericSettingKey, string> & {
  pingOnUrgent: boolean;
  autoRefillEnabled: boolean;
};

const NUMERIC_FIELDS = [...ALERT_SETTING_FIELDS, ...AUTO_REFILL_SETTING_FIELDS];

const toDraft = (settings: WalletTreasurySettings): Draft => ({
  pingOnUrgent: settings.pingOnUrgent,
  autoRefillEnabled: settings.autoRefillEnabled,
  ...(Object.fromEntries(
    NUMERIC_FIELDS.map((field) => [field.key, String(settings[field.key])])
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
  for (const field of NUMERIC_FIELDS) {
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

  const save = useMutation({
    mutationFn: () => updateTreasurySettings(changes),
    onSuccess: (next) => {
      queryClient.setQueryData(["treasury-settings"], next);
      // Colours, alerts and auto-refill all read these.
      void queryClient.invalidateQueries({ queryKey: ["wallets"] });
      void queryClient.invalidateQueries({ queryKey: ["auto-refill"] });
      void queryClient.invalidateQueries({ queryKey: ["wallet-audit"] });
      toast.success("Settings saved");
      setOpen(false);
    },
    // Failures are toasted by the API client with the backend's reason.
  });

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
                label="Mention Mark Smargon on red alerts"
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
                label="Auto-refill on"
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
          </div>
        )}

        <SheetFooter>
          {error && <p className="text-sm text-red-700">{error}</p>}
          <Button
            onClick={() => save.mutate()}
            disabled={!changed || Boolean(error) || save.isPending}
          >
            {save.isPending && <Loader2 className="animate-spin" />}
            Save
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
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
