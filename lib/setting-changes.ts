/**
 * What a settings save is about to change, in the words an admin reads.
 *
 * One comparison for every page that reviews before it saves, so "from → to"
 * means the same thing on each: only fields that differ are listed, a list is
 * shown by what was added and removed, and a number typed into a box ("3")
 * is the same as the stored 3.
 */

export interface SettingChange {
  label: string;
  from?: string;
  to?: string;
  added?: string[];
  removed?: string[];
}

const EMPTY = "not set";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isScalar = (value: unknown): boolean =>
  value === null || typeof value !== "object";

/** Words that are not simply their own name with a capital. */
const WORDS: Record<string, string> = {
  ai: "AI",
  api: "API",
  apy: "APY",
  apys: "APYs",
  aml: "AML",
  bps: "bps",
  eth: "ETH",
  eur: "EUR",
  fuse: "FUSE",
  id: "ID",
  kyc: "KYC",
  pct: "%",
  sepa: "SEPA",
  url: "URL",
  usd: "USD",
  usdc: "USDC",
  utc: "UTC",
  v4: "v4",
};

/** "tier1MonthlyCapEur" → "Tier 1 monthly cap EUR". */
export function humanizeSetting(key: string): string {
  const words = key
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .replace(/([a-zA-Z]{3,})(\d)/g, "$1 $2")
    .replace(/[_\-./]+/g, " ")
    .trim()
    .split(/\s+/)
    // A word in capitals is already a name (a country code, say).
    .map((word) => {
      const known = WORDS[word.toLowerCase()];
      if (known) return known;
      return /^[A-Z]{2,}$/.test(word) ? word : word.toLowerCase();
    });
  const text = words.join(" ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** One value as the review shows it. */
export function settingText(value: unknown): string {
  if (value === null || value === undefined || value === "") return EMPTY;
  if (typeof value === "boolean") return value ? "on" : "off";
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return JSON.stringify(value);
}

/** Null, missing and an empty box are all "not set". */
const blank = (value: unknown) =>
  value === null || value === undefined || value === "";

function sameValue(a: unknown, b: unknown): boolean {
  if (blank(a) || blank(b)) return blank(a) && blank(b);
  if (
    (typeof a === "number" && typeof b === "string") ||
    (typeof a === "string" && typeof b === "number")
  ) {
    return Number(a) === Number(b);
  }
  if (isScalar(a) || isScalar(b)) return a === b;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => sameValue(item, b[i]));
  }
  if (isRecord(a) && isRecord(b)) {
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) =>
      sameValue(a[key], b[key]),
    );
  }
  return false;
}

/**
 * The id the entries of two lists are matched by: the first of these that
 * every entry has and no list repeats.
 */
function entryKey(from: unknown[], to: unknown[]): string | null {
  const usable = (items: unknown[], key: string) => {
    const values = items.map((item) => (isRecord(item) ? item[key] : undefined));
    return (
      values.every((value) => typeof value === "string" && value !== "") &&
      new Set(values).size === values.length
    );
  };
  return (
    ["id", "key", "name"].find((key) => usable(from, key) && usable(to, key)) ??
    null
  );
}

export interface SettingChangesOptions {
  /** Field name → the words the page uses for it, at any depth. */
  labels?: Record<string, string>;
  /**
   * How a value reads, by where it sits (["tier1", "apy"]), when the plain
   * reading would mislead: a rate stored as 0.05 and shown as 5%, say. Return
   * undefined to leave a value to the plain reading.
   */
  format?: (path: string[], value: unknown) => string | undefined;
}

interface Place {
  path: string[];
  label: string;
}

/**
 * Every field of `after` that differs from `before`, in the order `after` has
 * them, then any field `after` no longer has. `under` names the section they
 * sit in: "Core" gives "Core › Percentage".
 */
export function settingChanges(
  before: object | null | undefined,
  after: object,
  options: SettingChangesOptions = {},
  under: Place = { path: [], label: "" },
): SettingChange[] {
  const from = (before ?? {}) as Record<string, unknown>;
  const to = after as Record<string, unknown>;
  const fields = [
    ...Object.keys(to),
    ...Object.keys(from).filter((field) => !(field in to)),
  ];
  return fields.flatMap((field) => {
    const name = options.labels?.[field] ?? humanizeSetting(field);
    return valueChanges(from[field], to[field], options, {
      path: [...under.path, field],
      label: under.label ? `${under.label} › ${name}` : name,
    });
  });
}

