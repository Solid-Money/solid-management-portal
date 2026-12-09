"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Coins,
  Eye,
  Loader2,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";

import { CashbackAssetPhonePreview } from "@/components/config/cashback-asset-phone-preview";
import { ConfigSection, InfoTooltip } from "@/components/config/config-fields";
import {
  Group,
  SELECT_CLASS,
  Stat,
} from "@/components/config/tier-balance-config";
import { NotAvailableYet } from "@/components/referral-v4/not-available";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  describeApiError,
  getCashbackAssetOverview,
  previewCashbackAssetConfig,
  updateCashbackAssetConfig,
} from "@/lib/api";
import {
  CASHBACK_ASSET_AUDIENCE_LABELS,
  CASHBACK_ASSET_BOUNDS,
  CASHBACK_ASSET_COPY_FIELDS,
  CASHBACK_ASSET_COPY_GROUPS,
  CASHBACK_ASSET_KEY_NAMES,
  cashbackAssetFieldErrors,
  cashbackAssetPatch,
  cashbackAssetRewardsByAsset,
  describeCashbackAssetField,
  formatCashbackAssetUsd,
  formatCashbackAssetValue,
  fromCashbackAssetDraft,
  isCashbackAssetNotDeployed,
  missingPlaceholders,
  moveCashbackAsset,
  rebaseCashbackAssetDraft,
  toCashbackAssetDraft,
  type CashbackAssetCopyGroup,
  type CashbackAssetDraft,
  type CashbackAssetEntryDraft,
} from "@/lib/cashback-asset";
import { formatCashbackRate } from "@/lib/cashback-percentage";
import { statusOf } from "@/lib/referral-v4";
import { cn, formatDateTime, formatNumber, formatUsd } from "@/lib/utils";
import type {
  CashbackAssetAudience,
  CashbackAssetConfigPatch,
  CashbackAssetCopyField,
  CashbackAssetKey,
  CashbackAssetOverview,
  CashbackAssetPreview,
} from "@/types";

export const CASHBACK_ASSET_OVERVIEW_KEY = ["cashback-asset-overview"] as const;

const count = (value: number) => formatNumber(value, 0, 0);

