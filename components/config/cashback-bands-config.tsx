"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Eye,
  Layers,
  Loader2,
  RefreshCw,
  RotateCcw,
  X,
} from "lucide-react";
import { toast } from "sonner";

import {
  ConfigSection,
  InfoTooltip,
  TierCard,
  TierGrid,
} from "@/components/config/config-fields";
import {
  Group,
  SELECT_CLASS,
  Stat,
} from "@/components/config/tier-balance-config";
import { NotAvailableYet } from "@/components/referral-v4/not-available";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useMinuteClock } from "@/hooks/use-minute-clock";
import {
  describeApiError,
  getCashbackBandsOverview,
  previewCashbackBandsConfig,
  updateCashbackBandsConfig,
} from "@/lib/api";
import {
  CASHBACK_BANDS_AUDIENCE_LABELS,
  CASHBACK_BANDS_FIELD_LABELS,
  CASHBACK_BANDS_TIERS,
  CASHBACK_BANDS_TIER_LABELS,
  applyCashbackBandsEdits,
  bandsPreviewMonthError,
  cashbackBandsChanges,
  cashbackBandsFieldErrors,
  cashbackBandsPreviewBody,
  cashbackBandsRelease,
  describeBandsDifference,
  describeCapsUnderBands,
  formatBandsMonth,
  formatCashbackBandsValue,
  formatSignedUsd,
  pendingCashbackBandsEdits,
  rebaseCashbackBandsEdits,
  settleCashbackBandsEdit,
  utcMonth,
  withCashbackBandsEdit,
  type CashbackBandsBooleanField,
  type CashbackBandsDateField,
  type CashbackBandsDraft,
  type CashbackBandsEdits,
  type CashbackBandsTextField,
} from "@/lib/cashback-bands";
import {
  formatBandUsd,
  formatCashbackRate,
  fromPercentInput,
} from "@/lib/cashback-percentage";
import {
  formatUtc,
  isNotAvailable,
  statusOf,
  utcInputToIso,
} from "@/lib/referral-v4";
import { navigateTo } from "@/lib/section-navigation";
import { cn, formatDateTime, formatNumber, formatUsd } from "@/lib/utils";
import type {
  CashbackBandsAudience,
  CashbackBandsConfig,
  CashbackBandsOverview,
  CashbackBandsPreview,
} from "@/types";

export const CASHBACK_BANDS_OVERVIEW_KEY = ["cashback-bands-overview"] as const;

const count = (value: number) => formatNumber(value, 0, 0);

/**
 * A status figure the server could not read arrives as null: shown as
 * "Unavailable", never as 0.
 */
function figure(
  value: number | null | undefined,
  format: (value: number) => string,
): React.ReactNode {
  return typeof value === "number" && Number.isFinite(value) ? (
    format(value)
  ) : (
    <span className="font-normal text-gray-400" title="Could not be read just now">
      Unavailable
    </span>
  );
}

/** How a save releases the bands, as the form and the preview say it. */
type ReleaseKind = ReturnType<typeof cashbackBandsRelease>;

/**
 * After a refused save (409): the server's reason, and how reloading the
 * latest settings is going. `attempt` ties a reload's answer to the reload
 * that is still current.
 */
type StaleSave = {
  message: string;
  reload: "pending" | "done" | "failed";
  attempt: number;
};

/** The bands' config and status; one request however many places read it. */
function useCashbackBandsOverview() {
  return useQuery({
    queryKey: CASHBACK_BANDS_OVERVIEW_KEY,
    queryFn: async () => (await getCashbackBandsOverview()).data.data,
    retry: false,
  });
}

/**
 * A link to another section of this page. Goes through `navigateTo`, so a
 * collapsed config card opens itself and the page scrolls to it.
 */
function SectionLink({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <a
      href={`#${id}`}
      onClick={(event) => {
        event.preventDefault();
        navigateTo(router, `#${id}`);
      }}
      className="font-medium text-indigo-600 hover:underline"
    >
      {children}
    </a>
  );
}

/**
 * The note under the monthly caps in "Cashback on Card Transactions": who the
 * caps still apply to while the bands are on, read from the bands' saved
 * config, with a link to the bands.
 */
export function CashbackBandsCapsNote() {
  const overview = useCashbackBandsOverview();
  const config = overview.data?.config;
  // Whether the start is still ahead moves with the clock.
  const clock = useMinuteClock();

  return (
    <p className="flex gap-2 rounded-md border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
      <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-500" />
      <span>
        {config
          ? describeCapsUnderBands(
              config,
              clock === null ? undefined : new Date(clock),
            )
          : "While Cashback bands are on, these monthly caps only apply to cardholders not on the bands: paid Prime members kept on their capped terms, and purchases made before the bands start."}{" "}
        The bands, with their own rates, are set in{" "}
        <SectionLink id="cashback-bands">Cashback bands</SectionLink>.
      </span>
    </p>
  );
}

