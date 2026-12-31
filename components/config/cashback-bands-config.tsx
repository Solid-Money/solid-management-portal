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
  CASHBACK_PURCHASE_LIMIT_AUDIENCE_LABELS,
  applyCashbackBandsEdits,
  bandsPreviewMonthError,
  cashbackBandsChanges,
  cashbackBandsFieldErrors,
  cashbackBandsPreviewBody,
  cashbackBandsReleases,
  describeBandsDifference,
  describeCapsUnderBands,
  describeExemptionRelease,
  describeGrandfatherRelease,
  describePurchaseLimit,
  describePurchaseLimitExceptions,
  exemptsPaidMembers,
  formatBandsMonth,
  formatCashbackBandsValue,
  formatLimitEur,
  formatSignedUsd,
  keepsMembersOnCaps,
  pendingCashbackBandsEdits,
  purchaseLimitReleases,
  rebaseCashbackBandsEdits,
  releaseFrom,
  releaseKey,
  settleCashbackBandsEdit,
  supportsPurchaseLimit,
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
import { TERMS_POSTPONEMENT_OVERVIEW_KEY } from "@/lib/terms-postponement";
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
    <span
      className="font-normal text-gray-400"
      title="Could not be read just now"
    >
      Unavailable
    </span>
  );
}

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
              The bands could not be refreshed; showing the last loaded settings
              and status.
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
                  // Today's terms changed: the postponed terms section
                  // compares against them.
                  void queryClient.invalidateQueries({
                    queryKey: TERMS_POSTPONEMENT_OVERVIEW_KEY,
                  });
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
  // A server that predates the per-purchase limit sends none of its
  // settings: its group is not shown, and nothing of it is sent.
  const limitSupported = supportsPurchaseLimit(saved);
  const form = applyCashbackBandsEdits(saved, edits);
  const errors = cashbackBandsFieldErrors(form, {
    purchaseLimit: limitSupported,
  });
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
  // What saving the form now would release, judged at this minute: every
  // effect, since one save can release more than one way.
  const proposed = { ...saved, ...changes };
  const judgedAt = clock === null ? null : new Date(clock);
  const releases =
    judgedAt === null ? [] : cashbackBandsReleases(saved, proposed, judgedAt);
  const limitReleases =
    judgedAt === null || !limitSupported
      ? []
      : purchaseLimitReleases(saved, proposed, judgedAt);
  const limitStartIso = errors.purchaseLimitStartsAt
    ? null
    : utcInputToIso(form.purchaseLimitStartsAt);
  const limitAmount = (field: "purchaseLimitUsd" | "purchaseLimitEur") => {
    if (errors[field]) return null;
    const value = Number(form[field]);
    return field === "purchaseLimitEur"
      ? formatLimitEur(value)
      : formatBandUsd(value);
  };
  const savedLimit = describePurchaseLimit(saved);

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
          <Badge variant="info">
            Purchases from {formatUtc(saved.startsAt)}
          </Badge>
        )}
        {limitSupported && (
          <Badge
            variant={
              !savedLimit
                ? "muted"
                : saved.purchaseLimitAudience === "everyone"
                  ? "warning"
                  : "info"
            }
          >
            {savedLimit ?? "Per-purchase limit off"}
          </Badge>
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
                {releases.includes("audience") ? (
                  <>
                    <strong>
                      Saving this puts every cardholder on the bands.
                    </strong>{" "}
                    {startsAtIso
                      ? `From ${formatUtc(startsAtIso)}`
                      : "Once saved"}
                    , their purchases earn on the bands instead of being held to
                    the monthly caps — not only tagged team members
                    {keepsMembersOnCaps(proposed)
                      ? " — except those kept on the caps below"
                      : ""}
                    . The preview shows what last month would have cost.
                    {releases.includes("grandfather") && (
                      <>
                        {" "}
                        <strong>
                          Saving this takes grandfathered members off their
                          capped terms.
                        </strong>{" "}
                        {describeGrandfatherRelease(
                          saved,
                          proposed,
                          judgedAt ?? undefined,
                        )}
                      </>
                    )}
                  </>
                ) : releases.length > 0 ? (
                  <>
                    {releases.includes("start") && (
                      <>
                        <strong>
                          Saving this puts purchases held to the caps until the
                          start on the bands now.
                        </strong>{" "}
                        The bands are released to everyone, and the start is{" "}
                        {startsAtIso
                          ? "moved to a time already passed"
                          : "cleared"}
                        : every cardholder&apos;s purchases from now on earn on
                        the bands instead of the monthly caps
                        {keepsMembersOnCaps(proposed)
                          ? ", except those still kept on the caps"
                          : ""}
                        .
                      </>
                    )}
                    {releases.includes("grandfather") && (
                      <>
                        {releases.includes("start") && " "}
                        <strong>
                          Saving this takes grandfathered members off their
                          capped terms.
                        </strong>{" "}
                        {describeGrandfatherRelease(
                          saved,
                          proposed,
                          judgedAt ?? undefined,
                        )}
                      </>
                    )}
                  </>
                ) : form.enabled ? (
                  <>
                    <strong>The bands are released to everyone.</strong>{" "}
                    Switching back to the team puts every untagged cardholder
                    back on the monthly caps.
                  </>
                ) : (
                  <>
                    <strong>The audience is everyone.</strong> Turning the bands
                    on puts every cardholder on them, not only tagged team
                    members.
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
              {CASHBACK_BANDS_TIERS.map(
                ({ tier, key, rateField, limitField }) => {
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
                },
              )}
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

        {limitSupported && (
          <Group
            title="Per-purchase limit"
            description="Each card purchase earns cashback on its first part only; the rest of it earns nothing. It applies on the monthly caps and on the bands alike — on the bands, only that part counts toward the month's band. A refund comes off the part above the limit first."
          >
            <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
              <SwitchField
                field="purchaseLimitEnabled"
                checked={form.purchaseLimitEnabled}
                onChange={(value) => set("purchaseLimitEnabled", value)}
                help="On: purchases of cardholders the audience covers earn on their first part only. Off: every purchase earns on the whole of it."
              />
              <div className="space-y-1.5">
                <Label htmlFor="cashback-bands-purchaseLimitAudience">
                  {CASHBACK_BANDS_FIELD_LABELS.purchaseLimitAudience}
                  <InfoTooltip text="Team: only internal team members tagged “Per-purchase cashback limit” on Config → Internal team; every other cardholder earns on the whole purchase. Everyone: every cardholder." />
                </Label>
                <select
                  id="cashback-bands-purchaseLimitAudience"
                  value={form.purchaseLimitAudience}
                  onChange={(event) =>
                    set(
                      "purchaseLimitAudience",
                      event.target.value as CashbackBandsAudience,
                    )
                  }
                  className={SELECT_CLASS}
                >
                  {(["team", "everyone"] as const).map((audience) => (
                    <option key={audience} value={audience}>
                      {CASHBACK_PURCHASE_LIMIT_AUDIENCE_LABELS[audience]}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500">
                  “Team” means members tagged “Per-purchase cashback limit” on{" "}
                  <Link
                    href="/internal-team"
                    className="font-medium text-indigo-600 hover:underline"
                  >
                    Config → Internal team
                  </Link>{" "}
                  {typeof overview.status.purchaseLimitTaggedMembers ===
                  "number"
                    ? `(${count(overview.status.purchaseLimitTaggedMembers)} tagged now).`
                    : "(how many are tagged could not be read just now)."}
                </p>
              </div>
              <DateField
                field="purchaseLimitStartsAt"
                value={form.purchaseLimitStartsAt}
                onChange={(value) => set("purchaseLimitStartsAt", value)}
                error={errors.purchaseLimitStartsAt}
                help={
                  limitStartIso
                    ? `Purchases before ${formatUtc(limitStartIso)} earn on the whole purchase. Give members notice before it starts; the preview warns when it is close.`
                    : "Not set: purchases from the moment it is saved are limited."
                }
              />
              <div className="hidden md:block" />
              <NumberField
                field="purchaseLimitUsd"
                value={form.purchaseLimitUsd}
                onChange={(value) => set("purchaseLimitUsd", value)}
                onBlur={() => settle("purchaseLimitUsd")}
                error={errors.purchaseLimitUsd}
                suffix="USD"
                help={`A dollar purchase earns cashback on its first ${
                  limitAmount("purchaseLimitUsd") ?? "part"
                } only.`}
              />
              <NumberField
                field="purchaseLimitEur"
                value={form.purchaseLimitEur}
                onChange={(value) => set("purchaseLimitEur", value)}
                onBlur={() => settle("purchaseLimitEur")}
                error={errors.purchaseLimitEur}
                suffix="EUR"
                help={`A euro-card purchase earns cashback on its first ${
                  limitAmount("purchaseLimitEur") ?? "part"
                } only.`}
              />
              <SwitchField
                field="purchaseLimitCampaigns"
                checked={form.purchaseLimitCampaigns}
                onChange={(value) => set("purchaseLimitCampaigns", value)}
                help="A campaign's cashback is priced on the limited part too. Off: a campaign pays on the whole purchase."
              />
              <SwitchField
                field="purchaseLimitCategory"
                checked={form.purchaseLimitCategory}
                onChange={(value) => set("purchaseLimitCategory", value)}
                help="Category cashback (AI, streaming, music, rides, airlines) is priced on the limited part too. Usually off: it has its own cap on each purchase."
              />
              <SwitchField
                field="purchaseLimitCustomRates"
                checked={form.purchaseLimitCustomRates}
                onChange={(value) => set("purchaseLimitCustomRates", value)}
                help="A cashback rate an operator pinned to a user or a transaction is limited too. Off: a pinned rate earns on the whole purchase."
              />
              <div className="hidden md:block" />
              <SwitchField
                field="purchaseLimitExemptPaid"
                checked={form.purchaseLimitExemptPaid}
                onChange={(value) => set("purchaseLimitExemptPaid", value)}
                help="Prime and Ultra members who paid for their tier — by USDC membership or FUSE lock — since before the cutoff earn on the whole purchase until the membership renews or the lock's term ends. Hold in Earn, trials and points are not exempt."
              />
              <DateField
                field="purchaseLimitExemptBefore"
                value={form.purchaseLimitExemptBefore}
                onChange={(value) => set("purchaseLimitExemptBefore", value)}
                error={errors.purchaseLimitExemptBefore}
                help={
                  !form.purchaseLimitExemptPaid
                    ? "Not used while paid members are not exempt."
                    : form.purchaseLimitExemptBefore
                      ? "A tier paid for since before this keeps the whole purchase until that membership renews or lock ends."
                      : limitStartIso
                        ? `Empty: uses the limit's start (${formatUtc(limitStartIso)}).`
                        : "Empty: uses the limit's start — and with no start either, nobody is exempt."
                }
              />
            </div>
            {form.purchaseLimitEnabled &&
              form.purchaseLimitAudience === "everyone" && (
                <div className="mt-4 flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <p>
                    {limitReleases.includes("audience") ? (
                      <>
                        <strong>
                          Saving this limits every cardholder&apos;s cashback.
                        </strong>{" "}
                        {limitStartIso
                          ? `From ${formatUtc(limitStartIso)}`
                          : "Once saved"}
                        , the limit reaches every cardholder, not only tagged
                        team members: only the first part of each purchase
                        earns. {describePurchaseLimitExceptions(proposed)}{" "}
                        Announce it ahead, and update the help center, Solid AI
                        and the app copy at the same time. The preview shows
                        what it would have saved last month.
                        {limitReleases.includes("exemption") && (
                          <>
                            {" "}
                            <strong>
                              {exemptsPaidMembers(proposed)
                                ? "Saving this narrows the exemption of paid members."
                                : "Saving this ends the exemption of paid members."}
                            </strong>{" "}
                            {describeExemptionRelease(
                              proposed,
                              judgedAt ?? undefined,
                            )}
                          </>
                        )}
                      </>
                    ) : limitReleases.length > 0 ? (
                      <>
                        {limitReleases.includes("start") && (
                          <>
                            <strong>
                              Saving this limits purchases that were to earn on
                              the whole purchase until the start.
                            </strong>{" "}
                            The start is{" "}
                            {limitStartIso
                              ? "moved to a time already passed"
                              : "cleared"}
                            : every cardholder&apos;s purchases from now on are
                            limited. {describePurchaseLimitExceptions(proposed)}
                          </>
                        )}
                        {limitReleases.includes("exemption") && (
                          <>
                            {limitReleases.includes("start") && " "}
                            <strong>
                              {exemptsPaidMembers(proposed)
                                ? "Saving this narrows the exemption of paid members."
                                : "Saving this ends the exemption of paid members."}
                            </strong>{" "}
                            {describeExemptionRelease(
                              proposed,
                              judgedAt ?? undefined,
                            )}
                          </>
                        )}
                      </>
                    ) : (
                      <>
                        <strong>The limit applies to everyone.</strong>{" "}
                        Switching back to the team lets every untagged
                        cardholder earn on the whole purchase again.
                      </>
                    )}
                  </p>
                </div>
              )}
          </Group>
        )}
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
  const savedLimit = describePurchaseLimit(config);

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

        {supportsPurchaseLimit(config) && (
          <p className="text-xs text-gray-600">
            <span className="font-medium text-gray-700">
              Per-purchase limit (saved):
            </span>{" "}
            {savedLimit
              ? `${savedLimit}${
                  config.purchaseLimitStartsAt
                    ? `, from ${formatUtc(config.purchaseLimitStartsAt)}`
                    : ""
                }.`
              : "Off — every purchase earns on the whole of it."}{" "}
            {typeof status.purchaseLimitTaggedMembers === "number" && (
              <>
                <Link
                  href="/internal-team"
                  className="text-indigo-600 hover:underline"
                >
                  {count(status.purchaseLimitTaggedMembers)} tagged
                </Link>{" "}
                for it on the internal team.
              </>
            )}
          </p>
        )}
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
  // Each acknowledgement holds the release effects it was given (see
  // `releaseKey`): it counts only while the save still causes exactly those.
  // The per-purchase limit's release is acknowledged on its own: one save
  // can release the bands, the limit, or both.
  const [acknowledged, setAcknowledged] = useState<string | null>(null);
  const [limitAcknowledged, setLimitAcknowledged] = useState<string | null>(
    null,
  );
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
  const releases = cashbackBandsReleases(
    preview.current,
    preview.proposed,
    new Date(saveAt),
  );
  const limitReleases = purchaseLimitReleases(
    preview.current,
    preview.proposed,
    new Date(saveAt),
  );
  const bandsKey = releaseKey(releases);
  const limitKey = releaseKey(limitReleases);
  const bandsReleasing = releases.length > 0;
  const limitReleasing = limitReleases.length > 0;
  const releasing = bandsReleasing || limitReleasing;
  // An acknowledgement given for other effects (a start passed since) shows
  // unticked and does not count.
  const bandsAcknowledged = bandsReleasing && acknowledged === bandsKey;
  const limitAcknowledgedNow = limitReleasing && limitAcknowledged === limitKey;
  const needsAcknowledgement =
    (bandsReleasing && !bandsAcknowledged) ||
    (limitReleasing && !limitAcknowledgedNow);
  const limitImpact = impact.purchaseLimit;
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
    const bandsNow = releaseKey(
      cashbackBandsReleases(preview.current, preview.proposed, new Date(now)),
    );
    const limitNow = releaseKey(
      purchaseLimitReleases(preview.current, preview.proposed, new Date(now)),
    );
    // Each release must have been acknowledged for exactly what it does now.
    if (
      (bandsNow !== "" && acknowledged !== bandsNow) ||
      (limitNow !== "" && limitAcknowledged !== limitNow)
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

        {bandsReleasing && (
          <div className="space-y-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-900">
            {releases.includes("audience") && (
              <p>
                <strong>This puts every cardholder on the bands.</strong>{" "}
                {preview.proposed.startsAt
                  ? `From ${formatUtc(preview.proposed.startsAt)}`
                  : "From now on"}
                , their purchases earn on the bands instead of being held to the
                monthly caps — not only tagged team members
                {keepsMembersOnCaps(preview.proposed)
                  ? " — except those kept on the caps"
                  : ""}
                .
              </p>
            )}
            {releases.includes("start") && (
              <p>
                <strong>
                  This puts purchases held to the caps until the start on the
                  bands now.
                </strong>{" "}
                The bands are released to everyone and the start is{" "}
                {preview.proposed.startsAt
                  ? `moved to ${formatUtc(preview.proposed.startsAt)}`
                  : "cleared"}
                : every cardholder&apos;s purchases from now on earn on the
                bands instead of the monthly caps
                {keepsMembersOnCaps(preview.proposed)
                  ? ", except those still kept on the caps"
                  : ""}
                .
              </p>
            )}
            {releases.includes("grandfather") && (
              <p>
                <strong>
                  This takes grandfathered members off their capped terms.
                </strong>{" "}
                {describeGrandfatherRelease(
                  preview.current,
                  preview.proposed,
                  new Date(saveAt),
                )}
              </p>
            )}
            <div className="flex items-center gap-2">
              <Checkbox
                id="cashback-bands-release-ack"
                checked={bandsAcknowledged}
                onCheckedChange={(checked) =>
                  setAcknowledged(checked === true ? bandsKey : null)
                }
              />
              <Label htmlFor="cashback-bands-release-ack" className="text-xs">
                {releases.includes("audience")
                  ? "I understand this releases the bands to all cardholders."
                  : `I understand this puts these purchases on the bands ${releaseFrom(
                      preview.proposed.startsAt,
                      new Date(saveAt),
                    )}.`}
              </Label>
            </div>
          </div>
        )}

        {limitReleasing && (
          <div className="space-y-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-900">
            {limitReleases.includes("audience") && (
              <p>
                <strong>
                  This limits every cardholder&apos;s cashback per purchase.
                </strong>{" "}
                {preview.proposed.purchaseLimitStartsAt
                  ? `From ${formatUtc(preview.proposed.purchaseLimitStartsAt)}`
                  : "From now on"}
                , the limit reaches every cardholder, not only tagged team
                members: only the first{" "}
                {formatBandUsd(preview.proposed.purchaseLimitUsd)} of each
                purchase ({formatLimitEur(preview.proposed.purchaseLimitEur)} on
                a euro card) earns cashback.{" "}
                {describePurchaseLimitExceptions(preview.proposed)} Make sure
                members were told, and the help center, Solid AI and the app
                copy say so.
              </p>
            )}
            {limitReleases.includes("start") && (
              <p>
                <strong>
                  This limits purchases that were to earn on the whole purchase
                  until the start.
                </strong>{" "}
                The per-purchase limit is released to everyone and its start is{" "}
                {preview.proposed.purchaseLimitStartsAt
                  ? `moved to ${formatUtc(preview.proposed.purchaseLimitStartsAt)}`
                  : "cleared"}
                : every cardholder&apos;s purchases from now on earn on their
                first part only.{" "}
                {describePurchaseLimitExceptions(preview.proposed)}
              </p>
            )}
            {limitReleases.includes("exemption") && (
              <p>
                <strong>
                  {exemptsPaidMembers(preview.proposed)
                    ? "This narrows the exemption of paid members."
                    : "This ends the exemption of paid members."}
                </strong>{" "}
                {describeExemptionRelease(preview.proposed, new Date(saveAt))}
              </p>
            )}
            <div className="flex items-center gap-2">
              <Checkbox
                id="cashback-purchase-limit-release-ack"
                checked={limitAcknowledgedNow}
                onCheckedChange={(checked) =>
                  setLimitAcknowledged(checked === true ? limitKey : null)
                }
              />
              <Label
                htmlFor="cashback-purchase-limit-release-ack"
                className="text-xs"
              >
                {limitReleases.includes("audience")
                  ? "I understand this limits cashback for all cardholders."
                  : `I understand this limits these purchases ${releaseFrom(
                      preview.proposed.purchaseLimitStartsAt,
                      new Date(saveAt),
                    )}.`}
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
                      {CASHBACK_BANDS_FIELD_LABELS[change.field] ??
                        change.field}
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
              that month had to be estimated, so their figures are approximate.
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
            <Stat label="Earning less" value={count(impact.usersEarningLess)} />
            <Stat label="Earning more" value={count(impact.usersEarningMore)} />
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

        {limitImpact && (
          <div>
            <h5 className="mb-1 text-xs font-medium text-gray-500 uppercase">
              Per-purchase limit on {formatBandsMonth(impact.month)} (as if
              released to everyone)
            </h5>
            {limitImpact.enabled ? (
              <>
                <p className="mb-3 text-xs text-gray-600">
                  The same purchases with only the first{" "}
                  {formatBandUsd(limitImpact.limitUsd)} (
                  {formatLimitEur(limitImpact.limitEur)} on a euro card) of each
                  purchase earning, as the {hasChanges ? "proposed" : "saved"}{" "}
                  settings limit them. Paid members who would be exempt are not
                  left out, so the saving is the most it could be.
                </p>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-md border border-gray-100 bg-gray-50 p-3 md:grid-cols-4">
                  <Stat
                    label="Purchases above it"
                    value={count(limitImpact.purchasesLimited)}
                  />
                  <Stat
                    label="Cardholders limited"
                    value={count(limitImpact.usersLimited)}
                  />
                  <Stat
                    label="On caps, limited"
                    value={
                      <span>
                        {formatUsd(limitImpact.capsCashbackUsd)}{" "}
                        <span className="text-xs font-normal text-emerald-700">
                          {formatSignedUsd(-limitImpact.capsSavingUsd)}
                        </span>
                      </span>
                    }
                  />
                  <Stat
                    label="On bands, limited"
                    value={
                      <span>
                        {formatUsd(limitImpact.bandsCashbackUsd)}{" "}
                        <span className="text-xs font-normal text-emerald-700">
                          {formatSignedUsd(-limitImpact.bandsSavingUsd)}
                        </span>
                      </span>
                    }
                  />
                </dl>
              </>
            ) : (
              <p className="text-xs text-gray-600">
                The limit is off in these settings: every purchase earns on the
                whole of it.
              </p>
            )}
          </div>
        )}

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
              disabled={mutation.isPending || needsAcknowledgement}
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
