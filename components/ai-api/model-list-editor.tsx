"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Loader2, Pin, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { ModelListPreview } from "@/components/ai-api/model-list-preview";
import { ModelLogoInput } from "@/components/ai-api/model-logo-input";
import { Button } from "@/components/ui/button";
import ConfirmationModal from "@/components/ui/confirmation-modal";
import { Input } from "@/components/ui/input";
import { useAiApiOverview, useAiApiSettings, useSaveAiApiSettings } from "@/hooks/use-ai-api";
import { isFreeModelRow, type ModelPriceRow, sameUpstream, servedPrices } from "@/lib/ai-api";
import {
  type CompanyDraft,
  companyGroups,
  companyKey,
  companyName,
  defaultInitials,
  EMPTY_MODEL_LIST,
  MAX_INITIALS,
  type ModelListDraft,
  type ModelListModel,
  type ModelListTab,
  parseModelListDraft,
  SAVINGS_BASIS_MAX_MTOK,
  sameModelList,
  toModelListDraft,
} from "@/lib/ai-api-model-list";
import type { AiApiModelConfig, AiApiSettings } from "@/types/ai-api";

/** The app ranks models by the last 30 days of requests; the preview does too. */
const POPULAR_DAYS = 30;

const popularityRange = () => {
  const now = new Date();
  const from = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (POPULAR_DAYS - 1)),
  );
  return { from: from.toISOString(), to: now.toISOString() };
};

/** A saved model at the prices it is served at, as the app is sent it. */
function servedModel(model: AiApiModelConfig, settings: AiApiSettings): ModelListModel {
  const state = settings.autoPrices?.[model.id];
  const row: ModelPriceRow = {
    id: model.id,
    name: model.name,
    enabled: model.enabled,
    input: String(model.inputUsdPerMTok),
    output: String(model.outputUsdPerMTok),
    cachedInput: model.cachedInputUsdPerMTok == null ? "" : String(model.cachedInputUsdPerMTok),
    cacheWrite: model.cacheWriteUsdPerMTok == null ? "" : String(model.cacheWriteUsdPerMTok),
    upstreamModel: model.upstreamModel,
    autoEnabled: model.autoPricing?.enabled,
  };
  const served = servedPrices(row, settings.autoPrices);
  const sellers =
    state?.listed && sameUpstream(state.upstreamModel, model.upstreamModel)
      ? (state.reference?.sellers ?? null)
      : null;
  return {
    id: model.id,
    name: model.name,
    provider: model.provider ?? null,
    logoUrl: model.logoUrl ?? null,
    inputUsdPerMTok: Number(served.input),
    outputUsdPerMTok: Number(served.output),
    officialInputUsdPerMTok: model.officialInputUsdPerMTok ?? null,
    officialOutputUsdPerMTok: model.officialOutputUsdPerMTok ?? null,
    free: isFreeModelRow(row, settings.autoPrices),
    sellers,
  };
}

/** Most requested first; models nobody used keep the dashboard's order, as the app does. */
function byRecentUse<M extends { id: string }>(models: M[], requests: Map<string, number>): M[] {
  return models
    .map((model, index) => ({ model, index, used: requests.get(model.id) ?? 0 }))
    .sort((a, b) => b.used - a.used || a.index - b.index)
    .map(({ model }) => model);
}

