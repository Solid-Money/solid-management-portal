/** Why every key on a user's account is stopped at once. */
export type AiApiPauseReason = "wallet_empty" | "billing_mandate" | "admin";

export type AiApiKeyStatus = "active" | "limit_reached" | "paused" | "disabled";

export type AiApiChargeStatus = "open" | "processing" | "charged" | "waived";

export type AiApiChargeFailure =
  | "wallet_empty"
  | "billing_mandate"
  | "too_early"
  | "transient"
  /** Solid put the Safe on hold in the billing module. */
  | "safe_held";

export type AiApiCashbackStatus = "none" | "pending" | "paid" | "failed";

/** Tokens by how they are priced. */
export interface AiApiTokenSplit {
  input: number;
  /** Input read from the prompt cache. */
  cachedInput: number;
  /** Input written to the prompt cache. */
  cacheWrite: number;
  output: number;
}

/** GET /admin/v1/ai-api — totals over a date range. */
export interface AiApiAdminOverview {
  from: string;
  to: string;
  usage: {
    requests: number;
    tokens: number;
    /** What the upstream calls cost at our prices, before limits. */
    costUsd: number;
    /** What users are charged: cost, clamped to each key's limit. */
    billedUsd: number;
    /** Requests metered from an estimate (a stream the client abandoned). */
    estimatedRequests: number;
    activeUsers: number;
    activeKeys: number;
  };
  charges: {
    count: number;
    chargedUsd: number;
    openCount: number;
    openUsd: number;
    failingCount: number;
  };
  cashback: { bookedUsd: number; paidUsd: number; pendingUsd: number };
  keys: {
    active: number;
    users: number;
    /** Keys created in the selected range, including any later revoked. */
    activation12h?: { created: number; activated: number; pending: number };
  };
  pausedAccounts: number;
  byModel: {
    model: string;
    name: string;
    requests: number;
    tokens: number;
    costUsd: number;
    billedUsd: number;
    /**
     * Average output tokens per second while streaming, over the range's
     * streamed requests. Null when too few ran to say; absent from older
     * backends.
     */
    tokensPerSecond?: number | null;
    /**
     * Average time from the request to the first generated output (text,
     * reasoning or tool arguments), ms, over the same requests. Null when too
     * few ran; absent from older backends.
     */
    timeToFirstTokenMs?: number | null;
  }[];
  byDay: { day: string; requests: number; billedUsd: number; users: number }[];
}

export interface AiApiAdminUserRow {
  userId: string;
  username: string | null;
  email: string | null;
  keys: number;
  /** Only keys created through the selected campaign, including deleted ones. */
  usedKeys?: number;
  spentThisMonthUsd: number;
  requestsThisMonth: number;
  paused: boolean;
  pausedReason: AiApiPauseReason | null;
  /** The user's active keys' monthly limits added up, USD. Absent from older backends. */
  limitUsd?: number;
  /**
   * The active key that has used the largest share of its monthly limit this
   * month. Null when there is none; absent from older backends.
   */
  closestKey?: AiApiClosestKey | null;
}

/** A key's spend this month against its monthly limit. */
export interface AiApiClosestKey {
  keyId: string;
  name: string;
  spentUsd: number;
  limitUsd: number;
  /** `spentUsd / limitUsd`: 0.82 is 82%. */
  usedShare: number;
}

export interface AiApiAdminUsersPage {
  data: AiApiAdminUserRow[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    campaignId?: string;
    activatedUsers?: number;
  };
}

export interface AiApiAdminKey {
  id: string;
  name: string;
  last4: string;
  monthlyLimitUsd: number;
  spentThisMonthUsd: number;
  cashbackThisMonthUsd: number;
  requestsThisMonth: number;
  /** This month's tokens through the key. Absent from older backends. */
  tokensThisMonth?: AiApiTokenSplit;
  status: AiApiKeyStatus;
  lastUsedAt: string | null;
  firstUsedAt?: string | null;
  googleAdsCampaignId?: string | null;
  createdAt: string;
  revokedAt: string | null;
  disabledAt: string | null;
  disabledReason: string | null;
  disabledBy: string | null;
}

