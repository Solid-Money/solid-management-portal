"use client";

import { useState } from "react";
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

import { ConfigSection, InfoTooltip } from "@/components/config/config-fields";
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
import {
  getCashbackBandsOverview,
  previewCashbackBandsConfig,
  updateCashbackBandsConfig,
} from "@/lib/api";
import {
  CASHBACK_BANDS_AUDIENCE_LABELS,
  CASHBACK_BANDS_FIELD_LABELS,
  CASHBACK_BANDS_TIERS,
  CASHBACK_BANDS_TIER_LABELS,
  cashbackBandsChanges,
  cashbackBandsFieldErrors,
  cashbackBandsPreviewBody,
  describeBandsDifference,
  describeCapsUnderBands,
  formatBandsMonth,
  formatCashbackBandsValue,
  formatSignedUsd,
  isBandsMonth,
  pendingCashbackBandsEdits,
  releasesCashbackBandsToEveryone,
  settleCashbackBandsEdit,
  toCashbackBandsDraft,
  utcMonth,
  withCashbackBandsEdit,
  type CashbackBandsBooleanField,
  type CashbackBandsDateField,
  type CashbackBandsDraft,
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

  return (
    <p className="flex gap-2 rounded-md border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
      <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-500" />
      <span>
        {config
          ? describeCapsUnderBands(config)
          : "While Cashback bands are on, these monthly caps only apply to cardholders not on the bands: paid Prime members kept on their capped terms, and purchases made before the bands start."}{" "}
        The bands are set in{" "}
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

/** A number box: the base rate (as a percent) or a tier's band limit (USD). */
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
  // field into a change that would revert theirs.
  const [edits, setEdits] = useState<Partial<CashbackBandsDraft>>({});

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
  edits,
  setEdits,
  onSaved,
}: {
  overview: CashbackBandsOverview;
  isRefreshing: boolean;
  onRefresh: () => void;
  edits: Partial<CashbackBandsDraft>;
  setEdits: React.Dispatch<React.SetStateAction<Partial<CashbackBandsDraft>>>;
  onSaved: (next: CashbackBandsOverview) => void;
}) {
  const saved = overview.config;
  const form: CashbackBandsDraft = { ...toCashbackBandsDraft(saved), ...edits };
  const errors = cashbackBandsFieldErrors(form);
  const hasErrors = Object.keys(errors).length > 0;
  const changes = hasErrors ? {} : cashbackBandsChanges(form, saved);
  const changeCount = Object.keys(changes).length;
  const touched = Object.keys(edits).length > 0;

  // The purchase month the preview simulates; blank is the server's default.
  const [month, setMonth] = useState("");
  const monthError =
    month.trim() !== "" && !isBandsMonth(month.trim())
      ? "Use a month as YYYY-MM."
      : null;

  const [previewed, setPreviewed] = useState<{
    changes: Partial<CashbackBandsConfig>;
    preview: CashbackBandsPreview;
  } | null>(null);
  // Set when a save was refused because the settings changed since its
  // preview, so the admin is told to preview again; cleared by the next one.
  const [stale, setStale] = useState(false);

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
      setStale(false);
      setPreviewed({ changes: input.changes, preview });
      // The server previewed against newer settings than this page shows
      // (another admin saved): bring the page up to date behind the dialog.
      if (preview.revision !== overview.revision) onRefresh();
    },
    // The API layer toasts the server's reason; the form stays as typed.
  });

  // Read from the form so the help lines follow what the admin is typing.
  const baseRate = errors.baseRate ? null : fromPercentInput(form.baseRate);
  const baseText =
    baseRate !== null && baseRate !== undefined
      ? formatCashbackRate(baseRate)
      : "the base rate";
  const startsAtIso = errors.startsAt ? null : utcInputToIso(form.startsAt);
  const releasing = releasesCashbackBandsToEveryone(saved, form);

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
                ({count(overview.status.taggedMembers)} tagged now).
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
                {releasing ? (
                  <>
                    <strong>Saving this puts every cardholder on the bands.</strong>{" "}
                    Once saved, their purchases earn on the bands instead of
                    being held to the monthly caps — not only tagged team
                    members — except those kept on the caps below. The preview
                    shows what last month would have cost.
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
          description="Each tier earns its full rate on the first part of its eligible card spend in a calendar month (UTC), then the base rate on the rest. Euro spend counts in USD. A purchase that crosses the line is split; a refund takes its spend back out of the month."
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <NumberField
              field="baseRate"
              value={form.baseRate}
              onChange={(value) => set("baseRate", value)}
              onBlur={() => settle("baseRate")}
              error={errors.baseRate}
              suffix="%"
              help="What spend past a tier's band earns, every tier alike."
            />
            {CASHBACK_BANDS_TIERS.map(({ tier, key, limitField }) => {
              const limit = errors[limitField] ? null : Number(form[limitField]);
              return (
                <NumberField
                  key={limitField}
                  field={limitField}
                  value={form[limitField]}
                  onChange={(value) => set(limitField, value)}
                  onBlur={() => settle(limitField)}
                  error={errors[limitField]}
                  suffix="USD"
                  label={`${CASHBACK_BANDS_FIELD_LABELS[limitField]} (${key.replace("tier", "tier ")})`}
                  help={`${CASHBACK_BANDS_TIER_LABELS[tier]} earns ${formatCashbackRate(
                    overview.tierRates[key],
                  )} on the first ${
                    limit === null ? "part" : formatBandUsd(limit)
                  } of eligible spend each month, then ${baseText}.`}
                />
              );
            })}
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
          description="Cardholders the bands do not cover keep today's monthly caps, set in Cashback on Card Transactions."
        >
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
            <SwitchField
              field="grandfatherPaidPrime"
              checked={form.grandfatherPaidPrime}
              onChange={(value) => set("grandfatherPaidPrime", value)}
              help="Paid Prime members who subscribed before the cutoff keep the capped terms until their subscription period ends."
            />
            <DateField
              field="grandfatherSubscribedBefore"
              value={form.grandfatherSubscribedBefore}
              onChange={(value) => set("grandfatherSubscribedBefore", value)}
              error={errors.grandfatherSubscribedBefore}
              help={
                !form.grandfatherPaidPrime
                  ? "Not used while paid Prime is not kept on the caps."
                  : form.grandfatherSubscribedBefore
                    ? "Paid Prime members who subscribed before this keep the caps until renewal."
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
        <p className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          The settings were changed since your preview, so nothing was saved.
          The latest settings are loaded and your edits are kept: preview again
          before confirming.
        </p>
      )}

      {previewed && (
        <ConfigPreviewDialog
          changes={previewed.changes}
          preview={previewed.preview}
          onClose={() => setPreviewed(null)}
          onSaved={(next) => {
            setPreviewed(null);
            onSaved(next);
          }}
          onStale={() => {
            // Saved by someone else since the preview: close it and reload,
            // so the next preview is against theirs.
            setPreviewed(null);
            setStale(true);
            onRefresh();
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
          <Stat label="Users counted" value={count(status.countedUsers)} />
          <Stat label="Spend counted" value={formatUsd(status.countedSpendUsd)} />
          <Stat label="Past their band" value={count(status.usersPastBand)} />
          <Stat
            label="Tagged members"
            value={
              <Link
                href="/internal-team"
                className="text-indigo-600 hover:underline"
              >
                {count(status.taggedMembers)}
              </Link>
            }
          />
          <Stat
            label="Paid Prime on caps"
            value={count(status.grandfatheredSubscriptions)}
          />
        </dl>

        <div>
          <h5 className="mb-1 text-xs font-medium text-gray-500 uppercase">
            Rates (saved)
          </h5>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tier</TableHead>
                <TableHead className="text-right">Full rate</TableHead>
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
          <p className="mt-2 text-xs text-gray-500">
            The full rates are each tier&apos;s cashback percentage, read-only
            here: they are edited in{" "}
            <SectionLink id="card-cashback">
              Cashback on Card Transactions
            </SectionLink>
            . The bands and the base rate are set below.
          </p>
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
  onClose,
  onSaved,
  onStale,
}: {
  changes: Partial<CashbackBandsConfig>;
  preview: CashbackBandsPreview;
  onClose: () => void;
  onSaved: (next: CashbackBandsOverview) => void;
  /** The settings changed since this preview; the save was refused. */
  onStale: () => void;
}) {
  const [reason, setReason] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const { impact } = preview;
  const difference = describeBandsDifference(impact.differenceUsd);
  // Widening the audience of bands that are on, or switching on bands whose
  // audience is already everyone.
  const releasing = releasesCashbackBandsToEveryone(
    preview.current,
    preview.proposed,
  );
  const hasChanges =
    preview.changes.length > 0 && Object.keys(changes).length > 0;

  const mutation = useMutation({
    // Bound to the preview: the server saves only if the settings are still
    // the ones this preview (and its release acknowledgement) was computed on.
    mutationFn: async () =>
      (
        await updateCashbackBandsConfig({
          ...changes,
          expectedRevision: preview.revision,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        })
      ).data.data,
    onSuccess: (next) => {
      toast.success("Cashback bands saved");
      onSaved(next);
    },
    // The API layer toasts the server's reason. A stale preview closes, to
    // be previewed again; anything else leaves the dialog open to retry.
    onError: (error) => {
      if (statusOf(error) === 409) onStale();
    },
  });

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
              <strong>This puts every cardholder on the bands.</strong> Their
              purchases earn on the bands instead of being held to the monthly
              caps — not only tagged team members — except those kept on the
              caps.
            </p>
            <div className="flex items-center gap-2">
              <Checkbox
                id="cashback-bands-release-ack"
                checked={acknowledged}
                onCheckedChange={(checked) => setAcknowledged(checked === true)}
              />
              <Label htmlFor="cashback-bands-release-ack" className="text-xs">
                I understand this releases the bands to all cardholders.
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
              onClick={() => mutation.mutate()}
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
