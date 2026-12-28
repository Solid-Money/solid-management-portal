import {
  formatCashbackRate,
  fromPercentInput,
  toPercentInput,
} from "@/lib/cashback-percentage";
import {
  formatUtc,
  isoToUtcInput,
  statusOf,
  utcInputToIso,
} from "@/lib/referral-v4";
import { formatUsd } from "@/lib/utils";
import type {
  CashbackAssetAccessReason,
  CashbackAssetAudience,
  CashbackAssetConfig,
  CashbackAssetConfigPatch,
  CashbackAssetCopy,
  CashbackAssetCopyField,
  CashbackAssetEntry,
  CashbackAssetKey,
  CashbackAssetOffHoursRule,
  CashbackAssetOwedView,
  CashbackAssetPayoutSettings,
  CashbackAssetPoolBuy,
  CashbackAssetPoolBuyStatus,
  CashbackAssetRewardItem,
  CashbackAssetRewardSource,
  CashbackAssetRewardTotals,
  CashbackAssetRoute,
  CashbackAssetSwapHop,
} from "@/types";

/**
 * The cashback asset section's form rules and labels (T-505, T-506), kept free of
 * React so they are tested once. Every value the picker runs on is admin
 * config read from the API: nothing here is a business value, only how the
 * form reads and checks what the admin types (against the ranges the backend
 * accepts, which stays the authority).
 */

export const CASHBACK_ASSET_KEYS: readonly CashbackAssetKey[] = [
  "FUSE",
  "USD",
  "EUR",
  "BTC",
  "ANT",
  "SPCX",
  "AAPL",
  "NVDA",
];

/** What each key is, for an admin reading a change ("ANT" alone says little). */
export const CASHBACK_ASSET_KEY_NAMES: Record<CashbackAssetKey, string> = {
  FUSE: "FUSE",
  USD: "US dollar",
  EUR: "Euro",
  BTC: "Bitcoin",
  ANT: "Anthropic stock",
  SPCX: "SpaceX stock",
  AAPL: "Apple stock",
  NVDA: "NVIDIA stock",
};

export const CASHBACK_ASSET_AUDIENCE_LABELS: Record<
  CashbackAssetAudience,
  string
> = {
  team: "Tagged team members",
  everyone: "Everyone",
};

export const CASHBACK_ASSET_ACCESS_LABELS: Record<
  CashbackAssetAccessReason,
  string
> = {
  team: "Has the picker (tagged team member)",
  everyone: "Has the picker (released to everyone)",
  "not-tagged": "No picker: not tagged on Internal team",
  disabled: "No picker: switched off",
};

/** The ranges the backend accepts, mirrored so a bad value shows before a 400. */
export const CASHBACK_ASSET_BOUNDS = {
  /** Percent, as the box takes it. */
  fuseSharePercent: [0, 50] as const,
  maxChangesPerMonth: [0, 31] as const,
  labelMax: 24,
  descriptionMax: 80,
  payoutTokenMax: 16,
  copyMax: 280,
  countriesMax: 250,
  apyPercent: [0, 100] as const,
  exampleUsd: [1, 1000] as const,
  minClaimUsd: [0, 1000] as const,
  maxClaimUsd: [0, 100000] as const,
  maxSlippagePercent: [0.05, 5] as const,
  maxPriceGapPercent: [0.1, 50] as const,
  maxExchangeGapPercent: [0.1, 50] as const,
  /** The percent of a claim's card cashback bought on Aero. */
  buyShare: [0, 100] as const,
  fuseMaxClaimUsd: [0, 100000] as const,
  gasMarginPercent: [0, 200] as const,
  poolBuyMinUsd: [0, 100000] as const,
  poolBuyMaxUsd: [0, 100000] as const,
  poolBuyEveryHours: [1, 168] as const,
  poolBuyReserveUsd: [0, 1000000] as const,
  /** The most swaps a route may chain from USDC. */
  maxHops: 3,
  /** An Aero pool's tick spacing. */
  tickSpacing: [1, 16384] as const,
  referenceIdMax: 80,
};

/** How each off-hours rule reads in the editor and in a change. */
export const CASHBACK_ASSET_OFF_HOURS_LABELS: Record<
  CashbackAssetOffHoursRule,
  string
> = {
  hold: "Wait for the market to open",
  pool_price: "Price at the Aero pool",
  reference_price: "Price at the market price (CoinGecko)",
};

export const CASHBACK_ASSET_OFF_HOURS_RULES = Object.keys(
  CASHBACK_ASSET_OFF_HOURS_LABELS,
) as CashbackAssetOffHoursRule[];

/** Each payout setting as an admin reads it. */
export const CASHBACK_ASSET_PAYOUT_LABELS: Record<
  keyof CashbackAssetPayoutSettings,
  string
> = {
  recordRewards: "Record rewards in the ledger",
  fuseOnlySources: "Paid only in FUSE",
  legacyPayoutsEndAt: "Old cashback payouts end",
  maxSlippagePercent: "Max slippage",
  maxPriceGapPercent: "Max gap to market price",
  maxExchangeGapPercent: "Max gap, exchange to market price",
  offHoursRule: "Stocks outside market hours",
  fuseMaxClaimUsd: "FUSE claim cap",
  gasMarginPercent: "Gas margin over estimate",
  poolBuyEnabled: "Scheduled FUSE buys",
  poolBuyRecipient: "Referral pool wallet",
  poolBuyMinUsd: "Least one buy spends",
  poolBuyMaxUsd: "Most one buy spends",
  poolBuyEveryHours: "Hours between buys",
  poolBuyReserveUsd: "USDC kept for claims",
  router: "Aero SwapRouter",
  quoter: "Aero Metaquoter",
  usdc: "USDC on Base",
};

const PAYOUT_FIELDS = Object.keys(
  CASHBACK_ASSET_PAYOUT_LABELS,
) as (keyof CashbackAssetPayoutSettings)[];

const ROUTE_FIELD_LABELS: Record<keyof CashbackAssetRoute, string> = {
  token: "Token",
  vault: "Vault",
  teller: "Teller",
  hops: "Swaps",
  referenceId: "CoinGecko id",
  marketHours: "US market hours",
  payFromBalance: "Paid from the wallet's balance",
  exchangePair: "Exchange pair (MEXC)",
  buyShare: "Aero buy share",
};

/**
 * The rewards that may be paid only in FUSE, in the order the backend stores
 * them: card cashback always follows the user's pick.
 */
export const CASHBACK_ASSET_FUSE_ONLY_SOURCES: readonly CashbackAssetRewardSource[] =
  ["referral", "ai_api_cashback"];

/** Each FUSE-only source as the payout settings list it. */
export const CASHBACK_ASSET_FUSE_ONLY_LABELS: Record<
  CashbackAssetRewardSource,
  string
> = {
  card_cashback: "Card cashback",
  referral: "Referral rewards",
  ai_api_cashback: "AI API cashback",
};

const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const REFERENCE_ID = /^[a-z0-9][a-z0-9-]{0,79}$/;
/** A MEXC spot pair, in any case as typed: sent in capitals. */
const EXCHANGE_PAIR = /^[A-Za-z0-9]{2,20}$/;
const sameAddress = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

/** The screens the copy is grouped by, in the order the editor shows them. */
export const CASHBACK_ASSET_COPY_GROUPS = [
  {
    key: "picker",
    label: "Picker",
    help: "The asset cards, from Settings or the Rewards screen's Change button.",
  },
  {
    key: "onboarding",
    label: "Card onboarding",
    help: "The same cards, shown once while a user sets up their card.",
  },
  {
    key: "unavailable",
    label: "Not available",
    help: "An asset blocked in the user's country: its card is dimmed.",
  },
  {
    key: "entry",
    label: "Rewards tab card",
    help: "The card on the Rewards tab that opens Your rewards.",
  },
  {
    key: "settings",
    label: "Settings row",
    help: "The row in Settings that opens the picker, showing the user's current asset.",
  },
  {
    key: "rewards",
    label: "Your rewards",
    help: "What is ready to claim, per asset, and what is pending.",
  },
  {
    key: "held",
    label: "Waiting for an asset",
    help: "Your rewards, for a user offered the picker who has not picked an asset: the notice before the old payouts end, and the card for cashback held after.",
  },
  {
    key: "empty",
    label: "No rewards yet",
    help: "Your rewards before anything was earned.",
  },
  {
    key: "history",
    label: "Rewards history",
    help: "Every reward: source, date, amount and status.",
  },
  {
    key: "claim",
    label: "Claim sheet",
    help: "Confirming a claim of one asset or all of them.",
  },
  { key: "success", label: "Claimed", help: "After a claim went through." },
  {
    key: "failure",
    label: "Claim failed",
    help: "When nothing could be claimed.",
  },
  {
    key: "activity",
    label: "Activity",
    help: "The row a claim adds to the Activity tab once its transfer is confirmed.",
  },
  {
    key: "pendingSheet",
    label: "Pending sheet",
    help: "Why a pending reward waits, from its row.",
  },
] as const;

export type CashbackAssetCopyGroup =
  (typeof CASHBACK_ASSET_COPY_GROUPS)[number]["key"];

/**
 * Each line of copy: the screen it is on, where, and the placeholders it must
 * carry (the backend warns on the same ones, `CASHBACK_ASSET_COPY_PLACEHOLDERS`).
 * The help names every placeholder the app fills in on that line.
 */