export interface AiApiAdminCharge {
  id: string;
  status: AiApiChargeStatus;
  fromDay: string;
  toDay: string;
  amountUsd: number;
  requests: number;
  keys: { keyId: string; name: string; amountUsd: number; requests: number }[];
  attempts: number;
  failure: AiApiChargeFailure | null;
  lastError: string | null;
  nextAttemptAt: string | null;
  chargedAt: string | null;
  transactionHash: string | null;
  cashbackUsd: number;
  cashbackStatus: AiApiCashbackStatus;
  cashbackPayoutAt: string | null;
  cashbackPaidAt: string | null;
  cashbackTxHash: string | null;
  /** The chain `cashbackTxHash` is on: Base (8453) or Fuse (122). Optional for older backends. */
  cashbackChainId?: number | null;
  cashbackLastError: string | null;
}

export interface AiApiAdminMandate {
  moduleEnabled: boolean;
  registered: boolean;
  paused: boolean;
  cancelled: boolean;
  maxPerPeriodUsd: number;
  periodSeconds: number;
}

/** GET /admin/v1/ai-api/users/:userId */
export interface AiApiAdminUser {
  user: {
    userId: string;
    username: string | null;
    email: string | null;
    safeAddress: string | null;
  };
  /** Whether this user may create keys now (rollout gate and kill switch). */
  available: boolean;
  month: {
    key: string;
    spentUsd: number;
    cashbackUsd: number;
    requests: number;
    /** Tokens across all the user's keys this month. Absent from older backends. */
    tokens?: AiApiTokenSplit;
    resetsAt: string;
  };
  daily: { day: string; spentUsd: number }[];
  topModels: {
    model: string;
    name: string;
    tokens: number;
    requests: number;
    spentUsd: number;
  }[];
  billing: {
    configured: boolean;
    chainId: number;
    moduleAddress: string | null;
    periodSeconds: number;
    mandate: AiApiAdminMandate | null;
    requiredMandateUsd: number;
    needsMandate: boolean;
    /** The Wallet's billing tokens on Base, in USD: USDC at par, soUSD at its share price. */
    walletBalanceUsd: number | null;
    /** What a charge draws from, in order: ["USDC"], later ["USDC", "soUSD"]. */
    billingTokens: string[];
    openChargeUsd: number;
    /**
     * The Wallet can't pay for what is used and not yet paid plus the next
     * request: the proxy refuses requests until funds arrive (no pause).
     */
    walletShort: boolean;
    /**
     * How much the Wallet must receive for requests to be served again, USD,
     * rounded up to the cent: 0 when not short, null when the balance can't be
     * read. Absent from a backend that predates it.
     */
    walletShortfallUsd?: number | null;
  };
  account: {
    paused: boolean;
    pausedReason: AiApiPauseReason | null;
    pausedAt: string | null;
    pausedBy: string | null;
  };
  keys: AiApiAdminKey[];
  charges: AiApiAdminCharge[];
  cashback: {
    /** The user's tier now, whose rate and cap their next charge books at. */
    tier: string;
    rate: number;
    monthlyCapUsd: number;
    pendingUsd: number;
    paidUsd: number;
  };
}

export interface AiApiModelConfig {
  /** What users put in `model`. */
  id: string;
  name: string;
  /** What is sent to the gateway in its place. */
  upstreamModel: string;
  inputUsdPerMTok: number;
  outputUsdPerMTok: number;
  cachedInputUsdPerMTok?: number;
  cacheWriteUsdPerMTok?: number;
  aliases?: string[];
  /** Who makes it, as the app's price list groups it: "Anthropic". */
  provider?: string;
  /** Uploaded to Vercel Blob from this page; the app shows it beside the model. */
  logoUrl?: string;
  /** The model maker's list prices, for the app's "vs official price" badge. */
  officialInputUsdPerMTok?: number;
  officialOutputUsdPerMTok?: number;
  enabled: boolean;
  /**
   * Price it from AntSeed's rates instead: the fixed prices above then apply
   * only until AntSeed's rates are first read for it.
   */
  autoPricing?: AiApiAutoPricing;
}