/** A count the server could not read arrives as null: "Unavailable", never 0. */
function figure(value: number | null | undefined): React.ReactNode {
  return typeof value === "number" && Number.isFinite(value) ? (
    count(value)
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
 * Config → Rewards → Cashback asset (T-505, T-506): the asset users take
 * their cashback and referral rewards in, and how they claim them.
 *
 * Every value the picker and the rewards screens run on is here: the
 * switches, who sees it, the default, the referral pool's FUSE share, the
 * monthly change limit, the example amount, the claim rules, each asset
 * (name, line, APY tag, payout token, colour, countries, order) and every
 * line of copy, by screen. Every save goes Preview → confirm against the
 * preview's revision.
 */
export default function CashbackAssetConfigSection() {
  const queryClient = useQueryClient();
  const overview = useQuery({
    queryKey: CASHBACK_ASSET_OVERVIEW_KEY,
    queryFn: async () => (await getCashbackAssetOverview()).data.data,
    retry: false,
  });

  // The form lives here, not in the body: collapsing the section unmounts the
  // body, and unsaved edits must survive it. Newer saved settings replace an
  // untouched form and are merged under a touched one.
  const [form, setForm] = useState<CashbackAssetForm | null>(null);
  if (overview.data && form?.revision !== overview.data.revision) {
    setForm(syncCashbackAssetForm(form, overview.data));
  }

  return (
    <ConfigSection
      id="cashback-asset"
      title="Cashback asset"
      description="The asset users take their cashback and referral rewards in — FUSE, USD, EUR, BTC or a stock — picked in the app's Settings or Rewards tab. Staged to tagged internal team members until the audience is switched to everyone."
      icon={<Coins className="h-5 w-5 text-green-600" />}
    >
      {overview.isPending ? (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading the cashback asset settings…
        </div>
      ) : overview.data ? (
        form && (
          <div className="space-y-4">
            {overview.isError && !overview.isFetching && (
              <div className="flex flex-wrap items-center gap-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                The settings could not be refreshed; showing the last loaded.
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
            <CashbackAssetBody
              overview={overview.data}
              form={form}
              setForm={setForm}
              isRefreshing={overview.isFetching}
              onRefresh={() => void overview.refetch()}
              onSaved={(next) => {
                void queryClient
                  .cancelQueries({ queryKey: CASHBACK_ASSET_OVERVIEW_KEY })
                  .then(() =>
                    queryClient.setQueryData(CASHBACK_ASSET_OVERVIEW_KEY, next),
                  );
              }}
            />
          </div>
        )
      ) : isCashbackAssetNotDeployed(overview.error) ? (
        <NotAvailableYet what="Cashback asset" />
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          The cashback asset settings could not be loaded.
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

/** The form and the saved settings it is laid over. */
interface CashbackAssetForm {
  draft: CashbackAssetDraft;
  /** The saved settings the draft was last laid over, as a form. */
  base: CashbackAssetDraft;
  revision: string;
  touched: boolean;
  /** Another save was merged under the admin's edits. */
  rebased: boolean;
  /** Fields both admins changed, where this admin's value was kept. */
  conflicts: string[];
}

const freshCashbackAssetForm = (
  overview: CashbackAssetOverview,
): CashbackAssetForm => {
  const latest = toCashbackAssetDraft(overview.config);
  return {
    draft: latest,
    base: latest,
    revision: overview.revision,
    touched: false,
    rebased: false,
    conflicts: [],
  };
};

/**
 * The form after the saved settings moved: untouched, it simply shows them;
 * touched, it keeps only what the admin changed and takes everything else
 * from the new settings, so the patch never undoes another admin's save.
 */
function syncCashbackAssetForm(
  form: CashbackAssetForm | null,
  overview: CashbackAssetOverview,
): CashbackAssetForm {
  if (!form || !form.touched) return freshCashbackAssetForm(overview);
  const latest = toCashbackAssetDraft(overview.config);
  const merged = rebaseCashbackAssetDraft(form.base, latest, form.draft);
  return {
    draft: merged.draft,
    base: latest,
    revision: overview.revision,
    touched: true,
    rebased: true,
    conflicts: [...new Set([...form.conflicts, ...merged.conflicts])],
  };
}

type PreviewRequest = { patch: CashbackAssetConfigPatch; revision: string };

function CashbackAssetBody({
  overview,
  form,
  setForm,
  isRefreshing,
  onRefresh,
  onSaved,
}: {
  overview: CashbackAssetOverview;
  form: CashbackAssetForm;
  setForm: React.Dispatch<React.SetStateAction<CashbackAssetForm | null>>;
  isRefreshing: boolean;
  onRefresh: () => void;
  onSaved: (next: CashbackAssetOverview) => void;
}) {
  const saved = overview.config;
  // The patch is always measured against the latest saved settings (the form
  // was merged onto them), so the preview shows exactly what would move.
  const { draft, touched } = form;

  const errors = cashbackAssetFieldErrors(draft);
  const hasErrors = Object.keys(errors).length > 0;
  const patch: CashbackAssetConfigPatch = hasErrors
    ? {}
    : cashbackAssetPatch(saved, fromCashbackAssetDraft(draft));
  const hasChanges = Object.keys(patch).length > 0;

  const update = (next: (prev: CashbackAssetDraft) => CashbackAssetDraft) =>
    setForm((prev) =>
      prev ? { ...prev, draft: next(prev.draft), touched: true } : prev,
    );
  const set = <K extends keyof CashbackAssetDraft>(
    field: K,
    value: CashbackAssetDraft[K],
  ) => update((prev) => ({ ...prev, [field]: value }));
  const setAsset = (
    key: CashbackAssetKey,
    change: Partial<CashbackAssetEntryDraft>,
  ) =>
    update((prev) => ({
      ...prev,
      assets: prev.assets.map((entry) =>
        entry.key === key ? { ...entry, ...change } : entry,
      ),
    }));
  const setCopy = (field: CashbackAssetCopyField, value: string) =>
    update((prev) => ({ ...prev, copy: { ...prev.copy, [field]: value } }));
  const reset = () => setForm(freshCashbackAssetForm(overview));

  const [previewed, setPreviewed] = useState<{
    patch: CashbackAssetConfigPatch;
    preview: CashbackAssetPreview;
  } | null>(null);
  const [stale, setStale] = useState<string | null>(null);

  // The patch is measured against the settings at `revision`. A preview the
  // server computed on newer settings is dropped: confirming it would send a
  // patch built on the older ones (a whole asset list, say, without a country
  // block the other admin added). The newer settings are loaded and merged
  // under the form, and the admin previews again.
  const previewMutation = useMutation({
    mutationFn: async ({ patch: body }: PreviewRequest) =>
      (await previewCashbackAssetConfig(body)).data.data,
    onSuccess: (preview, { patch: body, revision }) => {
      if (preview.revision !== revision) {
        setPreviewed(null);
        setStale(
          "The settings were changed by someone else since you opened them.",
        );
        onRefresh();
        return;
      }
      setStale(null);
      setPreviewed({ patch: body, preview });
    },
  });

  const releasing = draft.enabled && draft.audience === "everyone";
  const fuseSharePct = errors.fuseShare ? null : Number(draft.fuseShare);
  const exampleUsd = errors.exampleUsd ? 10 : Number(draft.exampleUsd);
  const [copyGroup, setCopyGroup] = useState<CashbackAssetCopyGroup>("picker");
  const copyErrorsIn = (group: CashbackAssetCopyGroup) =>
    CASHBACK_ASSET_COPY_FIELDS.filter(
      (spec) => spec.group === group && errors[`copy.${spec.field}`],
    ).length;
  const rewards = overview.status.rewards;
  const rewardRows = rewards
    ? cashbackAssetRewardsByAsset(
        rewards,
        saved.assets.map((entry) => entry.key),
      )
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={saved.enabled ? "success" : "muted"}>
          {saved.enabled ? "Picker on" : "Picker off"}
        </Badge>
        <Badge variant={saved.audience === "everyone" ? "warning" : "muted"}>
          {saved.audience === "everyone" ? "Released to everyone" : "Team only"}
        </Badge>
        <Badge variant="info">
          Default:{" "}
          {saved.assets.find((a) => a.key === saved.defaultAsset)?.label ??
            saved.defaultAsset}
        </Badge>
        {overview.updatedAt && (
          <span className="text-xs text-gray-500">
            Saved {formatDateTime(overview.updatedAt)}
          </span>
        )}
        <Button
          size="xs"
          variant="ghost"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="ml-auto cursor-pointer text-gray-500"
        >
          <RefreshCw className={isRefreshing ? "animate-spin" : undefined} />
          Refresh
        </Button>
      </div>

      {overview.unreadable && (
        <p className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          The stored settings could not be read, so the picker is hidden from
          everyone. They are shown below as the defaults, switched off; saving
          replaces them.
        </p>
      )}

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-md border border-gray-100 bg-gray-50 p-3 md:grid-cols-4">
        <Stat
          label="Users with a pick"
          value={
            overview.status.choices
              ? count(
                  Object.values(overview.status.choices).reduce(
                    (sum, value) => sum + (value ?? 0),
                    0,
                  ),
                )
              : figure(null)
          }
        />
        <Stat
          label="Changes this month"
          value={figure(overview.status.changesThisMonth)}
        />
        <Stat
          label="Tagged team members"
          value={figure(overview.status.taggedMembers)}
        />
        <Stat
          label="Most picked"
          value={(() => {
            const entries = Object.entries(overview.status.choices ?? {}).sort(
              (a, b) => (b[1] ?? 0) - (a[1] ?? 0),
            );
            if (!overview.status.choices) return figure(null);
            if (entries.length === 0) return "No picks yet";
            const [key, picks] = entries[0];
            const label =
              saved.assets.find((entry) => entry.key === key)?.label ?? key;
            return `${label} (${count(picks ?? 0)})`;
          })()}
        />
      </dl>

      <div className="rounded-md border border-gray-100 bg-gray-50 p-3">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
          <Stat
            label="Ready to claim"
            value={
              rewards ? formatCashbackAssetUsd(rewards.readyUsd) : figure(null)
            }
          />
          <Stat
            label="Pending conversion"
            value={
              rewards
                ? formatCashbackAssetUsd(rewards.pendingUsd)
                : figure(null)
            }
          />
          <Stat
            label="Processing"
            value={
              rewards ? (
                <span
                  className={cn(rewards.processingUsd > 0 && "text-amber-700")}
                >
                  {formatCashbackAssetUsd(rewards.processingUsd)}
                </span>
              ) : (
                figure(null)
              )
            }
          />
          <Stat
            label="Claimed"
            value={
              rewards
                ? formatCashbackAssetUsd(rewards.claimedUsd)
                : figure(null)
            }
          />
        </dl>
        {rewards && rewards.processingUsd > 0 && (
          <p className="mt-2 flex gap-2 text-xs text-amber-800">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Processing: claimed, waiting for the transfer to confirm. A claim
            that stays here is never sent twice; if it does not clear, check the
            Cashback Payout Wallet.
          </p>
        )}
        {rewardRows.length > 0 ? (
          <div className="mt-3 overflow-x-auto rounded-md border bg-white">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Asset</TableHead>
                  <TableHead className="text-right">Pending</TableHead>
                  <TableHead className="text-right">Ready</TableHead>
                  <TableHead className="text-right">Processing</TableHead>
                  <TableHead className="text-right">Claimed</TableHead>
                  <TableHead className="text-right">Rewards</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rewardRows.map((row) => (
                  <TableRow key={row.asset}>
                    <TableCell className="font-medium">
                      {saved.assets.find((entry) => entry.key === row.asset)
                        ?.label ?? row.asset}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCashbackAssetUsd(row.pendingUsd)}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCashbackAssetUsd(row.readyUsd)}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCashbackAssetUsd(row.processingUsd)}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatCashbackAssetUsd(row.claimedUsd)}
                    </TableCell>
                    <TableCell className="text-right">
                      {count(row.count)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          rewards && (
            <p className="mt-2 text-xs text-gray-500">
              No rewards on the ledger yet. Rewards are recorded once the
              conversion pipeline ships; until then tagged members see the empty
              rewards screen.
            </p>
          )
        )}
      </div>

      {touched && form.rebased && (
        <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div className="space-y-1">
            <p>
              Another save landed while you were editing. Your edits are kept;
              everything you did not touch now shows the latest settings.
            </p>
            {form.conflicts.length > 0 && (
              <p>
                <strong>You both changed:</strong>{" "}
                {form.conflicts.map(describeCashbackAssetField).join(", ")}.
                Your values are kept; check them before you preview.
              </p>
            )}
          </div>
        </div>
      )}
      {stale && (
        <p className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong>Not saved.</strong> {stale} The latest settings were
            reloaded; preview again to save your edits.
          </span>
        </p>
      )}

      <fieldset
        disabled={previewMutation.isPending}
        className="m-0 min-w-0 space-y-4 border-0 p-0 disabled:opacity-60"
      >
        <Group
          title="Switch and audience"
          description="Whether the picker shows on the Rewards tab, and for whom."
        >
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
            <SwitchRow
              id="cashback-asset-enabled"
              label="Picker on"
              checked={draft.enabled}
              onChange={(value) => set("enabled", value)}
              help="Off hides the picker from everyone. Rewards keep being paid as they are today."
            />
            <div className="space-y-1.5">
              <Label htmlFor="cashback-asset-audience">
                Audience
                <InfoTooltip text="Team: only internal team members tagged “Cashback asset” on Config → Internal team see the picker. Everyone: every user." />
              </Label>
              <select
                id="cashback-asset-audience"
                value={draft.audience}
                onChange={(event) =>
                  set("audience", event.target.value as CashbackAssetAudience)
                }
                className={SELECT_CLASS}
              >
                {(["team", "everyone"] as const).map((audience) => (
                  <option key={audience} value={audience}>
                    {CASHBACK_ASSET_AUDIENCE_LABELS[audience]}
                  </option>
                ))}
              </select>
              <p className="text-xs text-gray-500">
                “Team” means members tagged “Cashback asset” on{" "}
                <Link
                  href="/internal-team"
                  className="font-medium text-indigo-600 hover:underline"
                >
                  Config → Internal team
                </Link>{" "}
                {overview.status.taggedMembers === null
                  ? "(how many could not be read just now)."
                  : `(${count(overview.status.taggedMembers)} tagged now).`}
              </p>
            </div>
            <SwitchRow
              id="cashback-asset-team-unlimited"
              label="Team changes without limit"
              checked={draft.teamUnlimitedChanges}
              onChange={(value) => set("teamUnlimitedChanges", value)}
              help="Tagged team members can change as often as they like, for testing. Everyone else keeps the monthly limit."
            />
          </div>
          {releasing && (
            <div className="mt-4 flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                <strong>
                  {saved.enabled && saved.audience === "everyone"
                    ? "The picker is released to everyone."
                    : "Saving this shows the picker to every user."}
                </strong>{" "}
                Until the conversion pipeline ships, rewards are still paid as
                they are today (soUSD / soEURC), whatever users pick.
              </p>
            </div>
          )}
        </Group>

        <Group
          title="Rules"
          description="What a user gets before they pick, how a reward is split, and how often they may change."
        >
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2 xl:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="cashback-asset-default">Default asset</Label>
              <select
                id="cashback-asset-default"
                value={draft.defaultAsset}
                onChange={(event) =>
                  set("defaultAsset", event.target.value as CashbackAssetKey)
                }
                className={SELECT_CLASS}
                aria-invalid={errors.defaultAsset ? true : undefined}
              >
                {draft.assets.map((entry) => (
                  <option key={entry.key} value={entry.key}>
                    {entry.label || entry.key}
                  </option>
                ))}
              </select>
              <FieldHelp
                error={errors.defaultAsset}
                help="Paid to users who never picked, and to those whose pick is no longer offered to them."
              />
            </div>
            <NumberBox
              id="cashback-asset-fuse-share"
              label="Referral pool FUSE share"
              value={draft.fuseShare}
              onChange={(value) => set("fuseShare", value)}
              suffix="%"
              error={errors.fuseShare}
              help={
                fuseSharePct === null
                  ? "Of each reward in an asset other than FUSE."
                  : `Of a $${formatNumber(exampleUsd, 2, 0)} BTC reward, $${formatNumber((exampleUsd * fuseSharePct) / 100, 2, 0)} buys FUSE for the referral pool and $${formatNumber(exampleUsd - (exampleUsd * fuseSharePct) / 100, 2, 0)} buys BTC. FUSE picks have no share.`
              }
            />
            <NumberBox
              id="cashback-asset-max-changes"
              label="Changes per month"
              value={draft.maxChangesPerMonth}
              onChange={(value) => set("maxChangesPerMonth", value)}
              suffix="a month"
              error={errors.maxChangesPerMonth}
              help="After the first pick, which is free. Counted per calendar month (UTC). 0: no limit."
            />
            <NumberBox
              id="cashback-asset-example-usd"
              label="Example amount"
              value={draft.exampleUsd}
              onChange={(value) => set("exampleUsd", value)}
              suffix="USD"
              error={errors.exampleUsd}
              help="The cashback in the picker's example (“On every $10 of cashback”) and the preview's splits."
            />
          </div>
        </Group>

        <Group
          title="Claims"
          description="Rewards arrive in the yield version of the user's asset and wait until they claim them, from the app's Your rewards screen."
        >
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-3">
            <SwitchRow
              id="cashback-asset-claim-enabled"
              label="Claims on"
              checked={draft.claimEnabled}
              onChange={(value) => set("claimEnabled", value)}
              help="Off: users still see their rewards, but Claim is refused. Use it to pause claims while the payout wallet is checked."
            />
            <NumberBox
              id="cashback-asset-min-claim"
              label="Minimum claim"
              value={draft.minClaimUsd}
              onChange={(value) => set("minClaimUsd", value)}
              suffix="USD"
              error={errors.minClaimUsd}
              help="Below this, Claim is disabled and the app shows the minimum. Applies to the total of one claim."
            />
            <NumberBox
              id="cashback-asset-max-claim"
              label="Maximum claim"
              value={draft.maxClaimUsd}
              onChange={(value) => set("maxClaimUsd", value)}
              suffix="USD"
              error={errors.maxClaimUsd}
              help="The most one claim may send; a larger one is refused. 0: no maximum."
            />
          </div>
          <p className="mt-3 text-xs text-gray-500">
            Claims pay USD rewards as soUSD and EUR rewards as soEUR from the
            Cashback Payout Wallet. Other assets show as ready but cannot be
            claimed until the conversion pipeline adds their transfers.
          </p>
        </Group>

        <Group
          title="Assets"
          description="The cards in the picker, in this order. A user is offered the assets switched on and not blocked in their country; one with no country on file is offered only assets blocked nowhere."
        >
          {errors.assets && (
            <p className="mb-3 text-xs text-red-600">{errors.assets}</p>
          )}
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-16">Order</TableHead>
                  <TableHead>Asset</TableHead>
                  <TableHead>Offered</TableHead>
                  <TableHead>Name and line</TableHead>
                  <TableHead>APY tag</TableHead>
                  <TableHead>Payout token</TableHead>
                  <TableHead>Colour</TableHead>
                  <TableHead>Blocked countries</TableHead>
                  <TableHead className="text-right">Picks</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {draft.assets.map((entry, index) => {
                  const at = `assets.${entry.key}`;
                  return (
                    <TableRow key={entry.key} className="align-top">
                      <TableCell>
                        <div className="flex flex-col gap-1">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6 cursor-pointer"
                            disabled={index === 0}
                            aria-label={`Move ${entry.label} up`}
                            onClick={() =>
                              update((prev) => ({
                                ...prev,
                                assets: moveCashbackAsset(
                                  prev.assets,
                                  index,
                                  -1,
                                ),
                              }))
                            }
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6 cursor-pointer"
                            disabled={index === draft.assets.length - 1}
                            aria-label={`Move ${entry.label} down`}
                            onClick={() =>
                              update((prev) => ({
                                ...prev,
                                assets: moveCashbackAsset(
                                  prev.assets,
                                  index,
                                  1,
                                ),
                              }))
                            }
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="font-mono text-xs font-semibold">
                          {entry.key}
                        </div>
                        <div className="text-xs text-gray-500">
                          {CASHBACK_ASSET_KEY_NAMES[entry.key]}
                        </div>
                        {draft.defaultAsset === entry.key && (
                          <Badge variant="info" className="mt-1">
                            Default
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Switch
                          checked={entry.enabled}
                          onCheckedChange={(value) =>
                            setAsset(entry.key, { enabled: value })
                          }
                          aria-label={`Offer ${entry.label}`}
                        />
                      </TableCell>
                      <TableCell className="min-w-56 space-y-1.5">
                        <Input
                          value={entry.label}
                          maxLength={CASHBACK_ASSET_BOUNDS.labelMax}
                          onChange={(event) =>
                            setAsset(entry.key, { label: event.target.value })
                          }
                          aria-label={`${entry.key} name`}
                          aria-invalid={
                            errors[`${at}.label`] ? true : undefined
                          }
                        />
                        <Input
                          value={entry.description}
                          maxLength={CASHBACK_ASSET_BOUNDS.descriptionMax}
                          onChange={(event) =>
                            setAsset(entry.key, {
                              description: event.target.value,
                            })
                          }
                          placeholder="One line under the name"
                          aria-label={`${entry.key} description`}
                          aria-invalid={
                            errors[`${at}.description`] ? true : undefined
                          }
                        />
                        <FieldHelp
                          error={
                            errors[`${at}.label`] ?? errors[`${at}.description`]
                          }
                        />
                      </TableCell>
                      <TableCell className="min-w-24">
                        <div className="flex items-center gap-1">
                          <Input
                            type="number"
                            inputMode="decimal"
                            min={0}
                            step="any"
                            value={entry.apyPercent}
                            onChange={(event) =>
                              setAsset(entry.key, {
                                apyPercent: event.target.value,
                              })
                            }
                            placeholder="None"
                            aria-label={`${entry.key} APY`}
                            aria-invalid={
                              errors[`${at}.apyPercent`] ? true : undefined
                            }
                          />
                          <span className="text-sm text-gray-500">%</span>
                        </div>
                        <FieldHelp
                          error={errors[`${at}.apyPercent`]}
                          help="Empty: no tag."
                        />
                      </TableCell>
                      <TableCell className="min-w-28">
                        <Input
                          value={entry.payoutToken}
                          maxLength={CASHBACK_ASSET_BOUNDS.payoutTokenMax}
                          onChange={(event) =>
                            setAsset(entry.key, {
                              payoutToken: event.target.value,
                            })
                          }
                          aria-label={`${entry.key} payout token`}
                          aria-invalid={
                            errors[`${at}.payoutToken`] ? true : undefined
                          }
                        />
                        <FieldHelp error={errors[`${at}.payoutToken`]} />
                      </TableCell>
                      <TableCell className="min-w-36">
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            value={
                              /^#[0-9A-Fa-f]{6}$/.test(entry.color)
                                ? entry.color
                                : "#000000"
                            }
                            onChange={(event) =>
                              setAsset(entry.key, {
                                color: event.target.value.toUpperCase(),
                              })
                            }
                            className="h-8 w-8 cursor-pointer rounded border border-gray-200 bg-transparent p-0.5"
                            aria-label={`${entry.key} colour picker`}
                          />
                          <Input
                            value={entry.color}
                            onChange={(event) =>
                              setAsset(entry.key, { color: event.target.value })
                            }
                            className="font-mono text-xs"
                            aria-label={`${entry.key} colour`}
                            aria-invalid={
                              errors[`${at}.color`] ? true : undefined
                            }
                          />
                        </div>
                        <FieldHelp error={errors[`${at}.color`]} />
                      </TableCell>
                      <TableCell className="min-w-40">
                        <Input
                          value={entry.blockedCountries}
                          onChange={(event) =>
                            setAsset(entry.key, {
                              blockedCountries: event.target.value,
                            })
                          }
                          placeholder="e.g. US, CA"
                          className="font-mono text-xs"
                          aria-label={`${entry.key} blocked countries`}
                          aria-invalid={
                            errors[`${at}.blockedCountries`] ? true : undefined
                          }
                        />
                        <FieldHelp
                          error={errors[`${at}.blockedCountries`]}
                          help="Two-letter codes."
                        />
                      </TableCell>
                      <TableCell className="text-right text-sm">
                        {overview.status.choices
                          ? count(overview.status.choices[entry.key] ?? 0)
                          : "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </Group>

        <Group
          title="App copy"
          description="Every line the app shows on the picker, the rewards screens and the claim sheets, by screen. Words in braces, like {asset} or {amount}, are filled in by the app; each line's note says which it can use."
        >
          <div
            className="mb-4 flex flex-wrap gap-1"
            role="tablist"
            aria-label="Screens"
          >
            {CASHBACK_ASSET_COPY_GROUPS.map((group) => {
              const problems = copyErrorsIn(group.key);
              return (
                <Button
                  key={group.key}
                  type="button"
                  size="xs"
                  role="tab"
                  aria-selected={copyGroup === group.key}
                  variant={copyGroup === group.key ? "secondary" : "ghost"}
                  onClick={() => setCopyGroup(group.key)}
                  className={cn(
                    "cursor-pointer",
                    problems > 0 && "text-red-600",
                  )}
                >
                  {group.label}
                  {problems > 0 && ` (${problems})`}
                </Button>
              );
            })}
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px]">
            <div className="space-y-4">
              <p className="text-xs text-gray-500">
                {
                  CASHBACK_ASSET_COPY_GROUPS.find(
                    (group) => group.key === copyGroup,
                  )?.help
                }
              </p>
              <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
                {CASHBACK_ASSET_COPY_FIELDS.filter(
                  (spec) => spec.group === copyGroup,
                ).map((spec) => {
                  const id = `cashback-asset-copy-${spec.field}`;
                  const value = draft.copy[spec.field];
                  const missing = missingPlaceholders(spec.field, value);
                  const error = errors[`copy.${spec.field}`];
                  return (
                    <div
                      key={spec.field}
                      className={cn(
                        "space-y-1.5",
                        spec.multiline && "md:col-span-2",
                      )}
                    >
                      <Label htmlFor={id}>{spec.label}</Label>
                      {spec.multiline ? (
                        <Textarea
                          id={id}
                          value={value}
                          maxLength={CASHBACK_ASSET_BOUNDS.copyMax}
                          onChange={(event) =>
                            setCopy(spec.field, event.target.value)
                          }
                          rows={2}
                          aria-invalid={error ? true : undefined}
                        />
                      ) : (
                        <Input
                          id={id}
                          value={value}
                          maxLength={CASHBACK_ASSET_BOUNDS.copyMax}
                          onChange={(event) =>
                            setCopy(spec.field, event.target.value)
                          }
                          aria-invalid={error ? true : undefined}
                        />
                      )}
                      <FieldHelp
                        error={error}
                        warning={
                          missing.length > 0
                            ? `Missing ${missing.join(" and ")}: the app will not fill that in.`
                            : undefined
                        }
                        help={spec.help || undefined}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
            <CashbackAssetPhonePreview draft={draft} group={copyGroup} />
          </div>
        </Group>
      </fieldset>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          onClick={() =>
            previewMutation.mutate({ patch, revision: overview.revision })
          }
          disabled={!hasChanges || hasErrors || previewMutation.isPending}
          className="cursor-pointer"
        >
          {previewMutation.isPending ? (
            <Loader2 className="animate-spin" />
          ) : (
            <Eye />
          )}
          Preview changes
        </Button>
        <Button
          variant="outline"
          onClick={reset}
          disabled={!touched || previewMutation.isPending}
          className="cursor-pointer"
        >
          <RotateCcw />
          Reset
        </Button>
        <span className="text-xs text-gray-500">
          {hasErrors
            ? "Fix the highlighted fields to preview."
            : hasChanges
              ? `${Object.keys(patch).length} setting group${Object.keys(patch).length === 1 ? "" : "s"} changed. Nothing is saved until you confirm the preview.`
              : "No changes."}
        </span>
      </div>

      {previewed && (
        <PreviewDialog
          patch={previewed.patch}
          preview={previewed.preview}
          onClose={() => setPreviewed(null)}
          onSaved={(next) => {
            setPreviewed(null);
            setForm(freshCashbackAssetForm(next));
            onSaved(next);
          }}
          onStale={(message) => {
            setPreviewed(null);
            setStale(message);
            onRefresh();
          }}
        />
      )}
    </div>
  );
}

function FieldHelp({
  error,
  warning,
  help,
}: {
  error?: string;
  warning?: string;
  help?: React.ReactNode;
}) {
  if (!error && !warning && !help) return null;
  return (
    <p
      className={cn(
        "text-xs",
        error ? "text-red-600" : warning ? "text-amber-700" : "text-gray-500",
      )}
    >
      {error ?? warning ?? help}
    </p>
  );
}

function SwitchRow({
  id,
  label,
  checked,
  onChange,
  help,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  help: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="space-y-1">
        <Label htmlFor={id}>{label}</Label>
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

function NumberBox({
  id,
  label,
  value,
  onChange,
  suffix,
  error,
  help,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  suffix: string;
  error?: string;
  help: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
        />
        <span className="text-sm whitespace-nowrap text-gray-500">
          {suffix}
        </span>
      </div>
      <FieldHelp error={error} help={help} />
    </div>
  );
}

function PreviewDialog({
  patch,
  preview,
  onClose,
  onSaved,
  onStale,
}: {
  patch: CashbackAssetConfigPatch;
  preview: CashbackAssetPreview;
  onClose: () => void;
  onSaved: (next: CashbackAssetOverview) => void;
  onStale: (message: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [acknowledged, setAcknowledged] = useState(false);
  const hasChanges = preview.changes.length > 0;
  const releasing =
    preview.proposed.enabled &&
    preview.proposed.audience === "everyone" &&
    !(preview.current.enabled && preview.current.audience === "everyone");

  const mutation = useMutation({
    mutationFn: async () =>
      (
        await updateCashbackAssetConfig({
          ...patch,
          expectedRevision: preview.revision,
          confirmation: preview.confirmation,
          reason: reason.trim() || undefined,
        })
      ).data.data,
    onSuccess: (next) => {
      if (next.auditMissing) {
        toast.warning(
          "Cashback asset settings saved, but their audit log entry could not be marked as applied yet. It already records who saved and why, and a periodic check marks it applied automatically once it confirms the save.",
          { duration: 15000 },
        );
      } else {
        toast.success("Cashback asset settings saved");
      }
      onSaved(next);
    },
    onError: (error) => {
      if (statusOf(error) === 409) onStale(describeApiError(error));
    },
  });

  const close = () => {
    if (!mutation.isPending) onClose();
  };
  const labelOf = (key: CashbackAssetKey) =>
    preview.proposed.assets.find((entry) => entry.key === key)?.label ?? key;

  return (
    <Dialog open onOpenChange={(open) => (open ? null : close())}>
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Review changes to the cashback asset</DialogTitle>
          <DialogDescription>
            Computed by the server against the settings saved now. Nothing is
            saved until you confirm.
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
              <strong>This shows the picker to every user.</strong> Not only
              tagged team members: everyone sees the Cashback asset row on the
              Rewards tab and can pick.
            </p>
            <div className="flex items-center gap-2">
              <Checkbox
                id="cashback-asset-release-ack"
                checked={acknowledged}
                onCheckedChange={(checked) => setAcknowledged(checked === true)}
              />
              <Label htmlFor="cashback-asset-release-ack" className="text-xs">
                I understand this releases the picker to all users.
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
              {!hasChanges ? (
                <TableRow>
                  <TableCell colSpan={3} className="text-gray-500">
                    The server sees no change.
                  </TableCell>
                </TableRow>
              ) : (
                preview.changes.map((change) => (
                  <TableRow key={change.field}>
                    <TableCell className="font-medium">
                      {describeCashbackAssetField(change.field)}
                    </TableCell>
                    <TableCell className="max-w-56 break-words text-gray-500">
                      {formatCashbackAssetValue(change.field, change.from)}
                    </TableCell>
                    <TableCell className="max-w-56 break-words">
                      {formatCashbackAssetValue(change.field, change.to)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div>
          <h5 className="mb-1 text-xs font-medium text-gray-500 uppercase">
            A $
            {preview.exampleSplits[0]?.amountUsd ?? preview.proposed.exampleUsd}{" "}
            reward, under a {formatCashbackRate(preview.proposed.fuseShare)}{" "}
            FUSE share
          </h5>
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Asset</TableHead>
                  <TableHead className="text-right">
                    Buys FUSE for the pool
                  </TableHead>
                  <TableHead className="text-right">To the user</TableHead>
                  <TableHead>How</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {preview.exampleSplits.map((split) => (
                  <TableRow key={split.asset}>
                    <TableCell className="font-medium">
                      {labelOf(split.asset)}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatUsd(split.poolFuseUsd)}
                    </TableCell>
                    <TableCell className="text-right">
                      {formatUsd(split.userUsd)}
                    </TableCell>
                    <TableCell className="text-xs text-gray-500">
                      {split.route === "buy_fuse"
                        ? "Buys FUSE"
                        : split.route === "deposit"
                          ? "Deposited as is"
                          : split.route === "swap"
                            ? "Swapped on Base"
                            : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="mt-2 text-xs text-gray-500">
            {preview.affectedChoices === null
              ? "How many users picked an asset this switches off could not be read."
              : preview.affectedChoices === 0
                ? "No user's pick is switched off by this change."
                : `${count(preview.affectedChoices)} user${preview.affectedChoices === 1 ? "'s pick is" : "s' picks are"} switched off by this change; they are paid in ${labelOf(preview.proposed.defaultAsset)}.`}
          </p>
        </div>

        {hasChanges && (
          <div className="space-y-2">
            <Label htmlFor="cashback-asset-reason">Reason</Label>
            <Textarea
              id="cashback-asset-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              placeholder="e.g. Open the picker to everyone after the team pilot"
              disabled={mutation.isPending}
            />
            <p className="text-muted-foreground text-xs">
              Optional. Saved with the change and your name.
            </p>
          </div>
        )}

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
