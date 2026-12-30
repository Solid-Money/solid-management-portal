import {
  humanizeSetting,
  settingText,
  type SettingChange,
} from "@/lib/setting-changes";
import { formatDateTime, formatNumber, formatUsd } from "@/lib/utils";

/** How the admin audit log reads, on a user's page and on the Audit log page. */

/** Any write the portal made that no feature records under a name of its own. */
const PORTAL_CHANGE = "portal_change";

export interface AuditedAction {
  action: string;
  metadata?: Record<string, unknown> | null;
}

export type AuditBadgeVariant = "warning" | "success" | "info" | "danger" | "muted";

/**
 * How each admin action reads in the trail. Mirrors `AdminAuditAction` in
 * accounts-service; an action added there before it is added here still shows,
 * under its raw name.
 */
export const AUDIT_ACTION_LABELS: Record<
  string,
  { label: string; variant: AuditBadgeVariant }
> = {
    account_recovered: { label: "Account recovered", variant: "success" },
    card_spend_closure_block_lifted: {
      label: "Leftover closure block lifted",
      variant: "success",
    },
    account_suspended: { label: "Account suspended", variant: "danger" },
    account_unsuspended: { label: "Suspension lifted", variant: "success" },
    account_security_closed: {
      label: "Closed for security",
      variant: "danger",
    },
    recovery_code_sent: { label: "Recovery code sent", variant: "info" },
    account_email_set: { label: "Recovery email changed", variant: "danger" },
    two_factor_reset: { label: "2FA reset", variant: "warning" },
    push_campaign_test_sent: { label: "Test push sent", variant: "muted" },
    card_frozen: { label: "Card frozen", variant: "warning" },
    card_unfrozen: { label: "Card unfrozen", variant: "success" },
    card_issued: { label: "Card issued", variant: "info" },
    card_canceled: { label: "Card canceled", variant: "danger" },
    card_relinked: { label: "Card re-linked", variant: "info" },
    card_country_exception_granted: { label: "Country exception granted", variant: "success" },
    card_country_exception_revoked: { label: "Country exception revoked", variant: "warning" },
    card_activation_failure_cleared: {
      label: "Card error cleared",
      variant: "info",
    },
    cashback_rate_user_set: { label: "Cashback rate set", variant: "info" },
    cashback_rate_user_cleared: {
      label: "Cashback rate cleared",
      variant: "muted",
    },
    cashback_rate_transaction_set: {
      label: "Transaction cashback rate set",
      variant: "info",
    },
    cashback_rate_transaction_cleared: {
      label: "Transaction cashback rate cleared",
      variant: "muted",
    },
    tier_trial_gifted: { label: "Tier trial gifted", variant: "info" },
    tier_trial_extended: { label: "Tier trial extended", variant: "info" },
    tier_trial_revoked: { label: "Tier trial revoked", variant: "warning" },
    referral_reward_reevaluated: {
      label: "Referral reward re-evaluated",
      variant: "info",
    },
    referral_reward_held: { label: "Referral reward held", variant: "warning" },
    referral_reward_approved: {
      label: "Referral reward approved",
      variant: "success",
    },
    referral_reward_rejected: {
      label: "Referral reward rejected",
      variant: "danger",
    },
    referral_reward_goodwill_approved: {
      label: "Referral reward approved as goodwill",
      variant: "success",
    },
    referral_reward_rechecked: {
      label: "Referral reward re-checked",
      variant: "warning",
    },
    referral_debt_refunded: {
      label: "Referral debt paid back",
      variant: "success",
    },
    referral_referrer_blocked: {
      label: "Blocked from referral rewards",
      variant: "danger",
    },
    referral_referrer_unblocked: {
      label: "Referral block lifted",
      variant: "success",
    },
    card_liquidation_proposed: {
      label: "Card loan liquidation proposed",
      variant: "danger",
    },
    tier_lock_reevaluated: { label: "Tier lock re-evaluated", variant: "info" },
    tier_refund_requested: { label: "Tier refund asked for", variant: "warning" },
    tier_refund_approved: { label: "Tier refund approved", variant: "info" },
    tier_refund_rejected: { label: "Tier refund rejected", variant: "muted" },
    tier_refund_sent: { label: "Tier refund sent", variant: "info" },
    tier_refund_confirmed: { label: "Tier refunded", variant: "success" },
    tier_refund_failed: { label: "Tier refund transfer failed", variant: "danger" },
    tier_balance_reevaluated: {
      label: "Hold in Earn route re-evaluated",
      variant: "info",
    },
    tier_balance_config_updated: {
      label: "Hold in Earn route config changed",
      variant: "warning",
    },
    cashback_bands_config_updated: {
      label: "Cashback bands config changed",
      variant: "warning",
    },
    cashback_asset_config_updated: {
      label: "Cashback asset config changed",
      variant: "warning",
    },
    cashback_asset_rewards_converted: {
      label: "Cashback asset rewards converted",
      variant: "warning",
    },
    wirex_questionnaire_config_updated: {
      label: "Wirex questionnaire settings changed",
      variant: "warning",
    },
    wirex_questionnaire_imported: {
      label: "Wirex questionnaire imported",
      variant: "warning",
    },
    wirex_questionnaire_action_run: {
      label: "Wirex questionnaire action run",
      variant: "info",
    },
    wirex_questionnaire_answers_reset: {
      label: "Wirex questionnaire answers reset",
      variant: "warning",
    },
    cashback_failed_reevaluated: {
      label: "Failed cashback re-sent",
      variant: "info",
    },
    cashback_withheld: {
      label: "Unpaid cashback withheld",
      variant: "danger",
    },
    cashback_trial_terms_applied: {
      label: "Trial cashback terms applied",
      variant: "info",
    },
    cashback_partial_refund_restored: {
      label: "Cashback restored after partial refund",
      variant: "info",
    },
    cashback_stuck_send_closed: {
      label: "Stuck cashback closed as paid",
      variant: "success",
    },
    cashback_stuck_send_released: {
      label: "Stuck cashback released to pay again",
      variant: "info",
    },
    kyc_verification_reset: {
      label: "KYC verification reset",
      variant: "warning",
    },
    sumsub_check_linked: {
      label: "Existing Sumsub check linked",
      variant: "info",
    },
    wirex_kyc_rechecked: {
      label: "Wirex status re-checked",
      variant: "info",
    },
    virtual_account_onboarding_retried: {
      label: "Virtual account resubmitted",
      variant: "info",
    },
    virtual_account_data_removed: {
      label: "Virtual account data removed",
      variant: "danger",
    },
    internal_team_member_added: {
      label: "Added to internal team",
      variant: "info",
    },
    internal_team_member_removed: {
      label: "Removed from internal team",
      variant: "warning",
    },
    internal_team_member_restored: {
      label: "Restored to internal team",
      variant: "info",
    },
    internal_team_feature_assigned: {
      label: "Internal team feature assigned",
      variant: "info",
    },
    internal_team_feature_removed: {
      label: "Internal team feature removed",
      variant: "warning",
    },
    card_credit_granted: { label: "Card credit granted", variant: "success" },
    card_credit_removed: { label: "Card credit removed", variant: "warning" },
    referral_v4_reward_cancelled: {
      label: "Referral v4 reward cancelled",
      variant: "warning",
    },
    referral_review_decided: {
      label: "Referral review decided",
      variant: "info",
    },
    ai_api_key_updated: { label: "AI API key changed", variant: "warning" },
    ai_api_account_updated: {
      label: "AI API account changed",
      variant: "warning",
    },
    activity_resynced: { label: "Activity re-synced", variant: "info" },
    hidden_activity_restored: {
      label: "Hidden activity restored",
      variant: "info",
    },
  };