/** A model priced as a multiple of what AntSeed's sellers typically charge. */
export interface AiApiAutoPricing {
  enabled: boolean;
  /**
   * Our price over AntSeed's typical seller rate: 4 is 4×. Unset, the model
   * follows the default markup (`AiApiSettings.defaultMarkup`).
   */
  markup?: number;
  /** Never below these, USD per million tokens. */
  minInputUsdPerMTok?: number;
  minOutputUsdPerMTok?: number;
  /** Never above these. Unset, the official price is the ceiling. */
  maxInputUsdPerMTok?: number;
  maxOutputUsdPerMTok?: number;
}

/** USD per million tokens, one rate per kind of token AntSeed prices. */
export interface AiApiTokenRates {
  inputUsdPerMTok: number;
  outputUsdPerMTok: number;
  cachedInputUsdPerMTok: number;
}

/** What the pricing pass last read of a model on AntSeed, and the prices it set. */
export interface AiApiModelPriceState {
  upstreamModel: string;
  /** Whether AntSeed listed it at the last read. */
  listed: boolean;
  unlistedSince?: string;
  /** The median seller's rates; zero when every seller gives it away. */
  reference: (AiApiTokenRates & { sellers: number }) | null;
  moved?: { at: string; from: AiApiTokenRates; to: AiApiTokenRates };
  /** The prices set from it, for a model priced from AntSeed. */
  prices?: AiApiTokenRates;
  pricedAt?: string;
}

/** How the last pricing pass went; null until one has run since the service started. */
export interface AiApiPricingRun {
  at: string;
  ok: boolean;
  error: string | null;
  repriced: string[];
}

/** One seller's offer of a model on AntSeed, USD per million tokens. */
export interface AiApiUpstreamOffer {
  peerId: string;
  seller: string | null;
  /** Pinning to this seller is `<peerId>@<serviceId>`. */
  serviceId: string;
  inputUsdPerMTok: number;
  outputUsdPerMTok: number;
  cachedInputUsdPerMTok: number | null;
}

/** A model on the AntSeed network: its gateway id and its sellers, cheapest first. */
export interface AiApiUpstreamModel {
  id: string;
  name: string;
  aliases: string[];
  offers: AiApiUpstreamOffer[];
}

export interface AiApiUpstreamCatalog {
  models: AiApiUpstreamModel[];
  fetchedAt: string;
}

/** One tier's AI cashback. Tier 1 is Core, 2 Prime, 3 Ultra. */
export interface AiApiTierCashback {
  tier: 1 | 2 | 3;
  name: string;
  /** 0.5 is 50%. */
  rate: number;
  /** Most paid back in a calendar month, USD. 0 means no cap. */
  monthlyCapUsd: number;
}

/** The one-time bonus on an account's first top-up of `minimumUsd` or more. */
export interface AiApiFirstTopUpBonus {
  enabled: boolean;
  bonusUsd: number;
  minimumUsd: number;
}