function valueChanges(
  from: unknown,
  to: unknown,
  options: SettingChangesOptions,
  at: Place,
): SettingChange[] {
  if (sameValue(from, to)) return [];
  const either = blank(to) ? from : to;
  const other = blank(to) ? to : from;
  if (Array.isArray(either) && (Array.isArray(other) || blank(other))) {
    return listChanges(asList(from), asList(to), options, at);
  }
  if (isRecord(either) && (isRecord(other) || blank(other))) {
    return settingChanges(
      isRecord(from) ? from : {},
      isRecord(to) ? to : {},
      options,
      at,
    );
  }
  const read = (value: unknown) =>
    blank(value)
      ? EMPTY
      : (options.format?.(at.path, value) ?? settingText(value));
  return [{ label: at.label, from: read(from), to: read(to) }];
}

const asList = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];

function listChanges(
  from: unknown[],
  to: unknown[],
  options: SettingChangesOptions,
  at: Place,
): SettingChange[] {
  const { label } = at;

  // Plain values: what came and what went.
  if (from.every(isScalar) && to.every(isScalar)) {
    const added = to.filter((item) => !from.some((was) => sameValue(was, item)));
    const removed = from.filter((item) => !to.some((now) => sameValue(now, item)));
    if (added.length || removed.length) {
      return [
        {
          label,
          added: added.map(settingText),
          removed: removed.map(settingText),
        },
      ];
    }
    return [{ label, from: from.join(", "), to: to.join(", ") }];
  }

  // Entries with an id: what changed inside each, then what came and went.
  const key = entryKey(from, to);
  if (key) {
    const byId = (items: unknown[]) =>
      new Map(
        (items as Record<string, unknown>[]).map((item) => [
          item[key] as string,
          item,
        ]),
      );
    const before = byId(from);
    const after = byId(to);
    const nameOf = (id: string, entry: Record<string, unknown>) =>
      [entry.label, entry.title, entry.name].find(
        (value): value is string => typeof value === "string" && value !== "",
      ) ?? id;
    const inside = [...after].flatMap(([id, entry]) => {
      const was = before.get(id);
      return was
        ? settingChanges(was, entry, options, {
            path: [...at.path, id],
            label: `${label} › ${nameOf(id, entry)}`,
          })
        : [];
    });
    const added = [...after]
      .filter(([id]) => !before.has(id))
      .map(([id, entry]) => nameOf(id, entry));
    const removed = [...before]
      .filter(([id]) => !after.has(id))
      .map(([id, entry]) => nameOf(id, entry));
    if (added.length || removed.length) {
      return [...inside, { label, added, removed }];
    }
    if (inside.length) return inside;
    return [{ label, from: "previous order", to: "new order" }];
  }

  return [{ label, from: settingText(from), to: settingText(to) }];
}

/** A setting the dashboard can hold, over its environment and default values. */
interface LayeredSetting {
  name: string;
  label: string;
  effective: string;
  environment: string | null;
  publishedDefault: string | null;
}

/**
 * What saving edits to such settings changes. An edit of null hands the
 * setting back, so it reads as the value it falls back to.
 */
export function layeredSettingChanges(
  settings: LayeredSetting[],
  edits: { name: string; value: string | number | boolean | null | undefined }[],
): SettingChange[] {
  const read = (text: string | null | undefined) =>
    text === "true" || text === "false"
      ? settingText(text === "true")
      : settingText(text);
  return edits.flatMap(({ name, value }) => {
    const setting = settings.find((entry) => entry.name === name);
    if (!setting || value === undefined) return [];
    const from = read(setting.effective);
    if (value !== null) {
      const to = read(String(value));
      return from === to && setting.effective === String(value)
        ? [{ label: setting.label, from, to: `${to} (set here)` }]
        : [{ label: setting.label, from, to }];
    }
    const fallback = setting.environment ?? setting.publishedDefault;
    return [
      {
        label: setting.label,
        from,
        to: `${read(fallback)} (${setting.environment === null ? "the default" : "from the environment"})`,
      },
    ];
  });
}
