import type {
  BusinessPreorderSettings,
  BusinessPreorderSettingsField,
  BusinessPreorderStatus,
} from "@/types/business-preorders";

export const BUSINESS_PREORDER_STATUS: Record<
  BusinessPreorderStatus,
  {
    label: string;
    variant: "info" | "success" | "muted";
    description: string;
  }
> = {
  paid: {
    label: "Paid",
    variant: "info",
    description: "Paid; company details not sent yet",
  },
  details_submitted: {
    label: "Details sent",
    variant: "success",
    description: "Paid, with the company details sent",
  },
  refunded: {
    label: "Refunded",
    variant: "muted",
    description: "Refunded; its revenue is voided",
  },
};

export const BUSINESS_PREORDER_STATUSES = Object.keys(
  BUSINESS_PREORDER_STATUS,
) as BusinessPreorderStatus[];

type FieldKind = "switch" | "usd" | "text" | "date" | "integer" | "lines";

/** How each setting is edited on the page, in the order it is shown. */
export const BUSINESS_PREORDER_SETTING_FIELDS: Array<{
  field: BusinessPreorderSettingsField;
  label: string;
  kind: FieldKind;
  help: string;
  placeholder?: string;
}> = [
  {
    field: "enabled",
    label: "Offer pre-orders",
    kind: "switch",
    help: "On: every user can pre-order in the app. Off: only the testers below.",
  },
  {
    field: "priceUsd",
    label: "Pre-order price",
    kind: "usd",
    help: "What a user pays now, in USD. A payment sent before a change is still credited at the price it was sent at, however late it is confirmed.",
  },
  {
    field: "priceChangeGraceMinutes",
    label: "Old price accepted after a change (minutes)",
    kind: "integer",
    help: "For this many minutes after the price changes, a payment of the old price is still accepted, so someone shown it just before the change is not asked to pay again. 0 to 1440; 0 accepts none sent after the change.",
  },
  {
    field: "regularPriceUsd",
    label: "Regular price",
    kind: "usd",
    help: "Shown struck through next to the price. Set it to the price to show no discount.",
  },
  {
    field: "launchLabel",
    label: "Launch",
    kind: "text",
    help: "When business accounts open, as the app and the email say it.",
    placeholder: "Q1 2027",
  },
  {
    field: "refundDeadline",
    label: "Refund deadline",
    kind: "date",
    help: "The last day a pre-order can be refunded. Sent in the confirmation email.",
  },
  {
    field: "confirmationTemplateId",
    label: "Confirmation email",
    kind: "integer",
    help: "The Brevo template sent once a payment is credited. 0 sends none.",
  },
  {
    field: "monthlyVolumeOptions",
    label: "Monthly volume choices",
    kind: "lines",
    help: "The choices for “Expected monthly volume” in the company form, one per line.",
  },
  {
    field: "testerUsernames",
    label: "Testers",
    kind: "lines",
    help: "Usernames who can pre-order while it is off, one per line or comma-separated.",
    placeholder: "username",
  },
];

/** What an admin has typed, per setting, before it is previewed. */
export type BusinessPreorderDraft = Partial<
  Record<BusinessPreorderSettingsField, string | boolean>
>;

/** A setting as its input shows it. */
export function settingInputValue(
  settings: BusinessPreorderSettings,
  field: BusinessPreorderSettingsField,
): string | boolean {
  const value = settings[field];
  if (typeof value === "boolean") return value;
  if (Array.isArray(value)) return value.join("\n");
  return String(value);
}

function lines(raw: string, commas: boolean): string[] {
  return raw
    .split(commas ? /[\n,]/ : /\n/)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/**
 * The full settings the draft describes, for the server to preview, and the
 * fields typed in a way that cannot be sent. The server checks every rule
 * again; these catch only what would not be a number at all.
 */
export function settingsFromDraft(
  current: BusinessPreorderSettings,
  draft: BusinessPreorderDraft,
): {
  settings: BusinessPreorderSettings;
  errors: Partial<Record<BusinessPreorderSettingsField, string>>;
} {
  const settings: BusinessPreorderSettings = {
    ...current,
    monthlyVolumeOptions: [...current.monthlyVolumeOptions],
    testerUsernames: [...current.testerUsernames],
  };
  const errors: Partial<Record<BusinessPreorderSettingsField, string>> = {};

  for (const { field, kind } of BUSINESS_PREORDER_SETTING_FIELDS) {
    const raw = draft[field];
    if (raw === undefined) continue;
    switch (kind) {
      case "switch":
        settings.enabled = raw === true;
        break;
      case "usd":
      case "integer": {
        const value = Number(String(raw).trim());
        if (String(raw).trim() === "" || !Number.isFinite(value)) {
          errors[field] = "Enter a number";
        } else if (kind === "integer" && !Number.isInteger(value)) {
          errors[field] = "Whole numbers only";
        } else {
          (settings[field] as number) = value;
        }
        break;
      }
      case "text":
      case "date":
        (settings[field] as string) = String(raw).trim();
        break;
      case "lines":
        (settings[field] as string[]) = lines(
          String(raw),
          field === "testerUsernames",
        );
        break;
    }
  }
  return { settings, errors };
}

/** Whether two settings objects say the same thing. */
export function sameSettings(
  a: BusinessPreorderSettings,
  b: BusinessPreorderSettings,
): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function formatPreorderUsd(value: string | number): string {
  const amount = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}
