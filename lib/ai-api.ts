import type {
  AiApiAdminKey,
  AiApiAdminOverview,
  AiApiCashbackStatus,
  AiApiChargeFailure,
  AiApiChargeStatus,
  AiApiFirstTopUpBonus,
  AiApiKeyStatus,
  AiApiModelPriceState,
  AiApiPauseReason,
  AiApiTokenRates,
  AiApiUpstreamModel,
  AiApiUpstreamOffer,
} from "@/types/ai-api";
import { formatDateTime, formatNumber, formatUsd } from "@/lib/utils";

/** Only a server-confirmed success proves usage. A failed call may set lastUsedAt. */
export function formatKeyCampaign(key: Pick<AiApiAdminKey, "googleAdsCampaignId" | "firstUsedAt">) {
  if (!key.googleAdsCampaignId) return null;
  const status = key.firstUsedAt
    ? `First success ${formatDateTime(key.firstUsedAt)}`
    : "No successful request yet";
  return `Google Ads ${key.googleAdsCampaignId} · ${status}`;
}

/** The first top-up bonus as it is typed. */
export interface FirstTopUpBonusDraft {
  enabled: boolean;
  bonusUsd: string;
  minimumUsd: string;
}

/** Dollars and cents typed in, or null when it isn't that. */
const dollarsAndCents = (text: string): number | null =>
  /^\d+(\.\d{1,2})?$/.test(text.trim()) ? Number(text) : null;

/** The bonus as the API takes it, or what is wrong with it. Same bounds as the backend's. */
export function parseFirstTopUpBonus(
  draft: FirstTopUpBonusDraft,
): { bonus: AiApiFirstTopUpBonus } | { error: string; field: "bonusUsd" | "minimumUsd" } {
  const minimumUsd = dollarsAndCents(draft.minimumUsd);
  if (minimumUsd === null || minimumUsd < 1 || minimumUsd > 100) {
    return {
      error: "The top-up needed for the bonus must be $1 to $100.",
      field: "minimumUsd",
    };
  }
  const bonusUsd = dollarsAndCents(draft.bonusUsd);
  if (bonusUsd === null || bonusUsd <= 0 || bonusUsd > minimumUsd) {
    return {
      error: "The bonus must be more than $0, and no more than the top-up needed for it.",
      field: "bonusUsd",
    };
  }
  return { bonus: { enabled: draft.enabled, bonusUsd, minimumUsd } };
}

type BadgeVariant = "success" | "warning" | "danger" | "info" | "muted";

/** Keep pending keys in the denominator. An absent cohort means the API predates the metric. */
export function formatKeyActivation(cohort: AiApiAdminOverview["keys"]["activation12h"]) {
  if (!cohort) return null;
  const { created, activated, pending } = cohort;
  if (!created) return { value: "—", hint: "No keys created in this range" };
  return {
    value: `${activated.toLocaleString()} of ${created.toLocaleString()}`,
    hint: `New keys in range · ${pending.toLocaleString()} still pending`,
  };
}

export const PAUSE_REASON_LABELS: Record<AiApiPauseReason, string> = {
  wallet_empty: "Wallet empty",
  billing_mandate: "No mandate",
  admin: "Paused by admin",
};

export const KEY_STATUS: Record<AiApiKeyStatus, { label: string; variant: BadgeVariant }> = {
  active: { label: "Active", variant: "success" },
  limit_reached: { label: "Limit reached", variant: "warning" },
  paused: { label: "Paused", variant: "warning" },
  disabled: { label: "Disabled", variant: "danger" },
};

export const CHARGE_STATUS: Record<AiApiChargeStatus, { label: string; variant: BadgeVariant }> = {
  open: { label: "Waiting", variant: "muted" },
  processing: { label: "Processing", variant: "info" },
  charged: { label: "Charged", variant: "success" },
  waived: { label: "Waived", variant: "muted" },
};

export const CHARGE_FAILURE_LABELS: Record<AiApiChargeFailure, string> = {
  wallet_empty: "Wallet empty",
  billing_mandate: "Mandate refused",
  too_early: "Too early in the period",
  transient: "Temporary error",
  safe_held: "Safe on hold in the module",
};

export const CASHBACK_STATUS: Record<
  AiApiCashbackStatus,
  { label: string; variant: BadgeVariant }
> = {
  none: { label: "None", variant: "muted" },
  pending: { label: "Pending", variant: "info" },
  paid: { label: "Paid", variant: "success" },
  failed: { label: "Failed", variant: "danger" },
};

/** `1.2M`, `840.0K`, `312`. */
export const formatTokens = (tokens: number): string =>
  tokens >= 1_000_000
    ? `${(tokens / 1_000_000).toFixed(1)}M`
    : tokens >= 1_000
      ? `${(tokens / 1_000).toFixed(1)}K`
      : tokens.toLocaleString();