export const CASHBACK_ASSET_COPY_FIELDS: ReadonlyArray<{
  field: CashbackAssetCopyField;
  group: CashbackAssetCopyGroup;
  label: string;
  help: string;
  /** Placeholders the line is expected to carry. */
  expects: readonly string[];
  multiline?: boolean;
}> = [
  {
    field: "pickerTitle",
    group: "picker",
    label: "Title",
    help: "Above the cards.",
    expects: [],
  },
  {
    field: "exampleLead",
    group: "picker",
    label: "Example, first line",
    help: "Under the card. {example} is the example purchase's cashback (Example amount below).",
    expects: ["{example}"],
  },
  {
    field: "exampleResult",
    group: "picker",
    label: "Example, second line",
    help: "{amount} is what the user gets and {asset} the card's asset.",
    expects: ["{amount}", "{asset}"],
  },
  {
    field: "feeFreeNote",
    group: "picker",
    label: "FUSE card: note",
    help: "Under the example on the FUSE card. {asset} is FUSE's name.",
    expects: [],
  },
  {
    field: "poolNote",
    group: "picker",
    label: "Other cards: pool note",
    help: "Under the example on every other card. {percent} is the FUSE share.",
    expects: ["{percent}"],
    multiline: true,
  },
  {
    field: "feeFreeBadge",
    group: "picker",
    label: "FUSE card: badge",
    help: "The tag on the FUSE card.",
    expects: [],
  },
  {
    field: "confirmLabel",
    group: "picker",
    label: "Confirm button",
    help: "{asset} is the card in view.",
    expects: ["{asset}"],
  },
  {
    field: "selectedLabel",
    group: "picker",
    label: "Current asset button",
    help: "Dimmed, when the card in view is the user's asset. {asset} is its name.",
    expects: ["{asset}"],
  },
  {
    field: "limitReachedLabel",
    group: "picker",
    label: "Limit reached button",
    help: "Dimmed, once the month's changes are used. {date} is when they reset.",
    expects: ["{date}"],
  },
  {
    field: "pickerFootnote",
    group: "picker",
    label: "Footnote",
    help: "Under the button.",
    expects: [],
    multiline: true,
  },
  {
    field: "changedToast",
    group: "picker",
    label: "Changed toast",
    help: "Shown after a change. {asset} is the new asset.",
    expects: [],
  },
  {
    field: "onboardingTitle",
    group: "onboarding",
    label: "Title",
    help: "Above the cards.",
    expects: [],
  },
  {
    field: "onboardingConfirmLabel",
    group: "onboarding",
    label: "Continue button",
    help: "Takes the card in view and carries on with onboarding.",
    expects: [],
  },
  {
    field: "onboardingFootnote",
    group: "onboarding",
    label: "Footnote",
    help: "Under the button.",
    expects: [],
    multiline: true,
  },
  {
    field: "unavailableBadge",
    group: "unavailable",
    label: "Badge",
    help: "The tag on the dimmed card.",
    expects: [],
  },
  {
    field: "unavailableReason",
    group: "unavailable",
    label: "Reason",
    help: "Under the asset's name.",
    expects: [],
  },
  {
    field: "unavailableTitle",
    group: "unavailable",
    label: "Headline",
    help: "In place of the example, above the dimmed button.",
    expects: [],
  },
  {
    field: "unavailableNote",
    group: "unavailable",
    label: "Note",
    help: "Under the button. {assets} lists what the user can pick.",
    expects: ["{assets}"],
  },
  {
    field: "entryTitle",
    group: "entry",
    label: "Title",
    help: "",
    expects: [],
  },
  {
    field: "entrySubtitle",
    group: "entry",
    label: "Subtitle",
    help: "{ready} is what is ready to claim and {pending} what is pending.",
    expects: ["{ready}"],
  },
  {
    field: "entryButton",
    group: "entry",
    label: "Button",
    help: "Opens Your rewards.",
    expects: [],
  },
  {
    field: "settingsRowTitle",
    group: "settings",
    label: "Title",
    help: "The row's name. Its value is the user's current asset.",
    expects: [],
  },
  {
    field: "rewardsTitle",
    group: "rewards",
    label: "Title",
    help: "The screen's header.",
    expects: [],
  },
  {
    field: "readyLabel",
    group: "rewards",
    label: "Ready label",
    help: "Above the total ready to claim.",
    expects: [],
  },
  {
    field: "pendingPill",
    group: "rewards",
    label: "Pending pill",
    help: "Next to the total. {amount} is what is pending.",
    expects: ["{amount}"],
  },
  {
    field: "claimAllLabel",
    group: "rewards",
    label: "Claim all button",
    help: "",
    expects: [],
  },
  {
    field: "minClaimNote",
    group: "rewards",
    label: "Under the minimum",
    help: "Instead of Claim all, below the minimum. {min} is the minimum and {amount} what is ready.",
    expects: ["{min}"],
    multiline: true,
  },
  {
    field: "assetRowTitle",
    group: "rewards",
    label: "Asset row: title",
    help: "{asset} is the user's asset.",
    expects: ["{asset}"],
  },
  {
    field: "assetRowFeeFree",
    group: "rewards",
    label: "Asset row: FUSE",
    help: "Under the title when the asset is FUSE.",
    expects: [],
  },
  {
    field: "assetRowPartial",
    group: "rewards",
    label: "Asset row: other assets",
    help: "Under the title for any other asset. {percent} is the user's share.",
    expects: ["{percent}"],
  },
  {
    field: "changeLabel",
    group: "rewards",
    label: "Change button",
    help: "Opens the picker.",
    expects: [],
  },
  {
    field: "pendingSection",
    group: "rewards",
    label: "Pending heading",
    help: "",
    expects: [],
  },
  {
    field: "claimLabel",
    group: "rewards",
    label: "Claim button",
    help: "On each asset's row.",
    expects: [],
  },
  {
    field: "pendingStatus",
    group: "rewards",
    label: "Pending status",
    help: "On a pending row, in place of Claim.",
    expects: [],
  },
  {
    field: "apyTag",
    group: "rewards",
    label: "APY tag",
    help: "{apy} is the asset's APY.",
    expects: ["{apy}"],
  },
  {
    field: "marketClosedTag",
    group: "rewards",
    label: "Market closed tag",
    help: "",
    expects: [],
  },
  {
    field: "convertingTag",
    group: "rewards",
    label: "Converting tag",
    help: "",
    expects: [],
  },
  {
    field: "marketClosedNote",
    group: "rewards",
    label: "Market closed note",
    help: "Under a pending stock row. {asset} is its name.",
    expects: [],
    multiline: true,
  },
  {
    field: "convertingNote",
    group: "rewards",
    label: "Converting note",
    help: "Under any other pending row. {asset} is its name.",
    expects: [],
    multiline: true,
  },
  {
    field: "historyLink",
    group: "rewards",
    label: "History link",
    help: "",
    expects: [],
  },
  {
    field: "rewardsFootnote",
    group: "rewards",
    label: "Footnote",
    help: "At the bottom of the screen.",
    expects: [],
    multiline: true,
  },
  {
    field: "emptyTitle",
    group: "empty",
    label: "Title",
    help: "",
    expects: [],
  },
  {
    field: "emptyBody",
    group: "empty",
    label: "Body",
    help: "",
    expects: [],
    multiline: true,
  },
  {
    field: "emptyPickButton",
    group: "empty",
    label: "Pick button",
    help: "Opens the picker.",
    expects: [],
  },
  {
    field: "emptyInviteButton",
    group: "empty",
    label: "Invite button",
    help: "Opens Invite friends.",
    expects: [],
  },
  {
    field: "historyTitle",
    group: "history",
    label: "Title",
    help: "",
    expects: [],
  },
  {
    field: "filterAll",
    group: "history",
    label: "Filter: all",
    help: "",
    expects: [],
  },
  {
    field: "filterCard",
    group: "history",
    label: "Filter: card",
    help: "",
    expects: [],
  },
  {
    field: "filterReferral",
    group: "history",
    label: "Filter: referrals",
    help: "",
    expects: [],
  },
  {
    field: "filterAiApi",
    group: "history",
    label: "Filter: AI API",
    help: "",
    expects: [],
  },
  {
    field: "sourceCard",
    group: "history",
    label: "Source: card",
    help: "On a card cashback row.",
    expects: [],
  },
  {
    field: "sourceReferral",
    group: "history",
    label: "Source: referral",
    help: "On a referral reward row.",
    expects: [],
  },
  {
    field: "sourceAiApi",
    group: "history",
    label: "Source: AI API",
    help: "On an AI API cashback row.",
    expects: [],
  },
  {
    field: "statusReady",
    group: "history",
    label: "Status: ready",
    help: "",
    expects: [],
  },
  {
    field: "statusClaimed",
    group: "history",
    label: "Status: claimed",
    help: "",
    expects: [],
  },
  {
    field: "statusHeld",
    group: "history",
    label: "Status: held",
    help: "A reward held until the user picks an asset, after the old payouts end.",
    expects: [],
  },
  {
    field: "statusProcessing",
    group: "history",
    label: "Status: processing",
    help: "A claim sent but not confirmed yet. Also the tag on its row in Your rewards.",
    expects: [],
  },
  {
    field: "historyEmpty",
    group: "history",
    label: "Empty",
    help: "When a filter has nothing.",
    expects: [],
  },
  {
    field: "claimTitle",
    group: "claim",
    label: "Title",
    help: "",
    expects: [],
  },
  {
    field: "claimAllSubtitle",
    group: "claim",
    label: "Subtitle: all",
    help: "When claiming everything.",
    expects: [],
  },
  {
    field: "claimOneSubtitle",
    group: "claim",
    label: "Subtitle: one asset",
    help: "{asset} is the asset claimed.",
    expects: [],
  },
  {
    field: "totalLabel",
    group: "claim",
    label: "Total label",
    help: "",
    expects: [],
  },
  {
    field: "claimNote",
    group: "claim",
    label: "Note",
    help: "Under the total.",
    expects: [],
    multiline: true,
  },
  {
    field: "claimPendingNote",
    group: "claim",
    label: "Note, with pending",
    help: "Instead, when something is still pending. {pending} is how much.",
    expects: [],
    multiline: true,
  },
  {
    field: "claimChangedNote",
    group: "claim",
    label: "Note, total changed",
    help: "Instead, when the claim is shown again because more turned ready after it was opened; the claim was not sent.",
    expects: [],
    multiline: true,
  },
  {
    field: "claimConfirmLabel",
    group: "claim",
    label: "Confirm button",
    help: "{amount} is the total.",
    expects: ["{amount}"],
  },
  {
    field: "cancelLabel",
    group: "claim",
    label: "Cancel button",
    help: "",
    expects: [],
  },
  {
    field: "successTitle",
    group: "success",
    label: "Title",
    help: "",
    expects: [],
  },
  {
    field: "successSubtitle",
    group: "success",
    label: "Subtitle",
    help: "{amount} is what was claimed.",
    expects: ["{amount}"],
  },
  {
    field: "viewTransactionLabel",
    group: "success",
    label: "Transaction link",
    help: "Opens the transfer in the explorer.",
    expects: [],
  },
  {
    field: "successButton",
    group: "success",
    label: "Button",
    help: "",
    expects: [],
  },
  {
    field: "processingNote",
    group: "success",
    label: "Still confirming",
    help: "When part of the claim is still being confirmed.",
    expects: [],
    multiline: true,
  },
  {
    field: "claimPartialNote",
    group: "success",
    label: "Partly not sent",
    help: "When part of the claim could not be sent and is claimable again. {amount} is what was not sent, {assets} which assets.",
    expects: ["{amount}"],
    multiline: true,
  },
  {
    field: "failureTitle",
    group: "failure",
    label: "Title",
    help: "",
    expects: [],
  },
  {
    field: "failureBody",
    group: "failure",
    label: "Body",
    help: "",
    expects: [],
    multiline: true,
  },
  {
    field: "retryLabel",
    group: "failure",
    label: "Retry button",
    help: "",
    expects: [],
  },
  {
    field: "closeLabel",
    group: "failure",
    label: "Close button",
    help: "",
    expects: [],
  },
  {
    field: "pendingSheetTitle",
    group: "pendingSheet",
    label: "Title",
    help: "{asset} is the asset.",
    expects: ["{asset}"],
  },
  {
    field: "marketClosedBody",
    group: "pendingSheet",
    label: "Market closed",
    help: "{amount} is the pending amount and {asset} the asset.",
    expects: [],
    multiline: true,
  },
  {
    field: "convertingBody",
    group: "pendingSheet",
    label: "Converting",
    help: "{amount} is the pending amount and {asset} the asset.",
    expects: [],
    multiline: true,
  },
  {
    field: "gotItLabel",
    group: "pendingSheet",
    label: "Button",
    help: "",
    expects: [],
  },
  {
    field: "cutoffNotice",
    group: "held",
    label: "Notice before the date",
    help: "Shown to users who have not picked an asset while the old payouts still run. {date} is when they end (Payouts below).",
    expects: ["{date}"],
    multiline: true,
  },
  {
    field: "heldTitle",
    group: "held",
    label: "Held cashback: title",
    help: "Once the old payouts have ended, for a user with rewards held.",
    expects: [],
  },
  {
    field: "heldBody",
    group: "held",
    label: "Held cashback: text",
    help: "{amount} is what is held, in USD.",
    expects: ["{amount}"],
    multiline: true,
  },
  {
    field: "heldButton",
    group: "held",
    label: "Held cashback: button",
    help: "Opens the picker. Once they pick, what is held moves to their rewards in that asset.",
    expects: [],
  },
  {
    field: "claimActivityTitle",
    group: "activity",
    label: "Title",
    help: "The row's title, one row per asset claimed, with the amount and token.",
    expects: [],
  },
];

