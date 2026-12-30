"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Coins,
  ExternalLink,
  Eye,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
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
  buyCashbackAssetPoolFuse,
  convertCashbackAssetRewards,
  describeApiError,
  getCashbackAssetOverview,
  previewCashbackAssetConfig,
  previewCashbackAssetConversion,
  previewCashbackAssetPoolBuy,
  updateCashbackAssetConfig,
} from "@/lib/api";
import {
  CASHBACK_ASSET_AUDIENCE_LABELS,
  CASHBACK_ASSET_BOUNDS,
  CASHBACK_ASSET_COPY_FIELDS,
  CASHBACK_ASSET_COPY_GROUPS,
  CASHBACK_ASSET_FUSE_ONLY_LABELS,
  CASHBACK_ASSET_FUSE_ONLY_SOURCES,
  CASHBACK_ASSET_KEY_NAMES,
  CASHBACK_ASSET_OFF_HOURS_LABELS,
  CASHBACK_ASSET_OFF_HOURS_RULES,
  CASHBACK_ASSET_PAYOUT_LABELS,
  CASHBACK_ASSET_POOL_BUY_STATUS_LABELS,
  cashbackAssetFieldErrors,
  cashbackAssetPoolBuyFuse,
  cashbackAssetPatch,
  cashbackAssetRewardsByAsset,
  cashbackAssetTopUpToken,
  cashbackAssetWalletNeeds,
  describeCashbackAssetField,
  formatCashbackAssetPrice,
  formatCashbackAssetTokenAmount,
  formatCashbackAssetTokenAmounts,
  formatCashbackAssetUsd,
  formatCashbackAssetValue,
  fromCashbackAssetDraft,
  isCashbackAssetNotDeployed,
  missingPlaceholders,
  moveCashbackAsset,
  newCashbackAssetHop,
  rebaseCashbackAssetDraft,
  shortAddress,
  toCashbackAssetDraft,
  type CashbackAssetCopyGroup,
  type CashbackAssetDraft,
  type CashbackAssetEntryDraft,
  type CashbackAssetPayoutDraft,
  type CashbackAssetRouteDraft,
} from "@/lib/cashback-asset";
import { formatCashbackRate } from "@/lib/cashback-percentage";
import { formatUtc, statusOf } from "@/lib/referral-v4";
import {
  cn,
  formatDateTime,
  formatEur,
  formatNumber,
  formatUsd,
  getExplorerAddressUrl,
  getExplorerTxUrl,
} from "@/lib/utils";
import type {
  CashbackAssetAudience,
  CashbackAssetConfigPatch,
  CashbackAssetCopyField,
  CashbackAssetConfig,
  CashbackAssetConversionPreview,
  CashbackAssetCutoffImpact,
  CashbackAssetCutoffUnpaid,
  CashbackAssetKey,
  CashbackAssetOffHoursRule,
  CashbackAssetOverview,
  CashbackAssetOwedView,
  CashbackAssetPoolBuy,
  CashbackAssetPoolBuyPreview,
  CashbackAssetPoolBuyStatus,
  CashbackAssetPoolView,
  CashbackAssetPreview,
  CashbackAssetRewardSource,
} from "@/types";

export const CASHBACK_ASSET_OVERVIEW_KEY = ["cashback-asset-overview"] as const;
const CASHBACK_ASSET_POOL_BUY_PREVIEW_KEY = [
  "cashback-asset-pool-buy-preview",
] as const;
const CASHBACK_ASSET_CONVERSION_PREVIEW_KEY = [
  "cashback-asset-conversion-preview",
] as const;

