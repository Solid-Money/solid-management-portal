import type {
  AiApiCompanyConfig,
  AiApiModelListConfig,
  AiApiSavingsBasis,
} from "@/types/ai-api";

/**
 * The app's Models card (Figma "AI agents — model list v3"): models split
 * into a Paid and a Free tab, grouped by the company that makes them, each
 * company's best saving on its card. What the dashboard's preview draws is
 * worked out here the way the app works it out, so the preview is what users
 * will see.
 */

/** The request savings are priced on until an operator says otherwise. */
export const DEFAULT_SAVINGS_BASIS: AiApiSavingsBasis = { inputMTok: 1, outputMTok: 1 };

/** As the backend takes them. */
export const SAVINGS_BASIS_MAX_MTOK = 100;
export const COMPANY_NAME_MAX = 40;
export const MAX_INITIALS = 2;

export const EMPTY_MODEL_LIST: AiApiModelListConfig = {
  companies: [],
  paidOrder: [],
  freeOrder: [],
  savingsBasis: DEFAULT_SAVINGS_BASIS,
};

/** Where models with no company go, last on their tab. */
export const OTHER_COMPANY = "Other";

const COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;
const LOGO_HOST_SUFFIX = ".public.blob.vercel-storage.com";

/** A company name as the backend stores it: spaces collapsed, trimmed. */
export const companyName = (value: string | null | undefined): string =>
  (value ?? "").replace(/\s+/g, " ").trim();

/** Names match the models' providers whatever their case. */
export const companyKey = (value: string | null | undefined): string =>
  companyName(value).toLowerCase();

/** The letter shown for a company without a logo or initials of its own. */
export const defaultInitials = (name: string): string =>
  [...companyName(name)][0]?.toUpperCase() ?? "?";

export type ModelListTab = "paid" | "free";

/** A model as the Models card needs it, at the prices it is served at. */
export interface ModelListModel {
  id: string;
  name: string;
  provider?: string | null;
  logoUrl?: string | null;
  inputUsdPerMTok: number;
  outputUsdPerMTok: number;
  officialInputUsdPerMTok?: number | null;
  officialOutputUsdPerMTok?: number | null;
  free: boolean;
  /** AntSeed sellers serving it at the last read; null when unknown. */
  sellers?: number | null;
}

/**
 * How much less than the official price a model costs after cashback, as a
 * whole percent rounded down, on the savings basis. Null without both list
 * prices, for a free model, or when nothing is saved.
 */
export function modelSaving(
  model: ModelListModel,
  cashbackRate: number,
  basis: AiApiSavingsBasis,
): number | null {
  const officialIn = model.officialInputUsdPerMTok;
  const officialOut = model.officialOutputUsdPerMTok;
  if (model.free || !officialIn || !officialOut || officialIn <= 0 || officialOut <= 0) {
    return null;
  }
  const solid = model.inputUsdPerMTok * basis.inputMTok + model.outputUsdPerMTok * basis.outputMTok;
  const official = officialIn * basis.inputMTok + officialOut * basis.outputMTok;
  if (solid <= 0 || official <= 0) return null;
  const rate = Math.min(1, Math.max(0, cashbackRate || 0));
  // The epsilon keeps a float like 0.9399999 from reading as 93%.
  const percent = Math.floor((1 - (solid * (1 - rate)) / official) * 100 + 1e-9);
  return percent > 0 ? percent : null;
}

const cents = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * A per-million-token price as the app writes it: `$1.14` and `$0.05` in
 * cents, `$0.072` in tenths of a cent when needed below $0.10, `$0` for free.
 */
export function formatTokenPrice(usdPerMTok: number | null | undefined): string {
  if (usdPerMTok == null) return "—";
  const value = Math.max(0, usdPerMTok || 0);
  if (value === 0) return "$0";
  const thousandths = Math.round(value * 1000);
  if (thousandths >= 100 || (thousandths >= 10 && thousandths % 10 === 0)) {
    return `$${cents.format(value)}`;
  }
  if (thousandths >= 1) return `$${(thousandths / 1000).toFixed(3)}`;
  return "<$0.001";
}

/** `2 sellers on AntSeed`, or plain `AntSeed` when the count is unknown. */
export const formatSellers = (sellers: number | null | undefined): string =>
  sellers && sellers > 0 ? `${sellers} seller${sellers === 1 ? "" : "s"} on AntSeed` : "AntSeed";

/** `−61%`, with a true minus sign. */
export const formatSaving = (percent: number): string => `−${percent}%`;

const mTok = (value: number) => `${Number(value.toFixed(3))}M`;

/** `1M input + 1M output tokens`, or one side alone when the other is 0. */
export function formatSavingsBasis(basis: AiApiSavingsBasis): string {
  if (basis.outputMTok <= 0) return `${mTok(basis.inputMTok)} input tokens`;
  if (basis.inputMTok <= 0) return `${mTok(basis.outputMTok)} output tokens`;
  return `${mTok(basis.inputMTok)} input + ${mTok(basis.outputMTok)} output tokens`;
}

export interface CompanyGroup<M extends ModelListModel = ModelListModel> {
  key: string;
  name: string;
  logoUrl: string | null;
  color: string | null;
  initials: string;
  models: M[];
  /** The best saving of its models, for the card's "up to −61%". */
  bestSaving: number | null;
}

/**
 * One tab's companies, in the order the app shows them: the tab's order
 * first, then every other company as its first model comes in `models`
 * (most used first), and models with no company last, under "Other".
 * Within a company, models keep the order they came in.
 */