export const CASHBACK_ASSET_SCALAR_LABELS: Record<string, string> = {
  enabled: "Picker on",
  audience: "Audience",
  defaultAsset: "Default asset",
  fuseShare: "Referral pool FUSE share",
  maxChangesPerMonth: "Changes per month",
  teamUnlimitedChanges: "Team changes without limit",
  exampleUsd: "Example amount",
  claimEnabled: "Claims on",
  minClaimUsd: "Minimum claim",
  maxClaimUsd: "Maximum claim",
};

const ENTRY_FIELD_LABELS: Record<string, string> = {
  enabled: "Offered",
  label: "Name",
  description: "Description",
  payoutToken: "Payout token",
  color: "Colour",
  apyPercent: "APY tag",
  blockedCountries: "Blocked countries",
  route: "Payout route",
};

const COLOR = /^#[0-9A-Fa-f]{6}$/;
const COUNTRY = /^[A-Z]{2}$/;

/** A swap as the form edits it: the tick spacing as typed. */
export type CashbackAssetSwapHopDraft = Omit<
  CashbackAssetSwapHop,
  "tickSpacing"
> & { tickSpacing: string };

/** A payout route as the form edits it. */
export type CashbackAssetRouteDraft = Omit<
  CashbackAssetRoute,
  "hops" | "buyShare"
> & {
  hops: CashbackAssetSwapHopDraft[];
  /** As typed; absent from an older backend, which is not sent it. */
  buyShare?: string;
  /**
   * The saved swaps did not arrive as a list: the route opens with none and
   * an error until its swaps are added again, never as a list to save.
   */
  hopsUnreadable?: true;
};

/**
 * An asset as the form edits it: countries as typed ("US, CA"), the APY as
 * typed ("" for no tag), its route (null from a backend without routes).
 */
export type CashbackAssetEntryDraft = Omit<
  CashbackAssetEntry,
  "blockedCountries" | "apyPercent" | "route"
> & {
  blockedCountries: string;
  apyPercent: string;
  route: CashbackAssetRouteDraft | null;
};

/** The payout settings as the form edits them: numbers as typed. */
export type CashbackAssetPayoutDraft = Omit<
  CashbackAssetPayoutSettings,
  | "maxSlippagePercent"
  | "maxPriceGapPercent"
  | "maxExchangeGapPercent"
  | "fuseMaxClaimUsd"
  | "gasMarginPercent"
  | "legacyPayoutsEndAt"
  | "poolBuyEnabled"
  | "poolBuyRecipient"
  | "poolBuyMinUsd"
  | "poolBuyMaxUsd"
  | "poolBuyEveryHours"
  | "poolBuyReserveUsd"
  | "fuseOnlySources"
> & {
  /** The rewards paid only in FUSE, in stored order. */
  fuseOnlySources: CashbackAssetRewardSource[];
  /** The backend sends them: false from an older one, which is not sent them. */
  supportsFuseOnly: boolean;
  maxSlippagePercent: string;
  maxPriceGapPercent: string;
  /** "" from an older backend, which does not send it. */
  maxExchangeGapPercent: string;
  /** The backend sends the exchange gap: false from an older one, which is not sent it. */
  supportsExchangeGap: boolean;
  fuseMaxClaimUsd: string;
  /** "" from an older backend, which does not send it. */
  gasMarginPercent: string;
  /** The backend sends the gas margin: false from an older one, which is not sent it. */
  supportsGasMargin: boolean;
  /** A `datetime-local` value read in UTC, "" for never. */
  legacyPayoutsEndAt: string;
  /** The backend sends the date: false from an older one, which is not sent it. */
  supportsCutoff: boolean;
  /** The referral pool's FUSE buy, numbers as typed. */
  poolBuyEnabled: boolean;
  poolBuyRecipient: string;
  poolBuyMinUsd: string;
  poolBuyMaxUsd: string;
  poolBuyEveryHours: string;
  poolBuyReserveUsd: string;
  /** The backend sends the pool buy: false from an older one, which is not sent it. */
  supportsPoolBuy: boolean;
};

/**
 * The form as the admin edits it: the FUSE share as a percent ("10" for 0.1),
 * the monthly limit as typed, countries as text.
 */
export interface CashbackAssetDraft {
  enabled: boolean;
  audience: CashbackAssetAudience;
  defaultAsset: CashbackAssetKey;
  fuseShare: string;
  maxChangesPerMonth: string;
  teamUnlimitedChanges: boolean;
  exampleUsd: string;
  claimEnabled: boolean;
  minClaimUsd: string;
  maxClaimUsd: string;
  assets: CashbackAssetEntryDraft[];
  copy: CashbackAssetCopy;
  /**
   * Copy lines the backend does not send: an older one, which does not use
   * them (a current one sends every line it knows, defaults included). They
   * are not shown, checked or sent.
   */
  copyNotServed: CashbackAssetCopyField[];
  /** Null from a backend without Aero payouts: nothing to edit or send. */
  payout: CashbackAssetPayoutDraft | null;
}