export interface AiApiSettings {
  enabled: boolean;
  /** Core, Prime and Ultra, in that order. */
  cashbackByTier: AiApiTierCashback[];
  maxKeysPerUser: number;
  maxMonthlyLimitUsd: number;
  /**
   * Pay as you go, USD. We pay the gateway as requests run and charge the
   * Wallet after: usage is charged once it reaches the threshold, and requests
   * stop for a user who owes the max unpaid, or whose Wallet holds less than
   * what they owe plus the headroom.
   */
  chargeThresholdUsd: number;
  maxUnpaidUsd: number;
  balanceHeadroomUsd: number;
  /**
   * The markup over AntSeed's rate (2 is 2×) for every model priced from
   * AntSeed without a markup of its own. Absent from an older API, which needs
   * a markup on every such model.
   */
  defaultMarkup?: number;
  /** Absent from an older API, which has no such bonus, and while it can't be read. */
  firstTopUpBonus?: AiApiFirstTopUpBonus;
  /** The bonus is missing because reading it failed just now. */
  firstTopUpBonusUnreadable?: boolean;
  /** As saved, with their fixed prices; what users pay now is in `autoPrices`. */
  models: AiApiModelConfig[];
  /** What the pricing pass last read from AntSeed, by model id. Absent from an older API. */
  autoPrices?: Record<string, AiApiModelPriceState>;
  pricingRun?: AiApiPricingRun | null;
  /** From the environment; read-only here. */
  cohortOnly: boolean;
  /** The paid AntSeed key, which every model priced above 0 goes under. */
  upstreamConfigured: boolean;
  /**
   * The free-only AntSeed key (spend limits 0), which free models alone go
   * under. Without it free models are refused; they never fall back to the
   * paid key. Absent from older backends.
   */
  freeUpstreamConfigured?: boolean;
  upstreamBaseUrl: string;
  publicBaseUrl: string | null;
}

export interface AiApiSettingsPatch {
  enabled?: boolean;
  cashbackByTier?: { tier: number; rate: number; monthlyCapUsd: number }[];
  maxKeysPerUser?: number;
  maxMonthlyLimitUsd?: number;
  chargeThresholdUsd?: number;
  maxUnpaidUsd?: number;
  balanceHeadroomUsd?: number;
  defaultMarkup?: number;
  /** Always sent whole. */
  firstTopUpBonus?: AiApiFirstTopUpBonus;
  models?: AiApiModelConfig[];
}

export type AiApiKeyAction = "disable" | "enable" | "revoke";
export type AiApiAccountAction = "pause" | "resume" | "retry-charge";

/**
 * How sellers are chosen and keys limited (`ai_api.routing`), saved only
 * through Preview and Confirm. Mirrors AiApiRoutingSettings in solid-backend.
 */
export interface AiApiRoutingSettings {
  /** Free-model requests per account per UTC day. 0 means no daily cap. */
  freeRequestsPerDay: number;
  maxConcurrentRequestsPerKey: number;
  requestTimeoutSeconds: number;
  discoverNewModels: boolean;
  /** 0 to 100. */
  minReputation: number;
  healthMaxAgeMinutes: number;
  /** 0 to 1: 0.95 is 95%. */
  minSuccessRate: number;
  minRequestsForSuccessRate: number;
  graceMinutes: number;
  failureCooldownSeconds: number;
  catalogCacheSeconds: number;
  maxFallbackSellers: number;
}

export type AiApiRoutingField = keyof AiApiRoutingSettings;

export interface AiApiRoutingFieldSpec {
  field: AiApiRoutingField;
  label: string;
  group: "limits" | "sellers";
  kind: "integer" | "number" | "boolean";
  min?: number;
  max?: number;
  unit?: string;
  hint: string;
  /** As saved; null when nothing is saved and the default applies. */
  stored: number | boolean | null;
  /** Saved as something the field doesn't take, so the default is used. */
  unreadable: boolean;
}

export interface AiApiRoutingView {
  settings: AiApiRoutingSettings;
  defaults: AiApiRoutingSettings;
  fields: AiApiRoutingFieldSpec[];
  updatedAt: string | null;
  propagationMinutes: number;
}

export interface AiApiRoutingChange {
  field: AiApiRoutingField;
  label: string;
  unit?: string;
  from: number | boolean;
  to: number | boolean;
  repair?: boolean;
}

export interface AiApiRouteCounts {
  served: number;
  free: number;
  paid: number;
  hidden: number;
}

export interface AiApiRoutingPreview {
  current: AiApiRoutingSettings;
  proposed: AiApiRoutingSettings;
  changes: AiApiRoutingChange[];
  warnings: string[];
  impact: {
    models: {
      checkedAt: string;
      now: AiApiRouteCounts;
      after: AiApiRouteCounts;
      hidden: string[];
      served: string[];
      toFree: string[];
      toPaid: string[];
      /** How many models each list holds in all: the lists show the first 25. */
      totals: {
        hidden: number;
        served: number;
        toFree: number;
        toPaid: number;
      };
      /** Served both ways on the same route, by another seller. */
      sellerChanged: number;
    } | null;
    freeDailyCap: {
      from: number;
      to: number;
      activeToday: number;
      atCapNow: number | null;
      pastProposedCap: number | null;
    } | null;
  };
  previewHash: string;
}

