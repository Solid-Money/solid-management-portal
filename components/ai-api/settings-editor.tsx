"use client";

import { Fragment, useState } from "react";
import { Loader2, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  AntseedModelPicker,
  type AntseedPick,
} from "@/components/ai-api/antseed-model-picker";
import { ModelLogoInput } from "@/components/ai-api/model-logo-input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import ConfirmationModal from "@/components/ui/confirmation-modal";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  useAiApiSettings,
  useAiApiUpstreamModels,
  useSaveAiApiSettings,
} from "@/hooks/use-ai-api";
import {
  antseedOfferFor,
  autoPriceStatus,
  formatRate,
  isFreeModelRow,
  lowestNetAtReference,
  modelSaveEffects,
  netMultiple,
  parseFirstTopUpBonus,
  priceMultiple,
  sameUpstream,
  type FirstTopUpBonusDraft,
} from "@/lib/ai-api";
import { fromPercentInput, toPercentInput } from "@/lib/cashback-percentage";
import { formatDateTime } from "@/lib/utils";
import type {
  AiApiAutoPricing,
  AiApiModelConfig,
  AiApiSettings,
  AiApiSettingsPatch,
} from "@/types/ai-api";

interface ModelDraft {
  id: string;
  name: string;
  upstreamModel: string;
  input: string;
  output: string;
  cachedInput: string;
  cacheWrite: string;
  aliases: string;
  provider: string;
  logoUrl: string;
  officialInput: string;
  officialOutput: string;
  enabled: boolean;
  /** Priced from AntSeed's rates, at `markup` times, within the min and max. */
  autoEnabled: boolean;
  /** Blank follows the default markup, on an API that has one. */
  markup: string;
  minInput: string;
  minOutput: string;
  maxInput: string;
  maxOutput: string;
}

/** The text fields of a model row. */
type ModelTextField = Exclude<
  keyof ModelDraft,
  "enabled" | "logoUrl" | "upstreamModel" | "autoEnabled"
>;

/** Our price over AntSeed's, as the backend holds it. */
const MARKUP_RANGE = { min: 1, max: 50 };

/** A markup typed in, when it is one the backend takes; null otherwise. */
const markupValue = (text: string): number | null => {
  if (text.trim() === "") return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= MARKUP_RANGE.min && value <= MARKUP_RANGE.max
    ? value
    : null;
};

/**
 * The markup a row gets when it is first priced from AntSeed, on an older API
 * with no default markup for it to follow: the picker's default.
 */
const DEFAULT_MARKUP = "4";

interface TierDraft {
  tier: number;
  name: string;
  percent: string;
  capUsd: string;
}

interface Draft {
  enabled: boolean;
  tiers: TierDraft[];
  maxKeys: string;
  maxLimitUsd: string;
  chargeThresholdUsd: string;
  maxUnpaidUsd: string;
  balanceHeadroomUsd: string;
  /** Blank only when the API has no default markup (an older one). */
  defaultMarkup: string;
  /** Null when the API has no such bonus (an older one). */
  firstTopUpBonus: FirstTopUpBonusDraft | null;
  models: ModelDraft[];
}

const priceText = (value?: number) => (value === undefined ? "" : String(value));

const toDraft = (settings: AiApiSettings): Draft => ({
  enabled: settings.enabled,
  tiers: settings.cashbackByTier.map((entry) => ({
    tier: entry.tier,
    name: entry.name,
    percent: toPercentInput(entry.rate),
    capUsd: String(entry.monthlyCapUsd),
  })),
  maxKeys: String(settings.maxKeysPerUser),
  maxLimitUsd: String(settings.maxMonthlyLimitUsd),
  chargeThresholdUsd: String(settings.chargeThresholdUsd),
  maxUnpaidUsd: String(settings.maxUnpaidUsd),
  balanceHeadroomUsd: String(settings.balanceHeadroomUsd),
  defaultMarkup: priceText(settings.defaultMarkup),
  firstTopUpBonus: settings.firstTopUpBonus
    ? {
        enabled: settings.firstTopUpBonus.enabled,
        bonusUsd: String(settings.firstTopUpBonus.bonusUsd),
        minimumUsd: String(settings.firstTopUpBonus.minimumUsd),
      }
    : null,
  models: settings.models.map((model) => ({
    id: model.id,
    name: model.name,
    upstreamModel: model.upstreamModel,
    input: priceText(model.inputUsdPerMTok),
    output: priceText(model.outputUsdPerMTok),
    cachedInput: priceText(model.cachedInputUsdPerMTok),
    cacheWrite: priceText(model.cacheWriteUsdPerMTok),
    aliases: (model.aliases ?? []).join(", "),
    provider: model.provider ?? "",
    logoUrl: model.logoUrl ?? "",
    officialInput: priceText(model.officialInputUsdPerMTok),
    officialOutput: priceText(model.officialOutputUsdPerMTok),
    enabled: model.enabled,
    autoEnabled: model.autoPricing?.enabled ?? false,
    markup: priceText(model.autoPricing?.markup),
    minInput: priceText(model.autoPricing?.minInputUsdPerMTok),
    minOutput: priceText(model.autoPricing?.minOutputUsdPerMTok),
    maxInput: priceText(model.autoPricing?.maxInputUsdPerMTok),
    maxOutput: priceText(model.autoPricing?.maxOutputUsdPerMTok),
  })),
});

const EMPTY_MODEL: ModelDraft = {
  id: "",
  name: "",
  upstreamModel: "",
  input: "",
  output: "",
  cachedInput: "",
  cacheWrite: "",
  aliases: "",
  provider: "",
  logoUrl: "",
  officialInput: "",
  officialOutput: "",
  enabled: true,
  autoEnabled: false,
  markup: "",
  minInput: "",
  minOutput: "",
  maxInput: "",
  maxOutput: "",
};

/** A dollar amount typed in, or NaN when it isn't one. */
const dollars = (text: string): number => (text.trim() === "" ? Number.NaN : Number(text));

const price = (text: string): number | null => {
  if (text.trim() === "") return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 ? value : Number.NaN;
};

/** A minimum or maximum typed in: blank is none, and a set one is more than 0. */
const priceLimit = (text: string): number | null => {
  if (text.trim() === "") return null;
  const value = Number(text);
  return Number.isFinite(value) && value > 0 ? value : Number.NaN;
};

/**
 * A row's AntSeed pricing as the API takes it, or what is wrong with it.
 * Off, what is set is kept for next time; off with nothing set is no settings.
 * No markup follows the default markup where the API has one (`followsDefault`);
 * an older API needs one on every row priced from AntSeed.
 */