/** How often the overview is re-read while a referral pool FUSE buy runs. */
const POOL_BUY_POLL_MS = 10_000;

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
    // While a referral pool FUSE buy runs, follow it until it settles.
    refetchInterval: (query) =>
      query.state.data?.status.pool?.active ? POOL_BUY_POLL_MS : false,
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
  const setPayout = <K extends keyof CashbackAssetPayoutDraft>(
    field: K,
    value: CashbackAssetPayoutDraft[K],
  ) =>
    update((prev) =>
      prev.payout
        ? { ...prev, payout: { ...prev.payout, [field]: value } }
        : prev,
    );
  const setRoute = (
    key: CashbackAssetKey,
    change: (route: CashbackAssetRouteDraft) => CashbackAssetRouteDraft,
  ) =>
    update((prev) => ({
      ...prev,
      assets: prev.assets.map((entry) =>
        entry.key === key && entry.route
          ? { ...entry, route: change(entry.route) }
          : entry,
      ),
    }));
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
  // Lines an older backend does not send are not shown, nor screens left empty.
  const servedCopyFields = CASHBACK_ASSET_COPY_FIELDS.filter(
    (spec) => !draft.copyNotServed.includes(spec.field),
  );
  const copyGroups = CASHBACK_ASSET_COPY_GROUPS.filter((group) =>
    servedCopyFields.some((spec) => spec.group === group.key),
  );
  const copyErrorsIn = (group: CashbackAssetCopyGroup) =>
    servedCopyFields.filter(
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
              {emptyLedgerNote(saved)}
            </p>
          )
        )}
      </div>

      {overview.status.owed !== undefined && (
        <OwedCard owed={overview.status.owed} onChanged={onRefresh} />
      )}

      {overview.status.pool !== undefined && (
        <PoolCard
          pool={overview.status.pool}
          saved={saved}
          onChanged={onRefresh}
        />
      )}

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
                {!draft.payout
                  ? "Until the conversion pipeline ships, rewards are still paid as they are today (soUSD / soEURC), whatever users pick."
                  : draft.payout.recordRewards
                    ? draft.payout.fuseOnlySources.length > 0
                      ? `Card cashback of users who pick goes to the rewards ledger in their asset, and the rewards under “${CASHBACK_ASSET_PAYOUT_LABELS.fuseOnlySources}” go there in FUSE. All are priced when earned and claimed from the rewards screen. Check that the payout wallet holds enough USDC, FUSE and ETH on Base for the amount owed.`
                      : "Card cashback and referral rewards of users who pick go to the rewards ledger, priced in their asset when earned, and are claimed through Aero. Check that the payout wallet holds enough USDC and ETH on Base for the amount owed."
                    : "While “Record rewards in the ledger” is off (under Payouts), rewards are still paid as they are today (soUSD / soEURC), whatever users pick."}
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
            {draft.payout
              ? "A claim buys the user's asset with USDC on Aero from the Cashback Asset Payout Wallet on Base, deposits it into the asset's vault and sends the shares (FUSE is sent as the token). An asset with no route cannot be claimed. Routes and limits are under Payouts."
              : "Claims pay USD rewards as soUSD and EUR rewards as soEUR from the Cashback Payout Wallet. Other assets show as ready but cannot be claimed until the conversion pipeline adds their transfers."}
          </p>
        </Group>

        {draft.payout && (
          <PayoutSection
            payout={draft.payout}
            assets={draft.assets}
            errors={errors}
            setPayout={setPayout}
            setRoute={setRoute}
          />
        )}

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
            {copyGroups.map((group) => {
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
                {servedCopyFields
                  .filter((spec) => spec.group === copyGroup)
                  .map((spec) => {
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

/** What the rewards card says while the ledger is empty. */
function emptyLedgerNote(saved: CashbackAssetConfig): string {
  if (!saved.payout) {
    return "No rewards on the ledger yet. Rewards are recorded once the conversion pipeline ships; until then tagged members see the empty rewards screen.";
  }
  return saved.payout.recordRewards
    ? (saved.payout.fuseOnlySources ?? []).length > 0
      ? "No rewards on the ledger yet. Card cashback of users with the picker who picked an asset, and the rewards paid only in FUSE, are recorded as they are paid."
      : "No rewards on the ledger yet. Card cashback and referral rewards of users with the picker who picked an asset are recorded as they are paid."
    : "No rewards on the ledger yet. They are recorded once “Record rewards in the ledger” is switched on under Payouts.";
}

/**
 * What is owed per asset across every user, what buying it would cost now,
 * and what the payout wallet holds to pay it: USDC for what it buys, and its
 * own balance of what it pays from that (FUSE).
 */
function OwedCard({
  owed,
  onChanged,
}: {
  owed: CashbackAssetOwedView | null;
  onChanged: () => void;
}) {
  const [converting, setConverting] = useState(false);
  if (!owed) {
    return (
      <p className="rounded-md border border-gray-100 bg-gray-50 p-3 text-xs text-gray-500">
        The amount owed and the payout wallet could not be read just now.
      </p>
    );
  }
  const needs = cashbackAssetWalletNeeds(owed);
  const short = needs.usdcShort === true;
  const fromBalance = owed.assets.some((row) => row.payFromBalance);
  const walletTokens = owed.wallet.tokens ?? [];
  // Rewards in a token their asset no longer pays (FUSE once it pays soFUSE,
  // or soFUSE once it pays FUSE again).
  const unconverted = owed.assets.filter((row) => row.paidNowAs);
  // The last column also carries the convert note of a retired token's rows.
  const showPaidFrom = fromBalance || unconverted.length > 0;
  const minted = needs.balances.filter(
    (need) => need.topUpWith !== need.payoutToken,
  );
  return (
    <div className="rounded-md border border-gray-100 bg-gray-50 p-3">
      {converting && (
        <ConversionDialog
          onClose={() => setConverting(false)}
          onChanged={onChanged}
        />
      )}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
        <Stat
          label="Owed, as earned"
          value={formatCashbackAssetUsd(owed.totalEarnedUsd)}
        />
        <Stat
          label="Cost to buy now"
          value={
            owed.totalCostUsdNow === null ? (
              figure(null)
            ) : (
              <span className={cn(short && "text-amber-700")}>
                {formatCashbackAssetUsd(owed.totalCostUsdNow)}
              </span>
            )
          }
        />
        {fromBalance && (
          <Stat
            label="Bought with USDC now"
            value={
              needs.usdcCostUsdNow === null ? (
                figure(null)
              ) : (
                <span className={cn(short && "text-amber-700")}>
                  {formatCashbackAssetUsd(needs.usdcCostUsdNow)}
                </span>
              )
            }
          />
        )}
        <Stat
          label="Referral pool share"
          value={formatCashbackAssetUsd(owed.poolUsd)}
        />
        {owed.held && (
          <Stat
            label="Held until an asset is picked"
            value={
              <span title={`${count(owed.held.count)} rewards`}>
                {formatCashbackAssetUsd(owed.held.usd)}
                <span className="ml-1 text-xs font-normal text-gray-500">
                  {count(owed.held.users)}{" "}
                  {owed.held.users === 1 ? "user" : "users"}
                </span>
              </span>
            }
          />
        )}
        <Stat
          label="Payout wallet"
          value={
            owed.wallet.address ? (
              <span className="font-mono text-xs" title={owed.wallet.address}>
                {shortAddress(owed.wallet.address)}
              </span>
            ) : (
              <span className="font-normal text-gray-400">Not set</span>
            )
          }
        />
      </dl>
      <p className="mt-2 text-xs text-gray-500">
        Holds{" "}
        {owed.wallet.usdc === null
          ? "an unknown amount of"
          : formatCashbackAssetTokenAmount(owed.wallet.usdc, 2)}{" "}
        USDC,{" "}
        {walletTokens.map((token) => (
          <span key={token.asset}>
            {token.balance === null
              ? "an unknown amount of"
              : formatCashbackAssetTokenAmount(token.balance)}{" "}
            {token.payoutToken},{" "}
            {token.underlying && (
              <>
                {formatCashbackAssetTokenAmount(token.underlying.balance)}{" "}
                {token.underlying.symbol},{" "}
              </>
            )}
          </span>
        ))}
        and{" "}
        {owed.wallet.eth === null
          ? "an unknown amount of"
          : formatCashbackAssetTokenAmount(owed.wallet.eth, 5)}{" "}
        ETH on Base.{" "}
        {fromBalance
          ? `Claims pay ${needs.balances.map((need) => need.payoutToken).join(" and ")} from what the wallet holds${minted.length > 0 ? ` (${minted.map((need) => `${need.payoutToken} held, the rest minted from its ${need.topUpWith}`).join("; ")})` : ""}, buy every other asset with its USDC, and pay gas in ETH.`
          : "Claims buy each asset with its USDC and pay gas in ETH."}{" "}
        The referral pool share is recorded but not bought yet. Held rewards are
        not in the amount owed: they join it in their user&apos;s asset once
        they pick.
      </p>
      {short && (
        <p className="mt-2 flex gap-2 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          The wallet holds less USDC than buying everything owed{" "}
          {fromBalance ? "in the assets it buys " : ""}would cost now. Claims
          beyond it fail until it is topped up.
        </p>
      )}
      {needs.balances
        .filter((need) => need.short)
        .map((need) => {
          const [holds, owes] = formatCashbackAssetTokenAmounts(
            need.holds ?? "0",
            need.owed,
          );
          return (
            <p
              key={need.asset}
              className="mt-2 flex gap-2 text-xs text-amber-800"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              The wallet {need.topUpWith === need.payoutToken ? "holds" : "can pay"}{" "}
              {holds} {need.payoutToken}
              {need.topUpWith === need.payoutToken
                ? ""
                : ` (held, and minted from its ${need.topUpWith})`}{" "}
              and {owes} {need.payoutToken} is owed. {need.label} claims beyond
              it are not sent, and stay ready to claim, until it is topped up
              with {need.topUpWith} on Base.
            </p>
          );
        })}
      {unconverted.length > 0 && (
        <div className="mt-2 flex flex-wrap items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="min-w-0 flex-1">
            {unconverted
              .map(
                (row) =>
                  `${count(row.count)} ${row.label} ${row.count === 1 ? "reward is" : "rewards are"} still owed in ${row.payoutToken}, which it no longer pays (it pays ${row.paidNowAs} now)`,
              )
              .join("; ")}
            . They cannot be claimed until they are converted to what their
            asset pays now, at the vault&apos;s rate.
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setConverting(true)}
            className="cursor-pointer bg-white"
          >
            <Eye />
            Convert owed rewards
          </Button>
        </div>
      )}
      {owed.assets.length > 0 && (
        <div className="mt-3 overflow-x-auto rounded-md border bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Asset</TableHead>
                <TableHead className="text-right">Rewards</TableHead>
                <TableHead className="text-right">Owed</TableHead>
                <TableHead className="text-right">As earned</TableHead>
                <TableHead className="text-right">Not priced yet</TableHead>
                <TableHead className="text-right">Price now</TableHead>
                <TableHead className="text-right">Cost now</TableHead>
                {showPaidFrom && (
                  <TableHead className="text-right">Paid from</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {owed.assets.map((row) => (
                <TableRow key={`${row.asset}-${row.payoutToken}`}>
                  <TableCell className="font-medium">{row.label}</TableCell>
                  <TableCell className="text-right">
                    {count(row.count)}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    {formatCashbackAssetTokenAmount(row.tokenAmount)}{" "}
                    <span className="text-gray-500">{row.payoutToken}</span>
                  </TableCell>
                  <TableCell className="text-right">
                    {formatCashbackAssetUsd(row.earnedUsd)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatCashbackAssetUsd(row.unpricedUsd)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatCashbackAssetPrice(row.priceUsdNow)}
                  </TableCell>
                  <TableCell className="text-right">
                    {row.costUsdNow === null
                      ? "—"
                      : formatCashbackAssetUsd(row.costUsdNow)}
                  </TableCell>
                  {showPaidFrom && (
                    <TableCell className="text-right whitespace-nowrap">
                      {row.paidNowAs ? (
                        <span className="text-amber-700">
                          Convert to {row.paidNowAs}
                        </span>
                      ) : row.payFromBalance ? (
                        <span
                          className={cn(
                            needs.balances.find(
                              (need) => need.asset === row.asset,
                            )?.short && "text-amber-700",
                          )}
                          title={
                            row.walletUnderlying
                              ? `${formatCashbackAssetTokenAmount(row.walletUnderlying.balance)} ${row.walletUnderlying.symbol} held mints ${formatCashbackAssetTokenAmount(row.walletUnderlying.asShares)} ${row.payoutToken} now`
                              : undefined
                          }
                        >
                          {row.walletHolds === null ||
                          row.walletHolds === undefined
                            ? "Unknown"
                            : formatCashbackAssetTokenAmount(
                                row.walletHolds,
                              )}{" "}
                          <span className="text-gray-500">
                            {row.payoutToken}{" "}
                            {row.walletUnderlying
                              ? `payable, with its ${row.walletUnderlying.symbol}`
                              : "held"}
                          </span>
                        </span>
                      ) : (
                        <span className="text-gray-500">USDC, bought</span>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

/**
 * Convert rewards owed in a token their asset no longer pays to the one it
 * pays now, at the vault's rate, either way: FUSE into soFUSE, or soFUSE back
 * into FUSE once FUSE pays FUSE again. What the server would move, then
 * Confirm. Ready rewards are converted by amount, waiting ones by token;
 * those being claimed are left for the next one.
 */
function ConversionDialog({
  onClose,
  onChanged,
}: {
  onClose: () => void;
  /** Rewards were (or may have been) converted: refresh the overview. */
  onChanged: () => void;
}) {
  const [reason, setReason] = useState("");
  const preview = useQuery({
    queryKey: CASHBACK_ASSET_CONVERSION_PREVIEW_KEY,
    queryFn: async () => (await previewCashbackAssetConversion()).data.data,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const mutation = useMutation({
    mutationFn: async (plan: CashbackAssetConversionPreview) =>
      (
        await convertCashbackAssetRewards({
          confirmation: plan.confirmation ?? "",
          reason: reason.trim() || undefined,
        })
      ).data.data,
    onSuccess: (result) => {
      toast.success(
        `Converted ${count(result.converted)} ${result.converted === 1 ? "reward" : "rewards"}${result.skipped > 0 ? `; ${count(result.skipped)} changed since the preview and were left as they were` : ""}.`,
      );
      if (result.auditSettled === false) {
        toast.warning(
          `The audit log entry (${result.auditId}) could not be marked done, so it still shows as pending. The converted rewards name it.`,
          { duration: 15000 },
        );
      }
      onChanged();
      onClose();
    },
    onError: (error) => {
      // Something changed since the preview: show the new one to confirm.
      if (statusOf(error) === 409) void preview.refetch();
      // Some rewards may have been converted: refresh what is owed.
      if (!conversionRefused(error)) {
        onChanged();
        void preview.refetch();
      }
    },
  });

  const close = () => {
    if (!mutation.isPending) onClose();
  };
  const plan = preview.data;
  const uncertain = mutation.isError && !conversionRefused(mutation.error);
  const blocked =
    !plan ||
    preview.fetchStatus !== "idle" ||
    preview.isError ||
    plan.groups.length === 0 ||
    !plan.confirmation;

  return (
    <Dialog open onOpenChange={(open) => (open ? null : close())}>
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Convert owed rewards</DialogTitle>
          <DialogDescription>
            Rewards still owed in a token their asset no longer pays, converted
            to what it pays now at the vault&apos;s rate. Read by the server
            now; nothing changes until you confirm.
          </DialogDescription>
        </DialogHeader>

        {preview.isPending ? (
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Reading what is owed…
          </div>
        ) : preview.isError ? (
          <p className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              The conversion could not be previewed.{" "}
              {describeApiError(preview.error)}
            </span>
          </p>
        ) : (
          plan && <ConversionPlan plan={plan} />
        )}

        {plan && !blocked && (
          <div className="space-y-2">
            <Label htmlFor="cashback-asset-conversion-reason">Reason</Label>
            <Textarea
              id="cashback-asset-conversion-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              placeholder="e.g. FUSE cashback pays FUSE again"
              disabled={mutation.isPending}
            />
            <p className="text-muted-foreground text-xs">
              Optional. Saved with the conversion and your name.
            </p>
          </div>
        )}

        {mutation.isError && (
          <p className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            {uncertain ? (
              <span>
                <strong>Result unknown.</strong>{" "}
                {describeApiError(mutation.error)} Some rewards may have been
                converted: the preview above now shows what is left.
              </span>
            ) : (
              <span>
                <strong>Not converted.</strong>{" "}
                {describeApiError(mutation.error)}
                {statusOf(mutation.error) === 409 &&
                  " The preview above is fresh; check it and confirm again."}
              </span>
            )}
          </p>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={close}
            disabled={mutation.isPending}
            className="cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              mutation.reset();
              void preview.refetch();
            }}
            disabled={mutation.isPending || preview.isFetching}
            className="cursor-pointer"
          >
            <RefreshCw
              className={preview.isFetching ? "animate-spin" : undefined}
            />
            Refresh preview
          </Button>
          <Button
            onClick={() => plan && mutation.mutate(plan)}
            disabled={blocked || mutation.isPending || preview.isFetching}
            className="cursor-pointer"
          >
            {mutation.isPending && <Loader2 className="animate-spin" />}
            Confirm conversion
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Whether a failed conversion was refused before any reward changed: the
 * server answers 4xx only before it writes. No answer, or a 5xx, may come
 * after some were converted.
 */
function conversionRefused(error: unknown): boolean {
  const status = statusOf(error);
  return status !== undefined && status >= 400 && status < 500;
}

function ConversionPlan({ plan }: { plan: CashbackAssetConversionPreview }) {
  return (
    <>
      {plan.blocked.length > 0 && (
        <div className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">These cannot be converted:</p>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              {plan.blocked.map((group) => (
                <li key={`${group.asset}-${group.fromToken}`}>
                  {count(group.rows)} {group.label}{" "}
                  {group.rows === 1 ? "reward" : "rewards"} in{" "}
                  {group.fromToken}: {group.reason}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {plan.warnings.length > 0 && (
        <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <ul className="list-disc space-y-1 pl-4">
            {plan.warnings.map((warning, index) => (
              <li key={`${index}-${warning}`}>{warning}</li>
            ))}
          </ul>
        </div>
      )}
      {plan.groups.length === 0 ? (
        plan.blocked.length === 0 && (
          <p className="rounded-md border border-gray-100 bg-gray-50 p-3 text-xs text-gray-500">
            Nothing to convert: every reward owed is in what its asset pays
            now.
          </p>
        )
      ) : (
        plan.groups.map((group) => {
          const [fromAmount, toAmount] = formatCashbackAssetTokenAmounts(
            group.claimable.fromAmount,
            group.claimable.toAmount,
          );
          const rows: [string, React.ReactNode][] = [
            [
              "Converts",
              `${group.fromToken} to ${group.toToken}, for ${count(group.users)} ${group.users === 1 ? "user" : "users"}`,
            ],
            [
              "Rate now",
              // The rate is the token per share: the share is `fromToken`
              // on the way back, `toToken` on the way in.
              group.direction === "to_principal"
                ? `1 ${group.fromToken} = ${formatCashbackAssetTokenAmount(group.rate)} ${group.toToken}`
                : `1 ${group.toToken} = ${formatCashbackAssetTokenAmount(group.rate)} ${group.fromToken}`,
            ],
            [
              "Ready to claim",
              group.claimable.rows === 0
                ? "None"
                : `${count(group.claimable.rows)} ${group.claimable.rows === 1 ? "reward" : "rewards"}: ${fromAmount} ${group.fromToken} becomes ${toAmount} ${group.toToken} (${formatCashbackAssetUsd(group.claimable.usd)} as earned)`,
            ],
            [
              "Waiting to be priced",
              group.pending.rows === 0
                ? "None"
                : `${count(group.pending.rows)} ${group.pending.rows === 1 ? "reward" : "rewards"} (${formatCashbackAssetUsd(group.pending.usd)}), priced in ${group.toToken} once converted`,
            ],
            [
              "Being claimed now",
              group.claiming === 0
                ? "None"
                : `${count(group.claiming)}: left as they are; preview again once they settle`,
            ],
          ];
          return (
            <div
              key={`${group.asset}-${group.fromToken}`}
              className="overflow-x-auto rounded-md border"
            >
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead colSpan={2}>{group.label}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map(([label, value]) => (
                    <TableRow key={label}>
                      <TableCell className="font-medium text-gray-500">
                        {label}
                      </TableCell>
                      <TableCell>{value}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          );
        })
      )}
    </>
  );
}

/**
 * The referral pool's FUSE: every reward not taken in FUSE sets its FUSE
 * share aside for the pool. What is owed and not bought yet, what was bought,
 * the buy running now and the recent buys, and Buy now behind a preview.
 */
function PoolCard({
  pool,
  saved,
  onChanged,
}: {
  pool: CashbackAssetPoolView | null;
  saved: CashbackAssetConfig;
  onChanged: () => void;
}) {
  const [previewing, setPreviewing] = useState(false);
  if (!pool) {
    return (
      <p className="rounded-md border border-gray-100 bg-gray-50 p-3 text-xs text-gray-500">
        The referral pool&apos;s FUSE could not be read just now.
      </p>
    );
  }
  const active = pool.active;
  const minUsd = saved.payout?.poolBuyMinUsd;
  const recipient = saved.payout?.poolBuyRecipient ?? "";
  const belowMin =
    pool.nextBuyAt !== null && minUsd !== undefined && pool.owed.usd < minUsd;
  return (
    <div className="rounded-md border border-gray-100 bg-gray-50 p-3">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h5 className="text-xs font-medium text-gray-500 uppercase">
          Referral pool FUSE
        </h5>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setPreviewing(true)}
          disabled={active !== null}
          title={
            active ? "A buy is running; wait for it to finish." : undefined
          }
          className="ml-auto cursor-pointer"
        >
          <Eye />
          Preview buy
        </Button>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4">
        <Stat
          label="Owed, not bought"
          value={
            <span>
              {formatCashbackAssetUsd(pool.owed.usd)}
              <span className="ml-1 text-xs font-normal text-gray-500">
                {count(pool.owed.rows)}{" "}
                {pool.owed.rows === 1 ? "reward" : "rewards"}
              </span>
            </span>
          }
        />
        <Stat
          label="Waiting to be priced"
          value={formatCashbackAssetUsd(pool.owed.waitingUsd)}
        />
        <Stat
          label="Bought"
          value={
            <span title={`${count(pool.bought.buys)} buys`}>
              {formatCashbackAssetTokenAmount(pool.bought.fuseOut, 2)} FUSE
              <span className="ml-1 text-xs font-normal text-gray-500">
                {formatCashbackAssetTokenAmount(pool.bought.usdcSpent, 2)} USDC
              </span>
            </span>
          }
        />
        <Stat
          label="Next scheduled buy"
          value={
            pool.nextBuyAt === null ? (
              <span className="font-normal text-gray-400">Off</span>
            ) : (
              <span>
                {formatDateTime(pool.nextBuyAt)}
                {belowMin && (
                  <span className="block text-xs font-normal text-gray-500">
                    once {formatCashbackAssetUsd(minUsd ?? 0)} is owed
                  </span>
                )}
              </span>
            )
          }
        />
      </dl>
      <p className="mt-2 text-xs text-gray-500">
        Every reward not taken in FUSE sets{" "}
        {formatCashbackRate(saved.fuseShare)} aside for the referral pool. A buy
        swaps that share&apos;s USDC for FUSE on Aero from the Cashback Asset
        Payout Wallet, oldest rewards first, and sends the FUSE straight to the
        referral pool wallet
        {recipient ? (
          <>
            {" "}
            <a
              href={getExplorerAddressUrl(recipient, active?.chainId ?? 8453)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 font-mono text-indigo-600 hover:underline"
            >
              {shortAddress(recipient)}
              <ExternalLink className="h-3 w-3" />
            </a>
          </>
        ) : (
          " (not set yet)"
        )}
        , so claims never spend it. Waiting shares are bought once their reward
        is priced. Scheduled buys are set under Payouts.
      </p>
      {active && (
        <p className="mt-2 flex gap-2 rounded-md border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-900">
          <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin" />
          <span>
            {CASHBACK_ASSET_POOL_BUY_STATUS_LABELS[active.status]}{" "}
            {cashbackAssetPoolBuyFuse(active)} FUSE with{" "}
            {formatCashbackAssetTokenAmount(active.usdcIn, 2)} USDC for{" "}
            {count(active.rows)} {active.rows === 1 ? "reward" : "rewards"},
            started {formatDateTime(active.startedAt)}{" "}
            {active.trigger === "schedule"
              ? "by the schedule"
              : `by ${active.adminEmail ?? "an admin"}`}
            . This updates until it is bought or fails.
            {active.txHash && (
              <a
                href={getExplorerTxUrl(active.txHash, active.chainId)}
                target="_blank"
                rel="noreferrer"
                className="ml-1 inline-flex items-center gap-0.5 font-medium text-indigo-600 hover:underline"
              >
                Transaction
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </span>
        </p>
      )}
      {pool.recent.length > 0 && (
        <div className="mt-3 overflow-x-auto rounded-md border bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Started</TableHead>
                <TableHead>By</TableHead>
                <TableHead className="text-right">Rewards</TableHead>
                <TableHead className="text-right">Pool share</TableHead>
                <TableHead className="text-right">USDC</TableHead>
                <TableHead className="text-right">FUSE</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pool.recent.map((buy) => (
                <PoolBuyRow key={buy.buyId} buy={buy} />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {previewing && (
        <PoolBuyDialog
          onClose={() => setPreviewing(false)}
          onStarted={() => {
            setPreviewing(false);
            onChanged();
          }}
          onUncertain={onChanged}
        />
      )}
    </div>
  );
}

const POOL_BUY_STATUS_VARIANTS: Record<
  CashbackAssetPoolBuyStatus,
  "info" | "warning" | "success" | "danger"
> = {
  reserved: "info",
  sending: "warning",
  bought: "success",
  failed: "danger",
};

function PoolBuyRow({ buy }: { buy: CashbackAssetPoolBuy }) {
  return (
    <TableRow>
      <TableCell className="whitespace-nowrap">
        {formatDateTime(buy.startedAt)}
      </TableCell>
      <TableCell className="max-w-48 truncate" title={buy.reason ?? undefined}>
        {buy.trigger === "schedule" ? (
          <span className="text-gray-500">Schedule</span>
        ) : (
          (buy.adminEmail ?? "Admin")
        )}
      </TableCell>
      <TableCell className="text-right">{count(buy.rows)}</TableCell>
      <TableCell className="text-right">
        {formatCashbackAssetUsd(buy.usd)}
      </TableCell>
      <TableCell className="text-right">
        {formatCashbackAssetTokenAmount(buy.usdcSpent ?? buy.usdcIn, 2)}
      </TableCell>
      <TableCell className="text-right">
        {cashbackAssetPoolBuyFuse(buy)}
      </TableCell>
      <TableCell className="text-right">
        {formatCashbackAssetPrice(buy.priceUsd)}
      </TableCell>
      <TableCell className="text-xs">
        <Badge variant={POOL_BUY_STATUS_VARIANTS[buy.status]}>
          {CASHBACK_ASSET_POOL_BUY_STATUS_LABELS[buy.status] ?? buy.status}
        </Badge>
        {buy.txHash && (
          <a
            href={getExplorerTxUrl(buy.txHash, buy.chainId)}
            target="_blank"
            rel="noreferrer"
            className="ml-1 inline-flex items-center gap-0.5 font-medium text-indigo-600 hover:underline"
          >
            Transaction
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
        {buy.error && (
          <p className="mt-1 max-w-56 break-words text-red-700">{buy.error}</p>
        )}
      </TableCell>
    </TableRow>
  );
}

/**
 * Buy now: the server quotes the buy against what is owed and what the
 * payout wallet holds now, and nothing is bought until Confirm, which names
 * that quote. The swap then runs server-side; the overview follows it.
 */
function PoolBuyDialog({
  onClose,
  onStarted,
  onUncertain,
}: {
  onClose: () => void;
  onStarted: () => void;
  /** A confirm whose result is unknown: refresh the pool's buys. */
  onUncertain: () => void;
}) {
  const [reason, setReason] = useState("");
  const preview = useQuery({
    queryKey: CASHBACK_ASSET_POOL_BUY_PREVIEW_KEY,
    queryFn: async () => (await previewCashbackAssetPoolBuy()).data.data,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const mutation = useMutation({
    mutationFn: async (plan: CashbackAssetPoolBuyPreview) =>
      (
        await buyCashbackAssetPoolFuse({
          usd: plan.buy.usd,
          confirmation: plan.confirmation ?? "",
          reason: reason.trim() || undefined,
        })
      ).data.data,
    onSuccess: (buy) => {
      toast.success(
        `FUSE buy started: ${formatCashbackAssetTokenAmount(buy.usdcIn, 2)} USDC for ${count(buy.rows)} ${buy.rows === 1 ? "reward" : "rewards"}. The card follows it until it is bought.`,
      );
      onStarted();
    },
    onError: (error) => {
      // Something changed since the quote: show the new one to confirm.
      if (statusOf(error) === 409) void preview.refetch();
      // The buy may have started: the pool's recent buys show whether it did.
      if (!poolBuyRefused(error)) onUncertain();
    },
  });

  const close = () => {
    if (!mutation.isPending) onClose();
  };
  const plan = preview.data;
  // A confirm whose result is unknown needs a fresh quote before another.
  const uncertain = mutation.isError && !poolBuyRefused(mutation.error);
  // Also while a quote is being read, or its read waits to go online: the
  // plan on screen is the one being replaced.
  const blocked =
    !plan ||
    preview.fetchStatus !== "idle" ||
    preview.isError ||
    uncertain ||
    plan.blockers.length > 0 ||
    !plan.confirmation;

  return (
    <Dialog open onOpenChange={(open) => (open ? null : close())}>
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Buy the referral pool&apos;s FUSE now</DialogTitle>
          <DialogDescription>
            Quoted by the server against what is owed and what the payout wallet
            holds now. Nothing is bought until you confirm.
          </DialogDescription>
        </DialogHeader>

        {preview.isPending ? (
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Quoting the buy…
          </div>
        ) : preview.isError ? (
          <p className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              The buy could not be quoted. {describeApiError(preview.error)}
            </span>
          </p>
        ) : (
          plan && <PoolBuyPlan plan={plan} />
        )}

        {plan && !blocked && (
          <div className="space-y-2">
            <Label htmlFor="cashback-asset-pool-buy-reason">Reason</Label>
            <Textarea
              id="cashback-asset-pool-buy-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              placeholder="e.g. Buy the first week's pool share before the referral payout"
              disabled={mutation.isPending}
            />
            <p className="text-muted-foreground text-xs">
              Optional. Saved with the buy and your name.
            </p>
          </div>
        )}

        {mutation.isError && (
          <p className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            {uncertain ? (
              <span>
                <strong>Result unknown.</strong>{" "}
                {describeApiError(mutation.error)} The buy may have started:
                check the pool&apos;s recent buys before buying again, and
                refresh the quote to confirm another.
              </span>
            ) : (
              <span>
                <strong>Not bought.</strong> {describeApiError(mutation.error)}
                {statusOf(mutation.error) === 409 &&
                  " The quote above is fresh; check it and confirm again."}
              </span>
            )}
          </p>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={close}
            disabled={mutation.isPending}
            className="cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              mutation.reset();
              void preview.refetch();
            }}
            disabled={mutation.isPending || preview.isFetching}
            className="cursor-pointer"
          >
            <RefreshCw
              className={preview.isFetching ? "animate-spin" : undefined}
            />
            Refresh quote
          </Button>
          <Button
            onClick={() => plan && mutation.mutate(plan)}
            disabled={blocked || mutation.isPending || preview.isFetching}
            className="cursor-pointer"
          >
            {mutation.isPending && <Loader2 className="animate-spin" />}
            Confirm buy
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Whether a failed confirm was refused before any buy started: the server
 * answers 4xx only before it reserves the rewards. No answer, or a 5xx, may
 * come after the buy has started.
 */
function poolBuyRefused(error: unknown): boolean {
  const status = statusOf(error);
  return status !== undefined && status >= 400 && status < 500;
}

function PoolBuyPlan({ plan }: { plan: CashbackAssetPoolBuyPreview }) {
  const quote = plan.quote;
  const rows: [string, React.ReactNode][] = [
    [
      "Rewards it covers",
      `${count(plan.buy.rows)} of ${count(plan.owed.rows)} owed, oldest first`,
    ],
    [
      "Pool share bought",
      `${formatCashbackAssetUsd(plan.buy.usd)} of ${formatCashbackAssetUsd(plan.owed.usd)} owed`,
    ],
    [
      "USDC swapped",
      `${formatCashbackAssetTokenAmount(plan.buy.usdcIn, 2)} USDC`,
    ],
    [
      "FUSE quoted",
      quote ? `${formatCashbackAssetTokenAmount(quote.fuseOut, 2)} FUSE` : "—",
    ],
    [
      "Least FUSE accepted",
      quote
        ? `${formatCashbackAssetTokenAmount(quote.minFuseOut, 2)} FUSE (${formatNumber(quote.maxSlippagePercent, 2, 0)}% slippage)`
        : "—",
    ],
    [
      "Price per FUSE",
      quote
        ? `${formatCashbackAssetPrice(quote.poolPriceUsd)} on Aero, ${formatCashbackAssetPrice(quote.marketPriceUsd)} market${quote.gapPercent === null ? "" : ` (${formatNumber(quote.gapPercent, 2, 0)}% apart)`}`
        : "—",
    ],
    [
      "FUSE goes to",
      plan.recipient ? (
        <a
          href={getExplorerAddressUrl(plan.recipient, 8453)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-0.5 font-mono text-xs text-indigo-600 hover:underline"
        >
          {shortAddress(plan.recipient)}
          <ExternalLink className="h-3 w-3" />
        </a>
      ) : (
        <span className="text-gray-400">Not set</span>
      ),
    ],
    [
      "Payout wallet",
      `${plan.wallet.usdc === null ? "Unknown" : formatCashbackAssetTokenAmount(plan.wallet.usdc, 2)} USDC, ${plan.wallet.eth === null ? "unknown" : formatCashbackAssetTokenAmount(plan.wallet.eth, 5)} ETH`,
    ],
    [
      "Kept for claims",
      `${formatCashbackAssetUsd(plan.wallet.reserveUsd)}; ${plan.wallet.availableUsd === null ? "what a buy may spend is unknown" : `a buy may spend ${formatCashbackAssetUsd(plan.wallet.availableUsd)}`}`,
    ],
    [
      "Most one buy spends",
      plan.maxUsd === null ? "No cap" : formatCashbackAssetUsd(plan.maxUsd),
    ],
  ];
  return (
    <>
      {plan.blockers.length > 0 && (
        <div className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">It cannot buy now:</p>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              {plan.blockers.map((blocker, index) => (
                <li key={`${index}-${blocker}`}>{blocker}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {plan.warnings.length > 0 && (
        <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <ul className="list-disc space-y-1 pl-4">
            {plan.warnings.map((warning, index) => (
              <li key={`${index}-${warning}`}>{warning}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableBody>
            {rows.map(([label, value]) => (
              <TableRow key={label}>
                <TableCell className="font-medium text-gray-500">
                  {label}
                </TableCell>
                <TableCell>{value}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

/**
 * The referral pool FUSE buy's settings, under Payouts: the pool's wallet,
 * the schedule and its amounts, and the USDC every buy leaves for claims.
 */
function PoolBuySettings({
  payout,
  errors,
  setPayout,
}: {
  payout: CashbackAssetPayoutDraft;
  errors: Record<string, string>;
  setPayout: <K extends keyof CashbackAssetPayoutDraft>(
    field: K,
    value: CashbackAssetPayoutDraft[K],
  ) => void;
}) {
  return (
    <div className="mt-5">
      <h5 className="mb-1 text-xs font-medium text-gray-500 uppercase">
        Referral pool FUSE
      </h5>
      <p className="mb-3 text-xs text-gray-500">
        The FUSE share every reward not taken in FUSE sets aside for the
        referral pool is bought on Aero with the payout wallet&apos;s USDC and
        sent straight to the referral pool wallet, never kept in the payout
        wallet, so claims cannot spend it. Preview buy, on the Referral pool
        FUSE card above, buys it any time.
      </p>
      <SwitchRow
        id="cashback-asset-pool-buy-enabled"
        label={CASHBACK_ASSET_PAYOUT_LABELS.poolBuyEnabled}
        checked={payout.poolBuyEnabled}
        onChange={(value) => setPayout("poolBuyEnabled", value)}
        help="On: at each interval below, once at least the least amount is owed, the oldest owed share is bought, up to the most one buy spends. Off: the share keeps adding up and Preview buy still buys it."
      />
      <div className="mt-4 space-y-1.5 md:max-w-md">
        <Label htmlFor="cashback-asset-pool-buy-recipient">
          {CASHBACK_ASSET_PAYOUT_LABELS.poolBuyRecipient}
        </Label>
        <Input
          id="cashback-asset-pool-buy-recipient"
          value={payout.poolBuyRecipient}
          onChange={(event) =>
            setPayout("poolBuyRecipient", event.target.value)
          }
          placeholder="0x…"
          className="font-mono text-xs"
          aria-invalid={errors["payout.poolBuyRecipient"] ? true : undefined}
        />
        <FieldHelp
          error={errors["payout.poolBuyRecipient"]}
          help="The referral pool's wallet on Base, which receives the bought FUSE. Not the payout wallet. Needed before scheduled buys can be switched on."
        />
      </div>
      <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2 xl:grid-cols-4">
        <NumberBox
          id="cashback-asset-pool-buy-every"
          label={CASHBACK_ASSET_PAYOUT_LABELS.poolBuyEveryHours}
          value={payout.poolBuyEveryHours}
          onChange={(value) => setPayout("poolBuyEveryHours", value)}
          suffix="hours"
          error={errors["payout.poolBuyEveryHours"]}
          help="How often scheduled buys run. 24: once a day. A failed buy is tried again an hour later."
        />
        <NumberBox
          id="cashback-asset-pool-buy-min"
          label={CASHBACK_ASSET_PAYOUT_LABELS.poolBuyMinUsd}
          value={payout.poolBuyMinUsd}
          onChange={(value) => setPayout("poolBuyMinUsd", value)}
          suffix="USD"
          error={errors["payout.poolBuyMinUsd"]}
          help="A scheduled buy waits until at least this much is owed, so gas stays small next to the buy. Preview buy can buy less."
        />
        <NumberBox
          id="cashback-asset-pool-buy-max"
          label={CASHBACK_ASSET_PAYOUT_LABELS.poolBuyMaxUsd}
          value={payout.poolBuyMaxUsd}
          onChange={(value) => setPayout("poolBuyMaxUsd", value)}
          suffix="USD"
          error={errors["payout.poolBuyMaxUsd"]}
          help="The most one buy swaps, oldest rewards first; the rest waits for the next buy. A single reward whose share is larger is still bought, on its own. 0: no cap."
        />
        <NumberBox
          id="cashback-asset-pool-buy-reserve"
          label={CASHBACK_ASSET_PAYOUT_LABELS.poolBuyReserveUsd}
          value={payout.poolBuyReserveUsd}
          onChange={(value) => setPayout("poolBuyReserveUsd", value)}
          suffix="USD"
          error={errors["payout.poolBuyReserveUsd"]}
          help="USDC every buy leaves in the payout wallet for claims. A buy is cut to what is above it, and waits while nothing is."
        />
      </div>
    </div>
  );
}

/**
 * The payout settings and each asset's route: how rewards are priced when
 * earned and how claims are bought on Aero.
 */
function PayoutSection({
  payout,
  assets,
  errors,
  setPayout,
  setRoute,
}: {
  payout: CashbackAssetPayoutDraft;
  assets: CashbackAssetEntryDraft[];
  errors: Record<string, string>;
  setPayout: <K extends keyof CashbackAssetPayoutDraft>(
    field: K,
    value: CashbackAssetPayoutDraft[K],
  ) => void;
  setRoute: (
    key: CashbackAssetKey,
    change: (route: CashbackAssetRouteDraft) => CashbackAssetRouteDraft,
  ) => void;
}) {
  const routed = assets.filter((entry) => entry.route !== null);
  return (
    <Group
      title="Payouts"
      description="How rewards are priced when they are earned, and how claims are paid from the Cashback Asset Payout Wallet on Base: bought with its USDC on Aero, or paid from its own balance of the asset (FUSE), with gas paid in ETH."
    >
      <SwitchRow
        id="cashback-asset-record-rewards"
        label={CASHBACK_ASSET_PAYOUT_LABELS.recordRewards}
        checked={payout.recordRewards}
        onChange={(value) => setPayout("recordRewards", value)}
        help="On: card cashback, referral rewards and AI API cashback of users who have the picker and picked an asset go to the rewards ledger, priced in their asset when paid, and wait for them to claim. Off: every reward is paid as today. Switch it on once the preview's route checks pass and the wallet is funded."
      />
      {payout.supportsFuseOnly && (
        <FuseOnlySources
          value={payout.fuseOnlySources}
          recording={payout.recordRewards}
          onChange={(value) => setPayout("fuseOnlySources", value)}
          error={errors["payout.fuseOnlySources"]}
        />
      )}
      {payout.supportsCutoff && (
        <CutoffBox
          value={payout.legacyPayoutsEndAt}
          onChange={(value) => setPayout("legacyPayoutsEndAt", value)}
          error={errors["payout.legacyPayoutsEndAt"]}
        />
      )}
      <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2 xl:grid-cols-4">
        <NumberBox
          id="cashback-asset-max-slippage"
          label={CASHBACK_ASSET_PAYOUT_LABELS.maxSlippagePercent}
          value={payout.maxSlippagePercent}
          onChange={(value) => setPayout("maxSlippagePercent", value)}
          suffix="%"
          error={errors["payout.maxSlippagePercent"]}
          help="The most a claim's swap may cost above its quote. A swap that would cost more is refused and nothing is sent."
        />
        <NumberBox
          id="cashback-asset-max-gap"
          label={CASHBACK_ASSET_PAYOUT_LABELS.maxPriceGapPercent}
          value={payout.maxPriceGapPercent}
          onChange={(value) => setPayout("maxPriceGapPercent", value)}
          suffix="%"
          error={errors["payout.maxPriceGapPercent"]}
          help="How far a pool may be from the market price (CoinGecko). Further: new rewards wait to be priced and claims wait to be paid."
        />
        {payout.supportsExchangeGap && (
          <NumberBox
            id="cashback-asset-max-exchange-gap"
            label={CASHBACK_ASSET_PAYOUT_LABELS.maxExchangeGapPercent}
            value={payout.maxExchangeGapPercent}
            onChange={(value) => setPayout("maxExchangeGapPercent", value)}
            suffix="%"
            error={errors["payout.maxExchangeGapPercent"]}
            help="For an asset priced at an exchange pair (FUSE on MEXC): how far that price may be from the market price (CoinGecko). Further: new rewards wait to be priced."
          />
        )}
        <NumberBox
          id="cashback-asset-fuse-cap"
          label={CASHBACK_ASSET_PAYOUT_LABELS.fuseMaxClaimUsd}
          value={payout.fuseMaxClaimUsd}
          onChange={(value) => setPayout("fuseMaxClaimUsd", value)}
          suffix="USD"
          error={errors["payout.fuseMaxClaimUsd"]}
          help="The most FUSE one claim pays while its pool is thin, oldest rewards first. 0: no cap."
        />
        {payout.supportsGasMargin && (
          <NumberBox
            id="cashback-asset-gas-margin"
            label={CASHBACK_ASSET_PAYOUT_LABELS.gasMarginPercent}
            value={payout.gasMarginPercent}
            onChange={(value) => setPayout("gasMarginPercent", value)}
            suffix="%"
            error={errors["payout.gasMarginPercent"]}
            help="How far above the gas estimate each claim transaction's gas limit is set. Aero's pools revert a swap with less than 250,000 gas left, so too little fails claims on-chain. Only the gas used is paid."
          />
        )}
        <div className="space-y-1.5">
          <Label htmlFor="cashback-asset-off-hours">
            {CASHBACK_ASSET_PAYOUT_LABELS.offHoursRule}
          </Label>
          <select
            id="cashback-asset-off-hours"
            value={payout.offHoursRule}
            onChange={(event) =>
              setPayout(
                "offHoursRule",
                event.target.value as CashbackAssetOffHoursRule,
              )
            }
            className={SELECT_CLASS}
            aria-invalid={errors["payout.offHoursRule"] ? true : undefined}
          >
            {CASHBACK_ASSET_OFF_HOURS_RULES.map((rule) => (
              <option key={rule} value={rule}>
                {CASHBACK_ASSET_OFF_HOURS_LABELS[rule]}
              </option>
            ))}
          </select>
          <FieldHelp
            error={errors["payout.offHoursRule"]}
            help="How a stock reward earned while the US market is closed is priced. Wait: it shows as pending until the market opens."
          />
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-3">
        {(
          [
            ["router", "The router claims swap through."],
            ["quoter", "Prices rewards when earned and quotes each swap."],
            ["usdc", "What the wallet holds; every route starts from it."],
          ] as const
        ).map(([field, help]) => (
          <div key={field} className="space-y-1.5">
            <Label htmlFor={`cashback-asset-payout-${field}`}>
              {CASHBACK_ASSET_PAYOUT_LABELS[field]}
            </Label>
            <Input
              id={`cashback-asset-payout-${field}`}
              value={payout[field]}
              onChange={(event) => setPayout(field, event.target.value)}
              className="font-mono text-xs"
              aria-invalid={errors[`payout.${field}`] ? true : undefined}
            />
            <FieldHelp error={errors[`payout.${field}`]} help={help} />
          </div>
        ))}
      </div>

      {payout.supportsPoolBuy && (
        <PoolBuySettings
          payout={payout}
          errors={errors}
          setPayout={setPayout}
        />
      )}

      {routed.length > 0 && (
        <div className="mt-5">
          <h5 className="mb-1 text-xs font-medium text-gray-500 uppercase">
            Routes
          </h5>
          <p className="mb-2 text-xs text-gray-500">
            How each asset is bought with USDC and paid: the token, the vault
            and teller its shares come from (both empty for an asset paid as the
            token, like FUSE), the Aero swaps from USDC, in order (none for
            USDC), and the CoinGecko id its pool price is checked against. The
            preview checks every offered asset&apos;s route on chain.
          </p>
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Asset</TableHead>
                  <TableHead>Token, vault and teller</TableHead>
                  <TableHead>Swaps from USDC</TableHead>
                  <TableHead>Price check</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {routed.map((entry) => (
                  <RouteRow
                    key={entry.key}
                    entry={entry}
                    route={entry.route as CashbackAssetRouteDraft}
                    errors={errors}
                    onChange={(change) => setRoute(entry.key, change)}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}
    </Group>
  );
}

function RouteRow({
  entry,
  route,
  errors,
  onChange,
}: {
  entry: CashbackAssetEntryDraft;
  route: CashbackAssetRouteDraft;
  errors: Record<string, string>;
  onChange: (
    change: (route: CashbackAssetRouteDraft) => CashbackAssetRouteDraft,
  ) => void;
}) {
  const at = `assets.${entry.key}.route`;
  const name = entry.label || entry.key;
  const setField = (
    field: "token" | "vault" | "teller" | "referenceId",
    value: string,
  ) => onChange((prev) => ({ ...prev, [field]: value }));
  const setHop = (
    index: number,
    field: "pool" | "tickSpacing" | "tokenOut",
    value: string,
  ) =>
    onChange((prev) => ({
      ...prev,
      hops: prev.hops.map((hop, at) =>
        at === index ? { ...hop, [field]: value } : hop,
      ),
    }));
  const hopErrors = route.hops.map(
    (_, index) =>
      errors[`${at}.hops.${index}.pool`] ??
      errors[`${at}.hops.${index}.tickSpacing`] ??
      errors[`${at}.hops.${index}.tokenOut`],
  );
  return (
    <TableRow className="align-top">
      <TableCell>
        <div className="font-medium">{name}</div>
        <div className="font-mono text-xs text-gray-500">{entry.key}</div>
        {!entry.enabled && (
          <Badge variant="muted" className="mt-1">
            Not offered
          </Badge>
        )}
      </TableCell>
      <TableCell className="min-w-64 space-y-1.5">
        {(
          [
            ["token", "Token 0x…"],
            ["vault", "Vault 0x… (empty: paid as the token)"],
            ["teller", "Teller 0x… (empty with no vault)"],
          ] as const
        ).map(([field, placeholder]) => (
          <Input
            key={field}
            value={route[field]}
            onChange={(event) => setField(field, event.target.value)}
            placeholder={placeholder}
            className="font-mono text-xs"
            aria-label={`${name} ${field}`}
            aria-invalid={errors[`${at}.${field}`] ? true : undefined}
          />
        ))}
        <FieldHelp
          error={
            errors[`${at}.token`] ??
            errors[`${at}.vault`] ??
            errors[`${at}.teller`]
          }
        />
      </TableCell>
      <TableCell className="min-w-96 space-y-1.5">
        {route.hops.map((hop, index) => (
          <div key={index} className="flex items-center gap-1.5">
            <span className="w-4 text-xs text-gray-500">{index + 1}</span>
            <Input
              value={hop.pool}
              onChange={(event) => setHop(index, "pool", event.target.value)}
              placeholder="Pool 0x…"
              className="font-mono text-xs"
              aria-label={`${name} swap ${index + 1} pool`}
              aria-invalid={
                errors[`${at}.hops.${index}.pool`] ? true : undefined
              }
            />
            <Input
              type="number"
              inputMode="numeric"
              min={CASHBACK_ASSET_BOUNDS.tickSpacing[0]}
              max={CASHBACK_ASSET_BOUNDS.tickSpacing[1]}
              step={1}
              value={hop.tickSpacing}
              onChange={(event) =>
                setHop(index, "tickSpacing", event.target.value)
              }
              placeholder="Tick"
              className="w-20 shrink-0 text-xs"
              aria-label={`${name} swap ${index + 1} tick spacing`}
              aria-invalid={
                errors[`${at}.hops.${index}.tickSpacing`] ? true : undefined
              }
            />
            <Input
              value={hop.tokenOut}
              onChange={(event) =>
                setHop(index, "tokenOut", event.target.value)
              }
              placeholder="Buys 0x…"
              className="font-mono text-xs"
              aria-label={`${name} swap ${index + 1} token bought`}
              aria-invalid={
                errors[`${at}.hops.${index}.tokenOut`] ? true : undefined
              }
            />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7 shrink-0 cursor-pointer text-gray-500"
              aria-label={`Remove ${name} swap ${index + 1}`}
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  hops: prev.hops.filter((_, at) => at !== index),
                }))
              }
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        ))}
        {hopErrors.map((error, index) =>
          error ? (
            <p key={index} className="text-xs text-red-600">
              Swap {index + 1}: {error}
            </p>
          ) : null,
        )}
        <Button
          type="button"
          size="xs"
          variant="outline"
          className="cursor-pointer"
          disabled={route.hops.length >= CASHBACK_ASSET_BOUNDS.maxHops}
          onClick={() =>
            onChange((prev) => ({
              ...prev,
              hops: [...prev.hops, newCashbackAssetHop(prev)],
            }))
          }
        >
          <Plus />
          Add swap
        </Button>
        <FieldHelp
          error={errors[`${at}.hops`]}
          help={
            route.hops.length === 0
              ? "No swaps: paid in USDC as it is."
              : "The last swap buys the token."
          }
        />
      </TableCell>
      <TableCell className="min-w-44 space-y-2">
        <Input
          value={route.referenceId}
          onChange={(event) => setField("referenceId", event.target.value)}
          placeholder="e.g. bitcoin"
          className="font-mono text-xs"
          maxLength={CASHBACK_ASSET_BOUNDS.referenceIdMax}
          aria-label={`${name} CoinGecko id`}
          aria-invalid={errors[`${at}.referenceId`] ? true : undefined}
        />
        <FieldHelp
          error={errors[`${at}.referenceId`]}
          help="CoinGecko id. Empty: the pool price is not checked."
        />
        {route.exchangePair !== undefined && (
          <>
            <Input
              value={route.exchangePair}
              onChange={(event) =>
                onChange((prev) => ({
                  ...prev,
                  exchangePair: event.target.value,
                }))
              }
              placeholder="e.g. FUSEUSDT"
              className="font-mono text-xs uppercase"
              maxLength={20}
              aria-label={`${name} exchange pair (MEXC)`}
              aria-invalid={errors[`${at}.exchangePair`] ? true : undefined}
            />
            <FieldHelp
              error={errors[`${at}.exchangePair`]}
              help="MEXC spot pair rewards are priced at, checked against CoinGecko. Empty: priced at the Aero pool."
            />
          </>
        )}
        <div className="flex items-center gap-2">
          <Switch
            id={`cashback-asset-market-hours-${entry.key}`}
            checked={route.marketHours}
            onCheckedChange={(value) =>
              onChange((prev) => ({ ...prev, marketHours: value }))
            }
          />
          <Label
            htmlFor={`cashback-asset-market-hours-${entry.key}`}
            className="text-xs"
          >
            US market hours
          </Label>
        </div>
        {route.payFromBalance !== undefined && (
          <div className="flex items-center gap-2">
            <Switch
              id={`cashback-asset-pay-from-balance-${entry.key}`}
              checked={route.payFromBalance}
              onCheckedChange={(value) =>
                onChange((prev) => ({
                  ...prev,
                  payFromBalance: value,
                  // The share is only for a route paid from the balance: off,
                  // it goes back to 0 rather than staying hidden and invalid.
                  ...(!value &&
                    prev.buyShare !== undefined && { buyShare: "0" }),
                }))
              }
              aria-describedby={
                route.payFromBalance
                  ? `cashback-asset-pay-from-balance-${entry.key}-help`
                  : undefined
              }
            />
            <Label
              htmlFor={`cashback-asset-pay-from-balance-${entry.key}`}
              className="text-xs"
            >
              Paid from the wallet&apos;s balance
            </Label>
          </div>
        )}
        {route.payFromBalance && (
          <p
            id={`cashback-asset-pay-from-balance-${entry.key}-help`}
            className="text-xs text-gray-500"
          >
            {route.vault.trim() === "" ? (
              <>
                Claims send the {entry.payoutToken} the payout wallet holds;
                none is bought with USDC beyond the Aero buy share below. Top
                it up with {entry.payoutToken} on Base.
              </>
            ) : (
              <>
                Claims send the {entry.payoutToken} the payout wallet holds and
                mint the rest through the vault from its{" "}
                {cashbackAssetTopUpToken({ ...entry, route })}, at the
                vault&apos;s rate; none is bought with USDC beyond the Aero buy
                share below. Top it up with{" "}
                {cashbackAssetTopUpToken({ ...entry, route })} on Base.
              </>
            )}
          </p>
        )}
        {route.payFromBalance && route.buyShare !== undefined && (
          <div className="space-y-1">
            <Label
              htmlFor={`cashback-asset-buy-share-${entry.key}`}
              className="text-xs"
            >
              Aero buy share
            </Label>
            <div className="flex items-center gap-2">
              <Input
                id={`cashback-asset-buy-share-${entry.key}`}
                type="number"
                inputMode="numeric"
                min={CASHBACK_ASSET_BOUNDS.buyShare[0]}
                max={CASHBACK_ASSET_BOUNDS.buyShare[1]}
                step={1}
                value={route.buyShare}
                onChange={(event) =>
                  onChange((prev) => ({
                    ...prev,
                    buyShare: event.target.value,
                  }))
                }
                className="text-xs"
                aria-invalid={errors[`${at}.buyShare`] ? true : undefined}
              />
              <span className="text-sm text-gray-500">%</span>
            </div>
            <FieldHelp
              error={errors[`${at}.buyShare`]}
              help="Of each claim's card cashback, bought on Aero with the wallet's USDC; the rest is paid from its balance. Referral and AI API rewards are always paid from the balance. A buy that cannot run (pool too far from the market price, too little USDC) is skipped and paid from the balance. 0: none bought."
            />
          </div>
        )}
      </TableCell>
    </TableRow>
  );
}

/** Each offered asset's route, checked on chain by the server's preview. */
/** What ending the old payouts on the proposed date would hold. */
function CutoffImpact({ impact }: { impact: CashbackAssetCutoffImpact }) {
  const who =
    impact.audience === "nobody"
      ? "The picker is off, so nobody is held until it is turned back on."
      : `${count(impact.usersWithoutPick)} ${
          impact.audience === "team" ? "tagged team member" : "user"
        }${impact.usersWithoutPick === 1 ? " has" : "s have"} not picked an asset${
          impact.audience === "team"
            ? ". Only tagged team members are held while the picker is team-only; everyone else keeps the old payouts."
            : "."
        }`;
  const money = (row: CashbackAssetCutoffUnpaid) =>
    [
      row.usd > 0 || row.eur === 0 ? formatUsd(row.usd) : null,
      row.eur > 0 ? formatEur(row.eur) : null,
    ]
      .filter(Boolean)
      .join(" + ");
  const rows: Array<{ label: string; row: CashbackAssetCutoffUnpaid }> = [
    {
      label: impact.ended
        ? "Card cashback not paid yet"
        : "Card cashback due on or after the date",
      row: impact.cardHeld,
    },
    {
      label:
        "AI API cashback " +
        (impact.ended ? "not paid yet" : "due on or after the date"),
      row: impact.aiApiHeld,
    },
    ...(impact.ended
      ? []
      : [
          {
            label: "Card cashback due before (held if not paid by then)",
            row: impact.cardDueBefore,
          },
          {
            label: "AI API cashback due before (held if not paid by then)",
            row: impact.aiApiDueBefore,
          },
        ]),
  ];
  return (
    <div>
      <h5 className="mb-1 text-xs font-medium text-gray-500 uppercase">
        Old payouts end {formatUtc(impact.endsAt)}
        {impact.ended ? " (passed)" : ""}
      </h5>
      <p className="mb-2 flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{who}</span>
      </p>
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Unpaid, of users who have not picked</TableHead>
              <TableHead className="text-right">Users</TableHead>
              <TableHead className="text-right">Rewards</TableHead>
              <TableHead className="text-right">Amount</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ label, row }) => (
              <TableRow key={label}>
                <TableCell className="font-medium">{label}</TableCell>
                <TableCell className="text-right">{count(row.users)}</TableCell>
                <TableCell className="text-right">{count(row.rows)}</TableCell>
                <TableCell className="text-right">{money(row)}</TableCell>
              </TableRow>
            ))}
            <TableRow>
              <TableCell className="font-medium">Held now</TableCell>
              <TableCell className="text-right">
                {count(impact.heldNow.users)}
              </TableCell>
              <TableCell className="text-right">
                {count(impact.heldNow.count)}
              </TableCell>
              <TableCell className="text-right">
                {formatUsd(impact.heldNow.usd)}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
      <p className="mt-2 text-xs text-gray-500">
        Card cashback at the rate on each purchase. Held rewards move to the
        user&apos;s rewards when they pick an asset, and are paid from the
        Cashback Asset Payout Wallet when claimed.
        {impact.truncated
          ? " There is more unpaid card cashback than the preview reads: the card sums are partial."
          : ""}
      </p>
    </div>
  );
}

function RouteChecks({ preview }: { preview: CashbackAssetPreview }) {
  const checks = preview.routeChecks ?? [];
  // Shown once any route is priced at an exchange pair (FUSE on MEXC).
  const anyExchange = preview.proposed.assets.some(
    (entry) => !!entry.route?.exchangePair,
  );
  const tokenOf = (key: CashbackAssetKey) =>
    preview.proposed.assets.find((entry) => entry.key === key)?.payoutToken ??
    "";
  const failing = checks.filter((check) => !check.ok);
  return (
    <div>
      <h5 className="mb-1 text-xs font-medium text-gray-500 uppercase">
        Payout routes, checked on chain now
      </h5>
      {failing.length > 0 && (
        <p className="mb-2 flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {failing.map((check) => check.label).join(", ")}{" "}
            {failing.length === 1 ? "fails its check" : "fail their checks"}:
            new rewards in {failing.length === 1 ? "it" : "them"} wait to be
            priced and claims wait to be paid until the route passes.
          </span>
        </p>
      )}
      <div className="overflow-x-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Asset</TableHead>
              <TableHead>Check</TableHead>
              <TableHead className="text-right">Pool price</TableHead>
              <TableHead className="text-right">Market price</TableHead>
              <TableHead className="text-right">Gap</TableHead>
              {anyExchange && (
                <TableHead className="text-right">
                  Exchange price (MEXC)
                </TableHead>
              )}
              <TableHead className="text-right">
                ${preview.proposed.exampleUsd} is
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {checks.map((check) => (
              <TableRow key={check.asset} className="align-top">
                <TableCell className="font-medium">{check.label}</TableCell>
                <TableCell className="max-w-64">
                  <div className="flex flex-wrap gap-1">
                    <Badge variant={check.ok ? "success" : "danger"}>
                      {check.ok ? "Passes" : "Fails"}
                    </Badge>
                    {check.marketClosed && (
                      <Badge variant="muted">Market closed</Badge>
                    )}
                  </div>
                  {check.problems.length > 0 && (
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs break-words text-red-700">
                      {check.problems.map((problem, index) => (
                        <li key={`${index}-${problem}`}>{problem}</li>
                      ))}
                    </ul>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  {formatCashbackAssetPrice(check.poolUsd)}
                </TableCell>
                <TableCell className="text-right">
                  {formatCashbackAssetPrice(check.referenceUsd)}
                </TableCell>
                <TableCell className="text-right">
                  {check.gapPercent === null
                    ? "—"
                    : `${formatNumber(check.gapPercent, 2, 0)}%`}
                </TableCell>
                {anyExchange && (
                  <TableCell className="text-right whitespace-nowrap">
                    {check.exchangeUsd === undefined ||
                    (check.exchangeUsd === null &&
                      !preview.proposed.assets.find(
                        (entry) => entry.key === check.asset,
                      )?.route?.exchangePair) ? (
                      "—"
                    ) : (
                      <>
                        {formatCashbackAssetPrice(check.exchangeUsd)}
                        {check.exchangeGapPercent !== null &&
                          check.exchangeGapPercent !== undefined && (
                            <div className="text-xs text-gray-500">
                              {formatNumber(check.exchangeGapPercent, 2, 0)}%
                              from market
                            </div>
                          )}
                      </>
                    )}
                  </TableCell>
                )}
                <TableCell className="text-right whitespace-nowrap">
                  {check.exampleTokenAmount === null ? (
                    "—"
                  ) : (
                    <>
                      {formatCashbackAssetTokenAmount(check.exampleTokenAmount)}{" "}
                      <span className="text-gray-500">
                        {tokenOf(check.asset)}
                      </span>
                    </>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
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

/**
 * The rewards paid only in FUSE: they skip the picker, take no pool share,
 * and are never held for a pick. Card cashback always follows the pick.
 */
function FuseOnlySources({
  value,
  recording,
  onChange,
  error,
}: {
  value: CashbackAssetRewardSource[];
  recording: boolean;
  onChange: (value: CashbackAssetRewardSource[]) => void;
  error?: string;
}) {
  const toggle = (source: CashbackAssetRewardSource, on: boolean) =>
    onChange(
      CASHBACK_ASSET_FUSE_ONLY_SOURCES.filter((candidate) =>
        candidate === source ? on : value.includes(candidate),
      ),
    );
  return (
    <div className="mt-4 space-y-2">
      <div className="space-y-1">
        <Label>{CASHBACK_ASSET_PAYOUT_LABELS.fuseOnlySources}</Label>
        <p id="cashback-asset-fuse-only-help" className="text-xs text-gray-500">
          Ticked rewards are always paid in FUSE on Base, whatever the user
          picked, with no referral pool share, and are never held for a pick.
          They are still claimed from the rewards screen. Card cashback always
          follows the user&apos;s pick.
          {!recording &&
            " Applies once rewards are recorded in the ledger: until then they are paid as today."}
        </p>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {CASHBACK_ASSET_FUSE_ONLY_SOURCES.map((source) => (
          <div key={source} className="flex items-center gap-2">
            <Checkbox
              id={`cashback-asset-fuse-only-${source}`}
              checked={value.includes(source)}
              onCheckedChange={(checked) => toggle(source, checked === true)}
              aria-describedby="cashback-asset-fuse-only-help"
            />
            <Label
              htmlFor={`cashback-asset-fuse-only-${source}`}
              className="text-xs"
            >
              {CASHBACK_ASSET_FUSE_ONLY_LABELS[source]}
            </Label>
          </div>
        ))}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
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

/** When the old payouts end: a UTC date and time, or empty for never. */
function CutoffBox({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const id = "cashback-asset-legacy-payouts-end";
  return (
    <div className="mt-4 space-y-1.5 md:max-w-md">
      <Label htmlFor={id}>
        {CASHBACK_ASSET_PAYOUT_LABELS.legacyPayoutsEndAt}
        <InfoTooltip text="Typed and shown in UTC, not your local time." />
      </Label>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          type="datetime-local"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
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
      <FieldHelp
        error={error}
        help="Empty: the old payouts never end. From this date, card cashback, referral rewards and AI API cashback of users offered the picker who have not picked an asset are held, not paid in soUSD / soEURC / soFUSE, until they pick one; then they move to their rewards in that asset, ready to claim. Cashback still in its hold on the date is held too. Only the picker's audience is held: tagged team members until it is offered to everyone. The preview shows who and how much."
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

        {preview.routeChecks && preview.routeChecks.length > 0 && (
          <RouteChecks preview={preview} />
        )}

        {preview.cutoffImpact && <CutoffImpact impact={preview.cutoffImpact} />}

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