export function toCashbackAssetDraft(
  config: CashbackAssetConfig,
): CashbackAssetDraft {
  return {
    enabled: config.enabled,
    audience: config.audience,
    defaultAsset: config.defaultAsset,
    fuseShare: toPercentInput(config.fuseShare),
    maxChangesPerMonth: String(config.maxChangesPerMonth),
    teamUnlimitedChanges: config.teamUnlimitedChanges,
    exampleUsd: String(config.exampleUsd),
    claimEnabled: config.claimEnabled,
    minClaimUsd: String(config.minClaimUsd),
    maxClaimUsd: String(config.maxClaimUsd),
    assets: config.assets.map((entry) => ({
      ...entry,
      apyPercent: entry.apyPercent === null ? "" : String(entry.apyPercent),
      // An entry stored without countries opens with none, not a broken form.
      blockedCountries: (entry.blockedCountries ?? []).join(", "),
      route: entry.route ? toRouteDraft(entry.route) : null,
    })),
    payout: config.payout
      ? {
          ...config.payout,
          fuseOnlySources: [...(config.payout.fuseOnlySources ?? [])],
          supportsFuseOnly: Array.isArray(config.payout.fuseOnlySources),
          maxSlippagePercent: String(config.payout.maxSlippagePercent),
          maxPriceGapPercent: String(config.payout.maxPriceGapPercent),
          maxExchangeGapPercent: numberInput(
            config.payout.maxExchangeGapPercent,
          ),
          supportsExchangeGap:
            config.payout.maxExchangeGapPercent !== undefined,
          fuseMaxClaimUsd: String(config.payout.fuseMaxClaimUsd),
          gasMarginPercent:
            config.payout.gasMarginPercent === undefined
              ? ""
              : String(config.payout.gasMarginPercent),
          supportsGasMargin: config.payout.gasMarginPercent !== undefined,
          legacyPayoutsEndAt: isoToUtcInput(config.payout.legacyPayoutsEndAt),
          supportsCutoff: config.payout.legacyPayoutsEndAt !== undefined,
          poolBuyEnabled: config.payout.poolBuyEnabled ?? false,
          poolBuyRecipient: config.payout.poolBuyRecipient ?? "",
          poolBuyMinUsd: numberInput(config.payout.poolBuyMinUsd),
          poolBuyMaxUsd: numberInput(config.payout.poolBuyMaxUsd),
          poolBuyEveryHours: numberInput(config.payout.poolBuyEveryHours),
          poolBuyReserveUsd: numberInput(config.payout.poolBuyReserveUsd),
          supportsPoolBuy: config.payout.poolBuyEnabled !== undefined,
        }
      : null,
    // A line an older backend does not send arrives as nothing: the form still
    // opens, with that line empty and left out (`copyNotServed`).
    copy: Object.fromEntries(
      CASHBACK_ASSET_COPY_FIELDS.map(({ field }) => {
        const line: unknown = config.copy?.[field];
        return [field, typeof line === "string" ? line : ""];
      }),
    ) as unknown as CashbackAssetCopy,
    copyNotServed: CASHBACK_ASSET_COPY_FIELDS.filter(
      ({ field }) => typeof config.copy?.[field] !== "string",
    ).map(({ field }) => field),
  };
}

/**
 * A route as the form edits it. Swaps that are not a list open as none,
 * flagged (`hopsUnreadable`), so the rest of the form still opens.
 */
function toRouteDraft(route: CashbackAssetRoute): CashbackAssetRouteDraft {
  const { buyShare: savedShare, ...fields } = route;
  const buyShare =
    savedShare === undefined ? {} : { buyShare: String(savedShare) };
  const hops: unknown = route.hops;
  if (!Array.isArray(hops)) {
    return { ...fields, ...buyShare, hops: [], hopsUnreadable: true };
  }
  return {
    ...fields,
    ...buyShare,
    hops: route.hops.map((hop) => ({
      ...hop,
      tickSpacing: String(hop.tickSpacing),
    })),
  };
}

/**
 * Whether a failed cashback asset read means the backend does not serve it
 * yet (no such route) rather than that it broke. A 502 or 503 is an outage
 * and is shown as an error with a retry, not as "not available yet".
 */
export function isCashbackAssetNotDeployed(error: unknown): boolean {
  const status = statusOf(error);
  return status === 404 || status === 405 || status === 501;
}

/**
 * A route as the latest backend serves it: a field it does not send (the
 * exchange pair, the Aero buy share) is dropped, even from this admin's
 * edited route, so it is neither shown nor sent to a backend that would
 * refuse it.
 */
function withServedRouteFields(
  route: CashbackAssetRouteDraft | null,
  latest: CashbackAssetRouteDraft | null,
): CashbackAssetRouteDraft | null {
  if (!route || !latest) return route;
  const next = { ...route };
  if (latest.exchangePair === undefined) delete next.exchangePair;
  if (latest.buyShare === undefined) delete next.buyShare;
  return next;
}

/** What the admin changed in the form, against what it was opened on. */
const formChanged = (a: unknown, b: unknown) =>
  JSON.stringify(a) !== JSON.stringify(b);

/**
 * A touched form moved onto newer saved settings (another admin saved while
 * this one was editing): what this admin changed since `base` is kept, and
 * every other field takes `latest`, so a preview never undoes the other save.
 * Assets merge by key, field by field; the admin's order wins only if they
 * reordered. `conflicts` names the fields both admins changed differently,
 * where this admin's value was kept. An edit of a copy line the latest backend
 * does not serve is dropped, since that line is neither shown nor sent.
 */
export function rebaseCashbackAssetDraft(
  base: CashbackAssetDraft,
  latest: CashbackAssetDraft,
  draft: CashbackAssetDraft,
): { draft: CashbackAssetDraft; conflicts: string[] } {
  const conflicts: string[] = [];
  const pick = <T>(path: string, b: T, l: T, d: T): T => {
    if (!formChanged(d, b)) return l;
    if (formChanged(l, b) && formChanged(l, d)) conflicts.push(path);
    return d;
  };

  const next = { ...latest };
  for (const key of Object.keys(latest) as (keyof CashbackAssetDraft)[]) {
    // Which copy lines the backend sends is the latest backend's, not an edit.
    if (
      key === "assets" ||
      key === "copy" ||
      key === "copyNotServed" ||
      key === "payout"
    ) {
      continue;
    }
    (next as Record<string, unknown>)[key] = pick(
      key,
      base[key],
      latest[key],
      draft[key],
    );
  }

  const copy = { ...latest.copy };
  for (const { field } of CASHBACK_ASSET_COPY_FIELDS) {
    // A line the latest backend does not serve is hidden and never sent, so
    // an edit of it is dropped rather than kept out of sight.
    if (latest.copyNotServed.includes(field)) {
      copy[field] = latest.copy[field];
      continue;
    }
    copy[field] = pick(
      `copy.${field}`,
      base.copy[field],
      latest.copy[field],
      draft.copy[field],
    );
  }
  next.copy = copy;

  if (latest.payout && base.payout && draft.payout) {
    const payout = { ...latest.payout };
    for (const field of PAYOUT_FIELDS) {
      (payout as Record<string, unknown>)[field] = pick(
        `payout.${field}`,
        base.payout[field],
        latest.payout[field],
        draft.payout[field],
      );
    }
    next.payout = payout;
  }

  const byKey = <E extends { key: CashbackAssetKey }>(list: E[]) =>
    new Map(list.map((entry) => [entry.key, entry]));
  const baseAssets = byKey(base.assets);
  const draftAssets = byKey(draft.assets);
  const merged = latest.assets.map((entry) => {
    const was = baseAssets.get(entry.key);
    const now = draftAssets.get(entry.key);
    if (!was || !now) return entry;
    const out = { ...entry };
    for (const field of Object.keys(
      entry,
    ) as (keyof CashbackAssetEntryDraft)[]) {
      if (field === "key") continue;
      (out as Record<string, unknown>)[field] = pick(
        `assets.${entry.key}.${field}`,
        was[field],
        entry[field],
        now[field],
      );
    }
    out.route = withServedRouteFields(out.route, entry.route);
    return out;
  });
  const keysOf = (list: { key: CashbackAssetKey }[]) => list.map((e) => e.key);
  const reordered = formChanged(keysOf(draft.assets), keysOf(base.assets));
  if (reordered) {
    // The other admin reordered too, differently: this admin's order is kept,
    // and named so they check it before they preview.
    if (
      formChanged(keysOf(latest.assets), keysOf(base.assets)) &&
      formChanged(keysOf(latest.assets), keysOf(draft.assets))
    ) {
      conflicts.push("assets.order");
    }
    const rank = new Map(
      keysOf(draft.assets).map((key, index) => [key, index]),
    );
    merged.sort(
      (a, b) =>
        (rank.get(a.key) ?? Number.MAX_SAFE_INTEGER) -
        (rank.get(b.key) ?? Number.MAX_SAFE_INTEGER),
    );
  }
  next.assets = merged;
  return { draft: next, conflicts };
}

/**
 * Country codes typed as text: split on commas, spaces or new lines,
 * upper-cased, de-duplicated in order. Anything not two letters is returned
 * in `invalid`.
 */
export function parseCountryList(text: string): {
  codes: string[];
  invalid: string[];
} {
  const codes: string[] = [];
  const invalid: string[] = [];
  for (const raw of text.split(/[\s,;]+/)) {
    const code = raw.trim().toUpperCase();
    if (!code) continue;
    if (!COUNTRY.test(code)) {
      if (!invalid.includes(raw.trim())) invalid.push(raw.trim());
      continue;
    }
    if (!codes.includes(code)) codes.push(code);
  }
  return { codes, invalid };
}

/**
 * Every problem in the form, by path (`fuseShare`, `assets.BTC.label`,
 * `copy.pickerTitle`, `defaultAsset`, `assets`). Empty: the form can be
 * previewed.
 */