function OrderEditor({
  label,
  tab,
  order,
  companies,
  disabled,
  onChange,
}: {
  label: string;
  tab: ModelListTab;
  order: string[];
  /** The companies with models on this tab, most used first. */
  companies: { key: string; name: string }[];
  disabled: boolean;
  onChange: (order: string[]) => void;
}) {
  const pinned = new Set(order.map(companyKey));
  const onTab = new Set(companies.map((company) => company.key));
  const rest = companies.filter((company) => company.key && !pinned.has(company.key));
  const move = (index: number, by: number) => {
    const next = [...order];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onChange(next);
  };

  return (
    <div className="rounded-md border border-gray-200">
      <div className="border-b border-gray-200 px-3 py-2 text-sm font-medium text-gray-900">
        {label}
      </div>
      <ol className="divide-y divide-gray-100">
        {order.map((name, index) => (
          <li key={companyKey(name)} className="flex items-center gap-2 px-3 py-1.5 text-sm">
            <span className="w-5 text-right text-xs text-gray-400">{index + 1}</span>
            <span className="flex-1 truncate text-gray-900">{name}</span>
            {!onTab.has(companyKey(name)) ? (
              <span className="text-xs text-gray-400">
                no {tab === "free" ? "free" : "paid"} models now
              </span>
            ) : null}
            <button
              type="button"
              aria-label={`Move ${name} up`}
              disabled={disabled || index === 0}
              onClick={() => move(index, -1)}
              className="cursor-pointer rounded p-1 text-gray-500 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label={`Move ${name} down`}
              disabled={disabled || index === order.length - 1}
              onClick={() => move(index, 1)}
              className="cursor-pointer rounded p-1 text-gray-500 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label={`Unpin ${name}`}
              title="Unpin: it then follows by use"
              disabled={disabled}
              onClick={() => onChange(order.filter((_, at) => at !== index))}
              className="cursor-pointer rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ol>
      {rest.length ? (
        <div className="border-t border-gray-200 px-3 py-2">
          <div className="pb-1 text-xs text-gray-500">
            {order.length ? "Then, most used first:" : "Most used first:"}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {rest.map((company) => (
              <button
                key={company.key}
                type="button"
                disabled={disabled}
                onClick={() => onChange([...order, company.name])}
                title={`Pin ${company.name} at position ${order.length + 1}`}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-gray-200 px-2 py-0.5 text-xs text-gray-700 hover:border-indigo-300 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Pin className="h-3 w-3" />
                {company.name}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {companies.some((company) => !company.key) ? (
        <div className="border-t border-gray-200 px-3 py-2 text-xs text-gray-500">
          Models with no company show last, under Other.
        </div>
      ) : null}
    </div>
  );
}

/**
 * How the app's AI agents screen lays out the models (Figma "AI agents —
 * model list v3"): a Paid and a Free tab, a card per company with its logo
 * and best saving, companies in the order set here and then by use. The
 * preview beside it is the card as users will see it, from the saved models
 * and this layout.
 */
export default function AiApiModelListEditor() {
  const { data, isLoading, isError, refetch } = useAiApiSettings();
  const save = useSaveAiApiSettings();
  const [range] = useState(popularityRange);
  const usage = useAiApiOverview(range);
  const [edits, setEdits] = useState<ModelListDraft | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [previewTier, setPreviewTier] = useState(0);

  const saved = data?.data;
  const savedLayout = saved?.modelList;
  const draft = edits ?? toModelListDraft(savedLayout);
  const parsed = parseModelListDraft(draft);
  const layout = "config" in parsed ? parsed.config : null;
  const isDirty =
    !!edits && (!layout || !sameModelList(layout, savedLayout ?? EMPTY_MODEL_LIST));
  const disabled = !data?.canEdit || save.isPending || !savedLayout;

  const models = useMemo(() => {
    if (!saved) return [];
    const requests = new Map(
      (usage.data?.data.byModel ?? []).map((row) => [row.model, row.requests]),
    );
    return byRecentUse(
      saved.models.filter((model) => model.enabled).map((model) => servedModel(model, saved)),
      requests,
    );
  }, [saved, usage.data]);

  if (isError && !data) {
    return (
      <div className="flex flex-col items-center gap-3 py-12 text-sm text-gray-600">
        <p>Could not load the model list.</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (isLoading || !saved) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
      </div>
    );
  }

  const tiers = saved.cashbackByTier;
  const tier = tiers[Math.min(previewTier, tiers.length - 1)];
  const cashbackRate = tier?.rate ?? 0;
  const previewLayout = layout ?? savedLayout ?? EMPTY_MODEL_LIST;
  const groups = {
    paid: companyGroups(models, previewLayout, "paid", cashbackRate),
    free: companyGroups(models, previewLayout, "free", cashbackRate),
  };
  const unordered = {
    paid: companyGroups(models, { ...previewLayout, paidOrder: [] }, "paid", cashbackRate),
    free: companyGroups(models, { ...previewLayout, freeOrder: [] }, "free", cashbackRate),
  };
  const withoutCompany = models.filter((model) => !companyKey(model.provider));

  // Every company on a model, and every one saved, once each: models first.
  const rows: { key: string; draft: CompanyDraft; paid: number; free: number }[] = [];
  const rowAt = new Map<string, number>();
  const addRow = (name: string) => {
    const key = companyKey(name);
    if (!key || rowAt.has(key)) return;
    const config = draft.companies.find((company) => companyKey(company.name) === key);
    rowAt.set(key, rows.length);
    rows.push({
      key,
      draft: config ?? { name: companyName(name), logoUrl: "", color: "", initials: "" },
      paid: 0,
      free: 0,
    });
  };
  for (const model of models) {
    addRow(model.provider ?? "");
    const at = rowAt.get(companyKey(model.provider));
    if (at !== undefined) rows[at][model.free ? "free" : "paid"] += 1;
  }
  for (const company of draft.companies) addRow(company.name);

  const setDraft = (next: ModelListDraft) => setEdits(next);
  const setCompany = (row: CompanyDraft, patch: Partial<CompanyDraft>) => {
    const key = companyKey(row.name);
    const exists = draft.companies.some((company) => companyKey(company.name) === key);
    setDraft({
      ...draft,
      companies: exists
        ? draft.companies.map((company) =>
            companyKey(company.name) === key ? { ...company, ...patch } : company,
          )
        : [...draft.companies, { ...row, ...patch }],
    });
  };
  const removeCompany = (key: string) =>
    setDraft({
      ...draft,
      companies: draft.companies.filter((company) => companyKey(company.name) !== key),
    });

  const handleSave = async () => {
    setConfirming(false);
    if (!layout) return;
    try {
      await save.mutateAsync({ modelList: layout });
      setEdits(null);
      toast.success("Model list saved", {
        description: "The app picks it up within 5 minutes.",
      });
    } catch {
      // The API layer shows the server's reason; the draft stays to fix.
    }
  };

  const error = "error" in parsed ? parsed.error : null;
  const tabOrder = (tab: ModelListTab) =>
    unordered[tab].map((group) => ({ key: group.key, name: group.name }));

  return (
    <div className="space-y-6">
      {!savedLayout ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          This backend doesn&apos;t have the model list layout yet. Deploy the accounts and
          admins services first.
        </div>
      ) : null}
      {withoutCompany.length ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {withoutCompany.length === 1 ? "1 model has" : `${withoutCompany.length} models have`}{" "}
          no company, so the app shows {withoutCompany.length === 1 ? "it" : "them"} under Other:{" "}
          {withoutCompany.map((model) => model.name).join(", ")}. Set the company in the
          Models table under Settings.
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-6">
          <div className="space-y-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Companies</h3>
              <p className="text-xs text-gray-500">
                Each company&apos;s card: its logo, or its initials on its colour when there is
                no logo. A company without a logo here wears its first model&apos;s. Names come
                from the models&apos; company in Settings.
              </p>
            </div>
            <div className="overflow-x-auto rounded-md border border-gray-200">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs text-gray-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">Logo</th>
                    <th className="px-3 py-2 font-medium">Company</th>
                    <th className="px-3 py-2 font-medium">Colour</th>
                    <th className="px-3 py-2 font-medium">Initials</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.map(({ key, draft: row, paid, free }) => (
                    <tr key={key}>
                      <td className="px-3 py-2">
                        <ModelLogoInput
                          value={row.logoUrl}
                          name={row.name}
                          disabled={disabled}
                          onChange={(logoUrl) => setCompany(row, { logoUrl })}
                        />
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-gray-900">{row.name}</div>
                        <div className="text-xs text-gray-500">
                          {paid || free
                            ? [paid ? `${paid} paid` : "", free ? `${free} free` : ""]
                                .filter(Boolean)
                                .join(" · ")
                            : "No models on now"}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="color"
                            aria-label={`${row.name} colour`}
                            value={/^#[0-9A-Fa-f]{6}$/.test(row.color) ? row.color : "#2A2A2A"}
                            disabled={disabled}
                            onChange={(e) => setCompany(row, { color: e.target.value.toUpperCase() })}
                            className="h-8 w-8 cursor-pointer rounded border border-gray-200 bg-white p-0.5 disabled:cursor-not-allowed"
                          />
                          <Input
                            value={row.color}
                            placeholder="#2A2A2A"
                            disabled={disabled}
                            onChange={(e) => setCompany(row, { color: e.target.value })}
                            className="h-8 w-24 font-mono text-xs"
                          />
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <Input
                          value={row.initials}
                          placeholder={defaultInitials(row.name)}
                          maxLength={MAX_INITIALS}
                          disabled={disabled}
                          onChange={(e) => setCompany(row, { initials: e.target.value })}
                          className="h-8 w-16"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        {!paid && !free && draft.companies.some((c) => companyKey(c.name) === key) ? (
                          <button
                            type="button"
                            aria-label={`Remove ${row.name}`}
                            disabled={disabled}
                            onClick={() => removeCompany(key)}
                            className="cursor-pointer rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-red-600 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Order on each tab</h3>
              <p className="text-xs text-gray-500">
                Pinned companies come first, in this order. The rest follow by requests over the
                last {POPULAR_DAYS} days, as do companies added later.
              </p>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <OrderEditor
                label="Paid models"
                tab="paid"
                order={draft.paidOrder}
                companies={tabOrder("paid")}
                disabled={disabled}
                onChange={(paidOrder) => setDraft({ ...draft, paidOrder })}
              />
              <OrderEditor
                label="Free models"
                tab="free"
                order={draft.freeOrder}
                companies={tabOrder("free")}
                disabled={disabled}
                onChange={(freeOrder) => setDraft({ ...draft, freeOrder })}
              />
            </div>
          </div>

          <div className="space-y-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Savings comparison</h3>
              <p className="text-xs text-gray-500">
                The request each model&apos;s saving is priced on: our price after the
                tier&apos;s cashback against the official price, both for these tokens. Rounded
                down, so a saving is never overstated.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <label className="grid gap-1.5">
                <span className="text-sm font-medium text-gray-700">Input, million tokens</span>
                <Input
                  type="number"
                  min={0}
                  max={SAVINGS_BASIS_MAX_MTOK}
                  step="any"
                  value={draft.inputMTok}
                  disabled={disabled}
                  onChange={(e) => setDraft({ ...draft, inputMTok: e.target.value })}
                  className="w-36"
                />
              </label>
              <label className="grid gap-1.5">
                <span className="text-sm font-medium text-gray-700">Output, million tokens</span>
                <Input
                  type="number"
                  min={0}
                  max={SAVINGS_BASIS_MAX_MTOK}
                  step="any"
                  value={draft.outputMTok}
                  disabled={disabled}
                  onChange={(e) => setDraft({ ...draft, outputMTok: e.target.value })}
                  className="w-36"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="space-y-2 xl:sticky xl:top-4 xl:self-start">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-gray-900">Preview</h3>
            {tiers.length > 1 ? (
              <div className="flex gap-1 rounded-md bg-gray-100 p-0.5">
                {tiers.map((entry, index) => (
                  <button
                    key={entry.tier}
                    type="button"
                    onClick={() => setPreviewTier(index)}
                    className={`cursor-pointer rounded px-2 py-0.5 text-xs ${
                      index === previewTier
                        ? "bg-white font-medium text-gray-900 shadow-sm"
                        : "text-gray-600"
                    }`}
                  >
                    {entry.name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <p className="text-xs text-gray-500">
            The saved models{tier ? ` for a ${tier.name} user` : ""}, laid out as edited.
            Unsaved changes to the models in Settings show once saved.
          </p>
          <ModelListPreview
            groups={groups}
            cashbackRate={cashbackRate}
            isCapped={(tier?.monthlyCapUsd ?? 0) > 0}
            basis={previewLayout.savingsBasis}
          />
        </div>
      </div>

      {isDirty || (edits && error) ? (
        <div className="flex items-center justify-between gap-4 rounded-md border border-gray-200 bg-gray-50 px-4 py-3">
          <span className={`text-sm ${error ? "text-red-600" : "text-gray-700"}`}>
            {error ?? "Unsaved changes to the model list"}
          </span>
          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={() => setEdits(null)}
              disabled={save.isPending}
              className="cursor-pointer"
            >
              Discard
            </Button>
            <Button
              onClick={() => setConfirming(true)}
              disabled={disabled || !!error}
              className="cursor-pointer"
            >
              {save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Save model list
            </Button>
          </div>
        </div>
      ) : null}

      <ConfirmationModal
        isOpen={confirming}
        title="Save the app's model list?"
        message="Every app shows the new layout on the AI agents screen within 5 minutes. Which models are on and what they cost don't change."
        confirmText="Save"
        onConfirm={handleSave}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
