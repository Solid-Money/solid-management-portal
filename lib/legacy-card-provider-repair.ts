import type {
  LegacyCardProviderCategory,
  LegacyCardProviderRepairBounds,
  LegacyCardProviderRepairOptions,
  RepairableLegacyCardProviderCategory,
} from "@/types";

/** Every kind of legacy row, in the order the server lists and writes them. */
export const LEGACY_CARD_PROVIDER_CATEGORIES: LegacyCardProviderCategory[] = [
  "bridge",
  "rain",
  "unidentified",
];

export const REPAIRABLE_CATEGORIES: RepairableLegacyCardProviderCategory[] = [
  "bridge",
  "rain",
];

/** How each kind of row reads on the page. */
export const CATEGORY_COPY: Record<
  LegacyCardProviderCategory,
  { title: string; description: string }
> = {
  bridge: {
    title: "bridge.xyz cards",
    description:
      "Only a bridge.xyz customer id. Card routing already reads these as the retired Bridge programme; the database still reads them as nothing, so card revenue counts them as Rain. A run writes bridge.",
  },
  rain: {
    title: "Rain cards from before the field existed",
    description:
      "A Rain consumer id and no stored provider. Every reader already treats them as Rain, so a run only writes down what is already assumed: rain.",
  },
  unidentified: {
    title: "No issuer id",
    description:
      "Neither id, so nothing says which issuer they came from. No card screen finds them. Listed for review; never written.",
  },
};

/** What the admin typed, before it is checked. */
export interface LegacyCardProviderRepairForm {
  categories: RepairableLegacyCardProviderCategory[];
  limit: string;
  batchSize: string;
  /** User ids separated by spaces, commas or new lines; empty for everyone. */
  userIds: string;
}

const OBJECT_ID = /^[a-f0-9]{24}$/;

/**
 * User ids out of a pasted list: split on spaces, commas and new lines,
 * lower-cased and de-duplicated, with anything that is not a user id set
 * aside so it can be shown rather than silently dropped.
 */
export function parseUserIds(text: string): {
  ids: string[];
  invalid: string[];
} {
  const tokens = text
    .split(/[\s,;]+/)
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);
  const ids: string[] = [];
  const invalid: string[] = [];
  for (const token of new Set(tokens)) {
    (OBJECT_ID.test(token) ? ids : invalid).push(token);
  }
  return { ids, invalid };
}

function wholeNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  return Number(trimmed);
}

/** Why the form cannot be previewed yet; empty when it can. */
export function formErrors(
  form: LegacyCardProviderRepairForm,
  bounds: LegacyCardProviderRepairBounds,
): string[] {
  const errors: string[] = [];
  if (form.categories.length === 0) {
    errors.push("Choose at least one kind of row to repair.");
  }
  for (const [label, value, bound] of [
    ["Rows per run", form.limit, bounds.limit],
    ["Batch size", form.batchSize, bounds.batchSize],
  ] as const) {
    const number = wholeNumber(value);
    if (number === null || number < bound.min || number > bound.max) {
      errors.push(
        `${label} must be a whole number from ${bound.min} to ${bound.max}.`,
      );
    }
  }
  const { ids, invalid } = parseUserIds(form.userIds);
  if (invalid.length > 0) {
    errors.push(
      `Not a user id: ${invalid.slice(0, 3).join(", ")}${
        invalid.length > 3 ? ` and ${invalid.length - 3} more` : ""
      }.`,
    );
  }
  if (ids.length > bounds.userIds.max) {
    errors.push(`At most ${bounds.userIds.max} user ids per run.`);
  }
  return errors;
}

/** The request for a valid form. Check {@link formErrors} first. */
export function toRepairOptions(
  form: LegacyCardProviderRepairForm,
): LegacyCardProviderRepairOptions {
  return {
    categories: REPAIRABLE_CATEGORIES.filter((category) =>
      form.categories.includes(category),
    ),
    limit: Number(form.limit.trim()),
    batchSize: Number(form.batchSize.trim()),
    userIds: parseUserIds(form.userIds).ids,
  };
}

/**
 * Whether the form still asks for what was previewed. Confirm sends the
 * previewed settings, so an edit after the preview must send the admin back
 * to Preview rather than run something they have not seen.
 */
export function sameOptions(
  a: LegacyCardProviderRepairOptions,
  b: LegacyCardProviderRepairOptions,
): boolean {
  const ids = (options: LegacyCardProviderRepairOptions) =>
    [...options.userIds].sort().join(",");
  return (
    a.limit === b.limit &&
    a.batchSize === b.batchSize &&
    a.categories.join(",") === b.categories.join(",") &&
    ids(a) === ids(b)
  );
}

/** "212 active · 80 frozen", largest first. */
export function describeStatuses(byStatus: Record<string, number>): string {
  const entries = Object.entries(byStatus).filter(([, n]) => n > 0);
  if (entries.length === 0) return "none";
  return entries
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .map(([status, n]) => `${n.toLocaleString("en-US")} ${status}`)
    .join(" · ");
}

/** "bridge 292, rain 0" for a run's written counts. */
export function describeCounts(
  counts: Partial<Record<string, number>>,
): string {
  const entries = REPAIRABLE_CATEGORIES.flatMap((category) => {
    const value = counts[category];
    return value === undefined
      ? []
      : [`${category} ${value.toLocaleString("en-US")}`];
  });
  return entries.length > 0 ? entries.join(", ") : "nothing";
}