export function cashbackAssetFieldErrors(
  draft: CashbackAssetDraft,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const [shareMin, shareMax] = CASHBACK_ASSET_BOUNDS.fuseSharePercent;
  const share = Number(draft.fuseShare.trim());
  if (
    draft.fuseShare.trim() === "" ||
    !Number.isFinite(share) ||
    share < shareMin ||
    share > shareMax
  ) {
    errors.fuseShare = `Between ${shareMin}% and ${shareMax}%.`;
  }
  const [limitMin, limitMax] = CASHBACK_ASSET_BOUNDS.maxChangesPerMonth;
  const limit = Number(draft.maxChangesPerMonth.trim());
  if (
    draft.maxChangesPerMonth.trim() === "" ||
    !Number.isInteger(limit) ||
    limit < limitMin ||
    limit > limitMax
  ) {
    errors.maxChangesPerMonth = `A whole number from ${limitMin} to ${limitMax}.`;
  }
  const usd = (field: "exampleUsd" | "minClaimUsd" | "maxClaimUsd") => {
    const [min, max] = CASHBACK_ASSET_BOUNDS[field];
    const value = Number(draft[field].trim());
    if (
      draft[field].trim() === "" ||
      !Number.isFinite(value) ||
      value < min ||
      value > max
    ) {
      errors[field] = `Between $${min} and $${formatUsdBound(max)}.`;
      return null;
    }
    return value;
  };
  usd("exampleUsd");
  // Claims are whole cents, so are their limits: one between two cents could
  // leave a range no claim fits (both at 100.005). Written plainly, with at
  // most two decimals: no fractions of a cent however small, no exponents.
  const cents = (field: "minClaimUsd" | "maxClaimUsd") => {
    const value = usd(field);
    if (value !== null && !/^\d+(\.\d{1,2})?$/.test(draft[field].trim())) {
      errors[field] = "In whole cents, like $1.50.";
      return null;
    }
    return value;
  };
  const minClaim = cents("minClaimUsd");
  const maxClaim = cents("maxClaimUsd");
  if (
    minClaim !== null &&
    maxClaim !== null &&
    maxClaim > 0 &&
    maxClaim < minClaim
  ) {
    errors.maxClaimUsd = "At least the minimum, or 0 for no maximum.";
  }

  for (const entry of draft.assets) {
    const at = `assets.${entry.key}`;
    const label = entry.label.trim();
    if (!label || label.length > CASHBACK_ASSET_BOUNDS.labelMax) {
      errors[`${at}.label`] =
        `1 to ${CASHBACK_ASSET_BOUNDS.labelMax} characters.`;
    }
    if (
      entry.description.trim().length > CASHBACK_ASSET_BOUNDS.descriptionMax
    ) {
      errors[`${at}.description`] =
        `Up to ${CASHBACK_ASSET_BOUNDS.descriptionMax} characters.`;
    }
    const token = entry.payoutToken.trim();
    if (!token || token.length > CASHBACK_ASSET_BOUNDS.payoutTokenMax) {
      errors[`${at}.payoutToken`] =
        `1 to ${CASHBACK_ASSET_BOUNDS.payoutTokenMax} characters.`;
    }
    if (!COLOR.test(entry.color.trim())) {
      errors[`${at}.color`] = "A colour like #94F27F.";
    }
    if (entry.apyPercent.trim() !== "") {
      const [apyMin, apyMax] = CASHBACK_ASSET_BOUNDS.apyPercent;
      const apy = Number(entry.apyPercent.trim());
      if (!Number.isFinite(apy) || apy < apyMin || apy > apyMax) {
        errors[`${at}.apyPercent`] =
          `Between ${apyMin}% and ${apyMax}%, or empty for no tag.`;
      }
    }
    const countries = parseCountryList(entry.blockedCountries);
    if (countries.invalid.length > 0) {
      errors[`${at}.blockedCountries`] =
        `Not two-letter country codes: ${countries.invalid.join(", ")}.`;
    } else if (countries.codes.length > CASHBACK_ASSET_BOUNDS.countriesMax) {
      errors[`${at}.blockedCountries`] =
        `At most ${CASHBACK_ASSET_BOUNDS.countriesMax} countries.`;
    }
  }

  if (!draft.assets.some((entry) => entry.enabled)) {
    errors.assets = "Offer at least one asset.";
  }
  const fallback = draft.assets.find(
    (entry) => entry.key === draft.defaultAsset,
  );
  if (!fallback?.enabled) {
    errors.defaultAsset = "The default asset must be offered.";
  } else if (parseCountryList(fallback.blockedCountries).codes.length > 0) {
    errors.defaultAsset =
      "The default asset must be blocked nowhere: it is what everyone falls back to.";
  }

  for (const { field } of CASHBACK_ASSET_COPY_FIELDS) {
    if (draft.copyNotServed.includes(field)) continue;
    const line = (draft.copy[field] ?? "").trim();
    if (!line || line.length > CASHBACK_ASSET_BOUNDS.copyMax) {
      errors[`copy.${field}`] =
        `1 to ${CASHBACK_ASSET_BOUNDS.copyMax} characters.`;
    }
  }

  if (draft.payout) Object.assign(errors, payoutErrors(draft.payout));
  for (const entry of draft.assets) {
    if (entry.route) {
      Object.assign(
        errors,
        routeErrors(`assets.${entry.key}.route`, entry.route, draft.payout),
      );
    }
  }
  return errors;
}

/** A number as the form shows it: "" when an older backend does not send it. */
const numberInput = (value: number | undefined): string =>
  value === undefined ? "" : String(value);

/**
 * The referral pool FUSE buy's fields, checked as accounts-service checks
 * them: USD amounts in whole cents within bounds, whole hours, a cap no
 * lower than the least a buy spends, and the pool's wallet as an address,
 * required once scheduled buys are on.
 */
function poolBuyErrors(
  payout: CashbackAssetPayoutDraft,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const usd = (
    field: "poolBuyMinUsd" | "poolBuyMaxUsd" | "poolBuyReserveUsd",
    zero?: string,
  ): number | null => {
    const [min, max] = CASHBACK_ASSET_BOUNDS[field];
    const text = payout[field].trim();
    const value = Number(text);
    if (text === "" || !Number.isFinite(value) || value < min || value > max) {
      errors[`payout.${field}`] =
        `Between $${min} and $${formatUsdBound(max)}${zero ? `, ${zero}` : ""}.`;
      return null;
    }
    if (!/^\d+(\.\d{1,2})?$/.test(text)) {
      errors[`payout.${field}`] = "In whole cents, like $20.50.";
      return null;
    }
    return value;
  };
  const min = usd("poolBuyMinUsd");
  const max = usd("poolBuyMaxUsd", "0 for no cap");
  usd("poolBuyReserveUsd");
  if (min !== null && max !== null && max !== 0 && max < min) {
    errors["payout.poolBuyMaxUsd"] =
      `At least the $${formatUsdBound(min)} one buy spends, or 0 for no cap.`;
  }
  const [hoursMin, hoursMax] = CASHBACK_ASSET_BOUNDS.poolBuyEveryHours;
  const hoursText = payout.poolBuyEveryHours.trim();
  const hours = Number(hoursText);
  if (!/^\d+$/.test(hoursText) || hours < hoursMin || hours > hoursMax) {
    errors["payout.poolBuyEveryHours"] =
      `Whole hours, ${hoursMin} to ${hoursMax}.`;
  }
  const recipient = payout.poolBuyRecipient.trim();
  if (recipient === "") {
    if (payout.poolBuyEnabled) {
      errors["payout.poolBuyRecipient"] =
        "Needed for scheduled buys: where the bought FUSE goes.";
    }
  } else if (!ADDRESS.test(recipient)) {
    errors["payout.poolBuyRecipient"] = "A wallet address (0x…) on Base.";
  } else if (
    (["router", "quoter", "usdc"] as const).some(
      (field) => payout[field].trim().toLowerCase() === recipient.toLowerCase(),
    )
  ) {
    errors["payout.poolBuyRecipient"] =
      "The referral pool's own wallet, not a payout contract.";
  }
  return errors;
}

function payoutErrors(
  payout: CashbackAssetPayoutDraft,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of ["router", "quoter", "usdc"] as const) {
    if (!ADDRESS.test(payout[field].trim())) {
      errors[`payout.${field}`] = "A contract address (0x…).";
    }
  }
  const percent = (
    field:
      | "maxSlippagePercent"
      | "maxPriceGapPercent"
      | "maxExchangeGapPercent"
      | "gasMarginPercent",
  ) => {
    const [min, max] = CASHBACK_ASSET_BOUNDS[field];
    const text = payout[field].trim();
    const value = Number(text);
    if (text === "" || !Number.isFinite(value) || value < min || value > max) {
      errors[`payout.${field}`] = `Between ${min}% and ${max}%.`;
    }
  };
  percent("maxSlippagePercent");
  percent("maxPriceGapPercent");
  if (payout.supportsExchangeGap) percent("maxExchangeGapPercent");
  if (payout.supportsGasMargin) percent("gasMarginPercent");
  if (payout.supportsPoolBuy) Object.assign(errors, poolBuyErrors(payout));
  const [capMin, capMax] = CASHBACK_ASSET_BOUNDS.fuseMaxClaimUsd;
  const capText = payout.fuseMaxClaimUsd.trim();
  const cap = Number(capText);
  if (capText === "" || !Number.isFinite(cap) || cap < capMin || cap > capMax) {
    errors["payout.fuseMaxClaimUsd"] =
      `Between $${capMin} and $${formatUsdBound(capMax)}, 0 for no cap.`;
  } else if (!/^\d+(\.\d{1,2})?$/.test(capText)) {
    errors["payout.fuseMaxClaimUsd"] = "In whole cents, like $20.50.";
  }
  if (!CASHBACK_ASSET_OFF_HOURS_RULES.includes(payout.offHoursRule)) {
    errors["payout.offHoursRule"] = "Pick how stocks are priced off hours.";
  }
  const cutoff = payout.legacyPayoutsEndAt.trim();
  if (cutoff !== "") {
    const iso = utcInputToIso(cutoff);
    const year = iso ? new Date(iso).getUTCFullYear() : NaN;
    if (!iso || year < CUTOFF_YEARS[0] || year > CUTOFF_YEARS[1]) {
      errors["payout.legacyPayoutsEndAt"] =
        `A date and time between ${CUTOFF_YEARS[0]} and ${CUTOFF_YEARS[1]}, or empty for never.`;
    } else if (!payout.recordRewards) {
      errors["payout.legacyPayoutsEndAt"] =
        `Needs "${CASHBACK_ASSET_PAYOUT_LABELS.recordRewards}" on: held rewards are kept in the ledger.`;
    }
  }
  return errors;
}

/** The years the backend takes for the old payouts' end. */
const CUTOFF_YEARS = [2024, 2100] as const;

/**
 * A route's problems the form can see on its own; the preview's route check
 * reads the pools, vault and teller on chain, and the server checks it all.
 */
