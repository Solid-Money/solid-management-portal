import type {
  AiApiAgentId,
  AiApiAgentOnboardingField,
  AiApiAgentOnboardingFieldSpec,
  AiApiAgentOnboardingSettings,
  AiApiAgentOption,
  AiApiAgentStatsRow,
} from "@/types/ai-api";
import { formatNumber, formatUsd } from "@/lib/utils";

export const AGENT_ONBOARDING_GROUPS: {
  group: AiApiAgentOnboardingFieldSpec["group"];
  title: string;
}[] = [
  { group: "card", title: "Card and setup file" },
  { group: "models", title: "Models in the setup" },
  { group: "sign-in", title: "Agent sign-in" },
  { group: "connector", title: "ChatGPT and Claude connector" },
];

/**
 * One input as the admin left it: text for numbers, words and number lists,
 * on/off for switches, the picked agents in order for the agent list.
 */
export type AgentOnboardingInput = string | boolean | AiApiAgentId[];

/** The editor's inputs, by field. */
export type AgentOnboardingDraft = Record<
  AiApiAgentOnboardingField,
  AgentOnboardingInput
>;

/**
 * The inputs the admin has touched, by field. A field is in it once touched,
 * whatever its value: typing back what was saved when editing began is still
 * an edit, and is kept over a save made elsewhere since.
 */
export type AgentOnboardingEdits = Partial<AgentOnboardingDraft>;

/** Whether two inputs or values are the same: lists item by item. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => item === b[i]);
  }
  return a === b;
}

export function draftFrom(
  settings: AiApiAgentOnboardingSettings,
  fields: AiApiAgentOnboardingFieldSpec[],
): AgentOnboardingDraft {
  const draft = {} as AgentOnboardingDraft;
  for (const spec of fields) {
    const value: unknown = settings[spec.field];
    switch (spec.kind) {
      case "boolean":
        draft[spec.field] = value === true;
        break;
      case "agents":
        draft[spec.field] = Array.isArray(value) ? [...value] : [];
        break;
      case "numbers":
        draft[spec.field] = Array.isArray(value) ? value.join(", ") : "";
        break;
      default:
        draft[spec.field] =
          typeof value === "string" || typeof value === "number"
            ? String(value)
            : "";
    }
  }
  return draft;
}

const NUMBER = /^-?\d+(\.\d+)?$/;

/** Money is kept to the cent: more decimals are refused, not rounded. */
const USD_DECIMALS = 2;

const plain = (n: number) => formatNumber(n, 4, 0);

function rangeOf(spec: AiApiAgentOnboardingFieldSpec): string | null {
  return spec.min !== undefined && spec.max !== undefined
    ? `from ${plain(spec.min)} to ${plain(spec.max)}`
    : null;
}