function parseAutoPricing(
  row: ModelDraft,
  label: string,
  followsDefault: boolean,
  before?: ModelDraft,
): { autoPricing?: AiApiAutoPricing } | { error: string } {
  const parsed = readAutoPricing(row, label, followsDefault);
  if (!("error" in parsed) || row.autoEnabled) return parsed;
  // Off, the markup and limits are hidden, so a bad edit to them must not
  // block saving the fixed prices: keep what they were before this edit, off,
  // or nothing when that wasn't valid either. Good ones are kept as typed.
  const kept = before
    ? readAutoPricing({ ...before, autoEnabled: false }, label, followsDefault)
    : {};
  return "error" in kept ? {} : kept;
}

function readAutoPricing(
  row: ModelDraft,
  label: string,
  followsDefault: boolean,
): { autoPricing?: AiApiAutoPricing } | { error: string } {
  const markupText = row.markup.trim();
  const markup = markupValue(markupText);
  if (markupText === "" && row.autoEnabled && !followsDefault) {
    return { error: `${label}: set a markup to price it from AntSeed.` };
  }
  if (markupText !== "" && markup === null) {
    return {
      error: `${label}: the markup must be ${MARKUP_RANGE.min}× to ${MARKUP_RANGE.max}× AntSeed's rate.`,
    };
  }
  const minInput = priceLimit(row.minInput);
  const minOutput = priceLimit(row.minOutput);
  const maxInput = priceLimit(row.maxInput);
  const maxOutput = priceLimit(row.maxOutput);
  if ([minInput, minOutput, maxInput, maxOutput].some((v) => Number.isNaN(v))) {
    return {
      error: `${label}: minimum and maximum prices must be more than 0, or left blank.`,
    };
  }
  if (minInput !== null && maxInput !== null && minInput > maxInput) {
    return { error: `${label}: the minimum input price is above the maximum.` };
  }
  if (minOutput !== null && maxOutput !== null && minOutput > maxOutput) {
    return { error: `${label}: the minimum output price is above the maximum.` };
  }
  const autoPricing: AiApiAutoPricing = {
    enabled: row.autoEnabled,
    ...(markup !== null ? { markup } : {}),
    ...(minInput !== null ? { minInputUsdPerMTok: minInput } : {}),
    ...(minOutput !== null ? { minOutputUsdPerMTok: minOutput } : {}),
    ...(maxInput !== null ? { maxInputUsdPerMTok: maxInput } : {}),
    ...(maxOutput !== null ? { maxOutputUsdPerMTok: maxOutput } : {}),
  };
  // Off with nothing set is nothing to keep.
  if (!row.autoEnabled && Object.keys(autoPricing).length === 1) return {};
  return { autoPricing };
}

/**
 * The draft as the API takes it, or the first thing wrong with it.
 *
 * Every field is checked, but only what changed from `base` — the settings as
 * they stood when editing began — is sent, so a save never writes back older
 * values over what another admin saved since for fields this one left alone.
 */
function parseDraft(
  draft: Draft,
  base: Draft,
): { patch: AiApiSettingsPatch } | { error: string } {
  const changed = <K extends keyof Draft>(key: K) =>
    JSON.stringify(draft[key]) !== JSON.stringify(base[key]);
  const cashbackByTier: NonNullable<AiApiSettingsPatch["cashbackByTier"]> = [];
  for (const row of draft.tiers) {
    const rate = fromPercentInput(row.percent);
    if (rate === undefined) {
      return { error: `${row.name}: cashback must be 0 to 100%.` };
    }
    const cap = Number(row.capUsd);
    if (row.capUsd.trim() === "" || !Number.isFinite(cap) || cap < 0) {
      return { error: `${row.name}: the monthly cap must be 0 or more (0 is no cap).` };
    }
    const before = base.tiers.find((entry) => entry.tier === row.tier);
    if (JSON.stringify(row) !== JSON.stringify(before)) {
      cashbackByTier.push({ tier: row.tier, rate, monthlyCapUsd: cap });
    }
  }
  const maxKeys = Number(draft.maxKeys);
  if (!Number.isInteger(maxKeys) || maxKeys < 1 || maxKeys > 100) {
    return { error: "Keys per user must be a whole number from 1 to 100." };
  }
  const maxLimit = Number(draft.maxLimitUsd);
  if (!Number.isInteger(maxLimit) || maxLimit < 1 || maxLimit > 100_000) {
    return { error: "The highest monthly limit must be a whole number from 1 to 100,000." };
  }
  // The same bounds the backend holds them to.
  const chargeThreshold = dollars(draft.chargeThresholdUsd);
  if (Number.isNaN(chargeThreshold) || chargeThreshold < 1 || chargeThreshold > 100) {
    return { error: "Charge at must be $1 to $100: each charge is a transaction we pay gas for." };
  }
  const maxUnpaid = dollars(draft.maxUnpaidUsd);
  if (Number.isNaN(maxUnpaid) || maxUnpaid <= chargeThreshold || maxUnpaid > 1000) {
    return {
      error:
        "Most a user can owe must be more than Charge at, so users aren't stopped every time a charge is due, and at most $1,000.",
    };
  }
  const balanceHeadroom = dollars(draft.balanceHeadroomUsd);
  if (Number.isNaN(balanceHeadroom) || balanceHeadroom < 0 || balanceHeadroom > 100) {
    return { error: "Wallet headroom must be $0 to $100." };
  }
  const bonus = draft.firstTopUpBonus ? parseFirstTopUpBonus(draft.firstTopUpBonus) : null;
  if (bonus && "error" in bonus) return bonus;
  // Only an API that reports a default markup takes one, and lets a row
  // priced from AntSeed go without its own.
  const followsDefault = base.defaultMarkup.trim() !== "";
  const defaultMarkup = markupValue(draft.defaultMarkup);
  if (followsDefault && defaultMarkup === null) {
    return {
      error: `The default markup must be ${MARKUP_RANGE.min}× to ${MARKUP_RANGE.max}× AntSeed's rate.`,
    };
  }

  const models: AiApiModelConfig[] = [];
  const ids = new Set<string>();
  for (const [index, row] of draft.models.entries()) {
    const label = row.id.trim() || `Row ${index + 1}`;
    const id = row.id.trim();
    if (!id || !row.name.trim() || !row.upstreamModel.trim()) {
      return { error: `${label}: model, name and gateway model are all required.` };
    }
    if (id.includes("@")) {
      return { error: `${label}: a model name can't pin a provider with "@".` };
    }
    const aliases = row.aliases
      .split(",")
      .map((alias) => alias.trim())
      .filter(Boolean);
    for (const name of [id, ...aliases]) {
      const key = name.toLowerCase();
      if (ids.has(key)) return { error: `"${name}" is used by two models.` };
      ids.add(key);
    }
    const input = price(row.input);
    const output = price(row.output);
    const cachedInput = price(row.cachedInput);
    const cacheWrite = price(row.cacheWrite);
    if (input === null || output === null) {
      return { error: `${label}: input and output prices are required.` };
    }
    if ([input, output, cachedInput, cacheWrite].some((v) => Number.isNaN(v))) {
      return { error: `${label}: prices are dollars per million tokens, 0 or more.` };
    }
    const officialInput = price(row.officialInput);
    const officialOutput = price(row.officialOutput);
    if (Number.isNaN(officialInput) || Number.isNaN(officialOutput)) {
      return { error: `${label}: official prices are dollars per million tokens, 0 or more.` };
    }
    const provider = row.provider.trim();
    if (provider.length > 40) {
      return { error: `${label}: the provider can be 40 characters at most.` };
    }
    const auto = parseAutoPricing(
      row,
      label,
      followsDefault,
      base.models.find((entry) => entry.id.trim() === id),
    );
    if ("error" in auto) return auto;
    models.push({
      id,
      name: row.name.trim(),
      upstreamModel: row.upstreamModel.trim(),
      inputUsdPerMTok: input,
      outputUsdPerMTok: output,
      ...(cachedInput !== null ? { cachedInputUsdPerMTok: cachedInput } : {}),
      ...(cacheWrite !== null ? { cacheWriteUsdPerMTok: cacheWrite } : {}),
      ...(aliases.length ? { aliases } : {}),
      ...(provider ? { provider } : {}),
      ...(row.logoUrl ? { logoUrl: row.logoUrl } : {}),
      ...(officialInput !== null ? { officialInputUsdPerMTok: officialInput } : {}),
      ...(officialOutput !== null ? { officialOutputUsdPerMTok: officialOutput } : {}),
      enabled: row.enabled,
      ...(auto.autoPricing ? { autoPricing: auto.autoPricing } : {}),
    });
  }

  return {
    patch: {
      ...(changed("enabled") ? { enabled: draft.enabled } : {}),
      ...(cashbackByTier.length ? { cashbackByTier } : {}),
      ...(changed("maxKeys") ? { maxKeysPerUser: maxKeys } : {}),
      ...(changed("maxLimitUsd") ? { maxMonthlyLimitUsd: maxLimit } : {}),
      ...(changed("chargeThresholdUsd") ? { chargeThresholdUsd: chargeThreshold } : {}),
      ...(changed("maxUnpaidUsd") ? { maxUnpaidUsd: maxUnpaid } : {}),
      ...(changed("balanceHeadroomUsd") ? { balanceHeadroomUsd: balanceHeadroom } : {}),
      ...(followsDefault && defaultMarkup !== null && changed("defaultMarkup")
        ? { defaultMarkup }
        : {}),
      ...(bonus && changed("firstTopUpBonus") ? { firstTopUpBonus: bonus.bonus } : {}),
      // The table is saved whole: two admins editing it at once is still last
      // save wins, but an edit elsewhere no longer replaces it.
      ...(changed("models") ? { models } : {}),
    },
  };
}