export function companyGroups<M extends ModelListModel>(
  models: readonly M[],
  layout: AiApiModelListConfig,
  tab: ModelListTab,
  cashbackRate: number,
): CompanyGroup<M>[] {
  const configs = new Map<string, AiApiCompanyConfig>(
    layout.companies.map((company) => [companyKey(company.name), company]),
  );
  const groups = new Map<string, CompanyGroup<M>>();
  for (const model of models) {
    if (model.free !== (tab === "free")) continue;
    const key = companyKey(model.provider);
    let group = groups.get(key);
    if (!group) {
      const config = configs.get(key);
      const name = key ? config?.name ?? companyName(model.provider) : OTHER_COMPANY;
      group = {
        key,
        name,
        logoUrl: config?.logoUrl ?? null,
        color: config?.color ?? null,
        initials: config?.initials ?? defaultInitials(name),
        models: [],
        bestSaving: null,
      };
      groups.set(key, group);
    }
    group.models.push(model);
    // A company without a logo of its own wears its first model's that has one.
    if (!configs.get(key)?.logoUrl && !group.logoUrl && model.logoUrl) {
      group.logoUrl = model.logoUrl;
    }
    const saving = modelSaving(model, cashbackRate, layout.savingsBasis);
    if (saving !== null && (group.bestSaving === null || saving > group.bestSaving)) {
      group.bestSaving = saving;
    }
  }

  const order = (tab === "free" ? layout.freeOrder : layout.paidOrder).map(companyKey);
  const rank = (key: string) => {
    if (!key) return Number.MAX_SAFE_INTEGER;
    const index = order.indexOf(key);
    return index === -1 ? order.length : index;
  };
  // Stable: companies not in the order keep the order they first came in.
  return [...groups.values()]
    .map((group, index) => ({ group, index }))
    .sort((a, b) => rank(a.group.key) - rank(b.group.key) || a.index - b.index)
    .map(({ group }) => group);
}

/** `12 models` on the Paid tab, `4 free models` and `1 free model` on the Free one. */
export const formatModelCount = (count: number, tab: ModelListTab): string =>
  `${count} ${tab === "free" ? "free " : ""}model${count === 1 ? "" : "s"}`;

/** A company as the dashboard edits it: every field as typed. */
export interface CompanyDraft {
  name: string;
  logoUrl: string;
  color: string;
  initials: string;
}

export interface ModelListDraft {
  companies: CompanyDraft[];
  paidOrder: string[];
  freeOrder: string[];
  inputMTok: string;
  outputMTok: string;
}

export function toModelListDraft(config: AiApiModelListConfig | undefined): ModelListDraft {
  const layout = config ?? EMPTY_MODEL_LIST;
  return {
    companies: layout.companies.map((company) => ({
      name: company.name,
      logoUrl: company.logoUrl ?? "",
      color: company.color ?? "",
      initials: company.initials ?? "",
    })),
    paidOrder: [...layout.paidOrder],
    freeOrder: [...layout.freeOrder],
    inputMTok: String(layout.savingsBasis.inputMTok),
    outputMTok: String(layout.savingsBasis.outputMTok),
  };
}

const isLogoUrl = (value: string) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.endsWith(LOGO_HOST_SUFFIX);
  } catch {
    return false;
  }
};

const basisValue = (text: string): number | null => {
  if (text.trim() === "") return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 && value <= SAVINGS_BASIS_MAX_MTOK ? value : null;
};

/**
 * The layout to save, or what is wrong with the draft, checked the way the
 * backend checks it. A company with nothing set is left out: it looks the
 * same either way.
 */
export function parseModelListDraft(
  draft: ModelListDraft,
): { config: AiApiModelListConfig } | { error: string } {
  const companies: AiApiCompanyConfig[] = [];
  const seen = new Set<string>();
  for (const company of draft.companies) {
    const name = companyName(company.name);
    if (!name || name.length > COMPANY_NAME_MAX) {
      return { error: `Company names are 1 to ${COMPANY_NAME_MAX} characters` };
    }
    if (seen.has(companyKey(name))) return { error: `${name} is listed twice` };
    seen.add(companyKey(name));
    const logoUrl = company.logoUrl.trim();
    const color = company.color.trim();
    const initials = company.initials.trim();
    if (logoUrl && !isLogoUrl(logoUrl)) {
      return { error: `${name}: upload the logo from this page` };
    }
    if (color && !COLOR_PATTERN.test(color)) {
      return { error: `${name}: the colour must be a hex colour like #D97757` };
    }
    if (initials && ([...initials].length > MAX_INITIALS || /\s/.test(initials))) {
      return { error: `${name}: initials are 1 or 2 characters, no spaces` };
    }
    if (!logoUrl && !color && !initials) continue;
    companies.push({
      name,
      ...(logoUrl ? { logoUrl } : {}),
      ...(color ? { color: color.toUpperCase() } : {}),
      ...(initials ? { initials } : {}),
    });
  }

  const inputMTok = basisValue(draft.inputMTok);
  const outputMTok = basisValue(draft.outputMTok);
  if (inputMTok === null || outputMTok === null) {
    return {
      error: `Savings are compared on 0 to ${SAVINGS_BASIS_MAX_MTOK} million input and output tokens`,
    };
  }
  if (inputMTok + outputMTok <= 0) {
    return { error: "Savings need some input or output tokens to compare on" };
  }

  const order = (names: string[]) => {
    const keys = new Set<string>();
    return names
      .map(companyName)
      .filter((name) => name && !keys.has(companyKey(name)) && keys.add(companyKey(name)));
  };

  return {
    config: {
      companies,
      paidOrder: order(draft.paidOrder),
      freeOrder: order(draft.freeOrder),
      savingsBasis: { inputMTok, outputMTok },
    },
  };
}

/** Whether two layouts save the same, field for field. */
export const sameModelList = (a: AiApiModelListConfig, b: AiApiModelListConfig): boolean =>
  JSON.stringify(a) === JSON.stringify(b);