/** How the audit trail names a referral v4 reward step. */
const REFERRAL_V4_STEP_LABELS: Record<string, string> = {
  welcome: "Welcome bonus",
  big_spender: "Big spender bonus",
  upgrade: "Upgrade bonus",
};

/** How the audit trail names an internal team feature. */
const INTERNAL_TEAM_FEATURE_LABELS: Record<string, string> = {
  wirex_virtual_account: "Wirex EUR account",
  spend_modes: "Credit & Smart spend modes",
  deposit_tokens: "New deposit tokens",
  // No longer a tag (the EUR vault is open to everyone); kept so past entries read.
  eur_vault: "EUR vault",
  ai_api: "AI API",
  referral_v4: "Referral v4",
  wallet_topup: "Apple Pay & Google Pay top-up",
  tier_balance_route: "Hold in Earn tier route",
  cashback_bands: "Cashback bands",
  cashback_asset: "Cashback asset",
  cashback_purchase_limit: "Per-purchase cashback limit",
};

/** How the audit trail names an admin's change to a user's AI API. */
const AI_API_CHANGE_LABELS: Record<string, string> = {
  disable: "disabled",
  enable: "enabled",
  revoke: "deleted",
  set_limit: "limit lowered",
  pause: "paused",
  resume: "resumed",
  retry_charge: "charge retried",
};

