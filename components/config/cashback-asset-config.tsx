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
  CASHBACK_ASSET_KEY_NAMES,
  cashbackAssetFieldErrors,
  cashbackAssetPatch,
  describeCashbackAssetField,
  fillCashbackAssetCopy,
  formatCashbackAssetValue,
  fromCashbackAssetDraft,
  missingPlaceholders,
  moveCashbackAsset,
  toCashbackAssetDraft,
  type CashbackAssetDraft,
  type CashbackAssetEntryDraft,
} from "@/lib/cashback-asset";
import { formatCashbackRate } from "@/lib/cashback-percentage";
import { isNotAvailable, statusOf } from "@/lib/referral-v4";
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
    <span className="font-normal text-gray-400" title="Could not be read just now">
      Unavailable
    </span>
  );
}

/**
 * Config → Rewards → Cashback asset (T-505): the asset users take their
 * cashback and referral rewards in, picked from the app's Rewards tab.
 *
 * Every value the picker runs on is here: the switches, who sees it, the
 * default, the referral pool's FUSE share, the monthly change limit, each
 * asset (name, line, payout token, colour, countries, order) and every line
 * of copy. Every save goes Preview → confirm against the preview's revision.
 */
export default function CashbackAssetConfigSection() {
  const queryClient = useQueryClient();
  const overview = useQuery({
    queryKey: CASHBACK_ASSET_OVERVIEW_KEY,
    queryFn: async () => (await getCashbackAssetOverview()).data.data,
    retry: false,
  });

  return (
    <ConfigSection
      id="cashback-asset"
      title="Cashback asset"
      description="The asset users take their cashback and referral rewards in — FUSE, USD, EUR, BTC or a stock — picked from the app's Rewards tab. Staged to tagged internal team members until the audience is switched to everyone."
      icon={<Coins className="h-5 w-5 text-green-600" />}
    >
      {overview.isPending ? (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading the cashback asset settings…
        </div>
      ) : overview.data ? (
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
      ) : isNotAvailable(overview.error) ? (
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

function CashbackAssetBody({
  overview,
  isRefreshing,
  onRefresh,
  onSaved,
}: {
  overview: CashbackAssetOverview;
  isRefreshing: boolean;
  onRefresh: () => void;
  onSaved: (next: CashbackAssetOverview) => void;
}) {
  const saved = overview.config;

  // The form, laid over the saved settings it was opened against. Newer saved
  // settings (another admin saved, a refetch) replace an untouched form; a
  // touched one is kept, and its patch is always measured against the latest
  // saved settings, so the preview shows exactly what would move.
  const [draft, setDraft] = useState<CashbackAssetDraft>(() =>
    toCashbackAssetDraft(saved),
  );
  const [draftFor, setDraftFor] = useState(overview.revision);
  const [touched, setTouched] = useState(false);
  if (overview.revision !== draftFor) {
    setDraftFor(overview.revision);
    if (!touched) setDraft(toCashbackAssetDraft(saved));
  }

  const errors = cashbackAssetFieldErrors(draft);
  const hasErrors = Object.keys(errors).length > 0;
  const patch: CashbackAssetConfigPatch = hasErrors
    ? {}
    : cashbackAssetPatch(saved, fromCashbackAssetDraft(draft));
  const hasChanges = Object.keys(patch).length > 0;

  const update = (next: (prev: CashbackAssetDraft) => CashbackAssetDraft) => {
    setTouched(true);
    setDraft(next);
  };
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
  const reset = () => {
    setTouched(false);
    setDraft(toCashbackAssetDraft(saved));
  };

  const [previewed, setPreviewed] = useState<{
    patch: CashbackAssetConfigPatch;
    preview: CashbackAssetPreview;
  } | null>(null);
  const [stale, setStale] = useState<string | null>(null);

  const previewMutation = useMutation({
    mutationFn: async (body: CashbackAssetConfigPatch) =>
      (await previewCashbackAssetConfig(body)).data.data,
    onSuccess: (preview, body) => {
      setStale(null);
      setPreviewed({ patch: body, preview });
      if (preview.revision !== overview.revision) onRefresh();
    },
  });

  const releasing = draft.enabled && draft.audience === "everyone";
  const fuseSharePct = errors.fuseShare ? null : Number(draft.fuseShare);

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
          Default: {saved.assets.find((a) => a.key === saved.defaultAsset)?.label ?? saved.defaultAsset}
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

      {touched && overview.revision !== draftFor && (
        <p className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          Another save landed while you were editing. Your edits are kept; the
          preview shows them against the latest settings.
        </p>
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
          <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-3">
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
                  : `Of a $10 BTC reward, $${formatNumber(fuseSharePct / 10, 2, 0)} buys FUSE for the referral pool and $${formatNumber(10 - fuseSharePct / 10, 2, 0)} buys BTC. FUSE picks have no share.`
              }
            />
            <NumberBox
              id="cashback-asset-max-changes"
              label="Changes per month"
              value={draft.maxChangesPerMonth}
              onChange={(value) => set("maxChangesPerMonth", value)}
              suffix="a month"
              error={errors.maxChangesPerMonth}
              help="After the first pick, which is free. Counted per calendar month (UTC). 0: the first pick is final."
            />
          </div>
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
                                assets: moveCashbackAsset(prev.assets, index, -1),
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
                                assets: moveCashbackAsset(prev.assets, index, 1),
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
                          aria-invalid={errors[`${at}.label`] ? true : undefined}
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
          description="Every line the picker shows. {asset} is filled with the asset's name and {date} with when the month's changes reset (UTC)."
        >
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px]">
            <div className="grid grid-cols-1 gap-x-6 gap-y-4 md:grid-cols-2">
              {CASHBACK_ASSET_COPY_FIELDS.map((spec) => {
                const id = `cashback-asset-copy-${spec.field}`;
                const value = draft.copy[spec.field];
                const missing = missingPlaceholders(spec.field, value);
                const error = errors[`copy.${spec.field}`];
                return (
                  <div
                    key={spec.field}
                    className={cn("space-y-1.5", spec.multiline && "md:col-span-2")}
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
                          ? `Missing ${missing.join(" and ")}: the line will not name it.`
                          : undefined
                      }
                      help={spec.help}
                    />
                  </div>
                );
              })}
            </div>
            <PhonePreview draft={draft} />
          </div>
        </Group>
      </fieldset>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          onClick={() => previewMutation.mutate(patch)}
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
            setTouched(false);
            setDraft(toCashbackAssetDraft(next.config));
            setDraftFor(next.revision);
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
        <span className="text-sm whitespace-nowrap text-gray-500">{suffix}</span>
      </div>
      <FieldHelp error={error} help={help} />
    </div>
  );
}

/**
 * A rough phone mock of the picker with the form's copy and colours, so an
 * admin sees a line in place before saving. The app is the real rendering.
 */
function PhonePreview({ draft }: { draft: CashbackAssetDraft }) {
  const offered = draft.assets.filter((entry) => entry.enabled);
  const [selected, setSelected] = useState<CashbackAssetKey | null>(null);
  const [screen, setScreen] = useState<"picker" | "done">("picker");
  const current =
    offered.find((entry) => entry.key === selected) ?? offered[0] ?? null;
  const tint = /^#[0-9A-Fa-f]{6}$/.test(current?.color ?? "")
    ? current!.color
    : "#94F27F";
  const name = current?.label || current?.key || "";
  // The title names the user's current asset, not the card in view; a user
  // who never picked has the default.
  const defaultName =
    draft.assets.find((entry) => entry.key === draft.defaultAsset)?.label ||
    draft.defaultAsset;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-gray-500 uppercase">
          App preview
        </span>
        <div className="flex gap-1">
          {(["picker", "done"] as const).map((value) => (
            <Button
              key={value}
              type="button"
              size="xs"
              variant={screen === value ? "secondary" : "ghost"}
              onClick={() => setScreen(value)}
              className="cursor-pointer"
            >
              {value === "picker" ? "Picker" : "Done"}
            </Button>
          ))}
        </div>
      </div>
      <div className="overflow-hidden rounded-[28px] border-4 border-gray-900 bg-[#0F0F10] p-4 text-white">
        {screen === "picker" ? (
          <div className="flex flex-col items-center gap-3">
            <div
              className="relative mt-8 h-28 w-44 rounded-2xl"
              style={{
                background: `linear-gradient(160deg, ${tint}, #ffffff)`,
              }}
            >
              <div
                className="absolute -top-6 left-1/2 flex h-12 w-12 -translate-x-1/2 items-center justify-center rounded-full border-2 border-white text-[10px] font-bold text-black shadow"
                style={{ background: tint }}
              >
                {current?.key}
              </div>
              <div className="absolute inset-x-0 bottom-3 text-center text-xs font-semibold text-black">
                {current?.payoutToken}
              </div>
            </div>
            <div className="flex gap-1">
              {offered.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => setSelected(entry.key)}
                  className={cn(
                    "h-1 w-4 cursor-pointer rounded-full",
                    entry.key === current?.key ? "bg-white" : "bg-white/25",
                  )}
                  aria-label={`Show ${entry.label}`}
                />
              ))}
            </div>
            <div className="text-center text-base font-semibold">
              {fillCashbackAssetCopy(draft.copy.pickerTitle, {
                asset: defaultName,
              })}
            </div>
            <p className="text-center text-[11px] leading-snug text-white/60">
              {draft.copy.pickerSubtitle}
            </p>
            <div className="w-full rounded-full bg-[#94F27F] py-2 text-center text-sm font-semibold text-black">
              {draft.copy.confirmLabel}
            </div>
            <div className="text-[10px] text-white/40">
              Dimmed: “{draft.copy.selectedLabel}” · “
              {fillCashbackAssetCopy(draft.copy.limitReachedLabel, {
                date: "Mar 1, 2027",
              })}
              ”
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 py-4">
            <div
              className="flex h-14 w-14 items-center justify-center rounded-full text-xs font-bold text-black"
              style={{ background: tint }}
            >
              {current?.key}
            </div>
            <div className="text-center text-base font-semibold">
              {fillCashbackAssetCopy(draft.copy.successTitle, { asset: name })}
            </div>
            <p className="text-center text-xs text-white/60">
              {fillCashbackAssetCopy(draft.copy.successSubtitle, {
                asset: name,
              })}
            </p>
            <div className="mt-2 w-full rounded-full bg-[#94F27F] py-2 text-center text-sm font-semibold text-black">
              {draft.copy.successButton}
            </div>
          </div>
        )}
      </div>
      <div className="rounded-md border border-gray-200 p-2 text-xs">
        <div className="font-medium text-gray-900">{draft.copy.entryTitle}</div>
        <div className="text-gray-500">
          {fillCashbackAssetCopy(draft.copy.entrySubtitle, {
            asset:
              draft.assets.find((entry) => entry.key === draft.defaultAsset)
                ?.label ?? draft.defaultAsset,
          })}
        </div>
        <div className="mt-1 text-[10px] text-gray-400">Rewards tab row</div>
      </div>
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
      toast.success("Cashback asset settings saved");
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
            A ${preview.exampleSplits[0]?.amountUsd ?? 10} reward, under a{" "}
            {formatCashbackRate(preview.proposed.fuseShare)} FUSE share
          </h5>
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Asset</TableHead>
                  <TableHead className="text-right">Buys FUSE for the pool</TableHead>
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
