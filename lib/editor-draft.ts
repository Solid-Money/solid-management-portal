/**
 * Whether two drafts hold the same inputs, as typed: an editor's draft is a
 * plain object of its inputs' text and choices.
 *
 * This is the comparison for Discard, not for Preview: an emptied or
 * unreadable field parses to nothing and falls back to the saved value, so
 * the parsed settings can match what is saved while the input still shows
 * the error. The draft differs, and Discard must stay available to clear it.
 */
export function sameDraft<T extends object>(a: T, b: T): boolean {
  return same(a, b);
}

function same(a: unknown, b: unknown): boolean {
  if (!isRecord(a) || !isRecord(b)) return a === b;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => key in b && same(a[key], b[key]))
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