/** One typed number against the spec's range: the number, or why not. */
function parseNumber(
  text: string,
  spec: AiApiAgentOnboardingFieldSpec,
  whole: boolean,
): { value: number } | { error: "number" | "range" | "whole" | "decimals" } {
  if (!NUMBER.test(text)) return { error: "number" };
  const n = Number(text);
  if (
    (spec.min !== undefined && n < spec.min) ||
    (spec.max !== undefined && n > spec.max)
  ) {
    return { error: "range" };
  }
  if (whole && !Number.isInteger(n)) return { error: "whole" };
  if (spec.unit === "USD" && (text.split(".")[1]?.length ?? 0) > USD_DECIMALS) {
    return { error: "decimals" };
  }
  return { value: n };
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** How many items a list takes, in words: "1 to 6", "at least 1". */
function countRange(spec: AiApiAgentOnboardingFieldSpec): string {
  const { minItems: min, maxItems: max } = spec;
  if (min !== undefined && max !== undefined) return `${min} to ${max}`;
  if (min !== undefined) return `at least ${min}`;
  if (max !== undefined) return `at most ${max}`;
  return "any number of";
}

/** Splits a typed list on commas and spaces: "5, 10 25," is 5, 10 and 25. */
export function splitNumbers(raw: string): string[] {
  return raw
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

/** Parses one input against its spec: the value, or why it is refused. */
export function parseAgentOnboardingField(
  spec: AiApiAgentOnboardingFieldSpec,
  raw: AgentOnboardingInput,
): { value: unknown } | { error: string } {
  switch (spec.kind) {
    case "boolean":
      return { value: raw === true };

    case "integer":
    case "number": {
      const range = rangeOf(spec);
      const result = parseNumber(
        String(raw).trim(),
        spec,
        spec.kind === "integer",
      );
      if ("value" in result) return result;
      const base = range ? capitalize(range) : "A number";
      if (result.error === "whole") return { error: `${base}, a whole number` };
      if (result.error === "decimals") {
        return { error: `${base}, at most ${USD_DECIMALS} decimals` };
      }
      return { error: base };
    }

    case "text":
    case "textarea": {
      const text = typeof raw === "string" ? raw.trim() : "";
      if (spec.maxLength !== undefined && text.length > spec.maxLength) {
        return { error: `At most ${plain(spec.maxLength)} characters` };
      }
      return { value: text };
    }

    case "numbers": {
      const items = splitNumbers(typeof raw === "string" ? raw : "");
      const range = rangeOf(spec);
      const values: number[] = [];
      for (const item of items) {
        const result = parseNumber(item, spec, false);
        if ("value" in result) {
          values.push(result.value);
          continue;
        }
        if (result.error === "number") {
          return { error: `“${item}” is not a number` };
        }
        if (result.error === "decimals") {
          return { error: `${item}: at most ${USD_DECIMALS} decimals` };
        }
        return { error: range ? `${item}: each ${range}` : `${item} is out of range` };
      }
      if (
        (spec.minItems !== undefined && values.length < spec.minItems) ||
        (spec.maxItems !== undefined && values.length > spec.maxItems)
      ) {
        return { error: `${capitalize(countRange(spec))} values` };
      }
      if (values.some((value, i) => i > 0 && value <= values[i - 1])) {
        return { error: "Smallest first, no repeats" };
      }
      return { value: values };
    }

    case "agents": {
      const picked = Array.isArray(raw) ? raw : [];
      if (spec.minItems !== undefined && picked.length < spec.minItems) {
        return { error: `Pick at least ${spec.minItems}` };
      }
      if (spec.maxItems !== undefined && picked.length > spec.maxItems) {
        return { error: `Pick at most ${spec.maxItems}` };
      }
      return { value: [...picked] };
    }
  }
}

/**
 * The draft the editor shows: the admin's own edits over `saved`, the draft
 * as saved now. A field they left alone follows a save made elsewhere
 * meanwhile, so Preview never writes an older value back over it.
 */
export function mergeAgentOnboardingDraft(
  saved: AgentOnboardingDraft,
  edits: AgentOnboardingEdits | null,
): AgentOnboardingDraft {
  if (!edits) return saved;
  const merged = { ...saved };
  for (const field of Object.keys(edits) as AiApiAgentOnboardingField[]) {
    const value = edits[field];
    if (field in saved && value !== undefined) merged[field] = value;
  }
  return merged;
}

/**
 * The fields saved elsewhere since editing began (`base`, the draft as saved
 * then), and those of them the admin set to something else, whose value the
 * editor keeps.
 */
export function savedSinceEditing(
  saved: AgentOnboardingDraft,
  edits: AgentOnboardingEdits | null,
  base: AgentOnboardingDraft | null,
): {
  changed: AiApiAgentOnboardingField[];
  overridden: AiApiAgentOnboardingField[];
} {
  if (!edits || !base) return { changed: [], overridden: [] };
  const changed = (Object.keys(saved) as AiApiAgentOnboardingField[]).filter(
    (field) => field in base && !sameValue(saved[field], base[field]),
  );
  const overridden = changed.filter(
    (field) =>
      edits[field] !== undefined && !sameValue(edits[field], saved[field]),
  );
  return { changed, overridden };
}

/**
 * The settings a draft asks for, each refused input's reason, and whether
 * anything differs from what runs now. A refused input keeps its current
 * value in `settings`, so Preview stays off until it is fixed.
 */
export function parseAgentOnboardingDraft(
  draft: AgentOnboardingDraft,
  fields: AiApiAgentOnboardingFieldSpec[],
  current: AiApiAgentOnboardingSettings,
): {
  settings: AiApiAgentOnboardingSettings;
  errors: Partial<Record<AiApiAgentOnboardingField, string>>;
  dirty: boolean;
} {
  const errors: Partial<Record<AiApiAgentOnboardingField, string>> = {};
  // A parsed list is a new array: `current`'s are never written to.
  const settings: AiApiAgentOnboardingSettings = { ...current };
  for (const spec of fields) {
    if (!(spec.field in draft)) continue;
    const result = parseAgentOnboardingField(spec, draft[spec.field]);
    if ("error" in result) errors[spec.field] = result.error;
    // The spec's kind matches the field's type.
    else Object.assign(settings, { [spec.field]: result.value });
  }
  const dirty = fields.some(
    (spec) => !sameValue(settings[spec.field], current[spec.field]),
  );
  return { settings, errors, dirty };
}

/** A dollar amount without cents when it is whole: "$10", "$12.50". */
export function formatSettingUsd(value: number): string {
  return formatUsd(value, Number.isInteger(value) ? 0 : 2);
}

/**
 * A value in words, with its unit: "On", "15 minutes", "$10", "Claude Code,
 * Codex", "Empty". Lists of agents use their labels.
 */
export function describeAgentOnboardingValue(
  value: unknown,
  options: { unit?: string; agentLabels?: Record<string, string> } = {},
): string {
  const { unit, agentLabels } = options;
  if (value === null || value === undefined) return "—";
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (typeof value === "number") {
    if (unit === "USD") return formatSettingUsd(value);
    return unit ? `${plain(value)} ${unit}` : plain(value);
  }
  if (typeof value === "string") return value === "" ? "Empty" : value;
  if (Array.isArray(value)) {
    if (value.length === 0) return "None";
    if (value.every((item) => typeof item === "number")) {
      if (unit === "USD") return value.map(formatSettingUsd).join(", ");
      const list = value.map(plain).join(", ");
      return unit ? `${list} ${unit}` : list;
    }
    return value
      .map((item) =>
        typeof item === "string" ? (agentLabels?.[item] ?? item) : String(item),
      )
      .join(", ");
  }
  return JSON.stringify(value);
}

/** Text cut to `max` characters, with whether anything was cut. */
export function clipText(
  text: string,
  max: number,
): { text: string; clipped: boolean } {
  if (text.length <= max) return { text, clipped: false };
  return { text: `${text.slice(0, max).trimEnd()}…`, clipped: true };
}

/** Picks an agent at the end of the list, or takes it off. */
export function toggleAgent(
  picked: AiApiAgentId[],
  id: AiApiAgentId,
): AiApiAgentId[] {
  return picked.includes(id)
    ? picked.filter((item) => item !== id)
    : [...picked, id];
}

/** Moves the agent at `index` one place up (-1) or down (1). */
export function moveAgent(
  picked: AiApiAgentId[],
  index: number,
  delta: -1 | 1,
): AiApiAgentId[] {
  const target = index + delta;
  if (index < 0 || index >= picked.length) return picked;
  if (target < 0 || target >= picked.length) return picked;
  const next = [...picked];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export interface AgentRow {
  id: AiApiAgentId;
  label: string;
  /** Null for an id the server no longer offers. */
  kind: AiApiAgentOption["kind"] | null;
  /** Where it sits in the picker, or null when not picked. */
  position: number | null;
}

/** The picked agents in their order, then the rest as the server offers them. */
export function agentRows(
  picked: AiApiAgentId[],
  options: AiApiAgentOption[],
): AgentRow[] {
  const byId = new Map(options.map((option) => [option.id, option]));
  const rows: AgentRow[] = picked.map((id, position) => ({
    id,
    label: byId.get(id)?.label ?? id,
    kind: byId.get(id)?.kind ?? null,
    position,
  }));
  for (const option of options) {
    if (!picked.includes(option.id)) {
      rows.push({
        id: option.id,
        label: option.label,
        kind: option.kind,
        position: null,
      });
    }
  }
  return rows;
}

export const AGENT_STATS_DAYS = [7, 30, 90] as const;
export type AgentStatsDays = (typeof AGENT_STATS_DAYS)[number];

/** Each count in the stats, in funnel order: its tile label and column. */
export const AGENT_STATS_COLUMNS: {
  key: keyof AiApiAgentStatsRow;
  label: string;
  column: string;
}[] = [
  { key: "setupFileReads", label: "Setup file reads", column: "Reads" },
  { key: "signInsStarted", label: "Sign-ins started", column: "Started" },
  { key: "signInsApproved", label: "Approved", column: "Approved" },
  { key: "keysClaimed", label: "Keys claimed", column: "Keys" },
  {
    key: "connectorsConnected",
    label: "Connectors connected",
    column: "Connectors",
  },
  { key: "newAccounts", label: "New accounts", column: "New accounts" },
  {
    key: "accountsWithRequests",
    label: "Accounts with requests",
    column: "With requests",
  },
  { key: "payingAccounts", label: "Paying accounts", column: "Paying" },
  { key: "paidUsd", label: "Paid", column: "Paid" },
];

export function formatAgentStat(
  key: keyof AiApiAgentStatsRow,
  value: number,
): string {
  return key === "paidUsd" ? formatUsd(value) : plain(value);
}

/** `part` as a whole percent of `whole`, or null when there is no whole. */
export function shareOf(part: number, whole: number): string | null {
  if (!(whole > 0)) return null;
  return `${Math.round((part / whole) * 100)}%`;
}