export type AiApiSellerProblem =
  | "low_reputation"
  | "health_unchecked"
  | "health_stale"
  | "unhealthy"
  | "stakers_only"
  | "low_success_rate"
  | "invalid_listing";

export interface AiApiSellerStatus {
  pin: string;
  seller: string | null;
  route: "paid" | "free";
  inputUsdPerMTok: number;
  outputUsdPerMTok: number;
  status:
    | "selected"
    | "fallback"
    | "eligible"
    | "cooldown"
    | "over_price_cap"
    | "rejected";
  inGrace: boolean;
  problems: AiApiSellerProblem[];
  lastPassedAt: string | null;
  graceEndsAt: string | null;
  cooldownEndsAt: string | null;
}

export interface AiApiModelStatus {
  id: string;
  name: string;
  source: "table" | "discovered";
  state: "served" | "hidden" | "off";
  route: "paid" | "free" | null;
  seller: string | null;
  pin: string | null;
  inputUsdPerMTok: number | null;
  outputUsdPerMTok: number | null;
  reason: string | null;
  inGrace: boolean;
  graceEndsAt: string | null;
  fallbacks: number;
  offers: {
    listed: number;
    eligible: number;
    grace: number;
    rejected: number;
    cooldown: number;
    overPriceCap: number;
  };
  routeSince: string | null;
  previousRoute: string | null;
  sellers: AiApiSellerStatus[];
}

type AiApiOfferCounts = { eligible: number; grace: number; rejected: number };

export interface AiApiModelStatusReport {
  mode: "sellers" | "fixed_prices";
  checkedAt: string;
  catalogReadAt: string | null;
  catalog: {
    paid: "ok" | "unavailable" | "no_key";
    free: "ok" | "unavailable" | "no_key";
  } | null;
  sellerCounts: { paid: AiApiOfferCounts; free: AiApiOfferCounts } | null;
  routing: AiApiRoutingSettings;
  summary: {
    served: number;
    free: number;
    paid: number;
    hidden: number;
    off: number;
    discovered: number;
  };
  models: AiApiModelStatus[];
}

/**
 * Onboarding through an agent (`ai_api.agent_onboarding`): the card that
 * copies a one-line prompt into a coding agent, the setup file the agent
 * reads, its browser sign-in, and the ChatGPT and Claude connector. Saved only
 * through Preview and Confirm. Mirrors AgentOnboardingSettings in solid-backend.
 */
export type AiApiAgentId =
  | "claude-code"
  | "codex"
  | "opencode"
  | "openclaw"
  | "hermes"
  | "cline"
  | "kilo-code"
  | "custom"
  | "chatgpt"
  | "claude";

export interface AiApiAgentOnboardingSettings {
  enabled: boolean;
  connectorEnabled: boolean;
  /** The picker's order. */
  agents: AiApiAgentId[];
  /** Must contain {url}; may contain {agent}. */
  promptTemplate: string;
  /** May contain {app}. */
  connectorHint: string;
  extraInstructions: string;
  claudeCodeModel: string;
  /** "" when not set. */
  claudeCodeFastModel: string;
  codexModel: string;
  defaultModel: string;
  /** "" for the first free chat model. */
  testModel: string;
  signInMinutes: number;
  pollSeconds: number;
  budgetPresetsUsd: number[];
  defaultBudgetUsd: number;
  connectorAccessMinutes: number;
  connectorGrantDays: number;
  connectorAskMaxTokens: number;
  /** The setup file sends someone in ChatGPT or Claude to the connector. */
  chatAppRedirect: boolean;
  /** Approval pages offer adding credits first while the balance is short. */
  askTopUpFirst: boolean;
  /** How long the setup file waits for credits; 0 to not wait. */
  creditsWaitMinutes: number;
  creditsCheckSeconds: number;
  /** ChatGPT's own connector address, with a Get started card before sign-in. */
  connectorStartEnabled: boolean;
  connectorImagesEnabled: boolean;
  /** "" for the cheapest image model served. */
  connectorImageModel: string;
  connectorVideosEnabled: boolean;
  /** "" for the cheapest video model served. */
  connectorVideoModel: string;
  connectorVideoSeconds: number;
  connectorVideoCheckSeconds: number;
  /** How long a made image or video stays at its link. */
  connectorMediaHours: number;
}

