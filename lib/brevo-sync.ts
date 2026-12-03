import type {
  BrevoBooleanSetting,
  BrevoContactExclusion,
  BrevoListMapping,
  BrevoListPurpose,
  BrevoListSyncConfig,
  BrevoListSyncPatch,
  BrevoListSyncRunStatus,
} from "@/types/brevo-sync";

/** The on/off rules, in the order the card shows them, with their copy. */
export const BREVO_SYNC_RULES: {
  field: BrevoBooleanSetting;
  label: string;
  description: string;
}[] = [
  {
    field: "syncEnabled",
    label: "Nightly sync",
    description:
      "Every night at 00:00 UTC, add each cohort's eligible addresses to its list and remove everyone else from it.",
  },
  {
    field: "excludeClosedAccounts",
    label: "Leave closed accounts off every list",
    description:
      "People who closed their account, including those who asked us to delete their data, are never emailed.",
  },
  {
    field: "requireMarketingConsent",
    label: "Marketing lists: only users who agreed to marketing",
    description:
      "Users opt in with the checkbox at signup or the Marketing emails switch in the app.",
  },
  {
    field: "includeUsersWithoutConsentRecord",
    label: "Include accounts with no consent record",
    description:
      "Accounts created before the signup checkbox never answered. Leave this off unless compliance has approved emailing them.",
  },
  {
    field: "removeFromListsOnOptOut",
    label: "Remove at once when a user opts out",
    description:
      "When someone turns marketing emails off in the app, take them off every marketing list straight away instead of at the next sync.",
  },
];

export const BREVO_SYNC_FIELD_LABELS: Record<keyof BrevoListSyncConfig, string> =
  {
    ...(Object.fromEntries(
      BREVO_SYNC_RULES.map((rule) => [rule.field, rule.label]),
    ) as Record<BrevoBooleanSetting, string>),
    lists: "Synced lists",
  };

export const BREVO_PURPOSE_LABELS: Record<
  BrevoListPurpose,
  { label: string; description: string }
> = {
  marketing: {
    label: "Marketing",
    description: "Promotions and newsletters: only users who agreed.",
  },
  service: {
    label: "Service",
    description:
      "Account notices everyone must get. Never use for promotions.",
  },
};

export const BREVO_EXCLUSION_LABELS: Record<BrevoContactExclusion, string> = {
  closed: "Closed account",
  noConsent: "Did not agree",
  noConsentRecord: "No consent record",
  noEmail: "No email",
};

/** Brevo list ids are positive 32-bit integers. */
const MAX_LIST_ID = 2_147_483_647;

/** A blank mapping for the "Add list" row. */
export function newMapping(cohortId = ""): BrevoListMapping {
  return { cohortId, listId: 0, purpose: "marketing", enabled: true };
}

/**
 * Problems the server would refuse, keyed by row index, so the form can show
 * them beside the row and keep Preview disabled. The server checks again.
 */
export function brevoMappingErrors(
  lists: BrevoListMapping[],
  knownCohortIds: ReadonlySet<string>,
): Map<number, string> {
  const errors = new Map<number, string>();
  const firstRowForList = new Map<number, number>();
  lists.forEach((mapping, index) => {
    if (!mapping.cohortId) {
      errors.set(index, "Choose the cohort that feeds this list");
      return;
    }
    if (!knownCohortIds.has(mapping.cohortId)) {
      errors.set(index, "This cohort no longer exists");
      return;
    }
    if (
      !Number.isInteger(mapping.listId) ||
      mapping.listId < 1 ||
      mapping.listId > MAX_LIST_ID
    ) {
      errors.set(index, "Enter the Brevo list id (a whole number)");
      return;
    }
    const first = firstRowForList.get(mapping.listId);
    if (first !== undefined) {
      errors.set(
        index,
        `List ${mapping.listId} is already fed by row ${first + 1}; each list needs its own cohort`,
      );
      return;
    }
    firstRowForList.set(mapping.listId, index);
  });
  return errors;
}

/** Only the fields `draft` changes from `saved`; `lists` whole when it changes. */
export function brevoSyncPatch(
  saved: BrevoListSyncConfig,
  draft: BrevoListSyncConfig,
): BrevoListSyncPatch {
  const patch: BrevoListSyncPatch = {};
  for (const { field } of BREVO_SYNC_RULES) {
    if (saved[field] !== draft[field]) patch[field] = draft[field];
  }
  if (!sameLists(saved.lists, draft.lists)) {
    patch.lists = draft.lists.map(({ cohortId, listId, purpose, enabled }) => ({
      cohortId,
      listId,
      purpose,
      enabled,
    }));
  }
  return patch;
}

function sameLists(a: BrevoListMapping[], b: BrevoListMapping[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (mapping, index) =>
        mapping.cohortId === b[index].cohortId &&
        mapping.listId === b[index].listId &&
        mapping.purpose === b[index].purpose &&
        mapping.enabled === b[index].enabled,
    )
  );
}

/** A changed value as the confirm dialog shows it. */
export function describeBrevoSyncValue(
  field: keyof BrevoListSyncConfig,
  value: unknown,
  cohortName: (cohortId: string) => string,
): string {
  if (field !== "lists") return value === true ? "On" : "Off";
  const lists = Array.isArray(value) ? (value as BrevoListMapping[]) : [];
  if (lists.length === 0) return "No lists";
  return lists
    .map(
      (mapping) =>
        `${cohortName(mapping.cohortId)} → list ${mapping.listId} (${BREVO_PURPOSE_LABELS[mapping.purpose].label.toLowerCase()}${mapping.enabled ? "" : ", paused"})`,
    )
    .join("; ");
}

/**
 * How the last run reads on the card. A run still marked running while no
 * run holds the sync was cut off (its pod stopped) and is shown as such.
 */
export function brevoRunState(
  run: BrevoListSyncRunStatus | null,
  running: boolean,
): {
  label: string;
  tone: "success" | "warning" | "danger" | "info" | "muted";
} {
  if (running) return { label: "Running", tone: "info" };
  if (!run) return { label: "Never run", tone: "muted" };
  switch (run.state) {
    case "succeeded":
      return { label: "Succeeded", tone: "success" };
    case "partial":
      return { label: "Partly failed", tone: "warning" };
    case "failed":
      return { label: "Failed", tone: "danger" };
    case "running":
      return { label: "Interrupted", tone: "warning" };
  }
}

/** Total people left off a list, for the impact table. */
export function totalExcluded(
  excluded: Record<BrevoContactExclusion, number>,
): number {
  return Object.values(excluded).reduce((sum, count) => sum + count, 0);
}