const stringField = (entry: AuditedAction, key: string): string | null => {
  const value = entry.metadata?.[key];
  return typeof value === "string" && value ? value : null;
};

/** The one or two facts that make an entry readable without opening Mongo. */
export function auditDetail(entry: AuditedAction): string | null {
  if (entry.action === PORTAL_CHANGE) return auditPlace(entry);

  if (entry.action === "push_campaign_test_sent") {
    // The copy that reached this user's phone, one title per variant.
    const variants = entry.metadata?.variants;
    if (!Array.isArray(variants)) return null;
    const titles = variants
      .map((v: unknown) => (v as { title?: unknown })?.title)
      .filter((title): title is string => typeof title === "string");
    return titles.length ? titles.map((t) => `“${t}”`).join(" · ") : null;
  }

  if (entry.action === "account_recovered") {
    const closedAt = stringField(entry, "closedAt");
    const stillBlocked = stringField(entry, "remainingSpendBlockReason");
    const parts = [
      closedAt ? `closed ${formatDateTime(closedAt)}` : null,
      stillBlocked ? `card spend still blocked: ${stillBlocked}` : null,
    ].filter(Boolean);
    return parts.length ? parts.join(" · ") : null;
  }

  if (entry.action === "card_spend_closure_block_lifted") {
    const declines = entry.metadata?.declinesInWindow;
    const days = entry.metadata?.declineWindowDays;
    const lastAt = stringField(entry, "lastDeclineAt");
    const parts = [
      typeof declines === "number" && typeof days === "number"
        ? `${declines} decline${declines === 1 ? "" : "s"} in the ${days} days before`
        : null,
      lastAt ? `last ${formatDateTime(lastAt)}` : null,
    ].filter(Boolean);
    return parts.length ? parts.join(" · ") : null;
  }

  if (entry.action === "account_suspended") {
    const sessions = entry.metadata?.sessionsInvalidated;
    return typeof sessions === "number"
      ? `${sessions} session${sessions === 1 ? "" : "s"} ended`
      : null;
  }

  if (entry.action === "account_unsuspended") {
    const lifted = entry.metadata?.suspension as
      | { adminEmail?: unknown; at?: unknown; reason?: unknown }
      | undefined;
    if (!lifted || typeof lifted.adminEmail !== "string") return null;
    const at =
      typeof lifted.at === "string" ? ` on ${formatDateTime(lifted.at)}` : "";
    const why = typeof lifted.reason === "string" ? `: ${lifted.reason}` : "";
    return `suspended by ${lifted.adminEmail}${at}${why}`;
  }

  if (entry.action === "ai_api_key_updated") {
    const keyName = stringField(entry, "keyName");
    const change = stringField(entry, "change");
    const from = entry.metadata?.from;
    const to = entry.metadata?.to;
    const label = change ? (AI_API_CHANGE_LABELS[change] ?? change) : null;
    const limit =
      typeof from === "number" && typeof to === "number"
        ? ` $${from} → $${to}`
        : "";
    return keyName && label ? `${keyName}: ${label}${limit}` : label;
  }

  if (entry.action === "ai_api_account_updated") {
    const change = stringField(entry, "change");
    if (!change) return null;
    const label = AI_API_CHANGE_LABELS[change] ?? change;
    if (change === "retry_charge" && typeof entry.metadata?.charged === "boolean") {
      return `${label}: ${entry.metadata.charged ? "charged" : "not charged"}`;
    }
    return label;
  }

  if (entry.action === "referral_reward_reevaluated") {
    return referralReevaluationDetail(entry);
  }

  if (entry.action === "hidden_activity_restored") {
    const restored = entry.metadata?.restored;
    if (typeof restored !== "number") return null;
    return `${restored} row${restored === 1 ? "" : "s"} put back in Activity`;
  }

  if (entry.action === "activity_resynced") {
    const synced = entry.metadata?.synced;
    const errors = entry.metadata?.errors;
    if (typeof synced !== "number") return null;
    const failed =
      typeof errors === "number" && errors > 0
        ? ` · ${errors} chain${errors === 1 ? "" : "s"} failed`
        : "";
    return `${synced} row${synced === 1 ? "" : "s"} read${failed}`;
  }

  if (
    entry.action === "card_credit_granted" ||
    entry.action === "card_credit_removed"
  ) {
    const amount = entry.metadata?.amountUsd;
    const balance = entry.metadata?.balanceAfterUsd;
    const parts = [
      typeof amount === "number"
        ? `${entry.action === "card_credit_granted" ? "+" : "−"}${formatUsd(
            Math.abs(amount),
          )}`
        : null,
      typeof balance === "number"
        ? `${formatUsd(balance)} available after`
        : null,
    ].filter(Boolean);
    return parts.length ? parts.join(" · ") : null;
  }

  if (
    entry.action === "referral_reward_held" ||
    entry.action === "referral_reward_approved" ||
    entry.action === "referral_reward_rejected"
  ) {
    const from = stringField(entry, "previousStatus");
    const to = stringField(entry, "status");
    const parts = [
      from && to ? `${from} → ${to}` : null,
      entry.metadata?.friendOnly === true ? "friend paid only" : null,
    ].filter(Boolean);
    return parts.length ? parts.join(" · ") : null;
  }

  if (entry.action === "referral_reward_goodwill_approved") {
    const from = stringField(entry, "previousStatus");
    const to = stringField(entry, "status");
    const bar = entry.metadata?.spendTargetUsd;
    const previousBar = entry.metadata?.previousSpendTargetUsd;
    const referrer = entry.metadata?.referrerRewardUsd;
    const friend = entry.metadata?.newUserRewardUsd;
    const token = stringField(entry, "payoutToken");
    const parts = [
      from && to ? `${from} → ${to}` : null,
      entry.metadata?.originalTerms === true ? "original terms" : null,
      typeof bar === "number"
        ? typeof previousBar === "number" && previousBar !== bar
          ? `bar ${formatUsd(previousBar, 0)} → ${formatUsd(bar, 0)}`
          : `bar ${formatUsd(bar, 0)}`
        : null,
      typeof referrer === "number" && typeof friend === "number"
        ? `${formatUsd(referrer, 0)} + ${formatUsd(friend, 0)}${
            token ? ` in ${token}` : ""
          }`
        : null,
    ].filter(Boolean);
    return parts.length ? parts.join(" · ") : null;
  }

  if (entry.action === "referral_v4_reward_cancelled") {
    const step = stringField(entry, "step");
    const side = stringField(entry, "side");
    const amount = entry.metadata?.amountUsd;
    const parts = [
      step ? REFERRAL_V4_STEP_LABELS[step] ?? step : null,
      side,
      typeof amount === "number" ? formatUsd(amount) : null,
      stringField(entry, "previousStatus")
        ? `was ${stringField(entry, "previousStatus")}`
        : null,
    ].filter(Boolean);
    return parts.length ? parts.join(" · ") : null;
  }

  if (entry.action === "referral_review_decided") {
    const decision = stringField(entry, "decision");
    const kind = stringField(entry, "kind");
    const parts = [
      decision === "approve"
        ? "approved"
        : decision === "reject"
          ? "rejected"
          : decision,
      kind === "legacy" ? "legacy reward" : kind ? `${kind} reward` : null,
      stringField(entry, "status") ? `→ ${stringField(entry, "status")}` : null,
    ].filter(Boolean);
    return parts.length ? parts.join(" ") : null;
  }

  if (entry.action === "referral_reward_rechecked") {
    const outcome = stringField(entry, "outcome");
    const reasons = entry.metadata?.reasons;
    return outcome
      ? `${outcome}${
          Array.isArray(reasons) && reasons.length
            ? `: ${reasons.join(", ")}`
            : ""
        }`
      : null;
  }

  if (entry.action === "referral_referrer_blocked") {
    const mode = stringField(entry, "mode");
    const counts = ["held", "voided", "withheld"]
      .map((key) => {
        const value = entry.metadata?.[key];
        return typeof value === "number" && value > 0
          ? `${formatNumber(value, 0, 0)} ${key}`
          : null;
      })
      .filter(Boolean);
    return [mode ? `mode: ${mode}` : null, ...counts]
      .filter(Boolean)
      .join(" · ") || null;
  }

  if (entry.action === "cashback_failed_reevaluated") {
    const count = entry.metadata?.rearmed;
    return typeof count === "number"
      ? `${count} row${count === 1 ? "" : "s"} back in the retry queue`
      : null;
  }

  if (entry.action === "cashback_partial_refund_restored") {
    const count = entry.metadata?.restored;
    const usd = entry.metadata?.owedUsd;
    if (typeof count !== "number") return null;
    return [
      `${count} row${count === 1 ? "" : "s"} back in the payout queue`,
      typeof usd === "number" && usd > 0 ? `about ${formatUsd(usd)}` : null,
    ]
      .filter(Boolean)
      .join(" · ");
  }

  if (entry.action === "cashback_stuck_send_closed") {
    const merchant = entry.metadata?.merchantName;
    const sent = entry.metadata?.sentAmount;
    const token = entry.metadata?.token;
    const txHash = entry.metadata?.txHash;
    return [
      typeof merchant === "string" ? merchant : null,
      typeof sent === "string"
        ? `${sent}${typeof token === "string" ? ` ${token}` : ""} sent`
        : null,
      typeof txHash === "string" ? `tx ${txHash.slice(0, 10)}…` : null,
    ]
      .filter(Boolean)
      .join(" · ");
  }

  if (entry.action === "cashback_stuck_send_released") {
    const merchant = entry.metadata?.merchantName;
    return [
      typeof merchant === "string" ? merchant : null,
      "no transfer went out; back in the payout queue",
    ]
      .filter(Boolean)
      .join(" · ");
  }

  if (entry.action === "cashback_trial_terms_applied") {
    const rows = entry.metadata?.rows;
    const usd = entry.metadata?.additionalUsd;
    if (!Array.isArray(rows)) return null;
    return [
      `${rows.length} row${rows.length === 1 ? "" : "s"} corrected`,
      typeof usd === "number" && usd > 0
        ? `up to ${formatUsd(usd)} more`
        : null,
    ]
      .filter(Boolean)
      .join(" · ");
  }

  if (entry.action === "cashback_withheld") {
    const count = entry.metadata?.withheld;
    return typeof count === "number"
      ? `${formatNumber(count, 0, 0)} unpaid row${count === 1 ? "" : "s"} withheld`
      : null;
  }

  if (entry.action.startsWith("tier_refund_")) {
    const amount = stringField(entry, "amountUsd");
    const txHash = stringField(entry, "txHash");
    return [
      amount ? `$${amount}` : null,
      entry.metadata?.expired === true ? "lapsed without approval" : null,
      txHash ? `tx ${txHash.slice(0, 10)}…` : null,
    ]
      .filter(Boolean)
      .join(" · ") || null;
  }

  if (entry.action === "tier_lock_reevaluated") {
    const from = stringField(entry, "lockTierBefore");
    const to = stringField(entry, "lockTierAfter");
    return from && to ? `lock grants ${from} → ${to}` : null;
  }

  if (entry.action === "recovery_code_sent") {
    const emailHint = stringField(entry, "emailHint");
    return emailHint ? `sent to ${emailHint}` : null;
  }

  if (entry.action === "two_factor_reset") {
    // When the removed authenticator was set up and last used — what a later
    // "was that the owner's device?" is answered from. Never its secret.
    const enrolledAt = stringField(entry, "enrolledAt");
    const lastUsedAt = stringField(entry, "lastUsedAt");
    if (!enrolledAt && !lastUsedAt) return null;
    return [
      entry.metadata?.wasVerified === false
        ? "unfinished setup removed"
        : "authenticator removed",
      enrolledAt ? `set up ${formatDateTime(enrolledAt)}` : null,
      lastUsedAt ? `last used ${formatDateTime(lastUsedAt)}` : "never used",
    ]
      .filter(Boolean)
      .join(" · ");
  }

  if (entry.action === "account_email_set") {
    // Both addresses in full: this row is the record of which inbox was put in
    // control of the account, and a masked one could not settle a later
    // dispute about it.
    const previous = stringField(entry, "previousEmail");
    const next =
      stringField(entry, "email") ?? stringField(entry, "attemptedEmail");
    if (!next) return null;
    return `${previous ?? "none on file"} → ${next}`;
  }

  if (
    entry.action === "internal_team_feature_assigned" ||
    entry.action === "internal_team_feature_removed"
  ) {
    const feature = stringField(entry, "feature");
    return feature ? (INTERNAL_TEAM_FEATURE_LABELS[feature] ?? feature) : null;
  }

  if (entry.action === "virtual_account_data_removed") {
    // Which provider's data went, and whether that moved the user — the two
    // things a later "why is my bank account different?" is answered from.
    const provider = stringField(entry, "provider");
    const switchedTo = stringField(entry, "switchedTo");
    if (!provider) return null;
    return [
      `${provider === "wirex" ? "Wirex" : "Rain"} data removed`,
      switchedTo
        ? `switched to ${switchedTo === "wirex" ? "Wirex" : "Rain"}`
        : null,
    ]
      .filter(Boolean)
      .join(" · ");
  }

  const cardId = stringField(entry, "cardId");
  return cardId ? `card ${cardId.slice(0, 8)}…` : null;
}