function routeErrors(
  at: string,
  route: CashbackAssetRouteDraft,
  payout: CashbackAssetPayoutDraft | null,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const token = route.token.trim();
  if (!ADDRESS.test(token)) errors[`${at}.token`] = "A contract address (0x…).";
  const vault = route.vault.trim();
  const teller = route.teller.trim();
  if (vault && !ADDRESS.test(vault)) {
    errors[`${at}.vault`] = "A contract address (0x…), or empty for none.";
  }
  if (teller && !ADDRESS.test(teller)) {
    errors[`${at}.teller`] = "A contract address (0x…), or empty for none.";
  } else if (Boolean(vault) !== Boolean(teller)) {
    errors[`${at}.teller`] = vault
      ? "A vault needs its teller."
      : "Empty when there is no vault.";
  }
  const reference = route.referenceId.trim();
  if (reference && !REFERENCE_ID.test(reference)) {
    errors[`${at}.referenceId`] =
      "A CoinGecko id like apple-coinbase-tokenized-stock, or empty for none.";
  }
  const pair = (route.exchangePair ?? "").trim();
  if (pair && !EXCHANGE_PAIR.test(pair)) {
    errors[`${at}.exchangePair`] =
      "A MEXC spot pair like FUSEUSDT, or empty to price at the Aero pool.";
  } else if (pair && !reference) {
    errors[`${at}.exchangePair`] =
      "Needs a CoinGecko id to check the exchange price against.";
  }
  if (route.buyShare !== undefined) {
    const [shareMin, shareMax] = CASHBACK_ASSET_BOUNDS.buyShare;
    const text = route.buyShare.trim();
    const share = Number(text);
    if (
      text === "" ||
      !Number.isInteger(share) ||
      share < shareMin ||
      share > shareMax
    ) {
      errors[`${at}.buyShare`] =
        `A whole percent from ${shareMin} to ${shareMax}.`;
    } else if (share > 0 && !route.payFromBalance) {
      errors[`${at}.buyShare`] =
        "Only for a route paid from the wallet's balance: one that is not buys it all on Aero.";
    }
  }
  const isUsdc = payout ? sameAddress(token, payout.usdc) : false;
  // USDC takes no swaps, so for it none is right whatever was saved.
  if (route.hopsUnreadable && route.hops.length === 0 && !isUsdc) {
    errors[`${at}.hops`] =
      "The saved swaps could not be read. Add this route's swaps again.";
  } else if (route.hops.length > CASHBACK_ASSET_BOUNDS.maxHops) {
    errors[`${at}.hops`] = `At most ${CASHBACK_ASSET_BOUNDS.maxHops} swaps.`;
  } else if (payout && isUsdc && route.hops.length > 0) {
    errors[`${at}.hops`] = "None: the payout wallet holds USDC.";
  } else if (payout && !isUsdc && route.hops.length === 0) {
    errors[`${at}.hops`] = "At least one swap from USDC to the token.";
  } else if (
    route.hops.length > 0 &&
    ADDRESS.test(token) &&
    !sameAddress(route.hops[route.hops.length - 1].tokenOut, token)
  ) {
    errors[`${at}.hops`] = "The last swap must buy the route's token.";
  }
  const [tickMin, tickMax] = CASHBACK_ASSET_BOUNDS.tickSpacing;
  route.hops.forEach((hop, index) => {
    const hopAt = `${at}.hops.${index}`;
    if (!ADDRESS.test(hop.pool.trim())) {
      errors[`${hopAt}.pool`] = "The pool's address (0x…).";
    }
    if (!ADDRESS.test(hop.tokenOut.trim())) {
      errors[`${hopAt}.tokenOut`] = "The token it buys (0x…).";
    }
    const spacing = Number(hop.tickSpacing.trim());
    if (!Number.isInteger(spacing) || spacing < tickMin || spacing > tickMax) {
      errors[`${hopAt}.tickSpacing`] =
        `A whole number from ${tickMin} to ${tickMax}.`;
    }
  });
  return errors;
}

/** The form as settings; call only when {@link cashbackAssetFieldErrors} is empty. */
export function fromCashbackAssetDraft(
  draft: CashbackAssetDraft,
): CashbackAssetConfig {
  const copy = {} as CashbackAssetCopy;
  for (const { field } of CASHBACK_ASSET_COPY_FIELDS) {
    copy[field] = draft.copy[field].trim();
  }
  return {
    enabled: draft.enabled,
    audience: draft.audience,
    defaultAsset: draft.defaultAsset,
    fuseShare: fromPercentInput(draft.fuseShare) ?? 0,
    maxChangesPerMonth: Number(draft.maxChangesPerMonth.trim()),
    teamUnlimitedChanges: draft.teamUnlimitedChanges,
    exampleUsd: Number(draft.exampleUsd.trim()),
    claimEnabled: draft.claimEnabled,
    minClaimUsd: Number(draft.minClaimUsd.trim()),
    maxClaimUsd: Number(draft.maxClaimUsd.trim()),
    assets: draft.assets.map((entry) => ({
      key: entry.key,
      enabled: entry.enabled,
      label: entry.label.trim(),
      description: entry.description.trim(),
      payoutToken: entry.payoutToken.trim(),
      color: entry.color.trim().toUpperCase(),
      apyPercent:
        entry.apyPercent.trim() === "" ? null : Number(entry.apyPercent.trim()),
      blockedCountries: parseCountryList(entry.blockedCountries).codes,
      ...(entry.route && { route: fromRouteDraft(entry.route) }),
    })),
    copy,
    ...(draft.payout && {
      payout: payoutFromDraft(draft.payout),
    }),
  };
}

function payoutFromDraft(
  draft: CashbackAssetPayoutDraft,
): CashbackAssetPayoutSettings {
  const {
    supportsFuseOnly,
    fuseOnlySources,
    supportsCutoff,
    legacyPayoutsEndAt,
    supportsGasMargin,
    gasMarginPercent,
    supportsExchangeGap,
    maxExchangeGapPercent,
    supportsPoolBuy,
    poolBuyEnabled,
    poolBuyRecipient,
    poolBuyMinUsd,
    poolBuyMaxUsd,
    poolBuyEveryHours,
    poolBuyReserveUsd,
    ...payout
  } = draft;
  return {
    ...payout,
    router: payout.router.trim(),
    quoter: payout.quoter.trim(),
    usdc: payout.usdc.trim(),
    maxSlippagePercent: Number(payout.maxSlippagePercent.trim()),
    maxPriceGapPercent: Number(payout.maxPriceGapPercent.trim()),
    fuseMaxClaimUsd: Number(payout.fuseMaxClaimUsd.trim()),
    ...(supportsFuseOnly && {
      fuseOnlySources: CASHBACK_ASSET_FUSE_ONLY_SOURCES.filter((source) =>
        fuseOnlySources.includes(source),
      ),
    }),
    ...(supportsGasMargin && {
      gasMarginPercent: Number(gasMarginPercent.trim()),
    }),
    ...(supportsExchangeGap && {
      maxExchangeGapPercent: Number(maxExchangeGapPercent.trim()),
    }),
    // Sent only to a backend that knows it, which would refuse it otherwise.
    ...(supportsCutoff && {
      legacyPayoutsEndAt: utcInputToIso(legacyPayoutsEndAt.trim()),
    }),
    ...(supportsPoolBuy && {
      poolBuyEnabled,
      poolBuyRecipient: poolBuyRecipient.trim(),
      poolBuyMinUsd: Number(poolBuyMinUsd.trim()),
      poolBuyMaxUsd: Number(poolBuyMaxUsd.trim()),
      poolBuyEveryHours: Number(poolBuyEveryHours.trim()),
      poolBuyReserveUsd: Number(poolBuyReserveUsd.trim()),
    }),
  };
}

function fromRouteDraft(route: CashbackAssetRouteDraft): CashbackAssetRoute {
  return {
    token: route.token.trim(),
    vault: route.vault.trim(),
    teller: route.teller.trim(),
    hops: route.hops.map((hop) => ({
      pool: hop.pool.trim(),
      tickSpacing: Number(hop.tickSpacing.trim()),
      tokenOut: hop.tokenOut.trim(),
    })),
    referenceId: route.referenceId.trim(),
    marketHours: route.marketHours,
    // Sent only to a backend that sends it, which keeps the stored one otherwise.
    ...(route.payFromBalance !== undefined && {
      payFromBalance: route.payFromBalance,
    }),
    ...(route.exchangePair !== undefined && {
      exchangePair: route.exchangePair.trim().toUpperCase(),
    }),
    ...(route.buyShare !== undefined && {
      buyShare: Number(route.buyShare.trim()),
    }),
  };
}

/**
 * A route as compared: field by field, in one order, whatever case. Saved
 * swaps that are not a list compare as unlike any the form holds, so the
 * route the admin repaired is sent.
 */
const routeKey = (route: CashbackAssetRoute | undefined) => {
  if (!route) return null;
  const hops: unknown = route.hops;
  return JSON.stringify([
    route.token.toLowerCase(),
    route.vault.toLowerCase(),
    route.teller.toLowerCase(),
    Array.isArray(hops)
      ? route.hops.map((hop) => [
          hop.pool.toLowerCase(),
          hop.tickSpacing,
          hop.tokenOut.toLowerCase(),
        ])
      : null,
    route.referenceId,
    route.marketHours,
    route.payFromBalance ?? null,
    route.exchangePair?.toUpperCase() ?? null,
    route.buyShare ?? null,
  ]);
};

function sameEntry(a: CashbackAssetEntry, b: CashbackAssetEntry): boolean {
  // An entry stored without countries compares as one with none.
  const saved = b.blockedCountries ?? [];
  return (
    a.key === b.key &&
    a.enabled === b.enabled &&
    a.label === b.label &&
    a.description === b.description &&
    a.payoutToken === b.payoutToken &&
    a.color.toUpperCase() === b.color.toUpperCase() &&
    a.apyPercent === b.apyPercent &&
    a.blockedCountries.length === saved.length &&
    a.blockedCountries.every((code, index) => saved[index] === code) &&
    routeKey(a.route) === routeKey(b.route)
  );
}