function SwitchField({
  field,
  checked,
  onChange,
  help,
}: {
  field: CashbackBandsBooleanField;
  checked: boolean;
  onChange: (value: boolean) => void;
  help: React.ReactNode;
}) {
  const id = `cashback-bands-${field}`;
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="space-y-1">
        <Label htmlFor={id}>{CASHBACK_BANDS_FIELD_LABELS[field]}</Label>
        <p id={`${id}-help`} className="text-xs text-gray-500">
          {help}
        </p>
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        aria-describedby={`${id}-help`}
      />
    </div>
  );
}

/** A number box: a band rate or the base rate (as a percent), or a limit (USD). */
function NumberField({
  field,
  value,
  onChange,
  onBlur,
  error,
  help,
  suffix,
  label,
}: {
  field: Exclude<CashbackBandsTextField, CashbackBandsDateField>;
  value: string;
  onChange: (value: string) => void;
  /** Leaving the box: settle an override that is just the saved number. */
  onBlur: () => void;
  error?: string;
  help: React.ReactNode;
  suffix: string;
  label?: string;
}) {
  const id = `cashback-bands-${field}`;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label ?? CASHBACK_BANDS_FIELD_LABELS[field]}</Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-help`}
        />
        <span className="text-sm whitespace-nowrap text-gray-500">
          {suffix}
        </span>
      </div>
      <p
        id={`${id}-help`}
        className={cn("text-xs", error ? "text-red-600" : "text-gray-500")}
      >
        {error ?? help}
      </p>
    </div>
  );
}

/** An optional instant, typed in UTC, that can be cleared back to "not set". */
function DateField({
  field,
  value,
  onChange,
  error,
  help,
}: {
  field: CashbackBandsDateField;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  help: React.ReactNode;
}) {
  const id = `cashback-bands-${field}`;
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {CASHBACK_BANDS_FIELD_LABELS[field]}
        <InfoTooltip text="Typed and shown in UTC, not your local time." />
      </Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="datetime-local"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-help`}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onChange("")}
          disabled={value === ""}
          className="cursor-pointer"
        >
          <X />
          Clear
        </Button>
      </div>
      <p
        id={`${id}-help`}
        className={cn("text-xs", error ? "text-red-600" : "text-gray-500")}
      >
        {error ?? help}
      </p>
    </div>
  );
}

/**
 * Config → Rewards → Cashback bands (T-284): spend bands in place of the
 * monthly cashback caps. Each tier earns its full rate on the first part of
 * its eligible card spend each month, then a base rate, with no cap.
 *
 * Talks to its own endpoints, not the rewards config document. Every change
 * goes Preview → confirm: the server previews it (changes, warnings, and a
 * month of purchases priced on the caps and on the bands) and only the
 * previewed fields are saved, against the preview's revision.
 */
export default function CashbackBandsConfigSection() {
  const queryClient = useQueryClient();
  const overview = useCashbackBandsOverview();

  // Only the fields the admin touched, laid over the saved config: a refetch
  // (another admin saved, the window regained focus) never turns an untouched
  // field into a change that would revert theirs. Each edit keeps the saved
  // value it was typed against.
  const [edits, setEdits] = useState<CashbackBandsEdits>({});

  // Newer saved settings arrived: an edit that only reformats the value it
  // was typed against yields to the newer value instead of reverting it.
  // Adjusted while rendering, once per revision, rather than in an effect.
  const [rebasedFor, setRebasedFor] = useState<string | null>(null);
  if (overview.data && overview.data.revision !== rebasedFor) {
    const saved = overview.data.config;
    setRebasedFor(overview.data.revision);
    setEdits((prev) => rebaseCashbackBandsEdits(prev, saved));
  }

  return (
    <ConfigSection
      id="cashback-bands"
      title="Cashback bands"
      description="Spend bands in place of the monthly cashback caps: each tier earns its full rate on the first part of its eligible card spend in a calendar month, then a base rate on the rest, with no cap. Staged to tagged internal team members until the audience is switched to everyone."
      icon={<Layers className="h-5 w-5 text-green-600" />}
    >
      {overview.isPending ? (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading the bands…
        </div>
      ) : overview.data ? (
        // A failed refresh keeps the last overview on screen with a warning;
        // the error screen is only for a first load.
        <div className="space-y-4">
          {overview.isError && !overview.isFetching && (
            <div className="flex flex-wrap items-center gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              The bands could not be refreshed; showing the last loaded
              settings and status.
              <Button
                size="sm"
                variant="outline"
                onClick={() => void overview.refetch()}
                className="cursor-pointer"
              >
                Retry
              </Button>
            </div>
          )}
          <CashbackBandsBody
            overview={overview.data}
            isRefreshing={overview.isFetching}
            onRefresh={() => void overview.refetch()}
            onReload={async () => !(await overview.refetch()).isError}
            edits={edits}
            setEdits={setEdits}
            onSaved={(next) => {
              // A refresh still in flight was read before the save: cancel it
              // first, so its older response cannot land on top of the saved
              // settings.
              void queryClient
                .cancelQueries({ queryKey: CASHBACK_BANDS_OVERVIEW_KEY })
                .then(() => {
                  queryClient.setQueryData(CASHBACK_BANDS_OVERVIEW_KEY, next);
                  // Drop what the save covered; keep edits made while the
                  // preview was open, which were not part of it.
                  setEdits((prev) =>
                    pendingCashbackBandsEdits(prev, next.config),
                  );
                });
            }}
          />
        </div>
      ) : isNotAvailable(overview.error) ? (
        <NotAvailableYet what="Cashback bands" />
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          The bands&apos; config could not be loaded.
          <Button
            size="sm"
            variant="outline"
            onClick={() => void overview.refetch()}
            className="cursor-pointer"
          >
            Retry
          </Button>
        </div>
      )}
    </ConfigSection>
  );
}