/** "reversed → qualified · $79.77 net against $75" for a re-evaluation. */
function referralReevaluationDetail(entry: AuditedAction): string | null {
  const from = stringField(entry, "previousStatus");
  const to = stringField(entry, "status");
  const net = entry.metadata?.netSpendUsd;
  const target = entry.metadata?.spendTargetUsd;

  const parts = [
    from && to ? `${from} → ${to}` : null,
    typeof net === "number" && typeof target === "number"
      ? `${formatUsd(net)} net against ${formatUsd(target, 0)}`
      : null,
    stringField(entry, "reversalReason")
      ? `still void: ${stringField(entry, "reversalReason")}`
      : null,
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

/** The parts of the admin API whose own name is not what the portal calls them. */
const AREA_LABELS: Record<string, string> = {
  banners: "Promotions banners",
  "card-fx-pricing": "Card FX pricing",
  "country-access": "Countries",
  kols: "KOLs",
  "landing-config": "Landing page APY",
  "promotions-banner": "Promotions banner",
  "rewards-config": "Rewards and fees",
  "support/help": "Help center",
  "turnkey-otp": "Sign-in codes",
  "whats-new": "What's new",
};

/** "rewards-config" → "Rewards and fees". */
export const auditAreaLabel = (area: string): string =>
  AREA_LABELS[area] ?? humanizeSetting(area);

/** What a write request did, as far as its method says. */
const METHOD_LABELS: Record<
  string,
  { label: string; variant: AuditBadgeVariant }
> = {
  DELETE: { label: "Removed", variant: "danger" },
  PATCH: { label: "Changed", variant: "warning" },
  PUT: { label: "Changed", variant: "warning" },
  POST: { label: "Submitted", variant: "info" },
};

/** The badge an entry gets. An action with no label yet reads as its own name. */
export function auditActionLabel(entry: AuditedAction): {
  label: string;
  variant: AuditBadgeVariant;
} {
  if (entry.action === PORTAL_CHANGE) {
    const method = stringField(entry, "route")?.split(" ")[0] ?? "";
    return METHOD_LABELS[method] ?? { label: "Changed", variant: "warning" };
  }
  return (
    AUDIT_ACTION_LABELS[entry.action] ?? {
      label: humanizeSetting(entry.action),
      variant: "muted",
    }
  );
}

/** The name an action goes by in the page's filter. */
export const auditActionName = (action: string): string =>
  action === PORTAL_CHANGE
    ? "Portal change"
    : (AUDIT_ACTION_LABELS[action]?.label ?? humanizeSetting(action));

/**
 * Where a portal change was made: "PATCH rewards-config/yield-boost" reads
 * "Rewards and fees › Yield boost". Null for any other action.
 */
export function auditPlace(entry: AuditedAction): string | null {
  if (entry.action !== PORTAL_CHANGE) return null;
  const area = stringField(entry, "area");
  const path = stringField(entry, "route")?.split(" ")[1] ?? "";
  if (!area) return path || null;
  const rest = path
    .slice(path.startsWith(area) ? area.length : 0)
    .split("/")
    .filter((part) => part && !part.startsWith(":"));
  return [auditAreaLabel(area), ...rest.map(humanizeSetting)].join(" › ");
}

/** The config store keeps every value as text, so its switches read on / off. */
const storedText = (value: unknown): string =>
  value === "true" || value === "false"
    ? settingText(value === "true")
    : settingText(value);

/** What the entry says it moved, where it recorded that. */
export function auditChanges(entry: AuditedAction): SettingChange[] {
  const changes = entry.metadata?.changes;
  if (!Array.isArray(changes)) return [];
  return changes.flatMap((change: unknown): SettingChange[] => {
    if (typeof change !== "object" || change === null) return [];
    const { field, from, to, added, removed } = change as Record<
      string,
      unknown
    >;
    if (typeof field !== "string") return [];
    const label = humanizeSetting(field);
    if (Array.isArray(added) || Array.isArray(removed)) {
      return [
        {
          label,
          added: Array.isArray(added) ? added.map(storedText) : [],
          removed: Array.isArray(removed) ? removed.map(storedText) : [],
        },
      ];
    }
    return [{ label, from: storedText(from), to: storedText(to) }];
  });
}