/**
 * Only what moved between the saved settings and the form: scalars that
 * differ, the whole asset list if any asset or the order moved (the server
 * replaces the list), and only the copy lines that differ (the server merges
 * them). Empty: nothing to save.
 */
export function cashbackAssetPatch(
  saved: CashbackAssetConfig,
  next: CashbackAssetConfig,
): CashbackAssetConfigPatch {
  const patch: CashbackAssetConfigPatch = {};
  if (next.enabled !== saved.enabled) patch.enabled = next.enabled;
  if (next.audience !== saved.audience) patch.audience = next.audience;
  if (next.defaultAsset !== saved.defaultAsset) {
    patch.defaultAsset = next.defaultAsset;
  }
  if (next.fuseShare !== saved.fuseShare) patch.fuseShare = next.fuseShare;
  if (next.maxChangesPerMonth !== saved.maxChangesPerMonth) {
    patch.maxChangesPerMonth = next.maxChangesPerMonth;
  }
  if (next.teamUnlimitedChanges !== saved.teamUnlimitedChanges) {
    patch.teamUnlimitedChanges = next.teamUnlimitedChanges;
  }
  if (next.exampleUsd !== saved.exampleUsd) patch.exampleUsd = next.exampleUsd;
  if (next.claimEnabled !== saved.claimEnabled) {
    patch.claimEnabled = next.claimEnabled;
  }
  if (next.minClaimUsd !== saved.minClaimUsd) {
    patch.minClaimUsd = next.minClaimUsd;
  }
  if (next.maxClaimUsd !== saved.maxClaimUsd) {
    patch.maxClaimUsd = next.maxClaimUsd;
  }
  const assetsMoved =
    next.assets.length !== saved.assets.length ||
    next.assets.some((entry, index) => !sameEntry(entry, saved.assets[index]));
  if (assetsMoved) patch.assets = next.assets;
  // A stored config without copy counts as having no saved lines.
  const savedCopy: Partial<CashbackAssetCopy> = saved.copy ?? {};
  const copy: Partial<CashbackAssetCopy> = {};
  for (const { field } of CASHBACK_ASSET_COPY_FIELDS) {
    // A line the backend never sent, left empty, is not sent to it either.
    if (savedCopy[field] === undefined && next.copy[field] === "") continue;
    if (next.copy[field] !== savedCopy[field]) copy[field] = next.copy[field];
  }
  if (Object.keys(copy).length > 0) patch.copy = copy;
  if (next.payout && saved.payout) {
    const payout: Partial<CashbackAssetPayoutSettings> = {};
    for (const field of PAYOUT_FIELDS) {
      // The FUSE-only sources are a list: compared by what is in it.
      if (formChanged(next.payout[field], saved.payout[field])) {
        (payout as Record<string, unknown>)[field] = next.payout[field];
      }
    }
    if (Object.keys(payout).length > 0) patch.payout = payout;
  }
  return patch;
}