function CashbackBandsBody({
  overview,
  isRefreshing,
  onRefresh,
  onReload,
  edits,
  setEdits,
  onSaved,
}: {
  overview: CashbackBandsOverview;
  isRefreshing: boolean;
  onRefresh: () => void;
  /** Reload the overview; resolves whether it succeeded. */
  onReload: () => Promise<boolean>;
  edits: CashbackBandsEdits;
  setEdits: React.Dispatch<React.SetStateAction<CashbackBandsEdits>>;
  onSaved: (next: CashbackBandsOverview) => void;
}) {
  const saved = overview.config;
  const form = applyCashbackBandsEdits(saved, edits);
  const errors = cashbackBandsFieldErrors(form);
  const hasErrors = Object.keys(errors).length > 0;
  const changes = hasErrors ? {} : cashbackBandsChanges(form, saved);
  const changeCount = Object.keys(changes).length;
  const touched = Object.keys(edits).length > 0;
  // Now, to the minute: whether a start date is past moves with it.
  const clock = useMinuteClock();

  // The purchase month the preview simulates; blank is the server's default.
  // Checked before the request: from 2000 on, and not after this UTC month.
  const [month, setMonth] = useState("");
  const monthError = bandsPreviewMonthError(
    month,
    clock === null ? undefined : new Date(clock),
  );

  const [previewed, setPreviewed] = useState<{
    changes: Partial<CashbackBandsConfig>;
    preview: CashbackBandsPreview;
    /** When the preview arrived: the save instant until the clock ticks. */
    at: number;
  } | null>(null);
  // Set when a save was refused (409): the server's reason, and whether the
  // latest settings have loaded yet. Cleared by the next preview.
  const [stale, setStale] = useState<StaleSave | null>(null);
  const reloadAttempt = useRef(0);

  // Reload after a refused save, and say so only once it has landed.
  const reloadAfterStale = (message: string) => {
    reloadAttempt.current += 1;
    const attempt = reloadAttempt.current;
    setStale({ message, reload: "pending", attempt });
    void onReload().then((ok) =>
      setStale((prev) =>
        prev && prev.attempt === attempt
          ? { ...prev, reload: ok ? "done" : "failed" }
          : prev,
      ),
    );
  };

  // A box set back to the saved value drops its override.
  const set = <K extends keyof CashbackBandsDraft>(
    field: K,
    value: CashbackBandsDraft[K],
  ) => setEdits((prev) => withCashbackBandsEdit(prev, field, value, saved));
  const settle = (field: keyof CashbackBandsDraft) =>
    setEdits((prev) => settleCashbackBandsEdit(prev, field, saved));

  const previewMutation = useMutation({
    mutationFn: async (input: {
      changes: Partial<CashbackBandsConfig>;
      month: string;
    }) =>
      (
        await previewCashbackBandsConfig(
          cashbackBandsPreviewBody(input.changes, input.month),
        )
      ).data.data,
    onSuccess: (preview, input) => {
      setStale(null);
      setPreviewed({ changes: input.changes, preview, at: Date.now() });
      // The server previewed against newer settings than this page shows
      // (another admin saved): bring the page up to date behind the dialog.
      if (preview.revision !== overview.revision) onRefresh();
    },
    // The API layer toasts the server's reason; the form stays as typed.
  });

  // Read from the form so the help lines follow what the admin is typing.
  const rateText = (
    field: "tier1Rate" | "tier2Rate" | "tier3Rate" | "baseRate",
    fallback: string,
  ) => {
    const rate = errors[field] ? undefined : fromPercentInput(form[field]);
    return rate === undefined ? fallback : formatCashbackRate(rate);
  };
  const baseText = rateText("baseRate", "the base rate");
  const startsAtIso = errors.startsAt ? null : utcInputToIso(form.startsAt);
  // What saving the form now would release, judged at this minute.
  const release: ReleaseKind =
    clock === null
      ? null
      : cashbackBandsRelease(saved, { ...saved, ...changes }, new Date(clock));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={saved.enabled ? "success" : "muted"}>
          {saved.enabled ? "Bands on" : "Bands off — caps for everyone"}
        </Badge>
        <Badge variant={saved.audience === "everyone" ? "warning" : "muted"}>
          {saved.audience === "everyone" ? "Released to everyone" : "Team only"}
        </Badge>
        {saved.startsAt && (
          <Badge variant="info">Purchases from {formatUtc(saved.startsAt)}</Badge>
        )}
        {overview.updatedAt && (
          <span className="text-xs text-gray-500">
            Saved {formatDateTime(overview.updatedAt)}
          </span>
        )}
      </div>

      <StatusPanel
        overview={overview}
        isRefreshing={isRefreshing}
        onRefresh={onRefresh}
      />

      {/* Locked while a preview is being computed: an edit made then would
          not be in the preview, and could be lost or saved unseen. The open
          preview dialog is modal, so the form stays locked until it closes. */}
      <fieldset
        disabled={previewMutation.isPending}
        className="m-0 min-w-0 space-y-4 border-0 p-0 disabled:opacity-60"
      >
        <Group
          title="Switch and audience"
          description="Whether the bands replace the monthly caps, for whom, and from when."
        >
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
            <SwitchField
              field="enabled"
              checked={form.enabled}
              onChange={(value) => set("enabled", value)}
              help="On: cardholders the audience covers earn on the bands, with no monthly cap. Off: every cardholder stays on the monthly caps."
            />
            <div className="space-y-1.5">
              <Label htmlFor="cashback-bands-audience">
                {CASHBACK_BANDS_FIELD_LABELS.audience}
                <InfoTooltip text="Team: only internal team members tagged “Cashback bands” on Config → Internal team are on the bands; every other cardholder keeps the monthly caps. Everyone: every cardholder." />
              </Label>
              <select
                id="cashback-bands-audience"
                value={form.audience}
                onChange={(event) =>
                  set("audience", event.target.value as CashbackBandsAudience)
                }
                className={SELECT_CLASS}
              >
                {(["team", "everyone"] as const).map((audience) => (
                  <option key={audience} value={audience}>
                    {CASHBACK_BANDS_AUDIENCE_LABELS[audience]}
                  </option>
                ))}
              </select>
              <p className="text-xs text-gray-500">
                “Team” means members tagged “Cashback bands” on{" "}
                <Link
                  href="/internal-team"
                  className="font-medium text-indigo-600 hover:underline"
                >
                  Config → Internal team
                </Link>{" "}
                {overview.status.taggedMembers === null
                  ? "(how many are tagged could not be read just now)."
                  : `(${count(overview.status.taggedMembers)} tagged now).`}
              </p>
            </div>
            <DateField
              field="startsAt"
              value={form.startsAt}
              onChange={(value) => set("startsAt", value)}
              error={errors.startsAt}
              help={
                startsAtIso
                  ? `Purchases before ${formatUtc(startsAtIso)} stay on the monthly caps.`
                  : "Not set: no purchase is kept on the caps by date."
              }
            />
          </div>
          {form.audience === "everyone" && (
            <div className="mt-4 flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                {release === "audience" ? (
                  <>
                    <strong>Saving this puts every cardholder on the bands.</strong>{" "}
                    Once saved, their purchases earn on the bands instead of
                    being held to the monthly caps — not only tagged team
                    members — except those kept on the caps below. The preview
                    shows what last month would have cost.
                  </>
                ) : release === "start" ? (
                  <>
                    <strong>
                      Saving this puts purchases held to the caps until the
                      start on the bands now.
                    </strong>{" "}
                    The bands are released to everyone, and the start is{" "}
                    {startsAtIso ? "moved to a time already passed" : "cleared"}
                    : every cardholder&apos;s purchases from now on earn on the
                    bands instead of the monthly caps.
                  </>
                ) : release === "grandfather" ? (
                  <>
                    <strong>
                      Saving this takes grandfathered members off their capped
                      terms.
                    </strong>{" "}
                    The bands are released to everyone: members who were kept
                    on the caps for the tier they held before the bands earn
                    on the bands from now on.
                  </>
                ) : form.enabled ? (
                  <>
                    <strong>The bands are released to everyone.</strong>{" "}
                    Switching back to the team puts every untagged cardholder
                    back on the monthly caps.
                  </>
                ) : (
                  <>
                    <strong>The audience is everyone.</strong> Turning the
                    bands on puts every cardholder on them, not only tagged
                    team members.
                  </>
                )}
              </p>
            </div>
          )}
        </Group>

        <Group
          title="Bands"
          description="Each tier earns its band rate on the first part of its eligible card spend in a calendar month (UTC), then the base rate on the rest. The band rates are the bands' own: the tier percentages in Cashback on Card Transactions only price purchases on capped terms. Euro spend counts in USD. A purchase that crosses the line is split; a refund takes its spend back out of the month."
        >
          <div className="space-y-4">
            <div className="md:w-1/2 md:pr-2">
              <NumberField
                field="baseRate"
                value={form.baseRate}
                onChange={(value) => set("baseRate", value)}
                onBlur={() => settle("baseRate")}
                error={errors.baseRate}
                suffix="%"
                help="What spend past a tier's band earns, every tier alike."
              />
            </div>
            <TierGrid>
              {CASHBACK_BANDS_TIERS.map(({ tier, key, rateField, limitField }) => {
                const label = CASHBACK_BANDS_TIER_LABELS[tier];
                const limit = errors[limitField]
                  ? null
                  : Number(form[limitField]);
                return (
                  <TierCard key={key} tier={key.replace("tier", "Tier ")}>
                    <NumberField
                      field={rateField}
                      value={form[rateField]}
                      onChange={(value) => set(rateField, value)}
                      onBlur={() => settle(rateField)}
                      error={errors[rateField]}
                      suffix="%"
                      help={`What ${label} earns inside its band.`}
                    />
                    <NumberField
                      field={limitField}
                      value={form[limitField]}
                      onChange={(value) => set(limitField, value)}
                      onBlur={() => settle(limitField)}
                      error={errors[limitField]}
                      suffix="USD"
                      help={`${label} earns ${rateText(
                        rateField,
                        "its band rate",
                      )} on the first ${
                        limit === null ? "part" : formatBandUsd(limit)
                      } of eligible spend each month, then ${baseText}.`}
                    />
                  </TierCard>
                );
              })}
            </TierGrid>
          </div>
        </Group>

        <Group
          title="What counts toward the band"
          description="Purchases priced by something else keep their own rate. These decide whether they still use up the month's band."
        >
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
            <SwitchField
              field="countCategorySpend"
              checked={form.countCategorySpend}
              onChange={(value) => set("countCategorySpend", value)}
              help="Purchases earning category cashback (AI, streaming, music, rides, airlines) count toward the band."
            />
            <SwitchField
              field="countCampaignSpend"
              checked={form.countCampaignSpend}
              onChange={(value) => set("countCampaignSpend", value)}
              help="Purchases earning a campaign's cashback count toward the band."
            />
          </div>
        </Group>

        <Group
          title="Who stays on the caps"
          description="Cardholders the bands do not cover keep today's capped terms — the tier rates and monthly caps set in Cashback on Card Transactions."
        >
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
            <SwitchField
              field="grandfatherPaidPrime"
              checked={form.grandfatherPaidPrime}
              onChange={(value) => set("grandfatherPaidPrime", value)}
              help="Members who have held Prime since before the cutoff keep the capped terms until that hold ends: their USDC membership renews, their FUSE lock's term ends, or they stop holding in Earn."
            />
            <SwitchField
              field="grandfatherPaidUltra"
              checked={form.grandfatherPaidUltra}
              onChange={(value) => set("grandfatherPaidUltra", value)}
              help="The same for Ultra. A member who has moved up a tier since the cutoff is on the bands at their new tier."
            />
            <DateField
              field="grandfatherSubscribedBefore"
              value={form.grandfatherSubscribedBefore}
              onChange={(value) => set("grandfatherSubscribedBefore", value)}
              error={errors.grandfatherSubscribedBefore}
              help={
                !form.grandfatherPaidPrime && !form.grandfatherPaidUltra
                  ? "Not used while no tier is kept on the caps."
                  : form.grandfatherSubscribedBefore
                    ? "A tier held since before this — by USDC membership, FUSE lock or Hold in Earn — keeps the caps until that hold ends."
                    : startsAtIso
                      ? `Empty: uses the start (${formatUtc(startsAtIso)}).`
                      : "Empty: uses the start — and with no start either, nobody is kept on the caps."
              }
            />
          </div>
        </Group>
      </fieldset>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="cashback-bands-preview-month">
            Simulate purchases from
            <InfoTooltip text="The month of real purchases the preview prices on today's caps and on the bands. Empty: the server's default, the last full month." />
          </Label>
          <Input
            id="cashback-bands-preview-month"
            type="month"
            placeholder="YYYY-MM"
            max={utcMonth()}
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            disabled={previewMutation.isPending}
            aria-invalid={monthError ? true : undefined}
            className="w-44"
          />
        </div>
        <Button
          onClick={() => previewMutation.mutate({ changes, month })}
          disabled={
            hasErrors || Boolean(monthError) || previewMutation.isPending
          }
          className="cursor-pointer"
        >
          {previewMutation.isPending ? (
            <Loader2 className="animate-spin" />
          ) : (
            <Eye />
          )}
          {changeCount > 0 ? "Preview changes" : "Preview impact"}
        </Button>
        <Button
          variant="outline"
          onClick={() => setEdits({})}
          disabled={!touched || previewMutation.isPending}
          className="cursor-pointer"
        >
          <RotateCcw />
          Discard
        </Button>
        <span className="text-xs text-gray-500">
          {monthError ??
            (hasErrors
              ? "Fix the highlighted fields to preview."
              : changeCount > 0
                ? `${changeCount} unsaved change${changeCount === 1 ? "" : "s"}. Nothing is saved until you confirm the preview.`
                : "No changes. Preview to see what the saved bands cost against the caps.")}
        </span>
      </div>

      {stale && (
        <div className="flex flex-wrap items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          {stale.reload === "pending" ? (
            <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <p className="min-w-0 flex-1">
            <strong>Nothing was saved.</strong>{" "}
            {stale.message.replace(/[.\s]+$/, "")}.{" "}
            {stale.reload === "pending"
              ? "Loading the latest settings… Your edits are kept."
              : stale.reload === "done"
                ? "The latest settings are loaded and your edits are kept: preview again before confirming."
                : "The latest settings could not be loaded. Your edits are kept: retry, then preview again before confirming."}
          </p>
          {stale.reload === "failed" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => reloadAfterStale(stale.message)}
              className="cursor-pointer"
            >
              Retry
            </Button>
          )}
        </div>
      )}

      {previewed && (
        <ConfigPreviewDialog
          changes={previewed.changes}
          preview={previewed.preview}
          previewedAt={previewed.at}
          onClose={() => setPreviewed(null)}
          onSaved={(next) => {
            setPreviewed(null);
            onSaved(next);
          }}
          onStale={(message) => {
            // The save was refused as no longer the previewed change (saved
            // by someone else, another save in progress, or not what was
            // previewed): close it and reload, so the next preview is
            // against the latest settings.
            setPreviewed(null);
            reloadAfterStale(message);
          }}
        />
      )}
    </div>
  );
}