/** Output speed as `85 tok/s`; `—` when too few requests ran to say. */
export const formatTokensPerSecond = (value: number | null | undefined): string =>
  value == null || !Number.isFinite(value) ? "—" : `${formatNumber(value, 0, 0)} tok/s`;

/** Time to first token, ms, as `1.2 s`; `—` when too few requests ran to say. */
export const formatFirstToken = (ms: number | null | undefined): string =>
  // Rounded in tenths first: `(0.35).toFixed(1)` is "0.3".
  ms == null || !Number.isFinite(ms) ? "—" : `${(Math.round(ms / 100) / 10).toFixed(1)} s`;

/**
 * At this share of a key's monthly limit used (as a whole percent), the users
 * table flags its holder, so support can reach out before requests stop. Only
 * the user can raise a limit: it needs a mandate they sign.
 */
export const NEAR_LIMIT_PERCENT = 80;

/** A share of a limit as a whole percent: 0.82 → 82. */
export const usedPercent = (share: number): number =>
  Number.isFinite(share) ? Math.round(share * 100) : 0;

/** A UTC day key (`2026-10-14`) as `Oct 14`. */
export const formatDay = (day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

/**
 * What AntSeed charges for a gateway model as entered in the table: the
 * pinned seller's offer for `<peerId>@<serviceId>`, otherwise the cheapest
 * seller's, which is where the gateway routes a request that names only a
 * model. Null when the catalog doesn't list it.
 */
export function antseedOfferFor(
  models: AiApiUpstreamModel[] | undefined,
  upstreamModel: string,
): AiApiUpstreamOffer | null {
  const wanted = upstreamModel.trim().toLowerCase();
  if (!models || !wanted) return null;

  const at = wanted.indexOf("@");
  if (at > 0) {
    const peerId = wanted.slice(0, at);
    const serviceId = wanted.slice(at + 1);
    for (const model of models) {
      const offer = model.offers.find(
        (candidate) =>
          candidate.peerId.toLowerCase() === peerId &&
          candidate.serviceId.toLowerCase() === serviceId,
      );
      if (offer) return offer;
    }
    return null;
  }

  const model = models.find(
    (candidate) =>
      candidate.id.toLowerCase() === wanted ||
      candidate.aliases.some((alias) => alias.toLowerCase() === wanted),
  );
  return model?.offers[0] ?? null;
}

/**
 * Whether a model row's typed prices make it free, by the backend's test:
 * input and output 0, and cached input and cache write 0 or empty (empty
 * falls back to the input price). A free model goes to AntSeed only under the
 * free-only key; any price above 0 sends it under the paid key.
 */
export function isFreeModelPrices(prices: {
  input: string;
  output: string;
  cachedInput: string;
  cacheWrite: string;
}): boolean {
  const zero = (text: string) => text.trim() !== "" && Number(text) === 0;
  const zeroOrEmpty = (text: string) => text.trim() === "" || Number(text) === 0;
  return (
    zero(prices.input) &&
    zero(prices.output) &&
    zeroOrEmpty(prices.cachedInput) &&
    zeroOrEmpty(prices.cacheWrite)
  );
}

/** A model row as the settings page edits it: switched on or off, prices as typed. */
export interface ModelPriceRow {
  id: string;
  name: string;
  enabled: boolean;
  input: string;
  output: string;
  cachedInput: string;
  cacheWrite: string;
  /** The gateway model; auto prices count only when read for this one. */
  upstreamModel?: string;
  /** Priced from AntSeed's rates. */
  autoEnabled?: boolean;
}

/** What the pricing pass last set, by model id, as the settings return it. */
export type AutoPriceStates =
  | Record<string, Pick<AiApiModelPriceState, "upstreamModel" | "prices">>
  | undefined;

/**
 * The prices a model row is served at, as the backend lays them over the
 * saved list: a model priced from AntSeed whose rates were read for its
 * gateway model is served at the prices the pass set (cache write stays as
 * typed); any other model at its typed prices. The pass never sets a price
 * of 0 and every limit is above 0, so a model it priced is never free.
 */
export function servedPrices(
  row: ModelPriceRow,
  autoPrices: AutoPriceStates,
): Pick<ModelPriceRow, "input" | "output" | "cachedInput" | "cacheWrite"> {
  const state = row.autoEnabled ? autoPrices?.[row.id.trim()] : undefined;
  if (state?.prices && sameUpstream(state.upstreamModel, row.upstreamModel ?? "")) {
    return {
      input: String(state.prices.inputUsdPerMTok),
      output: String(state.prices.outputUsdPerMTok),
      cachedInput: String(state.prices.cachedInputUsdPerMTok),
      cacheWrite: row.cacheWrite,
    };
  }
  return row;
}

/** Whether a model row is free at the prices it is served at. */
export const isFreeModelRow = (row: ModelPriceRow, autoPrices: AutoPriceStates): boolean =>
  isFreeModelPrices(servedPrices(row, autoPrices));

/** The free models that are on, by id (or name, for a row not named yet). */
const freeModelsOn = (rows: ModelPriceRow[], autoPrices: AutoPriceStates): string[] =>
  rows
    .filter((row) => row.enabled && isFreeModelRow(row, autoPrices))
    .map((row) => row.id.trim() || row.name.trim() || "A new model");

/**
 * What saving the models table changes about the AntSeed keys, for the
 * settings page's notices and its save confirmation.
 *
 * The page saves the table whole, and only when its rows differ from `base`,
 * the settings as they stood when editing began. So an edit elsewhere on the
 * page saves no models even when `saved` (refetched since) differs: then the
 * save moves nothing and refuses nothing new. When the table is saved, the
 * moves are against `saved`, which is what the save replaces, and only for
 * models left on: a model switched off takes no requests on either key.
 * Free means free at the prices served (`servedPrices`), so a model priced
 * from AntSeed counts by the prices the pass set, not the fixed ones typed.
 */
export function modelSaveEffects<Row extends ModelPriceRow>({
  draft,
  base,
  saved,
  autoPrices,
}: {
  draft: Row[];
  base: Row[];
  saved: Row[];
  autoPrices?: AutoPriceStates;
}): {
  savesModels: boolean;
  /** Priced before, free after: moving to the free-only key. */
  toFree: string[];
  /** Free before, priced after: moving to the paid key. */
  toPaid: string[];
  /** Free models on now: refused while the free-only key is missing. */
  refusedNow: string[];
  /** The same, once this draft is saved. */
  refusedAfterSave: string[];
} {
  const savesModels = JSON.stringify(draft) !== JSON.stringify(base);
  const refusedNow = freeModelsOn(saved, autoPrices);
  if (!savesModels) {
    return { savesModels, toFree: [], toPaid: [], refusedNow, refusedAfterSave: refusedNow };
  }

  const wasFree = new Map(saved.map((row) => [row.id.trim(), isFreeModelRow(row, autoPrices)]));
  const toFree: string[] = [];
  const toPaid: string[] = [];
  for (const row of draft) {
    if (!row.enabled) continue;
    const id = row.id.trim();
    const before = wasFree.get(id);
    if (before === undefined) continue;
    const free = isFreeModelRow(row, autoPrices);
    if (free && !before) toFree.push(id);
    if (!free && before) toPaid.push(id);
  }
  return {
    savesModels,
    toFree,
    toPaid,
    refusedNow,
    refusedAfterSave: freeModelsOn(draft, autoPrices),
  };
}

/** A rate times a multiple, as a price to type: no float noise, at most 6 decimals. */
export const scaledPrice = (rate: number, multiple: number): string =>
  String(Number((rate * multiple).toFixed(6)));

/** How many times AntSeed's rate a typed price is, as `4.0×`; null when it can't be said. */
export function priceMultiple(price: string, rate: number): string | null {
  const value = Number(price);
  if (price.trim() === "" || !Number.isFinite(value) || rate <= 0) return null;
  return `${(value / rate).toFixed(1)}×`;
}

/** A per-million-token rate: `$2.40`, `$0.0003`. */
export const formatRate = (usd: number): string =>
  usd >= 1 ? `$${usd.toFixed(2)}` : `$${Number(usd.toPrecision(3))}`;

const isRate = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/**
 * Up to three rates as one line: `in $0.08 · out $0.60 · cached $0.04`. A rate
 * missing from the response is left out rather than breaking the page; a
 * real $0 still shows.
 */
export const formatRates = (rates: Partial<AiApiTokenRates>): string => {
  const parts: [string, number | undefined][] = [
    ["in", rates.inputUsdPerMTok],
    ["out", rates.outputUsdPerMTok],
    ["cached", rates.cachedInputUsdPerMTok],
  ];
  return parts
    .filter((part): part is [string, number] => isRate(part[1]))
    .map(([label, rate]) => `${label} ${formatRate(rate)}`)
    .join(" · ");
};

/**
 * What a markup is worth to us after the most generous tier's cashback, as a
 * multiple of AntSeed's rate: 4× with 50% back nets 2×. Under 1 loses money
 * on every request a capped user makes.
 */
export const netMultiple = (markup: number, cashbackRates: number[]): number =>
  markup * (1 - Math.min(1, Math.max(0, ...cashbackRates)));

/** A row's minimum, maximum and official prices as typed; unset or unreadable is undefined. */
export interface AutoPricingLimits {
  minInput?: number;
  minOutput?: number;
  maxInput?: number;
  maxOutput?: number;
  officialInput?: number;
  officialOutput?: number;
}

const within = (value: number, floor?: number, top?: number) =>
  Math.max(floor ?? 0, Math.min(top ?? Infinity, value));

/**
 * The kind of token that nets least at AntSeed's typical rate, after the most
 * generous tier's cashback, with the markup and the row's limits applied the
 * way the pricing pass applies them: a blank maximum is the official price, a
 * minimum wins over a ceiling, cached input never costs more than input.
 * Null when AntSeed has no paid rate for it.
 */
export function lowestNetAtReference(
  reference: AiApiTokenRates,
  markup: number,
  limits: AutoPricingLimits,
  cashbackRates: number[],
): { token: string; net: number } | null {
  const keep = 1 - Math.min(1, Math.max(0, ...cashbackRates));
  const ceiling = (set?: number, official?: number) =>
    set ?? (official !== undefined && official > 0 ? official : undefined);
  const input = within(
    reference.inputUsdPerMTok * markup,
    limits.minInput,
    ceiling(limits.maxInput, limits.officialInput),
  );
  const output = within(
    reference.outputUsdPerMTok * markup,
    limits.minOutput,
    ceiling(limits.maxOutput, limits.officialOutput),
  );
  const cached = Math.min(reference.cachedInputUsdPerMTok * markup, input);
  const nets = (
    [
      ["input", input, reference.inputUsdPerMTok],
      ["output", output, reference.outputUsdPerMTok],
      ["cached input", cached, reference.cachedInputUsdPerMTok],
    ] as const
  )
    .filter(([, price, rate]) => isRate(rate) && rate > 0 && isRate(price))
    .map(([token, price, rate]) => ({ token, net: (price / rate) * keep }));
  if (nets.length === 0) return null;
  return nets.reduce((low, next) => (next.net < low.net ? next : low));
}

/**
 * Whether stored pricing state was read for this gateway model, ignoring case
 * and spaces. A state with no gateway model, from an older or partial
 * response, matches nothing.
 */
export const sameUpstream = (stored: unknown, upstreamModel: string): boolean =>
  typeof stored === "string" &&
  stored.trim().toLowerCase() === upstreamModel.trim().toLowerCase();

/**
 * What the row under a model priced from AntSeed says about its price: what
 * users pay now and AntSeed's typical rate, or why the fixed prices still
 * apply. `live` is whether the saved model is priced from AntSeed, at this
 * gateway model: the draft may have just turned it on.
 */
export function autoPriceStatus(
  state: AiApiModelPriceState | undefined,
  upstreamModel: string,
  live: boolean,
): { text: string; warn: boolean } {
  if (!live) {
    return {
      text: "Priced from AntSeed as soon as this is saved. The fixed prices above apply until its rates are read.",
      warn: false,
    };
  }
  if (!state || !sameUpstream(state.upstreamModel, upstreamModel)) {
    return {
      text: "Waiting for AntSeed's rates, read four times an hour. The fixed prices above apply until then.",
      warn: false,
    };
  }
  if (!state.listed) {
    return {
      text: `Not on AntSeed's model list${
        state.unlistedSince ? ` since ${formatDateTime(state.unlistedSince)}` : ""
      }: ${state.prices ? "it keeps its last price" : "the fixed prices above apply"}.`,
      warn: true,
    };
  }
  const reference = state.reference;
  const allFree = reference?.sellers === 0;
  const typical =
    !reference || allFree
      ? ""
      : ` AntSeed's typical rate: ${formatRates(reference)}, across ${reference.sellers} seller${
          reference.sellers === 1 ? "" : "s"
        }.`;
  if (!state.prices) {
    return {
      text: allFree
        ? "Every AntSeed seller gives it away right now, so the fixed prices above apply until one charges for it."
        : `Waiting for a paid AntSeed rate; the fixed prices above apply.${typical}`,
      warn: false,
    };
  }
  return {
    text: `Users pay ${formatRates(state.prices)}${
      state.pricedAt ? `, set ${formatDateTime(state.pricedAt)}` : ""
    }.${
      allFree
        ? " Every AntSeed seller gives it away right now, so it keeps its last price."
        : typical
    }`,
    warn: false,
  };
}

/**
 * The badge beside the Wallet's balance while requests are refused for want of
 * money in it: by how much, when the backend says, so support can tell the user
 * exactly what to add. Plain "Short" when it can't tell (or predates the field).
 */
export function walletShortLabel(shortfallUsd: number | null | undefined): string {
  return shortfallUsd && shortfallUsd > 0 ? `Short ${formatUsd(shortfallUsd)}` : "Short";
}
