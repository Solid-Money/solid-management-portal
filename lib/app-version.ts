/**
 * Config → General → Minimum app version: the oldest native build allowed to
 * run on each platform. Below it the app shows only "Update Solid", with a
 * button to the store. Set from here, read by the app at launch.
 */

export type AppPlatform = "ios" | "android";

export interface AppVersionConfig {
  minimum: Record<AppPlatform, string | null>;
}

/** What PATCH /admin/v1/app-version takes: absent keeps a value, null clears it. */
export interface UpdateAppVersion {
  minimumIos?: string | null;
  minimumAndroid?: string | null;
}

export const PLATFORM_LABEL: Record<AppPlatform, string> = {
  ios: "iOS",
  android: "Android",
};

export const STORE_NAME: Record<AppPlatform, string> = {
  ios: "the App Store",
  android: "Google Play",
};

/** Same rule as the backend: `2.2.2`. */
const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

/** A typed minimum: a version, null for none (empty), or why it can't be saved. */
export function parseMinimumInput(
  text: string,
): { ok: true; value: string | null } | { ok: false; message: string } {
  const value = text.trim();
  if (!value) return { ok: true, value: null };
  if (!VERSION.test(value)) {
    return {
      ok: false,
      message: "Use a version like 2.2.2, or leave it empty for no minimum.",
    };
  }
  return { ok: true, value };
}

/** Whether `a` is older than `b` (both `x.y.z`). */
export function isOlderVersion(a: string, b: string): boolean {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i];
  }
  return false;
}

export interface MinimumChange {
  platform: AppPlatform;
  from: string | null;
  to: string | null;
  /** True when more builds are blocked after the change than before. */
  blocksMore: boolean;
}

/**
 * The edits that differ from what is stored, or the reason they can't be
 * saved. `drafts` holds what was typed, per platform; a platform not typed in
 * is left alone.
 */
export function planMinimumChange(
  current: AppVersionConfig,
  drafts: Partial<Record<AppPlatform, string>>,
):
  | { ok: true; changes: MinimumChange[]; update: UpdateAppVersion }
  | { ok: false; platform: AppPlatform; message: string } {
  const changes: MinimumChange[] = [];
  const update: UpdateAppVersion = {};
  for (const platform of ["ios", "android"] as const) {
    const draft = drafts[platform];
    if (draft === undefined) continue;
    const parsed = parseMinimumInput(draft);
    if (!parsed.ok) return { ok: false, platform, message: parsed.message };
    const from = current.minimum[platform];
    const to = parsed.value;
    if (from === to) continue;
    changes.push({
      platform,
      from,
      to,
      blocksMore: to !== null && (from === null || isOlderVersion(from, to)),
    });
    update[platform === "ios" ? "minimumIos" : "minimumAndroid"] = to;
  }
  return { ok: true, changes, update };
}

/**
 * Where reviewed `changes` stand against the minimums stored now: still
 * planned against them (`holds`), already in place (`saved`), or planned
 * against values that have since changed (`moved`). Another admin's save,
 * read while a confirmation is open, can make the reviewed change a
 * different one (lowering a minimum into raising it), so a moved plan is
 * reviewed again rather than saved.
 */
export function planStatus(
  current: AppVersionConfig,
  changes: MinimumChange[],
): "holds" | "saved" | "moved" {
  const stored = (change: MinimumChange) => current.minimum[change.platform];
  if (changes.every((change) => stored(change) === change.from)) return "holds";
  if (changes.every((change) => stored(change) === change.to)) return "saved";
  return "moved";
}

/**
 * A confirmation after the stored minimums are read again, with no save in
 * flight: kept only while its plan holds. Once the stored values differ from
 * what it was planned against, moved or already set to its target by someone
 * else, it is dropped, not just hidden, so a later read that restores the
 * old values can't reopen a review the form may no longer match.
 */
export function reviewAfterRead<R extends { changes: MinimumChange[] }>(
  review: R | null,
  current: AppVersionConfig,
): R | null {
  return review && planStatus(current, review.changes) !== "holds" ? null : review;
}

/** One line for the confirmation: what the change does to which builds. */
export function describeMinimumChange(change: MinimumChange): string {
  const label = PLATFORM_LABEL[change.platform];
  if (change.to === null) {
    return `${label}: no minimum (was ${change.from}). No build is blocked.`;
  }
  return `${label}: ${change.from ?? "none"} → ${change.to}. ${label} builds below ${change.to} show only "Update Solid".`;
}