/** The models on in `base` that the draft removes or switches off. */
const modelsTurnedOff = (draft: Draft, base: Draft): string[] => {
  const stillOn = new Set(
    draft.models.filter((model) => model.enabled).map((model) => model.id.trim()),
  );
  return base.models
    .filter((model) => model.enabled && !stillOn.has(model.id.trim()))
    .map((model) => model.id.trim());
};

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="grid gap-1.5">
      <span className="text-sm font-medium text-gray-700">{label}</span>
      {children}
      {hint ? <span className="text-xs text-gray-500">{hint}</span> : null}
    </label>
  );
}

/**
 * The AI API's settings: the kill switch, each tier's cashback, the limits
 * users choose within, and the models they can call with what each costs.
 *
 * Prices are what we charge, in dollars per million tokens; the gateway does
 * not report a cost per request, so usage is metered from these.
 */
export default function AiApiSettingsEditor() {
  const { data, isLoading, isError, refetch } = useAiApiSettings();
  const save = useSaveAiApiSettings();
  // Null until the admin changes something, so the form shows what is saved —
  // including a save someone else made — until there are edits to keep.
  const [edits, setEdits] = useState<Draft | null>(null);
  // What was saved when editing began: a save sends only what differs from it.
  const [editBase, setEditBase] = useState<Draft | null>(null);
  const [confirming, setConfirming] = useState(false);
  // The row the AntSeed picker fills, while it is open.
  const [pickingRow, setPickingRow] = useState<number | null>(null);
  // AntSeed's rates beside each row's prices, once asked for: it is a call to
  // the gateway, so the page doesn't make it on every visit.
  const [showRates, setShowRates] = useState(false);
  const catalog = useAiApiUpstreamModels(showRates);

  const saved = data?.data;
  const fresh = saved ? toDraft(saved) : null;
  // Editing can begin while the bonus can't be loaded: it joins in once it is.
  const withBonus = (kept: Draft | null) =>
    kept && fresh && !kept.firstTopUpBonus
      ? { ...kept, firstTopUpBonus: fresh.firstTopUpBonus }
      : kept;
  const draft = withBonus(edits) ?? fresh;
  const base = withBonus(editBase) ?? fresh;
  // It can stop loading halfway through an edit of it, which then has to wait:
  // left out of a save, the edit would be gone while the page says "saved".
  const bonusUnreadable = !!saved?.firstTopUpBonusUnreadable;
  const bonusEditWaits =
    bonusUnreadable &&
    JSON.stringify(draft?.firstTopUpBonus) !== JSON.stringify(base?.firstTopUpBonus);
  let parsed = draft && base ? parseDraft(draft, base) : null;
  if (bonusEditWaits) {
    parsed = {
      error:
        "Your first top-up bonus change can't be saved until the bonus loads again. Try again, or discard your changes.",
    };
  }
  const isDirty = !!edits && !!base && JSON.stringify(draft) !== JSON.stringify(base);

  const setDraft = (next: Draft | null) => {
    // The one this edit was made on, with a bonus that joined in since.
    setEditBase(next && base);
    setEdits(next);
  };

  if (isError && !data) {
    return (
      <div className="flex flex-col items-center gap-3 py-12 text-sm text-gray-600">
        <p>Could not load the AI API settings.</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  if (isLoading || !draft || !base || !saved) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
      </div>
    );
  }

  const disabled = !data?.canEdit || save.isPending;
  const error = parsed && "error" in parsed ? parsed.error : null;
  const turningOff = saved.enabled && !draft.enabled;
  const modelsOff = modelsTurnedOff(draft, base);
  const autoPrices = saved.autoPrices ?? {};
  const anyAuto = draft.models.some((model) => model.autoEnabled);
  // Whether the backend reports the free-only key at all. An older one
  // doesn't, and then nothing is claimed about which key a model goes under.
  const keySplitKnown = saved.freeUpstreamConfigured !== undefined;
  const freeKeyMissing = saved.freeUpstreamConfigured === false;
  // Refused now is what is saved, not what is typed; a save that writes the
  // models table says separately what it changes. One that doesn't (an edit
  // elsewhere on the page) changes nothing here, whatever was refetched.
  // Free is by the prices served: a model priced from AntSeed by its auto
  // prices once they are read, not the fixed ones typed.
  const effects = modelSaveEffects({
    draft: draft.models,
    base: base.models,
    saved: toDraft(saved).models,
    autoPrices,
  });
  const { refusedNow, refusedAfterSave } = effects;
  const { toFree, toPaid } = keySplitKnown ? effects : { toFree: [], toPaid: [] };
  const refusalChanges = JSON.stringify(refusedAfterSave) !== JSON.stringify(refusedNow);
  // Every tier's cashback as typed, so a markup is weighed against the most
  // generous one before it is saved.
  const cashbackRates = draft.tiers
    .map((tier) => fromPercentInput(tier.percent))
    .filter((rate): rate is number => rate !== undefined);
  const pricingRun = saved.pricingRun ?? null;
  // Whether the API has a default markup for rows without their own. An older
  // one doesn't, and every row priced from AntSeed needs its own there.
  const followsDefault = saved.defaultMarkup !== undefined;
  // What a row without its own markup is priced at once saved, so the
  // previews, the confirmation and the save agree: the default as typed when
  // this edit changed it (and it is one the API takes), since only then is it
  // sent; otherwise the default as saved now, which another admin may have
  // changed since this edit began.
  const defaultEdited = draft.defaultMarkup !== base.defaultMarkup;
  const defaultMarkup = followsDefault
    ? ((defaultEdited ? markupValue(draft.defaultMarkup) : null) ??
      saved.defaultMarkup ??
      null)
    : null;
  const defaultNet = defaultMarkup !== null ? netMultiple(defaultMarkup, cashbackRates) : null;
  const ownMarkups = draft.models.filter((model) => model.markup.trim() !== "").length;
  const followingDefault = draft.models.filter(
    (model) => model.autoEnabled && model.markup.trim() === "",
  ).length;
  // For the save confirmation: the default moving, and rows dropping their own.
  const defaultChanging =
    followsDefault && defaultMarkup !== null && defaultMarkup !== saved.defaultMarkup;
  const markupsCleared = base.models
    .filter(
      (before) =>
        before.markup.trim() !== "" &&
        draft.models.some(
          (row) => row.id.trim() === before.id.trim() && row.markup.trim() === "",
        ),
    )
    .map((before) => before.id.trim());

  // For the save confirmation, when this edit changes the bonus.
  const bonusPatch =
    parsed && "patch" in parsed ? (parsed.patch.firstTopUpBonus ?? null) : null;
  let bonusChange = "";
  if (bonusPatch?.enabled) {
    bonusChange = `New accounts get $${bonusPatch.bonusUsd} extra on their first top-up of $${bonusPatch.minimumUsd} or more, once each. `;
  } else if (bonusPatch) {
    const before = saved.firstTopUpBonus;
    if (before?.enabled) {
      bonusChange = "The first top-up bonus stops within 5 minutes. Bonuses already given stay. ";
    }
    if (
      bonusPatch.bonusUsd !== before?.bonusUsd ||
      bonusPatch.minimumUsd !== before?.minimumUsd
    ) {
      bonusChange += `Once turned on, the first top-up bonus will be $${bonusPatch.bonusUsd} on $${bonusPatch.minimumUsd} or more. `;
    }
  }
  const bonusParsed = draft.firstTopUpBonus ? parseFirstTopUpBonus(draft.firstTopUpBonus) : null;
  const bonusError = bonusParsed && "error" in bonusParsed ? bonusParsed : null;
  const bonusInputProps = (field: "bonusUsd" | "minimumUsd") => ({
    "aria-required": true,
    ...(bonusError?.field === field
      ? { "aria-invalid": true, "aria-describedby": "first-top-up-bonus-error" }
      : {}),
  });
  const updateBonus = (patch: Partial<FirstTopUpBonusDraft>) => {
    if (!draft.firstTopUpBonus) return;
    setDraft({ ...draft, firstTopUpBonus: { ...draft.firstTopUpBonus, ...patch } });
  };

  const updateTier = (index: number, patch: Partial<TierDraft>) =>
    setDraft({
      ...draft,
      tiers: draft.tiers.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    });

  const updateModel = (index: number, patch: Partial<ModelDraft>) =>
    setDraft({
      ...draft,
      models: draft.models.map((model, i) => {
        if (i !== index) return model;
        const next = { ...model, ...patch };
        // A provider another row already has a logo for brings that logo, so
        // each provider's logo is uploaded once.
        if (patch.provider !== undefined && !next.logoUrl) {
          const provider = next.provider.trim().toLowerCase();
          next.logoUrl =
            draft.models.find(
              (other, j) =>
                j !== index &&
                other.logoUrl &&
                provider &&
                other.provider.trim().toLowerCase() === provider,
            )?.logoUrl ?? "";
        }
        return next;
      }),
    });

  /**
   * Fill a row from the AntSeed picker: its gateway model, its id and name if
   * blank, its prices if asked, and pricing from AntSeed at that multiple if
   * asked to keep following it.
   */
  const applyPick = (index: number, pick: AntseedPick) => {
    const row = draft.models[index];
    if (!row) return;
    updateModel(index, {
      upstreamModel: pick.upstreamModel,
      ...(row.id.trim() ? {} : { id: pick.id }),
      ...(row.name.trim() ? {} : { name: pick.name }),
      ...(pick.prices ?? {}),
      // Prices picked without following AntSeed are fixed prices: the row
      // stops following. A pick that leaves the prices alone leaves the mode.
      // Following at the default markup follows the default itself, so the
      // row moves when the default does instead of holding a copy of it.
      ...(pick.prices
        ? pick.followMarkup
          ? {
              autoEnabled: true,
              markup:
                defaultMarkup !== null && markupValue(pick.followMarkup) === defaultMarkup
                  ? ""
                  : pick.followMarkup,
            }
          : { autoEnabled: false }
        : {}),
    });
  };

  /** Clear every row's own markup, so each follows the default once saved. */
  const resetMarkups = () => {
    if (ownMarkups === 0) return;
    setDraft({
      ...draft,
      models: draft.models.map((model) =>
        model.markup.trim() !== "" ? { ...model, markup: "" } : model,
      ),
    });
    toast.success(`Cleared ${ownMarkups} markup${ownMarkups === 1 ? "" : "s"}`, {
      description:
        "Every model priced from AntSeed follows the default markup once you save. Discard undoes it.",
    });
  };

  const handleSave = async () => {
    setConfirming(false);
    if (!parsed || "error" in parsed) return;
    try {
      await save.mutateAsync(parsed.patch);
      setDraft(null);
      toast.success("AI API settings saved", {
        description: "The app and the gateway pick them up within 5 minutes.",
      });
    } catch {
      // The API layer shows the server's reason; the draft stays to fix.
    }
  };

  return (
    <div className="space-y-6">
      {!data?.canEdit ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          You can view these settings but not change them. Editing is limited
          to the admins in AI_API_ADMIN_EMAILS.
        </div>
      ) : null}

      <div className="grid gap-3 rounded-md border border-gray-200 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="text-gray-500">Gateway</div>
          <div className="truncate font-medium text-gray-900" title={saved.upstreamBaseUrl}>
            {saved.upstreamBaseUrl}
          </div>
        </div>
        <div>
          <div className="text-gray-500">Gateway keys</div>
          <div className="flex flex-wrap gap-1.5">
            <Badge
              variant={saved.upstreamConfigured ? "success" : "danger"}
              title="AI_API_UPSTREAM_API_KEY: every model priced above 0"
            >
              Paid {saved.upstreamConfigured ? "configured" : "missing"}
            </Badge>
            {saved.freeUpstreamConfigured !== undefined ? (
              <Badge
                variant={saved.freeUpstreamConfigured ? "success" : "danger"}
                title="AI_API_UPSTREAM_FREE_API_KEY: free models only, can't be charged"
              >
                Free-only {saved.freeUpstreamConfigured ? "configured" : "missing"}
              </Badge>
            ) : null}
          </div>
        </div>
        <div>
          <div className="text-gray-500">Base URL users see</div>
          <div className="truncate font-medium text-gray-900">
            {saved.publicBaseUrl ?? "The API host (/accounts/v1/ai)"}
          </div>
        </div>
        <div>
          <div className="text-gray-500">Who can use it</div>
          <div className="font-medium text-gray-900">
            {saved.cohortOnly
              ? "Internal team members given AI API"
              : "Everyone (AI_API_COHORT_ONLY is false here)"}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-md border border-gray-200 px-4 py-3">
        <div>
          <div className="text-sm font-medium text-gray-900">AI API on</div>
          <div className="text-xs text-gray-500">
            Off refuses every key&apos;s requests at once and stops new keys.
            Usage already made is still charged.
          </div>
        </div>
        <Switch
          aria-label="AI API on"
          checked={draft.enabled}
          disabled={disabled}
          onCheckedChange={(enabled) => setDraft({ ...draft, enabled })}
        />
      </div>

      <div className="space-y-2">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">Cashback by tier</h3>
          <p className="text-xs text-gray-500">
            Of what each charge takes, at the tier the user is in when it is
            charged. The cap is per user per calendar month; 0 is no cap.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {draft.tiers.map((row, index) => (
            <div key={row.tier} className="grid gap-3 rounded-md border border-gray-200 p-3">
              <div className="text-sm font-medium text-gray-900">{row.name}</div>
              <Field label="Cashback (%)">
                <Input
                  aria-label={`${row.name} cashback (%)`}
                  inputMode="decimal"
                  value={row.percent}
                  disabled={disabled}
                  onChange={(e) => updateTier(index, { percent: e.target.value })}
                />
              </Field>
              <Field label="Cap per month (USD)">
                <Input
                  aria-label={`${row.name} cashback cap per month (USD)`}
                  inputMode="decimal"
                  value={row.capUsd}
                  disabled={disabled}
                  onChange={(e) => updateTier(index, { capUsd: e.target.value })}
                />
              </Field>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Keys per user">
          <Input
            inputMode="numeric"
            value={draft.maxKeys}
            disabled={disabled}
            onChange={(e) => setDraft({ ...draft, maxKeys: e.target.value })}
          />
        </Field>
        <Field
          label="Highest monthly limit (USD)"
          hint="Per key. The mandate users sign covers every key's limit."
        >
          <Input
            inputMode="numeric"
            value={draft.maxLimitUsd}
            disabled={disabled}
            onChange={(e) => setDraft({ ...draft, maxLimitUsd: e.target.value })}
          />
        </Field>
      </div>

      {bonusUnreadable ? (
        <div className="flex items-center justify-between gap-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span>
            The first top-up bonus couldn&apos;t be loaded, so it can&apos;t be
            changed right now.
          </span>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : draft.firstTopUpBonus ? (
        <div className="space-y-4 rounded-md border border-gray-200 px-4 py-3">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">First top-up bonus</h3>
              <p className="text-xs text-gray-500">
                Extra AI credit for an account&apos;s first top-up of the amount
                below or more. Once per email login, by card, crypto or Solid
                balance. A refund that takes the top-up under that amount takes
                the bonus back.
              </p>
            </div>
            <Switch
              aria-label="First top-up bonus on"
              checked={draft.firstTopUpBonus.enabled}
              disabled={disabled}
              onCheckedChange={(enabled) => updateBonus({ enabled })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Bonus (USD)" hint="Added on top of what the user pays.">
              <Input
                inputMode="decimal"
                {...bonusInputProps("bonusUsd")}
                value={draft.firstTopUpBonus.bonusUsd}
                disabled={disabled}
                onChange={(e) => updateBonus({ bonusUsd: e.target.value })}
              />
            </Field>
            <Field
              label="Top-up needed (USD)"
              hint="The least a top-up must be to get it. Card top-ups are $10, $25, $50 or $100."
            >
              <Input
                inputMode="decimal"
                {...bonusInputProps("minimumUsd")}
                value={draft.firstTopUpBonus.minimumUsd}
                disabled={disabled}
                onChange={(e) => updateBonus({ minimumUsd: e.target.value })}
              />
            </Field>
          </div>
          {bonusError ? (
            <p id="first-top-up-bonus-error" className="text-sm text-red-600">
              {bonusError.error}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-2">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">Pay as you go</h3>
          <p className="text-xs text-gray-500">
            We pay the gateway as requests run and take it from the user&apos;s
            Wallet after, so what a user has used but not yet been charged for is
            ours to lose if they empty their Wallet first. These set how much
            that can be.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field
            label="Charge at (USD)"
            hint="A user's usage is charged once it reaches this, and whatever is left at each day's close. Each charge is a transaction we pay gas for."
          >
            <Input
              inputMode="decimal"
              value={draft.chargeThresholdUsd}
              disabled={disabled}
              onChange={(e) => setDraft({ ...draft, chargeThresholdUsd: e.target.value })}
            />
          </Field>
          <Field
            label="Most a user can owe (USD)"
            hint="Requests stop until a charge clears: the most we can lose to one user when charging can't keep up."
          >
            <Input
              inputMode="decimal"
              value={draft.maxUnpaidUsd}
              disabled={disabled}
              onChange={(e) => setDraft({ ...draft, maxUnpaidUsd: e.target.value })}
            />
          </Field>
          <Field
            label="Wallet headroom (USD)"
            hint="What the Wallet must hold beyond what the user owes for a request to run."
          >
            <Input
              inputMode="decimal"
              value={draft.balanceHeadroomUsd}
              disabled={disabled}
              onChange={(e) => setDraft({ ...draft, balanceHeadroomUsd: e.target.value })}
            />
          </Field>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Models</h3>
            <p className="text-xs text-gray-500">
              Only these can be called. Prices are what users pay, in USD per
              million tokens. Cached and cache-write prices fall back to the
              input price when empty. Provider, logo and official prices are
              what the app&apos;s price list shows; official prices give the
              &ldquo;vs official price&rdquo; discount. Turn on From AntSeed
              to price a model at a multiple of what AntSeed&apos;s sellers
              typically charge, read four times an hour: its prices go up as
              soon as AntSeed&apos;s do, come down gradually, and stay put when
              AntSeed can&apos;t be read. They stay under the maximum you set,
              or the official price when you set none, unless a minimum you
              set is higher: the minimum wins. The fixed prices apply until its
              rates are first read.
            </p>
            {keySplitKnown ? (
              <p className="mt-1 text-xs text-gray-500">
                A model priced 0 everywhere is free: it goes to AntSeed only
                under the free-only key, which can&apos;t be charged, so if its
                sellers start charging it stops instead of costing us. Any
                price above 0 sends it under the paid key. AntSeed pricing
                never sets 0, so a model priced from AntSeed is free only
                until its rates are read with a seller charging.
              </p>
            ) : null}
            {anyAuto || pricingRun ? (
              <p
                className={`mt-1 text-xs ${
                  pricingRun && !pricingRun.ok ? "text-amber-700" : "text-gray-500"
                }`}
              >
                {!pricingRun
                  ? "AntSeed's rates haven't been read since the API last started; they're read four times an hour."
                  : pricingRun.ok
                    ? `AntSeed's rates last read ${formatDateTime(pricingRun.at)}${
                        pricingRun.repriced?.length
                          ? `; repriced ${pricingRun.repriced.join(", ")}`
                          : ""
                      }.`
                    : `Couldn't read AntSeed's rates at ${formatDateTime(pricingRun.at)}${
                        pricingRun.error ? ` (${pricingRun.error})` : ""
                      }; every price stays as it was.`}
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowRates((shown) => !shown)}
              className="cursor-pointer"
            >
              {showRates && catalog.isFetching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
              {showRates ? "Hide AntSeed rates" : "Show AntSeed rates"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => {
                setDraft({
                  ...draft,
                  models: [...draft.models, { ...EMPTY_MODEL }],
                });
                setPickingRow(draft.models.length);
              }}
              className="cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add from AntSeed
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() =>
                setDraft({
                  ...draft,
                  models: [...draft.models, { ...EMPTY_MODEL }],
                })
              }
              className="cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add model
            </Button>
          </div>
        </div>

        {followsDefault ? (
          <div className="flex flex-wrap items-end justify-between gap-4 rounded-md border border-gray-200 p-3">
            <div className="space-y-1">
              <Field
                label="Default markup (× AntSeed)"
                hint={`For every model priced from AntSeed without a markup of its own${
                  followingDefault
                    ? ` (${followingDefault} model${followingDefault === 1 ? "" : "s"} now)`
                    : ""
                }. A model's own markup wins over it. Changing it reprices those models as soon as it's saved.`}
              >
                <Input
                  className="w-28"
                  inputMode="decimal"
                  aria-label="Default markup (× AntSeed)"
                  value={draft.defaultMarkup}
                  disabled={disabled}
                  onChange={(e) => setDraft({ ...draft, defaultMarkup: e.target.value })}
                />
              </Field>
              {defaultNet !== null && defaultNet < 1 ? (
                <p className="text-xs text-amber-700">
                  With {Math.round(Math.max(0, ...cashbackRates) * 100)}% cashback,{" "}
                  {defaultMarkup}× nets {defaultNet.toFixed(2)}× AntSeed&apos;s rate
                  before any minimum or maximum: users under their cashback cap
                  cost us more than they pay.
                </p>
              ) : null}
            </div>
            <div className="flex flex-col items-end gap-1">
              <Button
                size="sm"
                variant="outline"
                disabled={disabled || ownMarkups === 0}
                onClick={resetMarkups}
                className="cursor-pointer"
                title="Clear every model's own markup so each follows the default"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset all markups
              </Button>
              <span className="text-xs text-gray-500">
                {ownMarkups === 0
                  ? "No model has a markup of its own."
                  : `${ownMarkups} model${ownMarkups === 1 ? " has its" : "s have their"} own markup.`}
              </span>
            </div>
          </div>
        ) : null}

        {freeKeyMissing && (refusedNow.length > 0 || refusalChanges) ? (
          <div className="space-y-2 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {refusedNow.length > 0 ? (
              <p>
                {refusedNow.join(", ")} {refusedNow.length === 1 ? "is" : "are"}{" "}
                free, and every request for {refusedNow.length === 1 ? "it" : "them"}{" "}
                is refused: AI_API_UPSTREAM_FREE_API_KEY isn&apos;t set on
                accounts-service. Free models never fall back to the paid key,
                so add the free-only AntSeed key to Vault, or give the model a
                price. A price saved in the last 5 minutes may not have reached
                the gateway yet, so it can still route as before.
              </p>
            ) : null}
            {refusalChanges ? (
              <p>
                {refusedAfterSave.length > 0
                  ? `Within 5 minutes of saving, requests for ${refusedAfterSave.join(", ")} are refused until the free-only key is set.`
                  : "Within 5 minutes of saving, no model is refused for the missing free-only key."}
              </p>
            ) : null}
          </div>
        ) : null}

        {showRates && catalog.isError ? (
          <p className="text-xs text-red-600">
            Couldn&apos;t load AntSeed&apos;s models from the gateway.
          </p>
        ) : null}

        <div className="overflow-x-auto rounded-md border border-gray-200">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2">On</th>
                <th className="px-3 py-2">Logo</th>
                <th className="px-3 py-2">Model (what users send)</th>
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2">Provider</th>
                <th className="px-3 py-2">Gateway model</th>
                <th className="px-3 py-2">From AntSeed</th>
                <th className="px-3 py-2">Input</th>
                <th className="px-3 py-2">Output</th>
                <th className="px-3 py-2">Cached in</th>
                <th className="px-3 py-2">Cache write</th>
                <th className="px-3 py-2">Official in</th>
                <th className="px-3 py-2">Official out</th>
                <th className="px-3 py-2">Aliases</th>
                <th className="px-3 py-2" aria-label="Remove" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {draft.models.length === 0 ? (
                <tr>
                  <td
                    colSpan={15}
                    className="px-3 py-6 text-center text-gray-500"
                  >
                    No models yet. Users can create keys, but every request is
                    refused until a model is added.
                  </td>
                </tr>
              ) : null}
              {draft.models.map((model, index) => {
                const offer =
                  showRates && catalog.data
                    ? antseedOfferFor(catalog.data.models, model.upstreamModel)
                    : null;
                const rateHint = (
                  price: string,
                  rate: number | null | undefined,
                ) =>
                  offer && rate !== null && rate !== undefined ? (
                    <span className="mt-1 block whitespace-nowrap text-[11px] text-gray-500">
                      AntSeed {formatRate(rate)}
                      {priceMultiple(price, rate)
                        ? ` · ${priceMultiple(price, rate)}`
                        : ""}
                    </span>
                  ) : null;
                // Priced from AntSeed as saved, at the gateway model in the
                // row: only then is the stored price what users pay.
                const savedModel = saved.models.find(
                  (entry) => entry.id === model.id.trim(),
                );
                const live =
                  !!savedModel?.autoPricing?.enabled &&
                  savedModel.upstreamModel.trim().toLowerCase() ===
                    model.upstreamModel.trim().toLowerCase();
                const state = autoPrices[model.id.trim()];
                const status = autoPriceStatus(state, model.upstreamModel, live);
                // Free as this row will be served once saved.
                const free = isFreeModelRow(model, autoPrices);
                // What users pay now: the saved model's auto prices, whatever
                // the draft says, until a save changes them.
                const livePrices =
                  savedModel?.autoPricing?.enabled &&
                  state?.prices &&
                  sameUpstream(state.upstreamModel, savedModel.upstreamModel)
                    ? state.prices
                    : null;
                const liveHint = (rate: number | undefined) =>
                  livePrices && rate !== undefined ? (
                    <span className="mt-1 block whitespace-nowrap text-[11px] text-gray-500">
                      Users pay {formatRate(rate)}
                    </span>
                  ) : null;
                // Its own markup, or the default it follows when it has none.
                const ownMarkup = model.markup.trim() !== "";
                const markup = ownMarkup
                  ? Number(model.markup)
                  : (defaultMarkup ?? Number.NaN);
                const markupSet = Number.isFinite(markup);
                const typed = (text: string) => {
                  const value = Number(text);
                  return text.trim() !== "" && Number.isFinite(value)
                    ? value
                    : undefined;
                };
                // At AntSeed's typical rate with the row's limits applied,
                // when it is known for this gateway model; otherwise the
                // markup alone, before any minimum or maximum.
                const reference =
                  state?.reference &&
                  state.reference.sellers > 0 &&
                  sameUpstream(state.upstreamModel, model.upstreamModel)
                    ? state.reference
                    : null;
                const lowest =
                  markupSet && reference
                    ? lowestNetAtReference(
                        reference,
                        markup,
                        {
                          minInput: typed(model.minInput),
                          minOutput: typed(model.minOutput),
                          maxInput: typed(model.maxInput),
                          maxOutput: typed(model.maxOutput),
                          officialInput: typed(model.officialInput),
                          officialOutput: typed(model.officialOutput),
                        },
                        cashbackRates,
                      )
                    : null;
                const net =
                  markupSet && !reference
                    ? netMultiple(markup, cashbackRates)
                    : null;
                const topCashback = Math.max(0, ...cashbackRates);
                const limitInput = (
                  key: "markup" | "minInput" | "minOutput" | "maxInput" | "maxOutput",
                  label: string,
                  placeholder: string,
                ) => (
                  <Field label={label}>
                    <Input
                      className="w-24"
                      inputMode="decimal"
                      aria-label={`${model.id || "Model"} ${label.toLowerCase()}`}
                      value={model[key]}
                      placeholder={placeholder}
                      disabled={disabled}
                      onChange={(e) =>
                        updateModel(index, { [key]: e.target.value })
                      }
                    />
                  </Field>
                );
                const field = (
                  key: ModelTextField,
                  placeholder: string,
                  width: string,
                  hint?: React.ReactNode,
                ) => (
                  <td className="px-3 py-2 align-top">
                    <Input
                      className={width}
                      value={model[key]}
                      placeholder={placeholder}
                      disabled={disabled}
                      inputMode={
                        ["id", "name", "provider", "aliases"].includes(key)
                          ? undefined
                          : "decimal"
                      }
                      onChange={(e) =>
                        updateModel(index, { [key]: e.target.value })
                      }
                    />
                    {hint}
                  </td>
                );
                return (
                  <Fragment key={index}>
                    <tr>
                      <td className="px-3 py-2 align-top pt-4">
                        <Switch
                          aria-label={`${model.id || "Model"} on`}
                          checked={model.enabled}
                          disabled={disabled}
                          onCheckedChange={(enabled) =>
                            updateModel(index, { enabled })
                          }
                        />
                      </td>
                      <td className="px-3 py-2 align-top">
                        <ModelLogoInput
                          value={model.logoUrl}
                          name={model.provider || model.name || model.id}
                          disabled={disabled}
                          onChange={(logoUrl) => updateModel(index, { logoUrl })}
                        />
                      </td>
                      {field("id", "claude-opus-5-5", "w-40")}
                      {field("name", "Claude Opus 5.5", "w-36")}
                      {field("provider", "Anthropic", "w-28")}
                      <td className="px-3 py-2 align-top">
                        <div className="flex gap-1.5">
                          <Input
                            className="w-44"
                            value={model.upstreamModel}
                            placeholder="claude-opus-5-5"
                            disabled={disabled}
                            onChange={(e) =>
                              updateModel(index, {
                                upstreamModel: e.target.value,
                              })
                            }
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={disabled}
                            onClick={() => setPickingRow(index)}
                            className="h-9 cursor-pointer px-2 text-xs"
                            title="Pick the gateway model and prices from AntSeed"
                          >
                            AntSeed
                          </Button>
                        </div>
                        {showRates &&
                        catalog.data &&
                        model.upstreamModel.trim() &&
                        !offer ? (
                          <span className="mt-1 block text-[11px] text-amber-700">
                            Not listed on AntSeed right now
                          </span>
                        ) : null}
                        {keySplitKnown && free ? (
                          <span
                            className={`mt-1 block text-[11px] ${
                              freeKeyMissing ? "text-red-700" : "text-emerald-700"
                            }`}
                          >
                            {freeKeyMissing
                              ? "Free: refused until the free-only key is set"
                              : model.autoEnabled
                                ? "Free for now: under the free-only key until a seller charges and AntSeed pricing sets a price"
                                : "Free: sent under the free-only key"}
                          </span>
                        ) : null}
                        {keySplitKnown &&
                        free &&
                        !model.autoEnabled &&
                        offer &&
                        (offer.inputUsdPerMTok > 0 ||
                          offer.outputUsdPerMTok > 0 ||
                          (offer.cachedInputUsdPerMTok ?? 0) > 0) ? (
                          <span className="mt-1 block text-[11px] text-amber-700">
                            {/* A pinned model is served by that seller alone, cheaper ones or not. */}
                            {model.upstreamModel.includes("@")
                              ? "The pinned seller charges: the free-only key may be refused"
                              : "Cheapest seller listed charges: the free-only key may be refused"}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 align-top pt-4">
                        <Switch
                          aria-label={`Price ${model.id || "model"} from AntSeed`}
                          checked={model.autoEnabled}
                          disabled={disabled}
                          onCheckedChange={(autoEnabled) =>
                            updateModel(index, {
                              autoEnabled,
                              // Blank follows the default, where there is one.
                              ...(autoEnabled && !followsDefault && !model.markup.trim()
                                ? { markup: DEFAULT_MARKUP }
                                : {}),
                            })
                          }
                        />
                      </td>
                      {field(
                        "input",
                        "0.40",
                        "w-20",
                        <>
                          {liveHint(livePrices?.inputUsdPerMTok)}
                          {rateHint(model.input, offer?.inputUsdPerMTok)}
                        </>,
                      )}
                      {field(
                        "output",
                        "2.40",
                        "w-20",
                        <>
                          {liveHint(livePrices?.outputUsdPerMTok)}
                          {rateHint(model.output, offer?.outputUsdPerMTok)}
                        </>,
                      )}
                      {field(
                        "cachedInput",
                        "",
                        "w-20",
                        <>
                          {liveHint(livePrices?.cachedInputUsdPerMTok)}
                          {rateHint(model.cachedInput, offer?.cachedInputUsdPerMTok)}
                        </>,
                      )}
                      {field("cacheWrite", "", "w-20")}
                      {field("officialInput", "15", "w-20")}
                      {field("officialOutput", "75", "w-20")}
                      {field("aliases", "claude-opus-5", "w-36")}
                      <td className="px-3 py-2 align-top pt-4">
                        <button
                          type="button"
                          aria-label={`Remove ${model.id || "model"}`}
                          disabled={disabled}
                          onClick={() =>
                            setDraft({
                              ...draft,
                              models: draft.models.filter((_, i) => i !== index),
                            })
                          }
                          className="cursor-pointer text-gray-400 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                    {model.autoEnabled ? (
                      <tr>
                        <td colSpan={15} className="bg-gray-50 px-3 py-3">
                          <div className="flex flex-wrap items-start gap-4">
                            {limitInput(
                              "markup",
                              "Markup (× AntSeed)",
                              !followsDefault
                                ? DEFAULT_MARKUP
                                : defaultMarkup !== null
                                  ? `Default ${defaultMarkup}×`
                                  : "Default",
                            )}
                            {limitInput("minInput", "Min input", "None")}
                            {limitInput("minOutput", "Min output", "None")}
                            {limitInput(
                              "maxInput",
                              "Max input",
                              model.officialInput.trim() ? "Official" : "None",
                            )}
                            {limitInput(
                              "maxOutput",
                              "Max output",
                              model.officialOutput.trim() ? "Official" : "None",
                            )}
                          </div>
                          <p className="mt-2 text-xs text-gray-500">
                            {followsDefault
                              ? `Blank markup: the default markup${
                                  defaultMarkup !== null ? ` (${defaultMarkup}×)` : ""
                                }, and it moves when the default does. `
                              : ""}
                            Blank maximum: the official price, or no ceiling
                            when there&apos;s none. A minimum above that ceiling
                            wins; a minimum above a maximum you set can&apos;t
                            be saved.
                          </p>
                          <p
                            className={`mt-1 text-xs ${
                              status.warn ? "text-amber-700" : "text-gray-500"
                            }`}
                          >
                            {status.text}
                          </p>
                          {lowest && lowest.net < 1 ? (
                            <p className="mt-1 text-xs text-amber-700">
                              At AntSeed&apos;s typical rate, with{" "}
                              {Math.round(topCashback * 100)}% cashback and
                              these limits, {lowest.token} nets{" "}
                              {lowest.net.toFixed(2)}× what it costs us: users
                              under their cashback cap cost us more than they
                              pay.
                            </p>
                          ) : null}
                          {net !== null && net < 1 ? (
                            <p className="mt-1 text-xs text-amber-700">
                              With {Math.round(topCashback * 100)}% cashback,{" "}
                              {markup}×{ownMarkup ? "" : " (the default)"} nets{" "}
                              {net.toFixed(2)}×
                              AntSeed&apos;s rate before any minimum or maximum:
                              users under their cashback cap cost us more than
                              they pay.
                            </p>
                          ) : null}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <AntseedModelPicker
        defaultMultiple={defaultMarkup !== null ? String(defaultMarkup) : undefined}
        open={pickingRow !== null}
        onOpenChange={(open) => {
          if (!open) setPickingRow(null);
        }}
        onPick={(pick) => {
          if (pickingRow !== null) applyPick(pickingRow, pick);
        }}
      />

      {isDirty ? (
        <div className="flex items-center justify-between gap-4 rounded-md border border-gray-200 bg-gray-50 px-4 py-3">
          <span className={`text-sm ${error ? "text-red-600" : "text-gray-700"}`}>
            {error ?? "Unsaved changes"}
          </span>
          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={() => setDraft(null)}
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
              Save settings
            </Button>
          </div>
        </div>
      ) : null}

      <ConfirmationModal
        isOpen={confirming}
        title={turningOff ? "Turn the AI API off?" : "Save AI API settings?"}
        message={
          turningOff
            ? `Every user's keys stop working within 5 minutes and no new keys can be made. Usage already made is still charged and its cashback still paid. ${bonusChange}`.trim()
            : `${
                modelsOff.length
                  ? `Requests for ${modelsOff.join(", ")} are refused within 5 minutes. `
                  : ""
              }${
                toFree.length
                  ? `${toFree.join(", ")} become${toFree.length === 1 ? "s" : ""} free and move${toFree.length === 1 ? "s" : ""} to the free-only AntSeed key: refused if no seller serves ${toFree.length === 1 ? "it" : "them"} free. `
                  : ""
              }${
                toPaid.length
                  ? `${toPaid.join(", ")} get${toPaid.length === 1 ? "s" : ""} a price and move${toPaid.length === 1 ? "s" : ""} to the paid AntSeed key: we pay whatever ${toPaid.length === 1 ? "its" : "their"} sellers charge. `
                  : ""
              }${
                defaultChanging
                  ? `The default markup goes from ${saved.defaultMarkup}× to ${defaultMarkup}×${
                      followingDefault
                        ? `: the ${followingDefault} model${followingDefault === 1 ? "" : "s"} following it ${followingDefault === 1 ? "is" : "are"} repriced at once`
                        : ""
                    }. `
                  : ""
              }${
                markupsCleared.length
                  ? `${
                      markupsCleared.length > 5
                        ? `${markupsCleared.length} models`
                        : markupsCleared.join(", ")
                    } drop${markupsCleared.length === 1 ? "s its" : " their"} own markup and follow${markupsCleared.length === 1 ? "s" : ""} the default${defaultMarkup !== null ? ` (${defaultMarkup}×)` : ""}. `
                  : ""
              }${bonusChange}New prices apply to requests made after the change. What has already been used keeps the price it was metered at.${
                anyAuto
                  ? " Models priced from AntSeed are repriced as soon as this is saved."
                  : ""
              }`
        }
        confirmText={turningOff ? "Turn off" : "Save"}
        isDestructive={turningOff || modelsOff.length > 0}
        onConfirm={handleSave}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}