export type AiApiAgentOnboardingField = keyof AiApiAgentOnboardingSettings;

export interface AiApiAgentOnboardingFieldSpec {
  field: AiApiAgentOnboardingField;
  label: string;
  group: "card" | "models" | "sign-in" | "connector";
  kind:
    | "boolean"
    | "integer"
    | "number"
    | "text"
    | "textarea"
    | "agents"
    | "numbers";
  /** integer/number: the value's range. numbers: each item's range. */
  min?: number;
  max?: number;
  /** text/textarea. */
  maxLength?: number;
  /** agents/numbers. */
  minItems?: number;
  maxItems?: number;
  unit?: string;
  /** Placeholders the text takes, such as {url}: shown as a hint. */
  placeholders?: string[];
  hint: string;
  /** As saved; null when nothing is saved and the default applies. */
  stored: unknown | null;
  /** Saved as something the field doesn't take, so the default is used. */
  unreadable: boolean;
}

export interface AiApiAgentOption {
  id: AiApiAgentId;
  label: string;
  /** prompt: a coding agent that copies a prompt. connector: a chat app. */
  kind: "prompt" | "connector";
}

export interface AiApiAgentOnboardingView {
  /** What runs now. */
  settings: AiApiAgentOnboardingSettings;
  defaults: AiApiAgentOnboardingSettings;
  fields: AiApiAgentOnboardingFieldSpec[];
  agentOptions: AiApiAgentOption[];
  links: {
    setupFileUrl: string;
    connectorUrl: string;
    /** ChatGPT's own address. Absent from an older backend. */
    chatgptConnectorUrl?: string;
    approvePageUrl: string;
  };
  updatedAt: string | null;
  propagationMinutes: number;
}

export interface AiApiAgentOnboardingChange {
  field: string;
  label: string;
  unit?: string;
  from: unknown;
  to: unknown;
  repair?: true;
}

export interface AiApiAgentOnboardingPreview {
  current: AiApiAgentOnboardingSettings;
  proposed: AiApiAgentOnboardingSettings;
  changes: AiApiAgentOnboardingChange[];
  warnings: string[];
  rendered: {
    /** What the card copies, per agent (connector rows: the hint and URL). */
    prompts: { agent: AiApiAgentId; label: string; text: string }[];
    /** The setup file's markdown for Claude Code, as proposed. */
    setupFile: string;
  };
  previewHash: string;
}

export interface AiApiAgentStatsRow {
  setupFileReads: number;
  signInsStarted: number;
  signInsApproved: number;
  /** Coding agents: keys handed to the agent. */
  keysClaimed: number;
  /** ChatGPT and Claude: connections approved. */
  connectorsConnected: number;
  /** Accounts opened during the sign-in or connection. */
  newAccounts: number;
  /** The agent's key made at least one request. */
  accountsWithRequests: number;
  /** Accounts that bought credits after connecting. */
  payingAccounts: number;
  /** What they bought after connecting. */
  paidUsd: number;
}

export interface AiApiAgentOnboardingDay {
  date: string;
  setupFileReads: number;
  signInsStarted: number;
  keysClaimed: number;
  connectorsConnected: number;
}

export interface AiApiAgentOnboardingStats {
  from: string;
  to: string;
  days: number;
  totals: AiApiAgentStatsRow;
  byAgent: (AiApiAgentStatsRow & { agent: string; label: string })[];
  daily: AiApiAgentOnboardingDay[];
}