/** The asset list with the one at `index` moved by `delta` places (clamped). */
export function moveCashbackAsset<T>(
  list: T[],
  index: number,
  delta: number,
): T[] {
  const target = Math.min(Math.max(index + delta, 0), list.length - 1);
  if (target === index || index < 0 || index >= list.length) return list;
  const next = [...list];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

/**
 * A line of copy with its placeholders filled in, as the app shows it. A
 * placeholder with no value given is left as typed, so the preview shows it.
 */
export function fillCashbackAssetCopy(
  template: string,
  values: Record<string, string | undefined>,
): string {
  return template.replace(/\{(\w+)\}/g, (token, name: string) => {
    const value = values[name];
    return value === undefined ? token : value;
  });
}

/** The placeholders a line is expected to carry but does not. */
export function missingPlaceholders(
  field: CashbackAssetCopyField,
  line: string,
): string[] {
  const spec = CASHBACK_ASSET_COPY_FIELDS.find(
    (entry) => entry.field === field,
  );
  return (spec?.expects ?? []).filter((token) => !line.includes(token));
}

/** A change's field path as an admin reads it: "assets.BTC.color" → "Bitcoin · Colour". */
export function describeCashbackAssetField(field: string): string {
  if (field in CASHBACK_ASSET_SCALAR_LABELS) {
    return CASHBACK_ASSET_SCALAR_LABELS[field];
  }
  if (field === "assets.order") return "Asset order";
  const payout = /^payout\.(\w+)$/.exec(field);
  if (payout) {
    return (
      CASHBACK_ASSET_PAYOUT_LABELS[
        payout[1] as keyof CashbackAssetPayoutSettings
      ] ?? field
    );
  }
  const route = /^assets\.([A-Z]+)\.route\.(\w+)$/.exec(field);
  if (route) {
    const name =
      CASHBACK_ASSET_KEY_NAMES[route[1] as CashbackAssetKey] ?? route[1];
    return `${name} · Route ${(ROUTE_FIELD_LABELS[route[2] as keyof CashbackAssetRoute] ?? route[2]).toLowerCase()}`;
  }
  const asset = /^assets\.([A-Z]+)\.(\w+)$/.exec(field);
  if (asset) {
    const name =
      CASHBACK_ASSET_KEY_NAMES[asset[1] as CashbackAssetKey] ?? asset[1];
    return `${name} · ${ENTRY_FIELD_LABELS[asset[2]] ?? asset[2]}`;
  }
  const copy = /^copy\.(\w+)$/.exec(field);
  if (copy) {
    return (
      CASHBACK_ASSET_COPY_FIELDS.find((entry) => entry.field === copy[1])
        ?.label ?? field
    );
  }
  return field;
}

/** A change's value as text. */
export function formatCashbackAssetValue(
  field: string,
  value: unknown,
): string {
  if (/^assets\.[A-Z]+\.apyPercent$/.test(field)) {
    return typeof value === "number" ? `${value}%` : "No tag";
  }
  if (field === "payout.legacyPayoutsEndAt") {
    return typeof value === "string" && value !== ""
      ? formatUtc(value)
      : "Never";
  }
  if (value === null || value === undefined) return "—";
  if (
    (field === "payout.maxSlippagePercent" ||
      field === "payout.maxPriceGapPercent" ||
      field === "payout.maxExchangeGapPercent" ||
      field === "payout.gasMarginPercent") &&
    typeof value === "number"
  ) {
    return `${value}%`;
  }
  if (field === "payout.fuseMaxClaimUsd" && typeof value === "number") {
    return value === 0 ? "No cap" : `$${formatUsdBound(value)}`;
  }
  if (
    (field === "payout.poolBuyMinUsd" ||
      field === "payout.poolBuyReserveUsd") &&
    typeof value === "number"
  ) {
    return `$${formatUsdBound(value)}`;
  }
  if (field === "payout.poolBuyMaxUsd" && typeof value === "number") {
    return value === 0 ? "No cap" : `$${formatUsdBound(value)}`;
  }
  if (field === "payout.poolBuyEveryHours" && typeof value === "number") {
    return value === 1 ? "Every hour" : `Every ${value} hours`;
  }
  if (field === "payout.poolBuyRecipient" && value === "") return "Not set";
  if (field === "payout.fuseOnlySources" && Array.isArray(value)) {
    return value.length === 0
      ? "None: every reward follows the pick"
      : (value as CashbackAssetRewardSource[])
          .map((source) => CASHBACK_ASSET_FUSE_ONLY_LABELS[source] ?? source)
          .join(", ");
  }
  if (field === "payout.offHoursRule" && typeof value === "string") {
    return (
      CASHBACK_ASSET_OFF_HOURS_LABELS[value as CashbackAssetOffHoursRule] ??
      value
    );
  }
  if (/^assets\.[A-Z]+\.route\.hops$/.test(field) && Array.isArray(value)) {
    return value.length === 0
      ? "None (paid in USDC)"
      : (value as CashbackAssetSwapHop[])
          .map(
            (hop) =>
              `${shortAddress(hop.pool)} (tick ${hop.tickSpacing}) → ${shortAddress(hop.tokenOut)}`,
          )
          .join(", ");
  }
  if (/^assets\.[A-Z]+\.route\.exchangePair$/.test(field) && value === "") {
    return "None (priced at the Aero pool)";
  }
  if (/^assets\.[A-Z]+\.route\.buyShare$/.test(field)) {
    if (value === 0) return "0% Aero buy share";
    if (typeof value === "number") return `${value}% bought on Aero`;
  }
  if (value === "") return "None";
  if (field === "fuseShare" && typeof value === "number") {
    return formatCashbackRate(value);
  }
  if (
    (field === "exampleUsd" || field === "minClaimUsd") &&
    typeof value === "number"
  ) {
    return `$${formatUsdBound(value)}`;
  }
  if (field === "maxClaimUsd" && typeof value === "number") {
    return value === 0 ? "No maximum" : `$${formatUsdBound(value)}`;
  }
  if (field === "audience" && typeof value === "string") {
    return (
      CASHBACK_ASSET_AUDIENCE_LABELS[value as CashbackAssetAudience] ?? value
    );
  }
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (Array.isArray(value)) return value.length ? value.join(", ") : "None";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** "Mar 1, 2027" for a reset instant, in UTC (the month boundary is UTC). */
export function formatResetDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "1,000" or "2.5": a dollar figure without trailing zeros. */
function formatUsdBound(value: number): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/** "$47.32": a USD amount to the cent. */
/**
 * Sample amounts in USD fitted between a minimum and a maximum claim (0 for
 * either means none): returned as they are when their total already fits,
 * otherwise scaled to the limit they cross, in whole cents that add up to
 * that limit exactly (largest remainders take the leftover cents), so the
 * total is never under the minimum nor over the maximum.
 */
export function fitCashbackAssetSample(
  sample: readonly number[],
  minUsd: number,
  maxUsd: number,
): number[] {
  const cents = sample.map((value) => Math.round(value * 100));
  const total = cents.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return [...sample];
  // Limits in cents, rounded inward so the fitted total stays within them.
  const min =
    Number.isFinite(minUsd) && minUsd > 0 ? Math.ceil(minUsd * 100 - 1e-6) : 0;
  const max =
    Number.isFinite(maxUsd) && maxUsd > 0
      ? Math.floor(maxUsd * 100 + 1e-6)
      : Infinity;
  const target = total < min ? Math.min(min, max) : total > max ? max : total;
  if (target === total) return [...sample];
  const shares = cents.map((value) => (value * target) / total);
  const fitted = shares.map(Math.floor);
  let left = target - fitted.reduce((sum, value) => sum + value, 0);
  const order = shares
    .map((share, index) => ({ index, remainder: share - fitted[index] }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) break;
    fitted[index] += 1;
    left -= 1;
  }
  return fitted.map((value) => value / 100);
}

export function formatCashbackAssetUsd(value: number): string {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** A referral pool FUSE buy's status, as the dashboard names it. */
export const CASHBACK_ASSET_POOL_BUY_STATUS_LABELS: Record<
  CashbackAssetPoolBuyStatus,
  string
> = {
  reserved: "Starting",
  sending: "Buying",
  bought: "Bought",
  failed: "Failed",
};

/**
 * What one pool buy got: the FUSE it bought, or while it runs the FUSE it was
 * quoted (marked "~"), or "—" before it was quoted.
 */
export function cashbackAssetPoolBuyFuse(
  buy: Pick<CashbackAssetPoolBuy, "fuseOut" | "quotedFuse">,
): string {
  if (buy.fuseOut) return formatCashbackAssetTokenAmount(buy.fuseOut, 2);
  if (buy.quotedFuse) {
    return `~${formatCashbackAssetTokenAmount(buy.quotedFuse, 2)}`;
  }
  return "—";
}

export const CASHBACK_ASSET_REWARD_STATUS_LABELS: Record<
  CashbackAssetRewardItem["status"],
  string
> = {
  held: "Held until they pick an asset",
  pending: "Pending",
  ready: "Ready to claim",
  processing: "Processing",
  claimed: "Claimed",
};

export const CASHBACK_ASSET_REWARD_SOURCE_LABELS: Record<
  CashbackAssetRewardSource,
  string
> = {
  card_cashback: "Card cashback",
  referral: "Referral reward",
  ai_api_cashback: "AI API cashback",
};

/**
 * The ledger's totals per asset, one row each, in the settings' order: what
 * is pending, ready, processing and claimed. Assets with no rewards are left
 * out, and so are held rewards: they are in no asset until their user picks
 * one (the ledger files them under the default asset meanwhile).
 */
export function cashbackAssetRewardsByAsset(
  totals: Pick<CashbackAssetRewardTotals, "byAsset">,
  order: readonly CashbackAssetKey[] = CASHBACK_ASSET_KEYS,
): Array<{
  asset: CashbackAssetKey;
  pendingUsd: number;
  readyUsd: number;
  processingUsd: number;
  claimedUsd: number;
  count: number;
}> {
  const rows = new Map<
    CashbackAssetKey,
    {
      asset: CashbackAssetKey;
      pendingUsd: number;
      readyUsd: number;
      processingUsd: number;
      claimedUsd: number;
      count: number;
    }
  >();
  for (const entry of totals.byAsset) {
    if (entry.status === "refunded" || entry.status === "held") continue;
    const row = rows.get(entry.asset) ?? {
      asset: entry.asset,
      pendingUsd: 0,
      readyUsd: 0,
      processingUsd: 0,
      claimedUsd: 0,
      count: 0,
    };
    const field =
      entry.status === "pending"
        ? "pendingUsd"
        : entry.status === "claimable"
          ? "readyUsd"
          : entry.status === "claiming"
            ? "processingUsd"
            : "claimedUsd";
    row[field] = Math.round((row[field] + entry.rewardUsd) * 100) / 100;
    row.count += entry.count;
    rows.set(entry.asset, row);
  }
  const rank = (asset: CashbackAssetKey) => {
    const index = order.indexOf(asset);
    return index === -1 ? order.length : index;
  };
  return [...rows.values()].sort((a, b) => rank(a.asset) - rank(b.asset));
}

/** "0x9Ee3…D418": an address short enough for a table. */
export function shortAddress(address: string): string {
  const text = address.trim();
  return ADDRESS.test(text) ? `${text.slice(0, 6)}…${text.slice(-4)}` : text;
}

/**
 * A token amount (a decimal string) to read: grouped, with at most
 * `maxDecimals` decimals and no trailing zeros. Text that is not a number is
 * returned as it is.
 */
export function formatCashbackAssetTokenAmount(
  amount: string | null | undefined,
  maxDecimals = 6,
): string {
  if (amount === null || amount === undefined || amount.trim() === "") {
    return "—";
  }
  const match = /^(\d+)(?:\.(\d+))?$/.exec(amount.trim());
  if (!match) return amount;
  const whole = BigInt(match[1]).toLocaleString("en-US");
  const fraction = (match[2] ?? "").slice(0, maxDecimals).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

/**
 * Two token amounts to compare, held against owed: as
 * {@link formatCashbackAssetTokenAmount} shows them, unless that shows
 * different amounts the same (dust beyond its decimals), then in full.
 */
export function formatCashbackAssetTokenAmounts(
  held: string,
  owed: string,
): [string, string] {
  const short: [string, string] = [
    formatCashbackAssetTokenAmount(held),
    formatCashbackAssetTokenAmount(owed),
  ];
  if (short[0] !== short[1]) return short;
  const full = (amount: string) =>
    formatCashbackAssetTokenAmount(amount, Number.POSITIVE_INFINITY);
  return [full(held), full(owed)];
}

/** A new swap for a route's editor: its token defaults to the route's. */
export function newCashbackAssetHop(
  route: CashbackAssetRouteDraft,
): CashbackAssetSwapHopDraft {
  return { pool: "", tickSpacing: "", tokenOut: route.token };
}

/**
 * A token's USD price to read: cents from $1 up, more digits below it, so a
 * FUSE price of $0.0123 does not show as $0.01. Null is "—".
 */
export function formatCashbackAssetPrice(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  if (value >= 1 || value === 0) return formatUsd(value, 2);
  const digits = Math.min(8, Math.max(2, 2 - Math.floor(Math.log10(value))));
  return formatUsd(value, digits);
}

/** A token the payout wallet pays from its own balance, against what is owed in it. */
export interface CashbackAssetBalanceNeed {
  asset: CashbackAssetKey;
  label: string;
  payoutToken: string;
  /** What is owed in it, a decimal string. */
  owed: string;
  /**
   * What the wallet can pay of it, a decimal string; null unknown. For a
   * vault's shares (soFUSE): those held plus those its FUSE would mint.
   */
  holds: string | null;
  /** The wallet holds less than is owed: claims beyond it are not sent. */
  short: boolean;
  /**
   * What to top the wallet up with: the token itself, or the token a vault's
   * shares are minted from (FUSE for soFUSE).
   */
  topUpWith: string;
}

/**
 * What the payout wallet is topped up with for an asset paid from its
 * balance: the payout token itself, or with a vault, the token its shares are
 * minted from (FUSE for soFUSE). The server's own rule, for the editor's text.
 */
export function cashbackAssetTopUpToken(entry: {
  key: CashbackAssetKey;
  payoutToken: string;
  route: { vault: string } | null;
}): string {
  if (!entry.route || entry.route.vault.trim() === "") return entry.payoutToken;
  if (entry.key === "FUSE") return "FUSE";
  return `${entry.payoutToken} or the token it is minted from`;
}

/** `a` < `b` for two decimal strings, exactly (no float rounding). */
function decimalLess(a: string, b: string): boolean | null {
  const parse = (text: string) => /^(\d+)(?:\.(\d+))?$/.exec(text.trim());
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return null;
  const decimals = Math.max(x[2]?.length ?? 0, y[2]?.length ?? 0);
  const units = (match: RegExpExecArray) =>
    BigInt(match[1] + (match[2] ?? "").padEnd(decimals, "0"));
  return units(x) < units(y);
}

/**
 * What the payout wallet must hold for everything owed: USDC to buy every
 * asset it does not pay from its own balance (all of them on an older
 * backend), and each token it pays from its balance (FUSE, or soFUSE minted
 * from its FUSE) against what is owed in it. `usdcShort` is null while either
 * side is unknown. Rewards still in a token their asset no longer pays wait
 * to be converted and are in neither.
 */
export function cashbackAssetWalletNeeds(owed: CashbackAssetOwedView): {
  usdcCostUsdNow: number | null;
  usdcShort: boolean | null;
  balances: CashbackAssetBalanceNeed[];
} {
  const usdcCostUsdNow =
    owed.usdcCostUsdNow === undefined
      ? owed.totalCostUsdNow
      : owed.usdcCostUsdNow;
  const usdc = owed.wallet.usdc === null ? null : Number(owed.wallet.usdc);
  const usdcShort =
    usdc === null || usdcCostUsdNow === null || !Number.isFinite(usdc)
      ? null
      : usdc < usdcCostUsdNow;
  const balances = owed.assets
    .filter((row) => row.payFromBalance && !row.paidNowAs)
    .map((row) => {
      const holds = row.walletHolds ?? null;
      return {
        asset: row.asset,
        label: row.label,
        payoutToken: row.payoutToken,
        owed: row.tokenAmount,
        holds,
        short: holds !== null && decimalLess(holds, row.tokenAmount) === true,
        topUpWith: row.walletUnderlying?.symbol ?? row.payoutToken,
      };
    });
  return { usdcCostUsdNow, usdcShort, balances };
}
