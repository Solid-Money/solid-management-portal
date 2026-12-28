import type {
  AiApiModelStatus,
  AiApiRoutingField,
  AiApiRoutingFieldSpec,
  AiApiRoutingSettings,
} from "@/types/ai-api";

/** Fields edited as a percentage and stored as a fraction (0.95 is 95%). */
export const PERCENT_FIELDS: ReadonlySet<AiApiRoutingField> = new Set([
  "minSuccessRate",
]);

export const ROUTING_GROUPS: {
  group: AiApiRoutingFieldSpec["group"];
  title: string;
}[] = [
  { group: "limits", title: "Limits" },
  { group: "sellers", title: "Seller routing" },
];

/** The routing editor's inputs as typed: text for numbers, on/off for switches. */
export type RoutingDraft = Record<AiApiRoutingField, string | boolean>;

/** Up to 4 decimals, without float noise such as 95.00000000000001. */
function round(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

export function draftFrom(
  settings: AiApiRoutingSettings,
  fields: AiApiRoutingFieldSpec[],
): RoutingDraft {
  const draft = {} as RoutingDraft;
  for (const spec of fields) {
    const value = settings[spec.field];
    draft[spec.field] =
      typeof value === "boolean"
        ? value
        : PERCENT_FIELDS.has(spec.field)
          ? String(round(value * 100))
          : String(value);
  }
  return draft;
}

/** A field's value in words, with its unit: "95%", "30 minutes", "On". */
export function describeRoutingValue(
  field: AiApiRoutingField,
  value: number | boolean,
  unit?: string,
): string {
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (PERCENT_FIELDS.has(field)) return `${round(value * 100)}%`;
  if (field === "freeRequestsPerDay" && value === 0) return "No daily cap";
  return unit ? `${value.toLocaleString()} ${unit}` : value.toLocaleString();
}

/** Parses one input against its spec: the value, or why it is refused. */
export function parseRoutingField(
  spec: AiApiRoutingFieldSpec,
  raw: string | boolean,
): { value: number | boolean } | { error: string } {
  if (spec.kind === "boolean") return { value: raw === true };
  const text = String(raw).trim();
  const percent = PERCENT_FIELDS.has(spec.field);
  const min =
    spec.min === undefined ? undefined : percent ? spec.min * 100 : spec.min;
  const max =
    spec.max === undefined ? undefined : percent ? spec.max * 100 : spec.max;
  const range =
    min !== undefined && max !== undefined
      ? `From ${min.toLocaleString()} to ${max.toLocaleString()}${percent ? "%" : ""}`
      : "A number";
  if (!/^-?\d+(\.\d+)?$/.test(text)) return { error: range };
  const n = Number(text);
  if ((min !== undefined && n < min) || (max !== undefined && n > max)) {
    return { error: range };
  }
  if (spec.kind === "integer" && !Number.isInteger(n)) {
    return { error: `${range}, a whole number` };
  }
  // A percentage is stored to 4 places of its fraction: refuse what would be
  // rounded rather than save something other than what was typed.
  if (percent && (text.split(".")[1]?.length ?? 0) > PERCENT_DECIMALS) {
    return { error: `${range}, at most ${PERCENT_DECIMALS} decimals` };
  }
  return { value: percent ? round(n / 100) : n };
}

const PERCENT_DECIMALS = 2;

/**
 * The inputs the admin has typed in or switched, by field. A field is in it
 * once touched, whatever its value: typing back what was saved when editing
 * began is still an edit, and is kept over a save made elsewhere since.
 */
export type RoutingEdits = Partial<RoutingDraft>;

/**
 * The draft the editor shows: the admin's own edits over `saved`, the draft
 * as saved now. A field they left alone follows a save made elsewhere
 * meanwhile, so Preview never writes an older value back over it.
 */
export function mergeRoutingDraft(
  saved: RoutingDraft,
  edits: RoutingEdits | null,
): RoutingDraft {
  if (!edits) return saved;
  const merged = { ...saved };
  for (const field of Object.keys(edits) as AiApiRoutingField[]) {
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
  saved: RoutingDraft,
  edits: RoutingEdits | null,
  base: RoutingDraft | null,
): { changed: AiApiRoutingField[]; overridden: AiApiRoutingField[] } {
  if (!edits || !base) return { changed: [], overridden: [] };
  const changed = (Object.keys(saved) as AiApiRoutingField[]).filter(
    (field) => field in base && saved[field] !== base[field],
  );
  const overridden = changed.filter(
    (field) => edits[field] !== undefined && edits[field] !== saved[field],
  );
  return { changed, overridden };
}

/**
 * The settings a draft asks for, each refused input's reason, and whether
 * anything differs from what runs now. A refused input keeps its current
 * value in `settings`, so Preview stays off until it is fixed.
 */
export function parseRoutingDraft(
  draft: RoutingDraft,
  fields: AiApiRoutingFieldSpec[],
  current: AiApiRoutingSettings,
): {
  settings: AiApiRoutingSettings;
  errors: Partial<Record<AiApiRoutingField, string>>;
  dirty: boolean;
} {
  const errors: Partial<Record<AiApiRoutingField, string>> = {};
  const settings: AiApiRoutingSettings = { ...current };
  for (const spec of fields) {
    const result = parseRoutingField(spec, draft[spec.field]);
    if ("error" in result) errors[spec.field] = result.error;
    // The spec's kind matches the field's type: a number or a switch.
    else Object.assign(settings, { [spec.field]: result.value });
  }
  const dirty = fields.some(
    (spec) => settings[spec.field] !== current[spec.field],
  );
  return { settings, errors, dirty };
}

export type ModelStatusFilter =
  | "all"
  | "served"
  | "hidden"
  | "grace"
  | "off"
  | "discovered";

export const MODEL_STATUS_FILTERS: {
  value: ModelStatusFilter;
  label: string;
}[] = [
  { value: "all", label: "All" },
  { value: "served", label: "Served" },
  { value: "hidden", label: "Hidden" },
  { value: "grace", label: "In grace" },
  { value: "off", label: "Off" },
  { value: "discovered", label: "Discovered" },
];

export function matchesStatusFilter(
  model: Pick<AiApiModelStatus, "state" | "inGrace" | "source">,
  filter: ModelStatusFilter,
): boolean {
  switch (filter) {
    case "all":
      return true;
    case "grace":
      return model.inGrace;
    case "discovered":
      return model.source === "discovered";
    default:
      return model.state === filter;
  }
}

/** A price per million tokens: "Free", "$0.15", "$0.075", or "—" when unknown. */
export function perMillion(value: number | null): string {
  if (value === null) return "—";
  if (value === 0) return "Free";
  return `$${Number(value.toFixed(4))}`;
}

/** "just now", "40s ago", "12m ago", "3h ago". */
export function timeAgo(iso: string, now: number): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (seconds < 5) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  return `${Math.floor(seconds / 3600)}h ago`;
}

/** "in 40s", "in 12m", or "now" once passed. */
export function timeUntil(iso: string, now: number): string {
  const seconds = Math.round((Date.parse(iso) - now) / 1000);
  if (seconds <= 0) return "now";
  if (seconds < 60) return `in ${seconds}s`;
  return `in ${Math.ceil(seconds / 60)}m`;
}