function StatusPanel({
  overview,
  isRefreshing,
  onRefresh,
}: {
  overview: CashbackBandsOverview;
  isRefreshing: boolean;
  onRefresh: () => void;
}) {
  const { status, config, tierRates } = overview;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Status</CardTitle>
        <CardAction>
          <Button
            size="xs"
            variant="ghost"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="cursor-pointer"
          >
            <RefreshCw className={isRefreshing ? "animate-spin" : undefined} />
            Refresh
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-6">
          <Stat label="Month (UTC)" value={formatBandsMonth(status.month)} />
          <Stat
            label="Users counted"
            value={figure(status.countedUsers, count)}
          />
          <Stat
            label="Spend counted"
            value={figure(status.countedSpendUsd, (value) => formatUsd(value))}
          />
          <Stat
            label="Past their band"
            value={figure(status.usersPastBand, count)}
          />
          <Stat
            label="Tagged members"
            value={
              status.taggedMembers === null ? (
                figure(null, count)
              ) : (
                <Link
                  href="/internal-team"
                  className="text-indigo-600 hover:underline"
                >
                  {count(status.taggedMembers)}
                </Link>
              )
            }
          />
          <Stat
            label="Held tier before bands"
            value={
              status.grandfathered ? (
                <span title="Holds from before the cutoff still running: at most this many are kept on the caps — a member who has moved up a tier since is not.">
                  {figure(status.grandfathered.subscription, count)} USDC ·{" "}
                  {figure(status.grandfathered.lock, count)} FUSE lock ·{" "}
                  {figure(status.grandfathered.balance, count)} Earn
                </span>
              ) : (
                figure(status.grandfatheredSubscriptions, count)
              )
            }
          />
        </dl>

        <div>
          <h5 className="mb-1 text-xs font-medium text-gray-500 uppercase">
            Bands (saved)
          </h5>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tier</TableHead>
                <TableHead className="text-right">Band rate</TableHead>
                <TableHead className="text-right">On the first</TableHead>
                <TableHead className="text-right">Then</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {CASHBACK_BANDS_TIERS.map(({ tier, key, limitField }) => (
                <TableRow key={tier}>
                  <TableCell className="font-medium">
                    {CASHBACK_BANDS_TIER_LABELS[tier]}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatCashbackRate(tierRates[key])}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatBandUsd(config[limitField])} a month
                  </TableCell>
                  <TableCell className="text-right">
                    {formatCashbackRate(config.baseRate)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Preview → Confirm for a config save. Shows the server's own reading of the
 * change — the field diff, its warnings and a month of purchases priced both
 * ways — and saves exactly the fields that were previewed.
 */
function ConfigPreviewDialog({
  changes,
  preview,
  previewedAt,
  onClose,
  onSaved,
  onStale,
}: {
  changes: Partial<CashbackBandsConfig>;
  preview: CashbackBandsPreview;
  /** When the preview arrived (epoch ms). */
  previewedAt: number;
  onClose: () => void;
  onSaved: (next: CashbackBandsOverview) => void;
  /** The save was refused (409) as not the previewed change; the server's reason. */
  onStale: (message: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  // The last time Confirm was pressed: a start that has passed since the
  // minute clock last ticked still asks for the acknowledgement.
  const [confirmedAt, setConfirmedAt] = useState<number | null>(null);
  const clock = useMinuteClock();
  const { impact } = preview;
  const difference = describeBandsDifference(impact.differenceUsd);
  // Whether saving now releases the bands: the audience widening while they
  // are on, bands set to everyone switched on, a start cleared or moved to
  // now or earlier, or paid Prime taken off the caps.
  const saveAt = Math.max(clock ?? 0, confirmedAt ?? 0, previewedAt);
  const release: ReleaseKind = cashbackBandsRelease(
    preview.current,
    preview.proposed,
    new Date(saveAt),
  );
  const releasing = release !== null;
  const hasChanges =
    preview.changes.length > 0 && Object.keys(changes).length > 0;

  const mutation = useMutation({
    // Bound to the preview: the server saves only if the settings are still
    // the ones this preview (and its release acknowledgement) was computed
    // on, and the change sent is the one previewed.
    mutationFn: async () =>
      (
        await updateCashbackBandsConfig({
          ...changes,
          expectedRevision: preview.revision,
          confirmation: preview.confirmation,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        })
      ).data.data,
    onSuccess: (next) => {
      toast.success("Cashback bands saved");
      onSaved(next);
    },
    // The API layer toasts the server's reason. A refused preview (409)
    // closes, to be previewed again; anything else (an inactive admin
    // account, the account check failing) stays open with the reason.
    onError: (error) => {
      if (statusOf(error) === 409) onStale(describeApiError(error));
    },
  });

  const confirm = () => {
    // Judged at the save instant, not only at the last clock tick.
    const now = Date.now();
    setConfirmedAt(now);
    if (
      cashbackBandsRelease(preview.current, preview.proposed, new Date(now)) &&
      !acknowledged
    ) {
      return;
    }
    mutation.mutate();
  };

  const close = () => {
    if (!mutation.isPending) onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => (open ? null : close())}>
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {hasChanges
              ? "Review changes to cashback bands"
              : "Cashback bands against the caps"}
          </DialogTitle>
          <DialogDescription>
            Computed by the server on the purchases of{" "}
            {formatBandsMonth(impact.month)}.{" "}
            {hasChanges
              ? "Nothing is saved until you confirm."
              : "No change to save: this is the saved bands against the caps."}
          </DialogDescription>
        </DialogHeader>

        {preview.warnings.length > 0 && (
          <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <ul className="list-disc space-y-1 pl-4">
              {preview.warnings.map((warning, index) => (
                <li key={`${index}-${warning}`}>{warning}</li>
              ))}
            </ul>
          </div>
        )}

        {releasing && (
          <div className="space-y-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-900">
            <p>
              {release === "start" ? (
                <>
                  <strong>
                    This puts purchases held to the caps until the start on the
                    bands now.
                  </strong>{" "}
                  The bands are released to everyone and the start is{" "}
                  {preview.proposed.startsAt
                    ? `moved to ${formatUtc(preview.proposed.startsAt)}`
                    : "cleared"}
                  : every cardholder&apos;s purchases from now on earn on the
                  bands instead of the monthly caps, except those still kept
                  on the caps.
                </>
              ) : release === "grandfather" ? (
                <>
                  <strong>
                    This takes grandfathered members off their capped terms.
                  </strong>{" "}
                  The bands are released to everyone: members who were kept
                  on the caps for the tier they held before the bands earn on
                  the bands from now on.
                </>
              ) : (
                <>
                  <strong>This puts every cardholder on the bands.</strong>{" "}
                  Their purchases earn on the bands instead of being held to
                  the monthly caps — not only tagged team members — except
                  those kept on the caps.
                </>
              )}
            </p>
            <div className="flex items-center gap-2">
              <Checkbox
                id="cashback-bands-release-ack"
                checked={acknowledged}
                onCheckedChange={(checked) => setAcknowledged(checked === true)}
              />
              <Label htmlFor="cashback-bands-release-ack" className="text-xs">
                {release === "audience"
                  ? "I understand this releases the bands to all cardholders."
                  : "I understand this puts these purchases on the bands from now on."}
              </Label>
            </div>
          </div>
        )}

        <div>
          <h5 className="mb-1 text-xs font-medium text-gray-500 uppercase">
            Changes
          </h5>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Setting</TableHead>
                <TableHead>Now</TableHead>
                <TableHead>After</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {preview.changes.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-gray-500">
                    The server sees no change.
                  </TableCell>
                </TableRow>
              ) : (
                preview.changes.map((change) => (
                  <TableRow key={change.field}>
                    <TableCell className="font-medium">
                      {CASHBACK_BANDS_FIELD_LABELS[change.field] ?? change.field}
                    </TableCell>
                    <TableCell className="text-gray-500">
                      {formatCashbackBandsValue(change.field, change.from)}
                    </TableCell>
                    <TableCell>
                      {formatCashbackBandsValue(change.field, change.to)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div>
          <h5 className="mb-1 text-xs font-medium text-gray-500 uppercase">
            Impact on {formatBandsMonth(impact.month)} (as if released to
            everyone)
          </h5>
          <p className="mb-3 text-xs text-gray-600">
            Every cardholder with eligible spend that month, priced on
            today&apos;s monthly caps and on the{" "}
            {hasChanges ? "proposed" : "saved"} bands. Euro purchases without a
            USD figure are converted at {formatNumber(impact.eurToUsd, 4, 2)}{" "}
            USD per EUR.
          </p>
          {impact.estimatedTierUsers > 0 && (
            <p className="mb-3 flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              {count(impact.estimatedTierUsers)}{" "}
              {impact.estimatedTierUsers === 1
                ? "cardholder's tier"
                : "cardholders' tiers"}{" "}
              that month had to be estimated, so their figures are
              approximate.
            </p>
          )}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-md border border-gray-100 bg-gray-50 p-3 md:grid-cols-4">
            <Stat label="Cardholders" value={count(impact.users)} />
            <Stat label="Eligible spend" value={formatUsd(impact.spendUsd)} />
            <Stat
              label="Cashback on caps"
              value={formatUsd(impact.capsCashbackUsd)}
            />
            <Stat
              label="Cashback on bands"
              value={formatUsd(impact.bandsCashbackUsd)}
            />
            <Stat
              label="Difference"
              value={
                <span
                  className={cn(
                    difference.tone === "more" && "text-amber-700",
                    difference.tone === "less" && "text-emerald-700",
                  )}
                >
                  {difference.text}
                </span>
              }
            />
            <Stat label="Over their band" value={count(impact.usersOverBand)} />
            <Stat
              label="Earning less"
              value={count(impact.usersEarningLess)}
            />
            <Stat
              label="Earning more"
              value={count(impact.usersEarningMore)}
            />
          </dl>
          {impact.byTier.length > 0 && (
            <div className="mt-3 overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tier</TableHead>
                    <TableHead className="text-right">Users</TableHead>
                    <TableHead className="text-right">Spend</TableHead>
                    <TableHead className="text-right">On caps</TableHead>
                    <TableHead className="text-right">On bands</TableHead>
                    <TableHead className="text-right">Difference</TableHead>
                    <TableHead className="text-right">Over band</TableHead>
                    <TableHead className="text-right">Less</TableHead>
                    <TableHead className="text-right">More</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {impact.byTier.map((row) => (
                    <TableRow key={row.tier}>
                      <TableCell className="font-medium">
                        {CASHBACK_BANDS_TIER_LABELS[row.tier] ?? row.tier}
                      </TableCell>
                      <TableCell className="text-right">
                        {count(row.users)}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatUsd(row.spendUsd)}
                      </TableCell>
                      <TableCell className="text-right text-gray-500">
                        {formatUsd(row.capsCashbackUsd)}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatUsd(row.bandsCashbackUsd)}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatSignedUsd(
                          row.bandsCashbackUsd - row.capsCashbackUsd,
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {count(row.usersOverBand)}
                      </TableCell>
                      <TableCell className="text-right">
                        {count(row.usersEarningLess)}
                      </TableCell>
                      <TableCell className="text-right">
                        {count(row.usersEarningMore)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        {hasChanges && (
          <div className="space-y-2">
            <Label htmlFor="cashback-bands-reason">Reason</Label>
            <Textarea
              id="cashback-bands-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              placeholder="e.g. Release to everyone after the team pilot"
              disabled={mutation.isPending}
            />
            <p className="text-muted-foreground text-xs">
              Optional. Saved with the change and your name.
            </p>
          </div>
        )}

        {/* Refused for a reason other than a stale preview — the admin
            account is not active (403), the account check failed (503) —
            the dialog stays open and says why. */}
        {mutation.isError && statusOf(mutation.error) !== 409 && (
          <p className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              <strong>Not saved.</strong> {describeApiError(mutation.error)}
            </span>
          </p>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={close}
            disabled={mutation.isPending}
            className="cursor-pointer"
          >
            {hasChanges ? "Cancel" : "Close"}
          </Button>
          {hasChanges && (
            <Button
              variant={releasing ? "destructive" : "default"}
              onClick={confirm}
              disabled={mutation.isPending || (releasing && !acknowledged)}
              className="cursor-pointer"
            >
              {mutation.isPending && <Loader2 className="animate-spin" />}
              {releasing ? "Release to everyone" : "Confirm and save"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
