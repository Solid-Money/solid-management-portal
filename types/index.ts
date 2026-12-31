import type { PointsProgramConfig } from "@/types/points-program";
import type { ReferralV4Config } from "@/types/referral-v4";

export interface User {
  _id: string;
  email: string;
  username: string;
  walletAddress?: string;
  safeAddress?: string;
  createdAt: string;
  status?: string;
  country?: string | null;
  totalBalance?: number;
  savingsBalance?: number;
  cardBalance?: number;
  walletBalance?: number;
  /** Rewards points, from the cached balance snapshot. */
  totalPoints?: number;
  referralCode?: string;
  referredBy?: {
    id: string;
    username: string;
    referralCode: string;
  } | null;
  referralCodeUsed?: string | null;
  lastActivityTimestamp?: string | null;
  bridgeCustomers?: {
    bridgeCustomerId: string;
    kycStatus: string;
    createdAt: string;
  }[];
  /**
   * Rain / Wirex card customers. `providerUserId` is the id to look the user
   * up by in the issuer's dashboard — the Rain user id, or the Wirex user id.
   * `providerCustomerId` is what card calls are keyed on: the same Rain id,
   * but the user's wallet address for Wirex. Null until the issuer registers
   * the user.
   */
  cardCustomers?: {
    provider: CardProvider;
    providerUserId: string | null;
    providerCustomerId: string | null;
    kycStatus: string;
    createdAt?: string;
  }[];
  hasRainCard?: boolean;
  /**
   * Card cashback rate pinned to this cardholder, as a fraction — 0.03 is 3%.
   * Overrides their tier's rate for every purchase from now on. Absent means no
   * override; 0 means an operator decided they earn nothing.
   */
  cashbackPercentage?: number;
  /** The user's primary card, or null when they have none. */
  card?: {
    provider: string;
    status: string;
    frozen: boolean;
  } | null;
  /**
   * Why a search for a card or issuer id found this user — that id is nowhere
   * else on the row. Only present on search results, and null when the user
   * matched on something else.
   */
  cardMatch?: CardSearchMatch | null;
  /**
   * The owner closed the account with the in-app "Delete account". The row is
   * kept rather than removed, so the account can be recovered from its profile.
   */
  isDeleted?: boolean;
  /** When the account was closed. Cleared when it is recovered. */
  deletedAt?: string | null;
  /**
   * Set when an admin closed the account for security rather than its owner —
   * the accounts that linked a Safe they did not own. Final: the backend
   * refuses to recover such an account. `safeAddress` is the Safe the account
   * pointed at before it was unlinked.
   */
  securityHold?: {
    reason: string;
    adminEmail: string;
    at: string;
    safeAddress?: string;
  } | null;
  /**
   * Present while an admin has suspended the account: every request it makes
   * is refused and it cannot sign in or start a recovery. Reversible from the
   * profile; absent once lifted. Each suspension and lift is in the audit log.
   */
  suspension?: AccountSuspension | null;
}

/** An admin's suspension of an account, as it sits on the user row. */
export interface AccountSuspension {
  reason: string;
  adminEmail: string;
  at: string;
}

/**
 * Which card or issuer id a user search matched. Mirrors `CardReferenceMatch`
 * in accounts-service.
 */
export interface CardSearchMatch {
  /**
   * `card_id` is the card they hold today; `previous_card_id` one a
   * replacement retired; `wirex_user_id` and `provider_user_id` (Rain's
   * consumer id) are the issuer's ids for the cardholder.
   */
  field: "card_id" | "previous_card_id" | "wirex_user_id" | "provider_user_id";
  provider: CardProvider;
  /** The whole id, so a search by its first characters shows what it found. */
  value: string;
}

/**
 * Which of the three configurable levels decided a cashback rate. Mirrors
 * `CashbackPercentageSource` in accounts-service.
 */
export type CashbackPercentageSource = "Transaction" | "User" | "Tier";

export const CASHBACK_PERCENTAGE_SOURCE_LABELS: Record<string, string> = {
  Transaction: "this transaction",
  User: "this user",
  Tier: "tier default",
};

/** What the backend reports after pinning or clearing a cardholder's rate. */
export interface SetUserCashbackPercentageResult {
  userId: string;
  percentage: number | null;
  previousPercentage: number | null;
  tierPercentage: number;
  effectivePercentage: number;
}

/** What the backend reports after pinning or clearing one purchase's rate. */
export interface SetTransactionCashbackPercentageResult {
  transactionId: string;
  percentage: number | null;
  previousPercentage: number | null;
  /** Whether the purchase's own cashback row was re-priced too. */
  repriced: boolean;
  /** Why it was not, when it was not — an already-paid row, or none yet. */
  repricedReason?: string;
  cashbackPercentage?: number;
}

/** What a rate saved under the per-purchase limit earns on. */
export type PurchaseLimitRateOutcome = "limited" | "whole";

/**
 * What the per-purchase cashback limit (T-553) would do to one purchase's
 * cashback for a rate set on it, or for clearing the one it has — read
 * before the operator saves. Nothing is written to read it.
 */
export interface TransactionCashbackPercentagePreview {
  transactionId: string;
  /** Whether the purchase has a cashback row yet. */
  accrued: boolean;
  /** Whether that row would take a new rate: still owed, and paying a rate. */
  repriceable: boolean;
  /** Set while the limit cuts the purchase. Null: a rate earns on all of it. */
  purchaseLimit: {
    /** The purchase, in its own currency. */
    fiatAmount: string;
    fiatCurrency: string;
    /** The part the limit leaves earning, which its cashback band counted. */
    eligibleAmount: string;
    /** A rate the limit leaves whole is on it now, earning on all of it. */
    lifted: boolean;
    /** A rate saved here. Null: the settings could not be read. */
    setRate: PurchaseLimitRateOutcome | null;
    /** Clearing: the rate it falls back to. Null: that could not be read. */
    clearRate: {
      percentage: number;
      source: CashbackPercentageSource;
      /** Null: whether the limit covers it could not be read. */
      outcome: PurchaseLimitRateOutcome | null;
    } | null;
  } | null;
}

export interface DepositTransactionRecord {
  amount: string;
  symbol: string;
  hash: string | null;
  userOpHash: string | null;
  chainId: number | null;
  status: string;
  createdAt: string;
  clientTxId: string;
  sourceChainConfirmed: boolean;
  confirmedAt: string | null;
  cardBalanceConfirmedAt: string | null;
  processingStatus: string | null;
  url: string | null;
  /**
   * Temporal workflow that processed this deposit, when it can be named.
   * Stuck deposits are diagnosed from the workflow's event history, so this is
   * the link that turns "it's stuck" into "here is where it stopped".
   */
  workflowId?: string | null;
}

export interface DepositTitleGroup {
  title: string;
  status: string;
  total: number;
  count: number;
  transactions: DepositTransactionRecord[];
}

export interface DepositCategory {
  total: number;
  count: number;
  byTitle: DepositTitleGroup[];
}

export interface DepositSummary {
  solidDeposits: DepositCategory;
  bridgeCardDeposits: DepositCategory;
}

export interface ReferralSearchResponse {
  referrer: User | null;
  referredUsers: User[];
}

export interface UsersResponse {
  data: User[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface UserFilters {
  search: string;
  sort: string;
  order: "asc" | "desc";
  page: number;
  limit: number;
}

export interface Balance {
  currency: string;
  available: number;
  pending: number;
  total: number;
  /**
   * "card" | "savings" | "fuse-savings" | "eth-savings" | "eur-savings" |
   * "btc-savings" | "wallet"
   */
  accountType?: string;
  /** Human label for the row, e.g. "soUSD Savings". */
  label?: string;
  /** `total` converted to USD, so rows in different assets can be compared. */
  usdValue?: number;
  /** Card issuer, on the card row only. */
  provider?: string;
  /**
   * A savings row whose vault read failed on some chain: the amount may be
   * short, and is not a real zero.
   */
  incomplete?: boolean;
}

export interface Activity {
  id: string;
  _id: string;
  /** The row's own id: the app's tracking id, `${trackingId}_savings`, `blockscout_…`. */
  clientTxId?: string;
  type: string;
  amount: string;
  symbol: string;
  createdAt: string;
  title?: string;
  shortTitle?: string;
  status: string;
  chainId?: number;
  hash?: string;
  url?: string;
  fromAddress?: string;
  toAddress?: string;
  timestamp?: string;
  metadata?: Record<string, unknown>;
}

export interface AdminActivity {
  _id: string;
  type: string;
  status: string;
  amount: string;
  symbol: string;
  title?: string;
  shortTitle?: string;
  chainId?: number;
  hash?: string;
  fromAddress?: string;
  toAddress?: string;
  failureReason?: string | null;
  user?: {
    _id: string;
    username: string;
  };
  depositType?: "REGULAR" | "DIRECT" | null;
  totalFee?: string;
  totalFeeUSD?: string;
  permitTxFee?: string;
  permitTxFeeUSD?: string;
  transferTxFee?: string;
  transferTxFeeUSD?: string;
  approvalTxFee?: string;
  approvalTxFeeUSD?: string;
  bridgeTxFee?: string;
  bridgeTxFeeUSD?: string;
  bridgeTxSendingAssetFee?: string;
  bridgeTxSendingAssetFeeUSD?: string;
  depositTxFee?: string;
  depositTxFeeUSD?: string;
  createdAt: string;
  timestamp?: string;
  /**
   * Served whole by the admin list. Read for `transferContext`, which says what a
   * send or receive was — a card refund, cashback, a deposit arriving.
   */
  metadata?: Record<string, unknown>;
}

export interface AdminActivitiesResponse {
  data: AdminActivity[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

/**
 * Mirrors `ActivityType` in accounts-service. Keep the two in step: a type
 * missing here renders as a bare slug with no direction or category, and the
 * activity filter cannot select it at all.
 */
export enum TransactionType {
  DEPOSIT = "deposit",
  UNSTAKE = "unstake",
  WITHDRAW = "withdraw",
  SEND = "send",
  // USDC.e / USDT bridged from Fuse to another network via BridgePaymaster (Stargate).
  CROSS_CHAIN_SEND = "cross_chain_send",
  RECEIVE = "receive", // Incoming token/native transfers from external sources
  BRIDGE = "bridge",
  CANCEL_WITHDRAW = "cancel_withdraw",
  BRIDGE_DEPOSIT = "bridge_deposit",
  BORROW_AND_DEPOSIT_TO_CARD = "borrow_and_deposit_to_card",
  BRIDGE_TRANSFER = "bridge_transfer",
  BANK_TRANSFER = "bank_transfer",
  /**
   * Wirex bank rails (EUR SEPA / USD ACH) on the user's own virtual account.
   * Separate from BANK_TRANSFER, which is the Bridge rail and is hard-coded
   * inbound — a payout under it would read "+" to the support agent.
   *
   * These settle into the user's Wirex unified balance and are deliberately not
   * swept on-chain, so the rows carry no hash. `metadata.settlement` records
   * where the money actually sits.
   */
  WIREX_BANK_DEPOSIT = "wirex_bank_deposit",
  WIREX_BANK_PAYOUT = "wirex_bank_payout",
  /**
   * An Apple Pay / Google Pay top-up through Wirex's checkout: Wirex charges
   * the card and we pay the same amount of USDC or EURC into the Safe on Base.
   * `metadata.payoutTxHash` is that payout. Inbound, like a Wirex bank deposit.
   */
  WIREX_WALLET_TOPUP = "wirex_wallet_topup",
  CARD_TRANSACTION = "card_transaction",
  CARD_DEPOSIT = "card_deposit",
  CARD_WITHDRAWAL = "card_withdrawal",
  MERCURYO_TRANSACTION = "mercuryo_transaction",
  SWAP = "swap",
  WRAP = "wrap",
  UNWRAP = "unwrap",
  MERKL_CLAIM = "merkl_claim",
  /** A tiered yield boost payout, in soFUSE from the yield boost payout wallet. */
  YIELD_BOOST_CLAIM = "yield_boost_claim",
  /** The soFUSE bonus a gift link earned its new user, or its sender. */
  GIFT_BONUS = "gift_bonus",
  /** Money locked in a gift link, opened from one, or taken back unopened. */
  GIFT_SENT = "gift_sent",
  GIFT_RECEIVED = "gift_received",
  GIFT_RETURNED = "gift_returned",
  /** A cashback asset claim, paid from the Cashback Asset Payout Wallet on Base ("Rewards claimed"). */
  REWARD_CLAIM = "reward_claim",
  CARD_WELCOME_BONUS = "card_welcome_bonus",
  DEPOSIT_BONUS = "deposit_bonus",
  FAST_WITHDRAW = "fast_withdraw",
  REPAY_AND_WITHDRAW_COLLATERAL = "repay_and_withdraw_collateral",
  /** Rain card collateral withdrawn to the user's Safe, executed by the app. */
  WITHDRAW_COLLATERAL = "withdraw_collateral",
  /** External wallet → Solid Safe transfer (step 1 of "Add funds"). */
  FUND = "fund",
  /** Recovery of tokens sent to the user's Turnkey signer address by mistake. */
  RESCUE_TOKEN = "rescue_token",
  AGENT_X402_PAYMENT = "agent_x402_payment",
  AGENT_WALLET_DEPOSIT = "agent_wallet_deposit",
  GOODDOLLAR_CLAIM = "gooddollar_claim",
  GOODDOLLAR_SWEEP = "gooddollar_sweep",
  /** soFUSE committed to `SolidTierLock` to hold a rewards v3 membership tier. */
  TIER_LOCK = "tier_lock",
  /** The annual USDC the subscription module draws for a membership tier. */
  TIER_SUBSCRIPTION = "tier_subscription",
  /** A paid membership refunded by Solid: USDC back to the Safe on Fuse. */
  TIER_REFUND = "tier_refund",
  /**
   * A one-time fee paid from the Wallet to Solid's treasury: the card setup
   * fee, the bank account setup fee, or a Solid Business pre-order.
   */
  FEE_PAYMENT = "fee_payment",
  /** A fee paid back, e.g. a refunded Solid Business pre-order. */
  FEE_REFUND = "fee_refund",
}

/** Mirrors `ActivityStatus` in accounts-service. */
export enum TransactionStatus {
  PENDING = "pending",
  /** On-chain transfer seen, not yet processed by the deposit workflow. */
  DETECTED = "detected",
  PROCESSING = "processing",
  SUCCESS = "success",
  FAILED = "failed",
  CANCELLED = "cancelled",
  EXPIRED = "expired",
  REFUNDED = "refunded",
  /** Direct deposit moved to the user's Safe, awaiting the vault mint. */
  TRANSFERRED_TO_SAFE = "transferred_to_safe",
}

export enum TransactionDirection {
  IN = "+",
  OUT = "-",
  FAILED = "✕",
  CANCELLED = "⊘",
}

/** Mirrors `TransactionCategory` in solid-ui — these are the user's own words. */
export enum TransactionCategory {
  SAVINGS_ACCOUNT = "Savings account",
  FAST_WITHDRAW = "Fast withdraw",
  WALLET_TRANSFER = "Wallet transfer",
  EXTERNAL_WALLET_TRANSFER = "External wallet transfer",
  BANK_DEPOSIT = "Bank deposit",
  BANK_WITHDRAWAL = "Bank withdraw",
  CARD_DEPOSIT = "Card deposit",
  CARD_WITHDRAWAL = "Card withdraw",
  REWARD = "Reward",
  SEND = "Send",
  SWAP = "Swap",
  WRAP = "Wrap",
  UNWRAP = "Unwrap",
  MERKL_CLAIM = "Merkl claim",
  CARD_WELCOME_BONUS = "Card welcome bonus",
  DEPOSIT_BONUS = "Deposit bonus",
  GOODDOLLAR_UBI = "GoodDollar UBI",
  TIER_MEMBERSHIP = "Tier membership",
  RECEIVE = "Receive",
  FEE = "One-time fee",
}

export interface TransactionDetails {
  sign: TransactionDirection;
  category: TransactionCategory;
}

/**
 * Direction and category for every activity type, mirroring
 * solid-ui's `TRANSACTION_DETAILS`.
 *
 * Deliberately identical to the app's, signs included: the user page is a
 * read-only view of what the customer sees, so a deposit that reads "-$100
 * Savings account" in the app must not read "+$100" to the support agent
 * looking at the same row.
 */
export const TRANSACTION_DETAILS: Record<TransactionType, TransactionDetails> =
  {
    [TransactionType.DEPOSIT]: {
      // Out of the wallet and into savings, as the app frames it.
      sign: TransactionDirection.OUT,
      category: TransactionCategory.SAVINGS_ACCOUNT,
    },
    [TransactionType.UNSTAKE]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.SAVINGS_ACCOUNT,
    },
    [TransactionType.WITHDRAW]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.SAVINGS_ACCOUNT,
    },
    [TransactionType.SEND]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.WALLET_TRANSFER,
    },
    [TransactionType.RECEIVE]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.RECEIVE,
    },
    [TransactionType.BRIDGE]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.EXTERNAL_WALLET_TRANSFER,
    },
    [TransactionType.CANCEL_WITHDRAW]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.SAVINGS_ACCOUNT,
    },
    [TransactionType.BRIDGE_DEPOSIT]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.EXTERNAL_WALLET_TRANSFER,
    },
    [TransactionType.CROSS_CHAIN_SEND]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.EXTERNAL_WALLET_TRANSFER,
    },
    [TransactionType.BRIDGE_TRANSFER]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.BANK_DEPOSIT,
    },
    [TransactionType.BANK_TRANSFER]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.BANK_DEPOSIT,
    },
    [TransactionType.WIREX_BANK_DEPOSIT]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.BANK_DEPOSIT,
    },
    [TransactionType.WIREX_BANK_PAYOUT]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.BANK_WITHDRAWAL,
    },
    // Shown like a Wirex bank deposit, as the app does: money in, from outside Solid.
    [TransactionType.WIREX_WALLET_TOPUP]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.BANK_DEPOSIT,
    },
    [TransactionType.CARD_TRANSACTION]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.CARD_DEPOSIT,
    },
    [TransactionType.CARD_WITHDRAWAL]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.CARD_WITHDRAWAL,
    },
    [TransactionType.MERCURYO_TRANSACTION]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.BANK_DEPOSIT,
    },
    [TransactionType.SWAP]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.SWAP,
    },
    [TransactionType.WRAP]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.SWAP,
    },
    [TransactionType.UNWRAP]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.SWAP,
    },
    [TransactionType.MERKL_CLAIM]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.REWARD,
    },
    [TransactionType.YIELD_BOOST_CLAIM]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.REWARD,
    },
    [TransactionType.GIFT_BONUS]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.REWARD,
    },
    [TransactionType.GIFT_SENT]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.SEND,
    },
    [TransactionType.GIFT_RECEIVED]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.RECEIVE,
    },
    [TransactionType.GIFT_RETURNED]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.RECEIVE,
    },
    [TransactionType.REWARD_CLAIM]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.REWARD,
    },
    [TransactionType.CARD_WELCOME_BONUS]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.REWARD,
    },
    [TransactionType.DEPOSIT_BONUS]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.REWARD,
    },
    [TransactionType.FAST_WITHDRAW]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.SAVINGS_ACCOUNT,
    },
    [TransactionType.BORROW_AND_DEPOSIT_TO_CARD]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.CARD_DEPOSIT,
    },
    [TransactionType.CARD_DEPOSIT]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.CARD_DEPOSIT,
    },
    [TransactionType.REPAY_AND_WITHDRAW_COLLATERAL]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.SAVINGS_ACCOUNT,
    },
    [TransactionType.WITHDRAW_COLLATERAL]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.SAVINGS_ACCOUNT,
    },
    [TransactionType.FUND]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.WALLET_TRANSFER,
    },
    [TransactionType.RESCUE_TOKEN]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.WALLET_TRANSFER,
    },
    [TransactionType.AGENT_X402_PAYMENT]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.WALLET_TRANSFER,
    },
    [TransactionType.AGENT_WALLET_DEPOSIT]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.WALLET_TRANSFER,
    },
    [TransactionType.GOODDOLLAR_CLAIM]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.GOODDOLLAR_UBI,
    },
    [TransactionType.GOODDOLLAR_SWEEP]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.GOODDOLLAR_UBI,
    },
    // Both leave the Safe. The lock comes back after its term and the annual
    // fee does not, but the sign describes the movement, not whether it is
    // recoverable.
    [TransactionType.TIER_LOCK]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.TIER_MEMBERSHIP,
    },
    [TransactionType.TIER_SUBSCRIPTION]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.TIER_MEMBERSHIP,
    },
    // The refund of a membership comes back in.
    [TransactionType.TIER_REFUND]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.TIER_MEMBERSHIP,
    },
    // A setup fee or a Solid Business pre-order, and its refund.
    [TransactionType.FEE_PAYMENT]: {
      sign: TransactionDirection.OUT,
      category: TransactionCategory.FEE,
    },
    [TransactionType.FEE_REFUND]: {
      sign: TransactionDirection.IN,
      category: TransactionCategory.FEE,
    },
  };

/**
 * `bridge_deposit` is dual-use: it backs both real cross-chain bridges and the
 * savings→card funding flow. The static map cannot tell them apart, so the card
 * variant — every card-destined movement is titled with "Card", the backend's
 * own convention — is relabelled here, exactly as the app does it.
 */
export function getTransactionCategory(
  type: TransactionType,
  title?: string,
): TransactionCategory | undefined {
  // A deposit headed for the card is written under the plain deposit types —
  // the destination lives in the title, not the type. Without this a crypto
  // deposit to a Rain card reads as "Savings account", which is the one thing
  // it is not.
  if (
    (type === TransactionType.BRIDGE_DEPOSIT ||
      type === TransactionType.DEPOSIT) &&
    title?.toLowerCase().includes("card")
  ) {
    return TransactionCategory.CARD_DEPOSIT;
  }
  return TRANSACTION_DETAILS[type]?.category;
}

export interface ActivityFilters {
  type: string;
  depositType: string;
  status: string;
  sort: string;
  order: "asc" | "desc";
  page: number;
  limit: number;
}

/**
 * Options for the activity type filter. Every value in `TransactionType`
 * appears here — a type missing from this list is one the filter cannot select,
 * so a whole class of activity (card deposits, agent wallet, GoodDollar) was
 * previously invisible to anyone filtering.
 */
export const ACTIVITY_TYPES = [
  { value: "", label: "All Types" },
  { value: TransactionType.DEPOSIT, label: "Deposit" },
  { value: TransactionType.WITHDRAW, label: "Withdraw" },
  { value: TransactionType.UNSTAKE, label: "Unstake" },
  { value: TransactionType.CANCEL_WITHDRAW, label: "Cancel Withdraw" },
  { value: TransactionType.FAST_WITHDRAW, label: "Fast Withdraw" },
  { value: TransactionType.SEND, label: "Send" },
  { value: TransactionType.RECEIVE, label: "Receive" },
  { value: TransactionType.FUND, label: "Add Funds" },
  { value: TransactionType.RESCUE_TOKEN, label: "Rescue Token" },
  { value: TransactionType.SWAP, label: "Swap" },
  { value: TransactionType.WRAP, label: "Wrap" },
  { value: TransactionType.UNWRAP, label: "Unwrap" },
  { value: TransactionType.BRIDGE, label: "Bridge" },
  { value: TransactionType.BRIDGE_DEPOSIT, label: "Bridge Deposit" },
  { value: TransactionType.CROSS_CHAIN_SEND, label: "Cross-chain Send" },
  { value: TransactionType.BRIDGE_TRANSFER, label: "Bridge Transfer" },
  { value: TransactionType.BANK_TRANSFER, label: "Bank Transfer" },
  { value: TransactionType.WIREX_BANK_DEPOSIT, label: "Wirex Bank Deposit" },
  { value: TransactionType.WIREX_BANK_PAYOUT, label: "Wirex Bank Payout" },
  {
    value: TransactionType.WIREX_WALLET_TOPUP,
    label: "Apple Pay / Google Pay Top-up",
  },
  { value: TransactionType.MERCURYO_TRANSACTION, label: "Mercuryo Purchase" },
  { value: TransactionType.CARD_DEPOSIT, label: "Card Deposit" },
  { value: TransactionType.CARD_TRANSACTION, label: "Card Transaction" },
  { value: TransactionType.CARD_WITHDRAWAL, label: "Card Withdrawal" },
  {
    value: TransactionType.BORROW_AND_DEPOSIT_TO_CARD,
    label: "Borrow & Deposit to Card",
  },
  {
    value: TransactionType.REPAY_AND_WITHDRAW_COLLATERAL,
    label: "Repay & Withdraw Collateral",
  },
  { value: TransactionType.WITHDRAW_COLLATERAL, label: "Withdraw Collateral" },
  { value: TransactionType.CARD_WELCOME_BONUS, label: "Card Welcome Bonus" },
  { value: TransactionType.DEPOSIT_BONUS, label: "Deposit Bonus" },
  { value: TransactionType.MERKL_CLAIM, label: "Merkl Claim" },
  { value: TransactionType.YIELD_BOOST_CLAIM, label: "Yield Boost Claim" },
  { value: TransactionType.GIFT_SENT, label: "Gift Sent" },
  { value: TransactionType.GIFT_RECEIVED, label: "Gift Opened" },
  { value: TransactionType.GIFT_RETURNED, label: "Gift Taken Back" },
  { value: TransactionType.GIFT_BONUS, label: "Gift Bonus" },
  { value: TransactionType.REWARD_CLAIM, label: "Rewards Claimed" },
  { value: TransactionType.GOODDOLLAR_CLAIM, label: "GoodDollar Claim" },
  { value: TransactionType.GOODDOLLAR_SWEEP, label: "GoodDollar Sweep" },
  { value: TransactionType.AGENT_X402_PAYMENT, label: "Agent x402 Payment" },
  {
    value: TransactionType.AGENT_WALLET_DEPOSIT,
    label: "Agent Wallet Deposit",
  },
  { value: TransactionType.TIER_LOCK, label: "Tier Lock" },
  { value: TransactionType.TIER_SUBSCRIPTION, label: "Tier Membership" },
  { value: TransactionType.TIER_REFUND, label: "Tier Refund" },
  { value: TransactionType.FEE_PAYMENT, label: "One-time Fee" },
  { value: TransactionType.FEE_REFUND, label: "Fee Refund" },
] as const;

export const DEPOSIT_TYPES = [
  { value: "", label: "All Deposit Types" },
  { value: "REGULAR", label: "Regular" },
  { value: "DIRECT", label: "Direct" },
] as const;

export const ACTIVITY_STATUSES = [
  { value: "", label: "All Statuses" },
  { value: TransactionStatus.PENDING, label: "Pending" },
  { value: TransactionStatus.DETECTED, label: "Detected" },
  { value: TransactionStatus.PROCESSING, label: "Processing" },
  {
    value: TransactionStatus.TRANSFERRED_TO_SAFE,
    label: "Transferred to Safe",
  },
  { value: TransactionStatus.SUCCESS, label: "Success" },
  { value: TransactionStatus.FAILED, label: "Failed" },
  { value: TransactionStatus.CANCELLED, label: "Cancelled" },
  { value: TransactionStatus.EXPIRED, label: "Expired" },
  { value: TransactionStatus.REFUNDED, label: "Refunded" },
] as const;

export type BalanceStatusValue = "OK" | "LOW" | "CRITICAL" | "N/A";

/**
 * One wallet's balances on one chain, each against its full amount.
 *
 * `*Threshold` is the token's full amount (100%): red at or below the red
 * line, yellow at or below the yellow line, both Treasury settings.
 */
export interface ChainBalance {
  chainId: number;
  chainName: string;
  gasBalance: string;
  gasThreshold: string;
  gasStatus: BalanceStatusValue;
  gasTokenSymbol: string;
  usdcBalance: string;
  usdcThreshold: string;
  usdcStatus: BalanceStatusValue;
  usdcAddress: string;
  usdtBalance?: string;
  usdtThreshold?: string;
  usdtStatus?: BalanceStatusValue;
  usdtAddress?: string;
  // soUSD is the reward payout asset (cashback, bonuses) on Fuse. Referral
  // cashback pays in soFUSE instead, so on the referral payout wallet the
  // soUSD balance only covers rewards earned before that switch.
  soUsdBalance?: string;
  soUsdThreshold?: string;
  soUsdStatus?: BalanceStatusValue;
  soUsdAddress?: string;
  // soFUSE, the FUSE vault share: the referral cashback payout float. Top it up
  // by depositing FUSE to the soFUSE vault from the payout wallet — the gas
  // balance above is only the transfers' gas.
  soFuseBalance?: string;
  soFuseThreshold?: string;
  soFuseStatus?: BalanceStatusValue;
  soFuseAddress?: string;
  // EURC on Base: the float the Wirex bank deposit payout wallet pays SEPA
  // deposits out of, and the euro refund float of the Card Refund Payout
  // Wallet. Both refilled from the Wirex Master Account; gas is ETH.
  eurcBalance?: string;
  eurcThreshold?: string;
  eurcStatus?: BalanceStatusValue;
  eurcAddress?: string;
  // soEUR (the soEURC vault share) on Base: the euro cashback payout float of
  // the Cashback Payout Wallet, which pays euro cardholders. Kept apart from
  // soUSD on Fuse — the two are never added together. Gas is ETH.
  soEurBalance?: string;
  soEurThreshold?: string;
  soEurStatus?: BalanceStatusValue;
  soEurAddress?: string;
  // FUSE as an ERC-20 on Base (Fuse's bridged token): what the Cashback Asset
  // Payout Wallet pays FUSE claims from. Sent from the treasury, never
  // auto-refilled. Native FUSE on Fuse is the gas row above.
  fuseBalance?: string;
  fuseThreshold?: string;
  fuseStatus?: BalanceStatusValue;
  fuseAddress?: string;
  /** Each monitored asset's balance as a percent of its full amount. */
  percents?: Partial<Record<WalletAsset, number>>;
  /** Assets whose full amount an admin set, and who and when. */
  overrides?: Partial<
    Record<WalletAsset, { updatedBy: string; updatedAt: string }>
  >;
  /**
   * Tokens judged by a payout estimate rather than by their full amount
   * alone: the Cashback Asset Payout Wallet's USDC and FUSE, and the Card
   * Refund Payout Wallet's USDC and EURC. Their `*Threshold` is then what
   * the estimate needs (see `savedFullRole`).
   */
  forecasts?: Partial<Record<WalletAsset, WalletForecastReading>>;
  /**
   * On the Cashback Asset Payout Wallet's FUSE row: card cashback credited in
   * FUSE yesterday and today so far (UTC), for the daily FUSE buy. Absent
   * from an older backend.
   */
  fuseCardCashback?: WalletFuseCardCashback;
  needsTopUp: boolean;
  topUpRecommendation?: string;
}

/**
 * Card cashback users were credited in FUSE over one UTC day: what it came
 * to, and what is left to buy on the exchange once claims buy their Aero
 * share. Amounts are decimal strings.
 */
export interface WalletFuseCardCashbackDay {
  /** The UTC day, YYYY-MM-DD. */
  day: string;
  /** True for today, which is still running. */
  partial: boolean;
  count: number;
  usd: string;
  /** In FUSE: priced rewards at their price, ones still converting at the price now. */
  fuse: string;
  /** The part of `usd` still waiting for a price. */
  unpricedUsd: string;
  /** The percent claims buy on Aero (100 for a route that buys it all). */
  aeroSharePercent: number;
  /** What is left to buy elsewhere, in FUSE and USD. */
  buyFuse: string;
  buyUsd: string;
  /** The exchange pair FUSE is priced at (FUSEUSDT), or "". */
  exchangePair: string;
  /**
   * True when a skipped Aero buy is paid from this wallet's FUSE: `buyFuse`
   * assumes every buy runs. Missing from a backend that does not send it.
   */
  aeroSkipsPaidFromBalance?: boolean;
}

export type WalletFuseCardCashback =
  | {
      available: true;
      yesterday: WalletFuseCardCashbackDay;
      today: WalletFuseCardCashbackDay;
    }
  | { available: false; reason: string };

/**
 * What a payout estimate predicts: cashback asset claims (the Cashback Asset
 * Payout Wallet), or card refunds (the Card Refund Payout Wallet).
 */
export type WalletBalanceForecast = "cashback_asset_claims" | "card_refunds";

/** What a payout estimate expects over the next hours. Only its kind's parts are present. */
export interface WalletForecastExpectedParts {
  /** Card cashback leaving escrow for users who picked an asset. */
  cardCashback?: string;
  /** Referral and AI API rewards, at the pace of the past `hours`. */
  otherRewards?: string;
  /** Held rewards users release by picking an asset, at the past pace. */
  heldReleased?: string;
  /** Rewards already recorded, waiting for a price. */
  awaitingPrice?: string;
  /** Card refunds paid in the busiest `hours` of the past `lookbackDays`. */
  busiestRefunds?: string;
}

/**
 * A token's payout estimate: what its wallet must pay over the next `hours`,
 * and what to send so it can. Amounts are decimal strings in the token.
 */
export interface WalletForecastEstimate {
  available: true;
  kind: WalletBalanceForecast;
  hours: number;
  /** What is owed right now: claims users can make, refunds waiting. Red below it. */
  readyNow: string;
  /** How many payouts `readyNow` is, where they are counted (card refunds). */
  readyNowCount?: number;
  /** What is expected to be owed over the next `hours`. */
  expected: string;
  expectedParts: WalletForecastExpectedParts;
  /** The days of history the estimate read, where it reads a fixed span. */
  lookbackDays?: number;
  /** `readyNow + expected`. Yellow below it. */
  need: string;
  balance: string;
  /** What to send, up to the token's full amount. "0" when green. */
  send: string;
  /** The saved full amount, used as `savedFullRole` says. */
  savedFull: string;
  /**
   * `floor`: the least the token is ever topped up to, and its colour by the
   * red and yellow lines still counts. `fallback`: used only while the
   * estimate can't be worked out. Absent from older servers: `floor`.
   */
  savedFullRole?: "floor" | "fallback";
}

export interface WalletForecastUnavailable {
  available: false;
  kind: WalletBalanceForecast;
  hours: number;
  reason: string;
}

export type WalletForecastReading =
  | WalletForecastEstimate
  | WalletForecastUnavailable;

/** One estimated token at the hours in force and at proposed hours, before a save. */
export interface WalletForecastPreview {
  walletName: string;
  chainId: number;
  chainName: string;
  asset: WalletAsset;
  symbol: string;
  current: WalletForecastReading;
  proposed: WalletForecastReading;
}

/**
 * What a wallet is for. The Treasury page groups by this rather than by chain:
 * a paymaster out of gas breaks the same user journey on every chain.
 */
export type WalletRole =
  | "User deposits"
  | "Bridging"
  | "Reward payouts"
  | "Gas sponsorship"
  | "Card operations"
  | "Protocol operations"
  | "AI API"
  | "Unclassified";

/** The order roles are listed in: widest blast radius first. */
export const WALLET_ROLE_ORDER: WalletRole[] = [
  "Gas sponsorship",
  "User deposits",
  "Bridging",
  "Reward payouts",
  "Card operations",
  "Protocol operations",
  "AI API",
  "Unclassified",
];

export type WalletFailureSource =
  | "cashback_payout"
  // Wirex card refunds owed from the Card Refund Payout Wallet on Base.
  | "card_refund_payout"
  | "referral_payout"
  | "user_activity"
  // Wirex SEPA deposits owed from the Wirex Bank Deposit Payout Wallet on Base:
  // waiting on the wallet, retrying, or handed to an operator.
  | "bank_deposit_payout";

/** The eight assets the page tracks, as the backend names them. */
export type WalletAsset =
  | "gas"
  | "USDC"
  | "USDT"
  | "soUSD"
  | "soFUSE"
  | "EURC"
  | "soEUR"
  | "FUSE";

export interface WalletInfo {
  name: string;
  description: string;
  address: string;
  // Whether the wallet is active. Defaults to active when omitted.
  active?: boolean;
  /** Why an inactive wallet is inactive; absent on active wallets. */
  inactiveReason?: string;
  role?: WalletRole;
  /** What this wallet pays for, in one line. */
  funds?: string;
  /** How to top it up by hand, when sending the token is not the whole story. */
  topUpHint?: string;
  /** Whether any waiting-payout signal is wired to this wallet. */
  hasFailureSources?: boolean;
  chains: ChainBalance[];
}

export interface WalletFailureEvent {
  source: WalletFailureSource;
  occurredAt: string;
  userId?: string;
  /** What the user was trying to do, in product terms. */
  action: string;
  /** What the record says went wrong. */
  internalCause: string;
  userMessage?: string;
  amountUsd?: number;
  chainId?: number;
  /** Whether the cause reads as this wallet being out of funds. */
  attributedToBalance: boolean;
  reference?: string;
}

export interface WalletFailuresResponse {
  walletName: string;
  /** False means no signal is mapped — an empty list is "not looking", not "fine". */
  wired: boolean;
  events: WalletFailureEvent[];
  summary: {
    total: number;
    balanceRelated: number;
    affectedUsers: number;
    firstFailureAt?: string;
    lastFailureAt?: string;
    amountUsd: number;
  };
  note?: string;
  generatedAt: string;
}

export interface WalletTreasuryAuditEntry {
  action:
    | "threshold_changed"
    | "threshold_reset"
    | "refill_acknowledged"
    | "setting_changed"
    | "auto_refill_asset_changed"
    | "auto_refill_run";
  walletName?: string;
  chainId?: number;
  asset?: WalletAsset;
  symbol?: string;
  previousValue?: string;
  newValue?: string;
  actor: string;
  at: string;
  details?: Record<string, unknown>;
}

/** Every number the page colours by, Slack alerts on and auto-refill spends against. */
export interface WalletTreasurySettings {
  pingOnUrgent: boolean;
  alertIntervalMinutes: number;
  redPercent: number;
  yellowPercent: number;
  autoRefillEnabled: boolean;
  refillBelowPercent: number;
  maxPerRunUsd: number;
  maxPerDayUsd: number;
  maxPerAssetPerDay: number;
  minLegUsd: number;
  maxSlippagePercent: number;
  masterGasReserve: number;
  /** Judge payout tokens by what users will claim, not only their full amount. */
  forecastEnabled: boolean;
  /** The hours a payout estimate covers, and the past hours it reads. */
  forecastHours: number;
  /** Per-token switches, keyed `walletName:chainId:asset`; missing means on. */
  autoRefillAssets: Record<string, boolean>;
  updatedBy?: string;
  updatedAt?: string;
}

export interface WalletStatusResponse {
  wallets: WalletInfo[];
  lastUpdated: string;
  /** The red and yellow lines the statuses were judged against. */
  bands?: { redPercent: number; yellowPercent: number };
  /** The Treasury settings could not be read: `bands` are the defaults. */
  settingsUnavailable?: true;
  /**
   * The saved full amounts could not be read: every full amount shown is
   * the configured default, and auto-refill refuses to plan until they can.
   */
  overridesUnavailable?: true;
}

export type WalletFilter = "active" | "inactive" | "all";

export const WALLET_FILTERS = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "all", label: "All" },
] as const;

export type AutoRefillRoute = "transfer" | "swap" | "bridge" | "vault";

/**
 * `failed`: nothing left the master wallet. `check`: money may have left
 * but the leg did not finish as planned; its token is not auto-refilled
 * again for a day.
 */
export type AutoRefillLegStatus =
  | "planned"
  | "submitted"
  | "bridging"
  | "done"
  | "skipped"
  | "failed"
  | "check";

export interface AutoRefillLeg {
  key: string;
  walletName: string;
  address: string;
  chainId: number;
  chainName: string;
  asset: WalletAsset;
  symbol: string;
  route: AutoRefillRoute;
  balanceBefore: string;
  fullAmount: string;
  percentBefore: number;
  usdcAmount: string;
  expectedAmount: string;
  percentAfter: number;
  status: AutoRefillLegStatus;
  txHashes: string[];
  feeUsd?: number;
  error?: string;
  balanceAfter?: string;
  percentAfterActual?: number;
  finishedAt?: string;
}

export interface AutoRefillSkippedAsset {
  key: string;
  walletName: string;
  chainId: number;
  chainName: string;
  asset: WalletAsset;
  symbol: string;
  percent?: number;
  reason: string;
}

export type AutoRefillRunStatus =
  | "preview"
  | "running"
  | "done"
  | "partial"
  | "failed"
  | "expired";

export interface AutoRefillRun {
  id: string;
  status: AutoRefillRunStatus;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  confirmedBy?: string;
  confirmedAt?: string;
  finishedAt?: string;
  master: {
    address: string;
    usdcBefore: string;
    gasBefore: string;
    usdcAfter?: string;
    gasAfter?: string;
  };
  budgetUsdc: string;
  totalUsdc: string;
  spentLast24hUsd: number;
  legs: AutoRefillLeg[];
  skipped: AutoRefillSkippedAsset[];
  warnings: string[];
}

export interface AutoRefillAssetOption {
  key: string;
  walletName: string;
  chainId: number;
  chainName: string;
  asset: WalletAsset;
  symbol: string;
  route: AutoRefillRoute;
  enabled: boolean;
}

export interface AutoRefillOverview {
  configured: boolean;
  enabled: boolean;
  master?: {
    address: string;
    chainId: number;
    chainName: string;
    usdcBalance: string;
    gasBalance: string;
    gasSymbol: string;
  };
  spentLast24hUsd: number;
  assets: AutoRefillAssetOption[];
  blockedReason?: string;
}

/**
 * The currency a cashback row is earned, capped and paid in. EUR rows belong
 * to cardholders whose Wirex main currency is EUR and are paid in soEUR on
 * Base; USD rows are paid in soUSD on Fuse. The two are never added together
 * or converted into each other. Absent on a row means USD.
 */
export type CashbackCurrency = "USD" | "EUR";

/**
 * The euro-cashback fields every cashback row can carry. All absent on a USD
 * row, which keeps its `soUsd…`/`…Usd` fields.
 */
export interface CashbackRowCurrencyFields {
  /** Absent = USD. */
  currency?: CashbackCurrency;
  /** soEUR shares paid (EUR rows), before debt/refund rewrites. 6dp. */
  soEurAmount?: string;
  /** EUR per soEUR share at payout. EUR value = soEurAmount * soEurRate. */
  soEurRate?: string;
  /** soEUR actually moved by the payout transfer. 6dp. */
  sentSoEurAmount?: string;
  /** A subscription discount's amount in EUR. 2dp. */
  discountEur?: string;
  /** The tier's euro monthly cap frozen on the row at purchase. */
  monthlyCapEur?: number;
  /**
   * The chain `payoutTxHash` is on: 8453 (Base) for a soEUR payout, and for a
   * soUSD one the Base float covered; 122 (Fuse) for soUSD it did not.
   * Absent = Fuse (122): soUSD paid before the chain was recorded.
   */
  payoutChainId?: number;
  /**
   * Set only when a euro cardholder's purchase was billed in another
   * currency and converted to EUR once, at accrual. Kept for audit.
   */
  billedAmount?: string;
  billedCurrency?: string;
  billedToEurRate?: number;
}

// Card Transactions
export interface CardTransactionCashback extends CashbackRowCurrencyFields {
  status: string;
  /** Current payout asset. Cashback moved to soUSD; FUSE below is historical. */
  soUsdAmount?: string;
  soUsdRate?: string;
  /** @deprecated Paid in native FUSE before the soUSD migration. */
  fuseAmount?: string;
  /** @deprecated Companion to `fuseAmount`. */
  fuseUsdPrice?: string;
  payoutTxHash?: string;
  /** In `fiatCurrency` — EUR on a EUR row, the amount it is earned on. */
  fiatAmount: string;
  fiatCurrency: string;
  /** "Cashback" or "SubscriptionDiscount". */
  type?: string;
  merchantName?: string;
  /**
   * The rate this row was created at, as a fraction, and which of the three
   * levels set it. This is what the payout will use — not whatever the config
   * says by the time the escrow matures.
   */
  cashbackPercentage?: number;
  cashbackPercentageSource?: CashbackPercentageSource;
  /**
   * The monthly cap frozen on the row with that rate, in USD. The payout holds
   * the purchase to the larger of this and the cap of the tier held on payout
   * day, so a trial that ended in between keeps its cap. Absent on rows from
   * before the cap was stored. A EUR row carries `monthlyCapEur` instead.
   */
  monthlyCapUsd?: number;
  /**
   * How the purchase counted toward its month's cashback band, for a
   * cardholder on the bands (no monthly cap then). Absent otherwise.
   */
  cashbackBand?: CashbackRowBand;
}

/**
 * A fee we charged through Rain's custom-charge API off the back of a card
 * transaction. Today that is the FX fee on a non-USD settlement.
 */
export interface CardTransactionFee {
  category: string;
  status: string;
  feeAmountUsd: string;
  baseAmountUsd: string;
  /** Rate applied as a fraction (0.0099 = 0.99%). */
  percentage: number;
  tierName: string;
  waiveReason?: string;
  foreignCurrency?: string;
  rainChargeId?: string;
  chargedAt?: string;
  lastError?: string;
}

export interface CardTransaction {
  _id: string;
  transactionId: string;
  cardAccountId: string;
  customerId: string;
  amount: string;
  billingAmount: string;
  originalAmount: string;
  settledAmount?: string;
  currency: string;
  category: string;
  status: string;
  createdAt: string;
  authorizedAt?: string;
  postedAt?: string;
  updatedAt: string;
  merchantName?: string;
  merchantLocation?: string;
  merchantCity?: string;
  merchantCountry?: string;
  merchantCategoryCode: string;
  transactionDescription: string;
  /** Why the issuer declined it — only set on declined transactions. */
  declinedReason?: string;
  /** Merchant-currency amount, when the purchase converted currency. */
  localAmount?: string;
  localCurrency?: string;
  cashback?: CardTransactionCashback;
  /**
   * Cashback rate pinned to this one purchase, as a fraction. Outranks the
   * cardholder's own rate and their tier's. Lives on the transaction rather
   * than the cashback row so a purchase can be priced before it settles.
   */
  cashbackPercentage?: number;
  /** Admin email that last set it, and when. */
  cashbackPercentageSetBy?: string;
  cashbackPercentageSetAt?: string;
  /** Card fees charged for this spend; empty when none applied. */
  fees?: CardTransactionFee[];
  /** Sum of the fees Rain actually accepted, in USD. */
  totalFeeUsd?: number;
  /**
   * Card credit (Wirex only) applied to this purchase, in USD. Absent when
   * none was used; cashback is computed on the rest.
   */
  cardCreditUsedUsd?: number;
  user?: {
    _id: string;
    username: string;
  };
}

/** Mirrors `CardFeeStatus` in accounts-service. */
export const CARD_FEE_STATUS_LABELS: Record<string, string> = {
  Pending: "Pending",
  Charged: "Charged",
  Failed: "Failed",
  PermanentlyFailed: "Permanently failed",
  Waived: "Waived",
};

/** Mirrors `CardFeeWaiveReason` — why nothing was owed. */
export const CARD_FEE_WAIVE_REASONS: Record<string, string> = {
  TierFree: "Tier pays 0%",
  BelowMinimum: "Below minimum charge",
  Disabled: "Program disabled",
};

export interface CardTransactionsResponse {
  data: CardTransaction[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface CardTransactionFilters {
  status: string;
  /** Free-text match on merchant name or transaction id. */
  search: string;
  sort: string;
  order: "asc" | "desc";
  page: number;
  limit: number;
}

/**
 * Mirrors `CardTransactionStatus` in accounts-service, which the schema
 * enforces — so these four are the only values the collection can hold.
 *
 * The list used to carry four more (pending, authorized, posted, denied) from
 * the Bridge.xyz era. Nothing writes them any more, so selecting one returned
 * an empty table with no hint that the filter itself was the problem.
 */
export const CARD_TRANSACTION_STATUSES = [
  { value: "", label: "All Statuses" },
  { value: "approved", label: "Approved (authorized)" },
  { value: "settled", label: "Settled" },
  { value: "declined", label: "Declined" },
  { value: "reversed", label: "Reversed" },
] as const;

export const CARD_TRANSACTION_CATEGORIES = [
  { value: "", label: "All Categories" },
  { value: "purchase", label: "Purchase" },
  { value: "refund", label: "Refund" },
] as const;

/** Where an Apple Pay / Google Pay top-up is, from quote to payout. */
export type WalletTopupStatus =
  | "quoted"
  | "pending"
  | "confirmed"
  | "completed"
  | "failed"
  | "expired"
  | "review";

/** Where our payout of a top-up is. Independent of its status. */
export type WalletTopupPayoutStatus =
  | "none"
  | "queued"
  | "paid"
  | "failed"
  | "held";

/**
 * One Apple Pay / Google Pay top-up through Wirex, as
 * `GET /admin/v1/wallet-topups` lists it: every quote, including those that
 * expired unpaid and never reached the activity feed.
 */
export interface WalletTopup {
  id: string;
  /** Wirex's id for the top-up — what Wirex support asks for. */
  estimationId: string;
  userId: string | null;
  username: string | null;
  email: string | null;
  paymentMethod: "apple_pay" | "google_pay" | null;
  platform: "ios" | "android" | "web" | null;
  currency: "USD" | "EUR" | null;
  /** What the user asked to receive, in `currency`. */
  amount: string;
  payoutToken: "USDC" | "EURC" | null;
  /** What the card was charged, fee included, in `sourceCurrency`. */
  sourceAmount: string | null;
  sourceCurrency: string | null;
  feeAmount: string | null;
  feeCurrency: string | null;
  /** Solid's own fee, in `currency`, withheld from the payout; null when none was priced. */
  solidFeeAmount?: string | null;
  /** The rate it was priced at, as a fraction (0.005 = 0.5%). */
  solidFeeRate?: number | null;
  /** Whether the fee ledger has recorded it (false until the payout is paid). */
  solidFeeBooked?: boolean;
  /** What the payout sends, in `currency`: `amount` less Solid's fee. */
  receiveAmount?: string | null;
  provider: string | null;
  status: WalletTopupStatus;
  wirexStatus: string | null;
  wirexStatusReason: string | null;
  activitySteps: { type?: string; status?: string }[];
  reviewReason: string | null;
  reviewDetail: string | null;
  payoutStatus: WalletTopupPayoutStatus;
  /** On Base: the confirmed payout, else the one broadcast. */
  payoutTxHash: string | null;
  lastError: string | null;
  walletAddress: string | null;
  safeAddress: string | null;
  quoteExpiresAt: string | null;
  wirexCreatedAt: string | null;
  paidAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface WalletTopupsResponse {
  data: WalletTopup[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

/** One payout token's side of the wallet top-up payout wallet. Amounts are decimal strings. */
export interface WalletTopupPayoutWalletToken {
  token: "USDC" | "EURC";
  /** On Base; null when it could not be read. */
  balance: string | null;
  /** Queued and held payouts not sent yet. */
  owed: string;
  owedCount: number;
  /** Sent and not confirmed yet. */
  inFlightCount: number;
  /** What would clear every owed payout; null when the balance is unknown. */
  shortfall: string | null;
  /** The largest single payout owed. */
  largestOwed: string | null;
  oldestOwedSince: string | null;
  lastError: string | null;
}

/** The wallet top-up payout wallet on Base, as `/admin/v1/wallet-topups/payout-wallet` answers it. */
export interface WalletTopupPayoutWallet {
  /** Null when no payout key is configured. */
  address: string | null;
  chainId: number;
  payoutsEnabled: boolean;
  eth: string | null;
  minEthForGas: string;
  tokens: WalletTopupPayoutWalletToken[];
  readError: string | null;
  readAt: string;
}

export interface WalletTopupFilters {
  status: string;
  /** Part of an estimation id, address, username or email; or a user id. */
  search: string;
  order: "asc" | "desc";
  page: number;
  limit: number;
}

export const WALLET_TOPUP_STATUSES = [
  { value: "", label: "All statuses" },
  { value: "quoted", label: "Quoted" },
  { value: "pending", label: "Pending at Wirex" },
  { value: "confirmed", label: "Confirmed, paying out" },
  { value: "completed", label: "Completed" },
  { value: "failed", label: "Failed" },
  { value: "expired", label: "Expired unpaid" },
  { value: "review", label: "In review" },
] as const;

/**
 * Mirrors `CashbackStatus` in accounts-service. Five of the nine were missing,
 * so an escrowed, refunded, cancelled or debt-deducted cashback rendered with
 * no colour and could not be recognised at a glance.
 */
export const CASHBACK_STATUSES = [
  { value: "", label: "All" },
  { value: "Pending", label: "Pending" },
  { value: "Escrowed", label: "Escrowed" },
  { value: "Paid", label: "Paid" },
  { value: "DeductedFromDebt", label: "Deducted From Debt" },
  { value: "PartiallyRefunded", label: "Partially Refunded" },
  { value: "FullyRefunded", label: "Fully Refunded" },
  { value: "Canceled", label: "Canceled" },
  { value: "Failed", label: "Failed" },
  { value: "PermanentlyFailed", label: "Permanently Failed" },
] as const;

export interface WhatsNewStep {
  /** The slide's image, or its video's poster. */
  imageUrl: string;
  /** A short line over the title, e.g. "Spend your crypto". */
  eyebrow?: string;
  /** A few seconds of muted loop, played in place of the image. */
  videoUrl?: string;
  videoDurationSec?: number;
  title: string;
  text: string;
  buttonLabel?: string;
  buttonLink?: string;
}

/**
 * `carousel` is the original step popup. `single` is one image or one short
 * video with no card around it. Popups saved before `format` existed have none
 * and are carousels.
 */
export type WhatsNewFormat = "carousel" | "single";

/** How a single shows on a phone. Desktop always shows a popup. */
export type WhatsNewPresentation = "popup" | "drawer";

export type WhatsNewMediaType = "image" | "video";

export interface WhatsNewMedia {
  type: WhatsNewMediaType;
  url: string;
  /** Intrinsic pixel size, read in the browser on upload. */
  width: number;
  height: number;
  /** Read out by screen readers. */
  alt: string;
  /** Video only, required: shown until the first frame and if it can't play. */
  posterUrl?: string;
  durationSec?: number;
  /** Video only: whether the app offers a sound on/off button. */
  hasAudio?: boolean;
}

export interface WhatsNew {
  _id: string;
  /** Admin-only label, used in the list and in analytics. */
  name?: string;
  format?: WhatsNewFormat;
  presentation?: WhatsNewPresentation;
  media?: WhatsNewMedia;
  /** Opened when the media is tapped: `/path` in the app or `https://`. */
  link?: string;
  steps: WhatsNewStep[];
  isActive: boolean;
  showOnLoad: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PromotionsBannerPlatforms {
  web: boolean;
  android: boolean;
  ios: boolean;
}

export interface PromotionsBanner {
  _id: string;
  title: string;
  imageURL: string;
  mobileImageURL?: string;
  enabled: boolean;
  sort?: number;
  link?: string;
  platforms?: PromotionsBannerPlatforms;
  /**
   * Native app version gate, e.g. ">=2.0.0" (that build and every newer one) or
   * "1.0.12" (only that build). Empty means every version. Web ignores it.
   */
  version?: string;
  /** Pathname the banner is scoped to, e.g. "/" or "/savings". Empty means every page. */
  page?: string;
  createdAt?: string;
  updatedAt?: string;
}

/** Response of `GET /api/app-version`. */
export interface LatestAppVersion {
  version: string;
  /** solid-ui branch the version came from, or null when read off the App Store. */
  branch: string | null;
  source: "github" | "app-store";
}

// Rewards Configuration Types
export interface TierThresholds {
  tier1: { min: number; max: number };
  tier2: { min: number; max: number };
  tier3: { min: number };
}

export interface TierCashbackConfig {
  percentage: number;
  /** Most card cashback a USD cardholder on this tier earns a month, in USD. */
  monthlyCap: number;
  /**
   * The same cap for a euro cardholder, in EUR (Core €50, Prime €100, Ultra
   * €200). Configured on its own, never converted from the USD one.
   */
  monthlyCapEur: number;
}

export interface CashbackConfig {
  enabled: boolean;
  settlementDays: number;
  tier1: TierCashbackConfig;
  tier2: TierCashbackConfig;
  tier3: TierCashbackConfig;
}

export interface TierDepositBoostConfig {
  eligibleAmount: number;
  maxBonus: number;
}

export interface DepositBoostConfig {
  enabled: boolean;
  percentage: number;
  settlementDays: number;
  tier1: TierDepositBoostConfig;
  tier2: TierDepositBoostConfig;
  tier3: TierDepositBoostConfig;
}

export interface TierSubscriptionDiscountConfig {
  /**
   * The tier's default subscription rate. Only applies to a category that
   * carries no `rates` of its own — every category that prices itself ignores
   * it.
   */
  percentage: number;
  /** @deprecated Superseded by categoryLimit. */
  serviceLimit: number;
  /** Number of subscription categories this tier can earn a discount on per month. */
  categoryLimit: number;
  /**
   * Most subscription cashback this tier can earn in a calendar month, in USD,
   * across all its categories together (Core $50, Prime $100, Ultra $200).
   * Caps the cashback, not the charge it is earned on.
   */
  monthlyCap: number;
  /**
   * The same cap for a euro cardholder, in EUR (Core €50, Prime €100, Ultra
   * €200). Configured on its own, never converted from the USD one.
   */
  monthlyCapEur: number;
}

/**
 * Per-tier rates for one category, as fractions (0.1 = 10%).
 *
 * Every key is optional: a tier left out earns that tier's flat
 * `tierN.percentage`. An explicit 0 is different — it locks the category for
 * that tier, which is how Airlines is sold as Ultra-only.
 */
export interface SubscriptionDiscountCategoryRates {
  /** Core. */
  tier1?: number;
  /** Prime. */
  tier2?: number;
  /** Ultra. */
  tier3?: number;
}

export interface SubscriptionDiscountCategory {
  key: string;
  label: string;
  merchants: string[];
  /**
   * What each tier earns on this category. Absent means the category tracks
   * the tier's flat percentage.
   */
  rates?: SubscriptionDiscountCategoryRates;
  /**
   * Whether the category is live. `false` pauses it: the app stops listing it
   * and a matching card charge earns regular tier cashback instead, without
   * using up one of the cardholder's category slots for the month.
   *
   * **Absent means live** — categories stored before the toggle existed carry
   * no flag and must keep paying — so read it as `enabled !== false`. The
   * category-rates migration is the exception: a category it introduces is
   * written paused, waiting for someone here to switch it on.
   */
  enabled?: boolean;
}

/**
 * The deal members were on before the category rates took effect.
 *
 * `cutoverAt` null means nothing is grandfathered. Otherwise a subscription a
 * member was already being paid on keeps these flat rates for as long as it
 * keeps charging, and only subscriptions started after that instant earn the
 * category rates.
 */
export interface SubscriptionDiscountLegacy {
  cutoverAt: string | null;
  tier1: number;
  tier2: number;
  tier3: number;
}

export interface SubscriptionDiscountConfig {
  enabled: boolean;
  /** @deprecated Legacy flat service list; detection uses categories. */
  eligibleServices: string[];
  categories: SubscriptionDiscountCategory[];
  /**
   * Most cashback one payment on a grandfathered subscription can earn at the
   * old flat rate, in USD (Rewards Terms §6: capped at $50 per payment).
   * Category-rate charges are not capped per payment, only by each tier's
   * `monthlyCap`. The name is left from an earlier reading.
   */
  eligibleAmountCap: number;
  /** The same per-payment cap for a euro cardholder, in EUR (€50). */
  eligibleAmountCapEur: number;
  tier1: TierSubscriptionDiscountConfig;
  tier2: TierSubscriptionDiscountConfig;
  tier3: TierSubscriptionDiscountConfig;
  /** Grandfathered rates for subscriptions held before the migration ran. */
  legacy?: SubscriptionDiscountLegacy;
}

/** One thing the category-rates migration would change. */
export interface SubscriptionCategoryRatesChange {
  kind:
    | "category-added"
    | "category-rates-changed"
    | "category-aliases-added"
    | "tier-default-changed"
    | "legacy-rates-pinned";
  /** Category key, or config key for a tier default. */
  key: string;
  /** One line to show the operator. */
  detail: string;
}

/**
 * Result of previewing or committing the move onto per-category rates.
 *
 * `alreadyApplied` means the stored config already matches the shipped rates,
 * so there is nothing to do. `applied` means THIS call wrote — false for a
 * preview, and false for a commit against already-migrated config.
 */
export interface SubscriptionCategoryRatesMigrationResult {
  alreadyApplied: boolean;
  applied: boolean;
  changes: SubscriptionCategoryRatesChange[];
  categories: SubscriptionDiscountCategory[];
  config: FullRewardsConfig;
}

export interface FuseStakingConfig {
  /** Master switch for the "skip the line" FUSE tier unlock. */
  enabled: boolean;
  /** FUSE that must sit in the soFUSE vault to hold Prime. */
  tier2Amount: number;
  /** FUSE that must sit in the soFUSE vault to hold Ultra. */
  tier3Amount: number;
  /**
   * Hours a user's last good soFUSE reading still counts toward their tier
   * when the Fuse network cannot be read (0–720); 0 counts an unreadable
   * balance as none. Absent from an older backend.
   */
  lastKnownHours?: number;
}

export interface ReferralConfig {
  recurringEnabled: boolean;
  boostEnabled: boolean;
  recurringPercentage: number;
  boostPercentage: number;
}

/**
 * Two-sided USD referral cashback: what each side earns once a referred friend
 * becomes an active cardholder, and the bar they have to clear to get it.
 */
export interface ReferralCashbackConfig {
  /** Kill-switch: when false, qualified referrals are not paid out. */
  enabled: boolean;
  /** Cashback credited to the referrer per qualified referral. */
  referrerRewardUsd: number;
  /** Welcome cashback credited to the referred friend per qualified referral. */
  newUserRewardUsd: number;
  /** Friend must spend at least this much (USD) to qualify. */
  spendTargetUsd: number;
  /** ...across at least this many distinct merchants. */
  merchantTarget: number;
  /** Friend has this many days from signup to clear the bar. */
  qualifyWindowDays: number;
  /** Days between qualifying and the payout (covers disputes/chargebacks). */
  payoutDelayDays: number;
  /** Window after qualifying in which churn/chargeback claws the reward back. */
  reversalWindowDays: number;
  /** Qualified referrals per rolling 30 days above which a referrer is held for review. */
  autoReviewMonthlyThreshold: number;
}

export interface CardWelcomeBonusConfig {
  enabled: boolean;
  percentage: number;
  cap: number;
}

export interface PointsEarningConfig {
  cardSpendEnabled: boolean;
  swapEnabled: boolean;
  holdingFundsEnabled: boolean;
  /** Points for the balance held on the card (accrued daily). */
  cardBalanceEnabled: boolean;
  cardSpendPointsPerDollar: number;
  swapPointsPerDollar: number;
  /** Points per $1 of deposited funds, per HOUR. */
  holdingFundsMultiplier: number;
  /** Points per $1 of card balance held, per HOUR. */
  cardBalancePointsPerDollarPerHour: number;
  /** The vaults whose balance earns holding points. */
  holdingFundsCountedVaults: HoldingPointsVaultKey[];
  /**
   * Hours a savings measurement stays good for holding points; an older one
   * defers the award to the next run instead of paying on a stale balance.
   */
  holdingFundsMaxBalanceAgeHours: number;
  /**
   * How far under its expected value a past award's balance can be before a
   * correction treats it as a failed read (percent).
   */
  holdingCorrectionFailedReadTolerancePercent: number;
  /** Hours a correction preview can be confirmed for. */
  holdingCorrectionPreviewTtlHours: number;
  /** Whether points a correction credits count toward referral rewards. */
  holdingCorrectionEarnsReferralRewards: boolean;
  /**
   * Whether the daily run finds savers never paid holding points from
   * accounts-service: every user the balance snapshot measured savings for,
   * on any chain, however the savings got there (deposit, Base, cashback).
   */
  holdingFundsDiscoveryAccountsEnabled: boolean;
  /** Whether that route lists only users who opted in to rewards. */
  holdingFundsDiscoveryOptedInOnly: boolean;
  /** Whether the daily run also finds savers from vault deposit subgraphs. */
  holdingFundsDiscoverySubgraphEnabled: boolean;
  /**
   * Hours before now a newly found saver's first award may start; older
   * unpaid hours are the backfill's to pay, from share history.
   */
  holdingFundsFirstAccrualLookbackHours: number;
  /** Hours between the backfill's samples of each saver's share history. */
  holdingBackfillSampleIntervalHours: number;
  /** Hours a backfill preview can be confirmed for. */
  holdingBackfillPreviewTtlHours: number;
  /** Whether points a backfill credits count toward referral rewards. */
  holdingBackfillEarnsReferralRewards: boolean;
}

/**
 * The savings vaults, as the rewards config names them. `soFuseLocked` is
 * soFUSE locked in the tier lock: it has left the Safe, but is still saved.
 */
export type HoldingPointsVaultKey =
  | "soUsd"
  | "soEth"
  | "soFuse"
  | "soEur"
  | "soBtc"
  | "soFuseLocked";

// --- Holding points correction ----------------------------------------------

export type HoldingCorrectionRunStatus =
  | "running"
  | "ready"
  | "failed"
  | "confirming"
  | "confirmed";

export interface HoldingCorrectionRun {
  id: string;
  status: HoldingCorrectionRunStatus;
  startedBy: string;
  reason: string;
  startedAt: string;
  finishedAt: string | null;
  /** Holding awards created in [from, to] are looked at. */
  from: string;
  to: string;
  userIds: string[] | null;
  settings: {
    failedReadTolerancePercent: number;
    previewTtlHours: number;
    configMultiplier: number;
    pointsPerDollarPerHour: number;
  };
  usersTotal: number;
  usersProcessed: number;
  rowsScanned: number;
  /** Awards left alone, by why. */
  skips: Record<string, number>;
  unreadable: Array<{ userId: string; username: string; error: string }>;
  itemsOwed: number;
  usersOwed: number;
  pointsOwed: number;
  expiresAt: string | null;
  /** Whether a confirm would be accepted now. */
  confirmable: boolean;
  confirmedBy: string | null;
  confirmStartedAt: string | null;
  confirmedAt: string | null;
  itemsCredited: number;
  pointsCredited: number;
  itemsAlreadyCorrected: number;
  error: string | null;
}

export type HoldingCorrectionReason = "vault_rate" | "failed_read";

export interface HoldingCorrectionItem {
  id: string;
  userId: string;
  username: string;
  rewardId: string;
  periodStart: string;
  periodEnd: string;
  hours: number;
  recordedUsd: number;
  legacyUsd: number;
  correctUsd: number;
  missingUsd: number;
  reasons: HoldingCorrectionReason[];
  multiplier: number;
  points: number;
  status: "pending" | "credited" | "already_corrected";
  creditedRewardId: string | null;
}

export interface HoldingCorrectionItemPage {
  items: HoldingCorrectionItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface StartHoldingCorrection {
  reason: string;
  from: string;
  to: string;
  userIds?: string[];
}

// --- Missed holding points backfill -----------------------------------------

/** Who a backfill looks at. */
export type HoldingBackfillAudience = "savers" | "all_opted_in" | "named";

export type HoldingBackfillRunStatus = HoldingCorrectionRunStatus;

export interface HoldingBackfillRun {
  id: string;
  status: HoldingBackfillRunStatus;
  startedBy: string;
  reason: string;
  startedAt: string;
  finishedAt: string | null;
  /** Hours in [from, to] since each user's opt-in are looked at. */
  from: string;
  to: string;
  audience: HoldingBackfillAudience;
  userIds: string[] | null;
  settings: {
    sampleIntervalHours: number;
    previewTtlHours: number;
    multiplier: number;
    pointsPerDollarPerHour: number;
    countedVaults: HoldingPointsVaultKey[];
  };
  usersTotal: number;
  usersProcessed: number;
  /** Users left alone, by why. */
  skips: Record<string, number>;
  unreadable: Array<{ userId: string; username: string; error: string }>;
  itemsOwed: number;
  usersOwed: number;
  pointsOwed: number;
  hoursOwed: number;
  expiresAt: string | null;
  /** Whether a confirm would be accepted now. */
  confirmable: boolean;
  confirmedBy: string | null;
  confirmStartedAt: string | null;
  confirmedAt: string | null;
  itemsCredited: number;
  pointsCredited: number;
  /** Gaps something else paid by the time they were confirmed. */
  itemsAlreadyCovered: number;
  /** Points previewed but not credited: hours paid since the preview. */
  pointsTrimmed: number;
  error: string | null;
}

/** One unpaid stretch of one user's hours. */
export interface HoldingBackfillItem {
  id: string;
  userId: string;
  username: string;
  gapStart: string;
  gapEnd: string;
  /** Hours in the gap that held something counted. */
  hours: number;
  minUsd: number;
  maxUsd: number;
  points: number;
  status: "pending" | "credited" | "already_covered";
  creditedPoints: number | null;
  creditedRewardId: string | null;
}

export interface HoldingBackfillItemPage {
  items: HoldingBackfillItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface StartHoldingBackfill {
  reason: string;
  from: string;
  to: string;
  audience?: Exclude<HoldingBackfillAudience, "named">;
  userIds?: string[];
}

/** One product's per-tier rates, as fractions (0.005 = 0.5%). */
export interface FeeRates {
  enabled: boolean;
  tier1: number;
  tier2: number;
  tier3: number;
}

/**
 * Per-tier product fees — the revenue side of the tier system.
 *
 * Fees apply when money moves: swapping tokens, converting currency, moving
 * money in or out, and paying by card (from the balance or on Credit). Holding a
 * balance is free on every tier, and there is deliberately no monthly-fee field —
 * no competitor in the benchmark charges its free tier one, and the tier story is
 * "stake FUSE and every fee drops to zero".
 */
export interface ProductFeesConfig {
  /** Master kill-switch: when false, no product fee is ever charged. */
  enabled: boolean;
  /** Charged on in-app swaps, taken from the source token on-chain. */
  swap: FeeRates;
  /** Charged on stock trades, taken from the sell side in the CoW batch. */
  stocks: FeeRates;
  /** Charged when a purchase settles in a currency other than the card's. */
  fx: FeeRates;
  /**
   * Charged when funds leave Solid for a bank account, card off-ramp included.
   *
   * Named `offRamp` because that is the key it is stored under: the product
   * started as the card off-ramp before it grew to cover every withdrawal rail.
   */
  offRamp: FeeRates;
  /** What the backend calls {@link offRamp} when it reads the config out. */
  bankWithdrawal?: FeeRates;
  /** Charged on fiat arriving from a bank, withheld from the amount credited. */
  bankDeposit: FeeRates;
  /** Charged on a settled TransFi buy-crypto order. */
  transfi: FeeRates;
  /** Charged on a card purchase paid from the balance, taken together with it. */
  cardSpend: FeeRates;
  /** Charged on a card purchase that borrows, added to the debt it opens. */
  creditSpend: FeeRates;
  /** One-time charge for opening a Rain card. */
  rainCardOnboarding: FeeFlatCharge;
  /** One-time charge for opening a Rain USD virtual account. */
  rainVirtualAccountOnboarding: FeeFlatCharge;
  /** Computed fees below this (USD) are waived rather than charged. */
  minChargeUsd: number;
}

/**
 * A one-time charge of a fixed number of dollars, optionally priced per
 * country.
 *
 * Flat rather than per tier because these price an APPLICANT, not a
 * transaction: what Didit and Rain bill us for an onboarding does not depend on
 * how many points the applicant holds. `countryOverrides` is keyed by
 * upper-case ISO 3166-1 alpha-2, so a farmed market can be priced up — or a
 * strategic one waived with `0` — without a deploy.
 */
export interface FeeFlatCharge {
  enabled: boolean;
  /** The charge, in USD, everywhere `countryOverrides` does not apply. */
  amountUsd: number;
  /** ISO 3166-1 alpha-2 (upper-case) → USD. */
  countryOverrides: Record<string, number>;
}

/**
 * How a tier is bought in rewards v3.
 *
 * The FUSE thresholds are deliberately not repeated here: a locked position is
 * measured against the same `FuseStakingConfig` amounts a held one is, so a tier
 * costs the same FUSE either way and there is one set of numbers to change.
 */
export interface TierMembershipConfig {
  /**
   * Whether the points ladder still grants a tier.
   *
   * The v3 rollback switch. v3 sells tiers instead of awarding them, but leaving
   * this on keeps the old ladder working alongside the purchase routes — so the
   * two can be shipped apart, and the ladder restored without a deploy.
   */
  pointsUnlockEnabled: boolean;
  /** Whether a FUSE lock can buy a tier. */
  lockEnabled: boolean;
  /** The term a new lock carries, in days. Existing locks keep their own. */
  lockDurationDays: number;
  /**
   * FUSE that must be LOCKED to hold Prime.
   *
   * Separate from `fuseStaking.tier2Amount`, which is what a held balance is
   * measured against. They started equal and are on different clocks: the lock
   * is re-priced each quarter against a USD band, while grandfathered holders
   * keep the terms they joined at.
   */
  lockTier2Amount: number;
  /** FUSE that must be LOCKED to hold Ultra. See `lockTier2Amount`. */
  lockTier3Amount: number;
  /**
   * The day rewards v3 went live, ISO. Users holding a tier through the routes
   * it replaces — FUSE held in Savings, and points — that day may keep it.
   * Stamped by the backend the first time it is needed, so it is read here,
   * never set.
   */
  legacyGrandfatherFrom: string;
  /** How long those users keep them, counted from the launch date. */
  legacyGrandfatherDays: number;
  /** Launch date plus the window: when the old routes stop granting anything. */
  legacyGrandfatherUntil: string;
  /** Whether a tier can be bought with an annual fee. */
  subscriptionEnabled: boolean;
  /**
   * Annual (list) price of Prime, in USD: what the user signs the mandate for
   * and what every renewal charges. -1 (`TIER_PRICE_NOT_PURCHASABLE`), or any
   * value at or below 0, means Prime is not sold for cash.
   */
  primeAnnualUsd: number;
  /**
   * Annual (list) price of Ultra, in USD. -1 by default: not sold for cash,
   * so the FUSE lock is its only route. A positive price sells it for cash
   * alongside the lock.
   */
  ultraAnnualUsd: number;
  /**
   * Prime's first-year price while the sale window is open, in USD. Must be
   * below `primeAnnualUsd`. Only the first charge of a new membership gets it:
   * the mandate is signed at, and renews at, the annual price. At or below 0
   * (default -1) means no sale for Prime.
   */
  primeSaleUsd: number;
  /** Ultra's first-year price while the sale is open. See `primeSaleUsd`. */
  ultraSaleUsd: number;
  /** When the sale opens, ISO-8601 UTC. Null (or "") means no window. */
  saleStartsAt: string | null;
  /** When the sale closes, ISO-8601 UTC, exclusive. Null (or "") means no window. */
  saleEndsAt: string | null;
  /** Days a membership keeps its tier after a renewal charge first fails. */
  graceDays: number;
  /** How far ahead of a renewal the user is told about it. */
  renewalNoticeDays: number;
  /**
   * The most of a first payment, as a percentage of the price, that bridge and
   * swap costs may take when the user pays from another chain. 0 turns it off;
   * the backend caps it at 20 whatever is saved.
   */
  bridgeFeeCoverPct: number;
}

/** One tier's yield boost. */
export interface TierYieldBoostConfig {
  /** Extra APY as a fraction (0.02 = +2%), accrued a day at a time. */
  apy: number;
  /**
   * Savings, in USD across soUSD, soETH, soFUSE, soEURC and soBTC together
   * (soEURC at the EUR/USD rate, soBTC at BTC/USD), the boost applies to.
   * Balance above it earns the base yield only; 0 grants no boost.
   */
  maxDepositUsd: number;
}

/**
 * The tiered yield boost: an APY on top of the vaults' own, earned daily on a
 * user's total savings and claimed in soFUSE from the payout wallet.
 *
 * The three limits are the brakes on that wallet. Whatever the accrual computes,
 * no claim and no day can pay out more than they allow.
 */
export interface YieldBoostConfig {
  /** Master switch for the daily accrual. Off stops new boost being earned. */
  enabled: boolean;
  /**
   * Switch for payouts alone, so an incident can stop money leaving the wallet
   * without costing anybody a day of boost.
   */
  claimsEnabled: boolean;
  tier1: TierYieldBoostConfig;
  tier2: TierYieldBoostConfig;
  tier3: TierYieldBoostConfig;
  /** Most one claim may pay in USD, and so one user in any rolling 24 hours. */
  maxClaimUsd: number;
  /** Most one claim may pay in soFUSE, whatever the price feed says. */
  maxClaimSoFuse: number;
  /** Most the payout wallet may send across every user in one UTC day, in USD. */
  maxDailyPayoutUsd: number;
}

/** What one run of the yield boost accrual did, as the backend reports it. */
export interface YieldBoostRunResult {
  /** The UTC day the run earned, YYYY-MM-DD. */
  dayKey: string;
  outcome: "disabled" | "skipped" | "completed" | "partial" | "failed";
  stats?: {
    usersScanned: number;
    /** Safes holding at least $1 of savings. */
    holders: number;
    /** Users this run wrote the day for. */
    accrued: number;
    /** Users an earlier run had already written the day for. */
    alreadyAccrued: number;
    /** Holders whose tier earns no boost. */
    notEligible: number;
    /** Safes whose balances could not be read, left for the next pass. */
    incomplete: number;
    totalUsd: number;
    totalSoFuse: string;
  };
  error?: string;
}

/**
 * Christmas gift links (Peanut escrow on Base): what the app may send, and the
 * soFUSE bonus a claim earns once the new user makes their first card purchase.
 */
export interface GiftPacketsConfig {
  /** The feature as a whole. Off hides "Send a gift" in the app. */
  enabled: boolean;
  /** Smallest gift the app offers, in USD. */
  minPacketUsd: number;
  /** Largest gift the app offers, in USD. */
  maxPacketUsd: number;
  /** Most one sender may put into gifts in a rolling 24 hours, in USD. */
  maxDailySendUsd: number;
  /** Whether claims earn the bonus at all. Bonuses already credited still pay. */
  bonusEnabled: boolean;
  /** Who a qualifying claim pays: the new user alone, or the sender as well. */
  bonusPaidTo: "recipient" | "both";
  /** The new user's bonus, in USD, paid in soFUSE. */
  bonusUsd: number;
  /** The sender's bonus per new user, in USD, when both are paid. */
  senderBonusUsd: number;
  /** Ceiling on one bonus payment in soFUSE, whatever the price feed says. */
  bonusMaxSoFuse: number;
  /** Everything the bonus may ever pay, in USD. */
  bonusBudgetUsd: number;
  /** A gift smaller than this earns no bonus, in USD. */
  bonusMinPacketUsd: number;
  /** New users one sender's gifts may earn a bonus for. */
  bonusMaxPerSender: number;
  /** Days after signup the claim may come in. */
  bonusSignupWindowDays: number;
  /** Days after the claim the first card purchase may come in. */
  bonusPurchaseWindowDays: number;
}

export interface FullRewardsConfig {
  tiers: TierThresholds;
  points: PointsEarningConfig;
  cashback: CashbackConfig;
  subscriptionDiscount: SubscriptionDiscountConfig;
  fuseStaking: FuseStakingConfig;
  referral: ReferralConfig;
  referralCashback: ReferralCashbackConfig;
  /**
   * Referral program v4 (card credit). Absent from a backend that predates it,
   * in which case its section shows as not available yet.
   */
  referralV4?: ReferralV4Config;
  cardWelcomeBonus: CardWelcomeBonusConfig;
  productFees: ProductFeesConfig;
  tierMembership: TierMembershipConfig;
  yieldBoost: YieldBoostConfig;
  /**
   * Christmas gift links. Absent from a backend that predates them, in which
   * case the section shows as not available yet.
   */
  giftPackets?: GiftPacketsConfig;
  /**
   * Points Season 2. Absent from a backend that predates it, in which case its
   * section shows as not available yet.
   */
  pointsProgram?: PointsProgramConfig;
}

/**
 * A membership's lifecycle, as the backend reports it. `replaced` is a
 * membership that ended because the user upgraded (Prime → Ultra): the new one
 * took over from it.
 */
export type TierSubscriptionStatus =
  | "active"
  | "past_due"
  | "cancelled"
  | "expired"
  | "replaced"
  /** Refunded by Solid and ended at once: grants nothing. */
  | "refunded";

/** The user's paid membership, if they have one. */
export interface TierSubscriptionView {
  id: string;
  tier: string;
  status: TierSubscriptionStatus;
  /** The annual (list) price: what the mandate is for and renewals charge. */
  priceUsd: string;
  /**
   * What the first year was charged, when that differed from `priceUsd` — a
   * sale price. Null or absent otherwise, and from backends that predate it.
   */
  introPriceUsd?: string | null;
  /** When an upgrade ended this membership. Null or absent otherwise. */
  replacedAt?: string | null;
  /** The id of the membership that replaced it. */
  replacedBy?: string | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  /** When the next renewal is attempted. Null once it will not renew. */
  nextChargeAt: string | null;
  cancelAtPeriodEnd: boolean;
  failedAttempts: number;
  pastDueSince: string | null;
  /** When a past-due membership finally loses its tier. */
  graceEndsAt: string | null;
  subscribedAt: string;
  /**
   * How the first payment was funded, when the user bridged it in from
   * another chain. Null when it was paid from USDC already on Fuse; absent
   * from backends that predate it.
   */
  funding?: TierSubscriptionFundingView | null;
  /** Set when Solid refunded this membership and ended it. */
  refund?: {
    refundId: string;
    amountUsd: string;
    transactionHash: string;
    refundedAt: string;
  } | null;
}

/** A first payment bridged in from another chain, through LI.FI. */
export interface TierSubscriptionFundingView {
  /** The source-chain transaction. */
  transactionHash: string;
  fromChainId: number;
  fromTokenSymbol: string | null;
  /** What the user sent, in USD. */
  sentUsd: string;
  /** USDC that reached the Safe on Fuse. */
  receivedUsd: string;
  /** The bridge and swap cost the first charge absorbed. */
  coverUsd: string;
}

/** The user's locked FUSE position, read from the chain. */
export interface TierLockView {
  enabled: boolean;
  lockAddress: string | null;
  durationDays: number;
  lockedFuse: number;
  lockedShares: string;
  unlockedTier: string;
  lockedSince: string | null;
  nextUnlockAt: string | null;
  nextUnlockFuse: number;
  maturedFuse: number;
}

/** Where a re-evaluated tranche's lock-time value came from. */
export type TierLockTrancheValueSource = "recorded" | "activity" | "live";

/** One tranche of a re-evaluated lock. */
export interface TierLockTrancheReport {
  shares: string;
  /** What the tranche is graded on at minimum: its FUSE value when locked. */
  fuseAtLock: number;
  /** What it is worth at today's soFUSE rate. */
  liveFuse: number;
  source: TierLockTrancheValueSource;
  lockedAt: string | null;
  unlocksAt: string | null;
}

/** The FUSE a lock costs per tier — what a locked position is graded against. */
export interface TierLockThresholds {
  /** FUSE for Prime. */
  tier2Amount: number;
  /** FUSE for Ultra. */
  tier3Amount: number;
}

/**
 * Where the prices a lock is graded against came from.
 *
 * `existing`: already on the lock's record. `lock-time`: the price in force
 * the day it was opened, from the config history. `admin`: entered by support
 * because that day's price is not on record. `live`: today's price, used only
 * when nothing better was known. `top-up`: lowered by a top-up this
 * re-evaluation recorded, locked while the lock cost less.
 */
export type TierLockThresholdsSource =
  | "existing"
  | "lock-time"
  | "admin"
  | "live"
  | "top-up";

/**
 * One time a top-up lowered the prices a lock is graded against.
 *
 * A top-up is bought at the price on the day it is locked, so when that is
 * lower than what the lock held — a sale, or a price cut — the whole lock is
 * graded at it from then on. Prices are never raised this way.
 */
export interface TierLockRepricing {
  /** When the lock's record was re-priced. */
  at: string;
  /** When the top-up was locked: the price is that moment's. */
  trancheLockedAt: string;
  from: TierLockThresholds;
  to: TierLockThresholds;
}

/** What re-evaluating a user's lock found and changed. */
export interface TierLockReevaluationResult {
  safeAddress: string;
  /** The tier the lock alone granted before, and grants now. */
  lockTierBefore: string;
  lockTierAfter: string;
  /** The user's tier by every route, afterwards. */
  currentTier: string;
  /**
   * When the position was opened: the day its prices are pinned from.
   * Optional only because a backend from before it existed omits it.
   */
  lockedSince?: string | null;
  /** The prices the lock is graded against now; null when unpinned. */
  pinnedThresholds?: TierLockThresholds | null;
  thresholdsSource?: TierLockThresholdsSource | null;
  tranches: TierLockTrancheReport[];
  /**
   * Every time a top-up lowered the lock's prices, oldest first. Optional only
   * because a backend from before it existed omits it.
   */
  repricings?: TierLockRepricing[];
}

/**
 * What re-evaluating a lock would do, read before support presses it.
 *
 * Above all, whether the price the lock was bought at is on record. A lock
 * with no record gets one, pinned for the rest of its term at the price on the
 * day it was opened; when that day falls before the price history began,
 * `needsThresholds` is true and support has to enter it.
 */
export interface TierLockReevaluationPreview {
  /** Null when the user has no Safe. */
  safeAddress: string | null;
  /** Whether anything is locked on chain. */
  locked: boolean;
  /** When the oldest open lock was taken. */
  lockedSince: string | null;
  /** Whether the lock already has its record, and so its prices. */
  recorded: boolean;
  /** The prices on the existing record. */
  pinnedThresholds: TierLockThresholds | null;
  /**
   * Every time a top-up lowered those prices, oldest first. Optional only
   * because a backend from before it existed omits it.
   */
  repricings?: TierLockRepricing[];
  /** The price in force the day the lock was opened; null when not on record. */
  lockTimeThresholds: TierLockThresholds | null;
  /** Today's price, for reference only. */
  liveThresholds: TierLockThresholds;
  /** Re-evaluating needs support to enter the prices to pin. */
  needsThresholds: boolean;
}

/** What one tier costs by each route, and whether the user already holds it. */
export interface TierOfferView {
  tier: string;
  lockFuse: number;
  lockAvailable: boolean;
  annualFeeUsd: number;
  cashAvailable: boolean;
  held: boolean;
}

/** The membership payload the app renders, as support reads it. */
export interface TierMembershipStateView {
  enabled: boolean;
  pointsUnlockEnabled: boolean;
  offers: TierOfferView[];
  lock: TierLockView;
  subscription: TierSubscriptionView | null;
  currentTier: string;
  memberSince: string | null;
  contracts: {
    chainId: number;
    lockAddress: string | null;
    subscriptionModuleAddress: string | null;
    shareTokenAddress: string | null;
    billingTokenAddress: string | null;
  };
  /**
   * The Hold in Earn route as the app sees it. Null when the user has no access
   * or the route is off; absent from a backend that predates it.
   */
  balance?: TierBalanceRouteDto | null;
}

/** The membership as it stands, plus every one the user has had. */
export interface TierMembershipView {
  state: TierMembershipStateView;
  history: TierSubscriptionView[];
}

// --- Tier balance route ("Hold in Earn", T-314) ----------------------------

/**
 * Users reach Prime or Ultra by holding a USD balance in Earn (vault shares,
 * shares escrowed as Credit collateral, soFUSE in the tier lock) through a
 * lookback window — the third route next to the paid membership and the FUSE
 * lock. Staged to internal team members tagged `tier_balance_route` until the
 * audience is switched to `everyone`. Every number is admin config.
 */
export type TierBalanceTier = "prime" | "ultra";

/** The tier the route grants: Core when it grants nothing. */
export type TierBalanceGrantTier = "core" | "prime" | "ultra";

export type TierBalanceTrackStatus =
  | "none"
  | "building"
  | "active"
  | "grace"
  | "cooldown";

/** One tier's progress on the route. Ultra and Prime are tracked separately. */
export interface TierBalanceTrackDto {
  tier: TierBalanceTier;
  status: TierBalanceTrackStatus;
  /** Pinned threshold while active/grace; today's threshold otherwise. USD. */
  thresholdUsd: number;
  /** How much more is needed now (0 when currentUsd >= thresholdUsd). USD. */
  shortfallUsd: number;
  /** 0..100, currentUsd / thresholdUsd. */
  progressPct: number;
  /** Consecutive measured days at or above the threshold, up to lookbackDays. */
  daysHeld: number;
  /** building: the UTC day (YYYY-MM-DD) the tier unlocks if the balance stays. */
  qualifiesOn: string | null;
  /** active/grace: when the route granted it (ISO). */
  unlockedAt: string | null;
  /** grace: the instant the tier ends unless the balance is back above (ISO). */
  graceEndsAt: string | null;
  /** cooldown: when the route can unlock this tier again (ISO). */
  reentryAt: string | null;
}

/** What a qualifying Earn balance is made of. USD throughout. */
export interface TierBalanceBreakdownDto {
  /** Vault shares sitting in the Safe, all chains. */
  walletUsd: number;
  /** Vault shares escrowed as Credit collateral (Fuse + Base Cash module v2). */
  creditCollateralUsd: number;
  /** soFUSE locked in the tier lock. */
  lockedFuseUsd: number;
  /** Credit debt (subtracted when the config says so). */
  creditDebtUsd: number;
  /** Per asset, wallet + collateral + locked. */
  byVault: { usd: number; eur: number; eth: number; btc: number; fuse: number };
}

/** The route for one user, as the app (and support) reads it. */
export interface TierBalanceRouteDto {
  /** The user may use the route (feature on and access granted). */
  enabled: boolean;
  /** Tier this route grants right now. */
  grantsTier: TierBalanceGrantTier;
  /** True when the user's current tier would be lower without this route. */
  holdsCurrentTier: boolean;
  /** Latest measured qualifying Earn balance, USD. Null before the first measurement. */
  currentUsd: number | null;
  measuredAt: string | null;
  /** Lowest daily balance over the lookback window (measured days only). */
  lowestUsd: number | null;
  lookbackDays: number;
  graceDays: number;
  reentryDays: number;
  breakdown: TierBalanceBreakdownDto | null;
  rules: {
    countsCreditCollateral: boolean;
    subtractsCreditDebt: boolean;
    countsLockedFuse: boolean;
  };
  prime: TierBalanceTrackDto;
  ultra: TierBalanceTrackDto;
}

/** `team` = only members tagged `tier_balance_route` on Config → Internal team. */
export type TierBalanceAudience = "team" | "everyone";

/** The route's admin config (`GET/PATCH /admin/v1/tier-balance`). */
export interface TierBalanceConfig {
  /** The route grants tiers. */
  enabled: boolean;
  /** Earn balances are measured (keep on to build history). */
  collectionEnabled: boolean;
  audience: TierBalanceAudience;
  primeUsd: number;
  ultraUsd: number;
  lookbackDays: number;
  graceDays: number;
  reentryDays: number;
  maxMissingDays: number;
  /** Intraday re-measure of watched users. */
  sampleIntervalMinutes: number;
  /** Users at/above this (or with an open state) are re-measured intraday. */
  watchFloorUsd: number;
  countCreditCollateral: boolean;
  subtractCreditDebt: boolean;
  countLockedFuse: boolean;
  notificationsEnabled: boolean;
}

export type TierBalanceConfigField = keyof TierBalanceConfig;

/**
 * A config save: only the fields that change, with the admin's reason, and the
 * revision the preview was computed against. The server refuses the save (409)
 * when the settings have changed since, so nothing lands that was not previewed.
 */
export type TierBalanceConfigUpdate = Partial<TierBalanceConfig> & {
  reason?: string;
  expectedRevision: string;
};

export type TierBalanceRunKind = "full" | "watch" | "users";
export type TierBalanceRunTrigger = "cron" | "admin" | "transfer";
export type TierBalanceRunStatus =
  | "running"
  | "completed"
  | "partial"
  | "failed";

/** One measurement run. */
export interface TierBalanceRunView {
  id: string;
  kind: TierBalanceRunKind;
  trigger: TierBalanceRunTrigger;
  status: TierBalanceRunStatus;
  dayKey: string;
  startedAt: string;
  completedAt: string | null;
  stats: {
    scanned: number;
    valued: number;
    incomplete: number;
    written: number;
    aboveFloor: number;
  };
  prices: Record<string, number | string> | null;
  error: string | null;
  adminEmail: string | null;
}

export interface TierBalanceStateCounts {
  prime: number;
  ultra: number;
  building: number;
  grace: number;
  cooldown: number;
}

export interface TierBalanceAdminOverview {
  config: TierBalanceConfig;
  /** Fingerprint of `config`. */
  revision: string;
  updatedAt: string | null;
  status: {
    lastRun: TierBalanceRunView | null;
    lastFullRun: TierBalanceRunView | null;
    nextSampleAt: string | null;
    lastEvaluatedDay: string | null;
    firstCollectedDay: string | null;
    historyDays: number;
    /** Everyone measured, access ignored (what launch to everyone would look like). */
    counts: TierBalanceStateCounts;
    /** Members who actually hold the tier through the route now (access applied). */
    granted: { prime: number; ultra: number };
  };
}

/** One user whose route tier a config change would move. */
export interface TierBalanceImpactUser {
  userId: string;
  username?: string;
  before: TierBalanceGrantTier;
  after: TierBalanceGrantTier;
  lowestUsd: number | null;
  currentUsd: number | null;
}

/** What a config change would do, computed by the server without saving it. */
export interface TierBalanceConfigPreview {
  current: TierBalanceConfig;
  proposed: TierBalanceConfig;
  /** Fingerprint of `current`: sent back as `expectedRevision` to save. */
  revision: string;
  changes: Array<{ field: TierBalanceConfigField; from: unknown; to: unknown }>;
  impact: {
    asOfDay: string | null;
    before: TierBalanceStateCounts;
    after: TierBalanceStateCounts;
    /** Users whose route tier changes (access ignored). */
    changed: number;
    /** Up to 50. */
    users: TierBalanceImpactUser[];
    /** Same, access applied: who actually gains or loses a tier. */
    grantedBefore: { prime: number; ultra: number };
    grantedAfter: { prime: number; ultra: number };
  };
  warnings: string[];
}

export interface TierBalanceEvaluationResult {
  day: string;
  users: number;
  unlocked: number;
  graceStarted: number;
  graceCleared: number;
  ended: number;
  /** Users whose evaluation failed this time; caught up at the next close. Absent from older backends. */
  failed?: number;
}

export type TierBalanceRunAction = "sample" | "evaluate";

export interface TierBalanceRunRequest {
  action: TierBalanceRunAction;
  scope?: "full" | "watch";
}

export interface TierBalanceRunResult {
  action: TierBalanceRunAction;
  run: TierBalanceRunView | null;
  evaluated: TierBalanceEvaluationResult | null;
}

/** One UTC day of a user's readings. */
export interface TierBalanceDayView {
  dayKey: string;
  minUsd: number | null;
  lastUsd: number | null;
  samples: number;
  incompleteSamples: number;
  complete: boolean;
  minAt: string | null;
  lastAt: string | null;
  /** At the day's lowest sample. */
  breakdown: (TierBalanceBreakdownDto & { qualifyingUsd: number }) | null;
}

export type TierBalanceEventType =
  | "unlocked"
  | "grace_started"
  | "grace_cleared"
  | "ended"
  | "reevaluated";

export type TierBalanceEventCause = "outflow" | "price" | "mixed" | "unknown";

export interface TierBalanceEventView {
  at: string;
  dayKey: string;
  tier: TierBalanceTier;
  type: TierBalanceEventType;
  balanceUsd: number | null;
  thresholdUsd: number | null;
  cause: TierBalanceEventCause | null;
  adminEmail: string | null;
  reason: string | null;
}

export type TierBalanceAccessReason =
  | "team"
  | "everyone"
  | "not-tagged"
  | "disabled";

/** One user's route, readings and history (`GET /users/:id/tier-balance`). */
export interface TierBalanceUserView {
  userId: string;
  hasAccess: boolean;
  accessReason: TierBalanceAccessReason;
  /** Computed even without access; `route.enabled` = hasAccess. */
  route: TierBalanceRouteDto;
  /** Newest first. */
  days: TierBalanceDayView[];
  /** Newest first. */
  events: TierBalanceEventView[];
  periods: Array<{ tier: TierBalanceTier; from: string; to: string | null }>;
}

/**
 * What re-evaluating one user does: read fresh from the chain, then the route
 * before and after. The GET is read-only; the POST applies it.
 */
export interface TierBalanceReevaluationPreview {
  measured: {
    complete: boolean;
    measuredAt: string;
    qualifyingUsd: number | null;
    breakdown: TierBalanceBreakdownDto | null;
  };
  before: TierBalanceRouteDto;
  after: TierBalanceRouteDto;
  /** Human-readable. */
  changes: string[];
}

// --- Cashback bands (T-284) --------------------------------------------------

/**
 * Spend bands in place of the monthly cashback caps: each tier earns its band
 * rate (`tierNRate`, the bands' own — not the capped programme's
 * `cashback.tierN.percentage`) on the first `tierNLimitUsd` of eligible card
 * spend in a calendar month (UTC), then `baseRate` on the rest, with no cap. Staged to internal team members tagged `cashback_bands` until
 * the audience is switched to `everyone`. Every number is admin config.
 * Rates are FRACTIONS on the admin endpoints (0.01 = 1%).
 */
export type CashbackBandsTier = "core" | "prime" | "ultra";

/** `team` = only members tagged `cashback_bands` on Config → Internal team. */
export type CashbackBandsAudience = "team" | "everyone";

/** The bands' admin config (`GET/PATCH /admin/v1/cashback-bands`). */
export interface CashbackBandsConfig {
  /** Master switch. */
  enabled: boolean;
  audience: CashbackBandsAudience;
  /** ISO; purchases before it stay on the caps. Null: no restriction. */
  startsAt: string | null;
  /** Core's rate on its band, as a fraction (0–0.5). */
  tier1Rate: number;
  /** Prime's. */
  tier2Rate: number;
  /** Ultra's. */
  tier3Rate: number;
  /** The rate past the band, as a fraction. */
  baseRate: number;
  /** Core: USD of eligible spend a month earned at the full rate. */
  tier1LimitUsd: number;
  /** Prime. */
  tier2LimitUsd: number;
  /** Ultra. */
  tier3LimitUsd: number;
  /** Category cashback purchases (keeping their own rate) count toward the band. */
  countCategorySpend: boolean;
  /** Campaign purchases (keeping their own rate) count toward the band. */
  countCampaignSpend: boolean;
  /**
   * Prime members who have held Prime since before the cutoff — by a USDC
   * membership, a FUSE lock or Hold in Earn — keep the capped terms until that
   * hold ends: the membership renews, the lock's term ends, or they stop
   * holding in Earn.
   */
  grandfatherPaidPrime: boolean;
  /** The same for Ultra. */
  grandfatherPaidUltra: boolean;
  /**
   * ISO cutoff for both of the above (named for the first route it covered).
   * Null: uses `startsAt` (nobody if both are null).
   */
  grandfatherSubscribedBefore: string | null;

  // --- The per-purchase cashback limit (T-553) ------------------------------
  // Each card purchase earns cashback on its first part only; the rest earns
  // nothing. On the caps or on the bands alike. Absent from servers that
  // predate it (see `supportsPurchaseLimit`).

  /** Master switch for the limit. */
  purchaseLimitEnabled: boolean;
  /** `team` = only members tagged `cashback_purchase_limit`. */
  purchaseLimitAudience: CashbackBandsAudience;
  /** ISO; purchases before it earn on the whole of it. Null: no restriction. */
  purchaseLimitStartsAt: string | null;
  /** The part of a dollar purchase that earns, in USD (≥ 1). */
  purchaseLimitUsd: number;
  /** The part of a euro-card purchase that earns, in EUR (≥ 1). */
  purchaseLimitEur: number;
  /** Campaign cashback is priced on the limited part too. */
  purchaseLimitCampaigns: boolean;
  /** Category cashback is priced on the limited part too (it has its own per-purchase cap). */
  purchaseLimitCategory: boolean;
  /** A rate an operator pinned to a user or a transaction is limited too. */
  purchaseLimitCustomRates: boolean;
  /**
   * Paid Prime and Ultra members (USDC membership or FUSE lock) who held their
   * tier since before the cutoff are exempt until it renews or the lock ends.
   */
  purchaseLimitExemptPaid: boolean;
  /** ISO cutoff for the exemption. Null: uses `purchaseLimitStartsAt`. */
  purchaseLimitExemptBefore: string | null;
}

export type CashbackBandsConfigField = keyof CashbackBandsConfig;

/**
 * A config save: only the fields that change, with the admin's reason, the
 * revision the preview was computed against and the preview's confirmation.
 * The server refuses the save (409) when the settings have changed since, or
 * when what is sent is not the change that was previewed.
 */
export type CashbackBandsConfigUpdate = Partial<CashbackBandsConfig> & {
  expectedRevision: string;
  /** The preview's `confirmation`, binding the save to exactly that change. */
  confirmation: string;
  reason?: string;
};

/**
 * A preview: the fields that would change, and optionally the purchase month
 * to simulate ('YYYY-MM', years 2000–2999; the server's default is the last
 * full month).
 */
export type CashbackBandsPreviewRequest = Partial<CashbackBandsConfig> & {
  month?: string;
};

export interface CashbackBandsOverview {
  config: CashbackBandsConfig;
  /** Passed back as `expectedRevision` when saving. */
  revision: string;
  updatedAt: string | null;
  /** The tiers' band rates (fractions): the same as `config.tier1Rate` and on. */
  tierRates: { tier1: number; tier2: number; tier3: number };
  /** Where the month stands. A count that could not be read is null. */
  status: {
    /** The current 'YYYY-MM' (UTC). */
    month: string;
    /** Users with spend counted this month. */
    countedUsers: number | null;
    countedSpendUsd: number | null;
    /** Users past their full-rate band this month. */
    usersPastBand: number | null;
    /** Internal team members tagged `cashback_bands`. */
    taggedMembers: number | null;
    /**
     * Internal team members tagged `cashback_purchase_limit`. Absent from
     * servers that predate the limit.
     */
    purchaseLimitTaggedMembers?: number | null;
    /** USDC memberships from before the cutoff (`grandfathered.subscription`). */
    grandfatheredSubscriptions: number | null;
    /**
     * Holds from before the cutoff still running, per route: at most this many
     * are kept on the caps (one who has moved up a tier since is not). Absent
     * from servers that predate it.
     */
    grandfathered?: {
      subscription: number | null;
      lock: number | null;
      balance: number | null;
    };
  };
}

/** One tier's share of a preview's simulated month. */
export interface CashbackBandsImpactTier {
  tier: CashbackBandsTier;
  users: number;
  spendUsd: number;
  /** Today's model: rate × spend, held to the monthly cap. */
  capsCashbackUsd: number;
  /** The proposed bands. */
  bandsCashbackUsd: number;
  usersOverBand: number;
  usersEarningLess: number;
  usersEarningMore: number;
}

/** What a config change would do, computed by the server without saving it. */
export interface CashbackBandsPreview {
  current: CashbackBandsConfig;
  proposed: CashbackBandsConfig;
  changes: Array<{
    field: CashbackBandsConfigField;
    from: unknown;
    to: unknown;
  }>;
  warnings: string[];
  /** Of `current`: sent back as `expectedRevision` to save. */
  revision: string;
  /** Sent back as `confirmation` to save: binds the save to this change. */
  confirmation: string;
  impact: {
    /** The simulated purchase month, 'YYYY-MM'. */
    month: string;
    /** The rate used for euro rows lacking a USD figure. */
    eurToUsd: number;
    /** Every cardholder with eligible spend that month, as if released to everyone. */
    users: number;
    spendUsd: number;
    capsCashbackUsd: number;
    bandsCashbackUsd: number;
    /** Bands − caps; negative is cheaper. */
    differenceUsd: number;
    usersOverBand: number;
    usersEarningLess: number;
    usersEarningMore: number;
    /** Cardholders whose tier that month had to be estimated. */
    estimatedTierUsers: number;
    byTier: CashbackBandsImpactTier[];
    /**
     * The per-purchase limit as the proposed settings would cut that month's
     * purchases, for every cardholder (the paid-member exemption is not
     * modelled). Absent from servers that predate it.
     */
    purchaseLimit?: CashbackPurchaseLimitImpact;
  };
}

/** What the per-purchase limit would have saved on a simulated month. */
export interface CashbackPurchaseLimitImpact {
  enabled: boolean;
  limitUsd: number;
  limitEur: number;
  /** Purchases above the limit. */
  purchasesLimited: number;
  /** Cardholders with at least one. */
  usersLimited: number;
  /** Cashback on the monthly caps, with the limit. */
  capsCashbackUsd: number;
  /** Cashback on the bands, with the limit. */
  bandsCashbackUsd: number;
  /** What the limit takes off the caps' figure. */
  capsSavingUsd: number;
  /** What it takes off the bands' figure. */
  bandsSavingUsd: number;
}

/** Why a user's purchases are, or are not, limited. */
export type CashbackPurchaseLimitReason =
  | "team"
  | "everyone"
  | "not-tagged"
  | "disabled"
  | "not-started"
  | "exempt"
  /** A rate pinned to the user, which the settings leave whole. */
  | "pinned-rate";

/** One user's standing on the per-purchase limit, on the user's bands card. */
export interface CashbackPurchaseLimitUserView {
  limited: boolean;
  reason: CashbackPurchaseLimitReason;
  limitUsd: number;
  limitEur: number;
  /** ISO, or null when it applies from the start. */
  startsAt: string | null;
  /** Exempt: when the exemption ends (ISO). */
  exemptUntil: string | null;
  /** Exempt: the paid route that keeps them exempt. */
  exemptRoute: "subscription" | "lock" | "balance" | null;
}

/** Why a user is, or is not, on the bands. */
export type CashbackBandsUserReason =
  | "team"
  | "everyone"
  | "not-tagged"
  | "disabled"
  | "not-started"
  | "grandfathered"
  | "custom-rate";

/** One purchase counted toward a user's band this month. */
export interface CashbackBandsUserPurchase {
  transactionId: string;
  /** ISO. */
  countedAt: string;
  spendUsd: number;
  /** The month's counted spend before it. */
  spendBeforeUsd: number;
  /** Taken back out (refunds, or found ineligible). */
  releasedUsd: number;
}

/** One user's band (`GET /admin/v1/cashback-bands/users/:userId`). Fractions. */
export interface CashbackBandsUserView {
  userId: string;
  onBands: boolean;
  reason: CashbackBandsUserReason;
  /**
   * Grandfathered: when their capped terms end (ISO). Null for Hold in Earn,
   * which keeps them for as long as they hold.
   */
  grandfatheredUntil: string | null;
  /** Grandfathered: the route that keeps them. Absent from older servers. */
  grandfatheredRoute?: "subscription" | "lock" | "balance" | null;
  /** 'YYYY-MM' (UTC). */
  month: string;
  /** ISO, the first instant of next month (UTC). */
  resetsAt: string;
  tier: CashbackBandsTier;
  spentUsd: number;
  limitUsd: number;
  remainingFullRateUsd: number;
  fullRate: number;
  baseRate: number;
  /** What the next purchase earns. */
  currentRate: number;
  /** This month's counted purchases, newest first. */
  purchases: CashbackBandsUserPurchase[];
  /**
   * Their standing on the per-purchase limit; null when it could not be read.
   * Absent from servers that predate it.
   */
  purchaseLimit?: CashbackPurchaseLimitUserView | null;
  /**
   * Postponed terms: the previous terms a rule keeps them on, per tier, and
   * whether the tier they hold now is one of them (then the figures above
   * are those terms). Null when none; absent from older servers.
   */
  postponedTerms?: CashbackPostponedTermsUserView | null;
}

/** A member's postponed terms, on the user page. */
export interface CashbackPostponedTermsUserView {
  /** Whether the tier they hold now is covered. */
  activeNow: boolean;
  /** Until when, at the tier they hold now (ISO); null when not covered. */
  until: string | null;
  tiers: Array<{
    tier: CashbackBandsTier;
    until: string;
    ruleId: string | null;
  }>;
  /** The previous terms at the tier they hold now (fractions). */
  previous: {
    fullRate: number;
    limitUsd: number;
    baseRate: number;
    cardPaymentFeeRate: number;
  };
}

// --- Postponed terms (cashback bands + card payment fee) ---------------------

/** The bands' rates and limits (fractions and dollars). */
export interface TermsBandSettings {
  tier1Rate: number;
  tier2Rate: number;
  tier3Rate: number;
  baseRate: number;
  tier1LimitUsd: number;
  tier2LimitUsd: number;
  tier3LimitUsd: number;
}

/** The card payment fee: its switch and each tier's rate (fractions). */
export interface TermsCardPaymentFee {
  enabled: boolean;
  tier1: number;
  tier2: number;
  tier3: number;
}

export type PreviousTermsSource = "admin" | "first-rule" | "terms-change";

/** The previous terms (or today's, unsaved: no savedAt). */
export interface PreviousTermsView {
  band: TermsBandSettings;
  cardPaymentFee: TermsCardPaymentFee;
  savedAt: string | null;
  savedBy: string | null;
  source: PreviousTermsSource | null;
}

export type PostponementKind = "users" | "referrals";
export type PostponementRoute = "subscription" | "lock" | "balance";

/** A rule as the dashboard lists it. */
export interface TermsPostponementRule {
  id: string;
  kind: PostponementKind;
  userCount: number;
  referrer: { userId: string; username: string | null } | null;
  includeReferrer: boolean;
  tiers: CashbackBandsTier[];
  hadTierBefore: string | null;
  hadTierRoutes: PostponementRoute[];
  until: string;
  note: string;
  status: "active" | "removed" | "ended";
  createdAt: string;
  createdBy: string;
  removedAt: string | null;
  removedBy: string | null;
  matchedCount: number;
  matchedAt: string | null;
  confirmation: string;
}

export interface TermsPostponementOverview {
  previous: PreviousTermsView | null;
  current: { band: TermsBandSettings; cardPaymentFee: TermsCardPaymentFee };
  differs: boolean;
  rules: TermsPostponementRule[];
  postponedMembers: number;
  /**
   * After a change only: false when it was saved but its admin audit log
   * entry could not be written.
   */
  audited?: boolean;
}

/** A rule as typed in the form. */
export interface TermsPostponementInput {
  kind: PostponementKind;
  identifiers?: string;
  referrer?: string;
  includeReferrer?: boolean;
  tiers: Array<1 | 2 | 3>;
  hadTierBefore?: string | null;
  hadTierRoutes?: PostponementRoute[];
  until: string;
  note?: string;
}

export interface TermsPostponementPreviewMember {
  userId: string;
  username: string | null;
  tier: CashbackBandsTier | null;
  coveredNow: boolean;
  until: string;
  excluded?: string;
}

export interface TermsPostponementPreview {
  rule: {
    kind: PostponementKind;
    referrer: { userId: string; username: string | null } | null;
    includeReferrer: boolean;
    tiers: CashbackBandsTier[];
    hadTierBefore: string | null;
    hadTierRoutes: PostponementRoute[];
    until: string;
    note: string;
  };
  matchedCount: number;
  byTier: Record<CashbackBandsTier, number>;
  coveredNowCount: number;
  excludedCount: number;
  notFound: string[];
  members: TermsPostponementPreviewMember[];
  savesPreviousTerms: boolean;
  previousTerms: PreviousTermsView;
  warnings: string[];
  confirmation: string;
}

export interface TermsPostponementRemovePreview {
  rule: TermsPostponementRule;
  membersReturning: number;
  confirmation: string;
}

export interface PreviousTermsPreview {
  stored: PreviousTermsView | null;
  proposed: PreviousTermsView;
  changes: Array<{
    field: string;
    from: number | boolean;
    to: number | boolean;
  }>;
  postponedMembers: number;
  warnings: string[];
  confirmation: string;
}

// --- Cashback asset (T-505) -------------------------------------------------

/**
 * The asset a user takes their cashback and referral rewards in, picked from
 * the app's Rewards tab. Staged to internal team members tagged
 * `cashback_asset` until the audience is switched to `everyone`.
 */
export type CashbackAssetKey =
  | "FUSE"
  | "USD"
  | "EUR"
  | "BTC"
  | "ANT"
  | "SPCX"
  | "AAPL"
  | "NVDA";

/** `team` = only members tagged `cashback_asset` on Config → Internal team. */
export type CashbackAssetAudience = "team" | "everyone";

/** One asset in the picker, in the order the app shows them. */
export interface CashbackAssetEntry {
  key: CashbackAssetKey;
  /** Off: not offered to anyone; users who picked it are paid in the default. */
  enabled: boolean;
  /** The name on the card (1–24 characters). */
  label: string;
  /** One line under the name (up to 80 characters). */
  description: string;
  /** The yield-bearing token paid out, e.g. soBTC (1–16 characters). */
  payoutToken: string;
  /** The card's tint, `#RRGGBB`. */
  color: string;
  /** The yield shown on the card and the rewards screen, in percent; null shows none. */
  apyPercent: number | null;
  /** ISO alpha-2 codes where it is not offered. */
  blockedCountries: string[];
  /** How it is bought and paid; absent from a backend without Aero payouts. */
  route?: CashbackAssetRoute;
}

/** One swap of a payout route, on an Aero pool. */
export interface CashbackAssetSwapHop {
  pool: string;
  tickSpacing: number;
  /** The token this swap buys; the last one's is the route's token. */
  tokenOut: string;
}

/**
 * How an asset is bought with USDC on Aero and paid: the token, the Veda
 * vault and teller it is deposited into (both empty for an asset paid as
 * the token itself, like FUSE), the swaps from USDC (none for USDC), the
 * CoinGecko id its pool price is checked against (empty for none), and
 * whether it trades on US market hours.
 */
export interface CashbackAssetRoute {
  token: string;
  vault: string;
  teller: string;
  hops: CashbackAssetSwapHop[];
  referenceId: string;
  marketHours: boolean;
  /**
   * Claims are paid from the payout wallet's own balance of the payout token
   * (FUSE, topped up by the admin), never bought with USDC: a claim the
   * balance does not cover is not sent. The swaps still price it. Absent
   * from an older backend.
   */
  payFromBalance?: boolean;
  /**
   * The MEXC spot pair the asset is priced at (FUSEUSDT), checked against
   * its CoinGecko price; "" prices it at the Aero pool. Absent from an older
   * backend.
   */
  exchangePair?: string;
  /**
   * On a route paid from the wallet's balance: the percent (0–100) of each
   * claim's card cashback bought on Aero with USDC first; the rest is paid
   * from the balance. A buy that cannot run is skipped and paid from the
   * balance. Absent from an older backend.
   */
  buyShare?: number;
}

/** How a stock reward earned outside US market hours is priced. */
export type CashbackAssetOffHoursRule =
  | "pool_price"
  | "reference_price"
  | "hold";

/** How claims are bought and paid, from the Cashback Asset Payout Wallet on Base. */
export interface CashbackAssetPayoutSettings {
  /** Aero's SwapRouter. */
  router: string;
  /** Aero's Metaquoter, which prices rewards and swaps. */
  quoter: string;
  /** USDC on Base: what the payout wallet holds and every route starts from. */
  usdc: string;
  /** The most a swap may cost above its quote, in percent (0.05–5). */
  maxSlippagePercent: number;
  offHoursRule: CashbackAssetOffHoursRule;
  /** How far a pool may be from the market price before pricing and payouts wait, in percent (0.1–50). */
  maxPriceGapPercent: number;
  /**
   * How far an exchange price (MEXC) may be from the market price (CoinGecko)
   * before rewards priced at it wait, in percent (0.1–50). Absent from an
   * older backend.
   */
  maxExchangeGapPercent?: number;
  /** The most FUSE one claim pays, USD; 0 is no cap. */
  fuseMaxClaimUsd: number;
  /**
   * How far above the gas estimate each payout transaction's gas limit is
   * set, in percent (0–200). Aero's pools revert a swap with too little gas
   * left; only the gas used is paid. Absent from an older backend.
   */
  gasMarginPercent?: number;
  /** Card cashback, referral rewards and AI API cashback of users who picked an asset go to the ledger. */
  recordRewards: boolean;
  /**
   * The rewards paid only in FUSE, whatever the user picked, with no pool
   * share, and never held for a pick: referral rewards and AI API cashback,
   * never card cashback. Applies while rewards are recorded. Absent from an
   * older backend.
   */
  fuseOnlySources?: CashbackAssetRewardSource[];
  /**
   * When the old payouts end (ISO 8601, UTC); null never. From then, rewards
   * of users offered the picker who have not picked an asset are held until
   * they pick one. Absent from an older backend.
   */
  legacyPayoutsEndAt?: string | null;
  /**
   * The referral pool's FUSE buy (absent from an older backend): whether it
   * runs on a schedule, the pool's wallet on Base ("" not set), the least
   * and most one buy spends (USD, 0 no cap), hours between buys (1–168),
   * and the USDC the payout wallet keeps for claims (USD).
   */
  poolBuyEnabled?: boolean;
  poolBuyRecipient?: string;
  poolBuyMinUsd?: number;
  poolBuyMaxUsd?: number;
  poolBuyEveryHours?: number;
  poolBuyReserveUsd?: number;
}

/**
 * Every line of text the app's picker, rewards, history and claim screens
 * show (T-505, T-506). Placeholders such as `{asset}` and `{amount}` are
 * filled in by the app; see `CASHBACK_ASSET_COPY_FIELDS` for each line's.
 */
export interface CashbackAssetCopy {
  pickerTitle: string;
  onboardingTitle: string;
  exampleLead: string;
  exampleResult: string;
  feeFreeNote: string;
  poolNote: string;
  feeFreeBadge: string;
  confirmLabel: string;
  onboardingConfirmLabel: string;
  selectedLabel: string;
  limitReachedLabel: string;
  pickerFootnote: string;
  onboardingFootnote: string;
  unavailableBadge: string;
  unavailableReason: string;
  unavailableTitle: string;
  unavailableNote: string;
  changedToast: string;
  entryTitle: string;
  entrySubtitle: string;
  entryButton: string;
  settingsRowTitle: string;
  rewardsTitle: string;
  readyLabel: string;
  pendingPill: string;
  claimAllLabel: string;
  minClaimNote: string;
  assetRowTitle: string;
  assetRowFeeFree: string;
  assetRowPartial: string;
  changeLabel: string;
  pendingSection: string;
  claimLabel: string;
  pendingStatus: string;
  apyTag: string;
  marketClosedTag: string;
  convertingTag: string;
  marketClosedNote: string;
  convertingNote: string;
  historyLink: string;
  rewardsFootnote: string;
  emptyTitle: string;
  emptyBody: string;
  emptyPickButton: string;
  emptyInviteButton: string;
  historyTitle: string;
  filterAll: string;
  filterCard: string;
  filterReferral: string;
  sourceCard: string;
  sourceReferral: string;
  statusReady: string;
  statusClaimed: string;
  statusProcessing: string;
  historyEmpty: string;
  claimTitle: string;
  claimAllSubtitle: string;
  claimOneSubtitle: string;
  totalLabel: string;
  claimNote: string;
  claimPendingNote: string;
  claimChangedNote: string;
  claimConfirmLabel: string;
  cancelLabel: string;
  successTitle: string;
  successSubtitle: string;
  viewTransactionLabel: string;
  successButton: string;
  processingNote: string;
  claimPartialNote: string;
  failureTitle: string;
  failureBody: string;
  retryLabel: string;
  closeLabel: string;
  pendingSheetTitle: string;
  marketClosedBody: string;
  convertingBody: string;
  gotItLabel: string;
  filterAiApi: string;
  sourceAiApi: string;
  statusHeld: string;
  heldTitle: string;
  heldBody: string;
  heldButton: string;
  cutoffNotice: string;
  claimActivityTitle: string;
}

export type CashbackAssetCopyField = keyof CashbackAssetCopy;

/** `GET/PATCH /admin/v1/cashback-asset`: the settings. */
export interface CashbackAssetConfig {
  /** Master switch: off hides the picker from everyone. */
  enabled: boolean;
  audience: CashbackAssetAudience;
  /** Paid to users who never picked, or whose pick is no longer offered to them. */
  defaultAsset: CashbackAssetKey;
  /** The share of a non-FUSE reward that buys FUSE for the referral pool, as a fraction (0–0.5). */
  fuseShare: number;
  /** Changes a user may make each calendar month (UTC), after their first pick; 0 is no limit. */
  maxChangesPerMonth: number;
  /** Tagged team members change without the monthly limit, for testing. */
  teamUnlimitedChanges: boolean;
  /** The purchase the picker's example and the preview's splits use, USD. */
  exampleUsd: number;
  /** Off: users see their rewards but cannot claim them. */
  claimEnabled: boolean;
  /** The least a claim may be, USD. */
  minClaimUsd: number;
  /** The most one claim may be, USD; 0 is no maximum. */
  maxClaimUsd: number;
  assets: CashbackAssetEntry[];
  copy: CashbackAssetCopy;
  /** Absent from a backend without Aero payouts. */
  payout?: CashbackAssetPayoutSettings;
}

/**
 * A save or preview: the fields that change. `assets` replaces the list;
 * `copy` and `payout` merge.
 */
export type CashbackAssetConfigPatch = Partial<
  Omit<CashbackAssetConfig, "copy" | "payout">
> & {
  copy?: Partial<CashbackAssetCopy>;
  payout?: Partial<CashbackAssetPayoutSettings>;
};

export type CashbackAssetConfigUpdate = CashbackAssetConfigPatch & {
  expectedRevision: string;
  confirmation: string;
  reason?: string;
};

export interface CashbackAssetOverview {
  config: CashbackAssetConfig;
  /** Passed back as `expectedRevision` when saving. */
  revision: string;
  updatedAt: string | null;
  /** The stored settings could not be read; shown as the defaults, switched off. */
  unreadable: boolean;
  /** A count that could not be read is null. */
  status: {
    /** Users who picked each asset; assets nobody picked are left out. */
    choices: Partial<Record<CashbackAssetKey, number>> | null;
    /** Changes counted this UTC month, across every user. */
    changesThisMonth: number | null;
    /** Internal team members tagged `cashback_asset`. */
    taggedMembers: number | null;
    /** The rewards ledger by state (T-506). */
    rewards: CashbackAssetRewardTotals | null;
    /** What is owed per asset, and the payout wallet; absent from an older backend. */
    owed?: CashbackAssetOwedView | null;
    /** The referral pool's FUSE buys; absent from an older backend. */
    pool?: CashbackAssetPoolView | null;
  };
}

/** Where a referral pool FUSE buy stands. */
export type CashbackAssetPoolBuyStatus =
  | "reserved"
  | "sending"
  | "bought"
  | "failed";

/** One referral pool FUSE buy. Amounts are decimal strings; dates ISO 8601. */
export interface CashbackAssetPoolBuy {
  buyId: string;
  status: CashbackAssetPoolBuyStatus;
  trigger: "schedule" | "admin";
  adminEmail: string | null;
  reason: string | null;
  /** The pool's wallet the FUSE went to (Base). */
  recipient: string;
  chainId: number;
  /** Rewards whose pool share it covers, and that share in USD. */
  rows: number;
  usd: number;
  usdcIn: string;
  quotedFuse: string | null;
  minFuse: string | null;
  marketPriceUsd: number | null;
  usdcSpent: string | null;
  fuseOut: string | null;
  /** USD paid per FUSE, once bought. */
  priceUsd: number | null;
  txHash: string | null;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
}

/** The referral pool's FUSE: what it is owed, and what was bought. */
export interface CashbackAssetPoolView {
  /** The pool's share of priced rewards, not bought yet. */
  owed: {
    rows: number;
    usd: number;
    oldestAt: string | null;
    /** Its share of rewards not priced yet, bought once they are. */
    waitingUsd: number;
  };
  bought: {
    buys: number;
    rows: number;
    usd: number;
    usdcSpent: string;
    fuseOut: string;
  };
  /** The buy running now; null when none is. */
  active: CashbackAssetPoolBuy | null;
  /** When the next scheduled buy is due; null while scheduled buys are off. */
  nextBuyAt: string | null;
  recent: CashbackAssetPoolBuy[];
}

/** What buying the referral pool's FUSE now would do, shown before Confirm. */
export interface CashbackAssetPoolBuyPreview {
  recipient: string;
  owed: { rows: number; usd: number };
  /** What this buy takes: the oldest owed first, within its cap. */
  buy: { rows: number; usd: number; usdcIn: string };
  /** The cap on one buy; null for none. */
  maxUsd: number | null;
  minUsd: number;
  wallet: {
    address: string | null;
    usdc: string | null;
    eth: string | null;
    reserveUsd: number;
    /** USDC a buy may spend now; null when unknown. */
    availableUsd: number | null;
  };
  quote: {
    fuseOut: string;
    minFuseOut: string;
    poolPriceUsd: number;
    marketPriceUsd: number | null;
    gapPercent: number | null;
    maxSlippagePercent: number;
  } | null;
  /** Why it cannot run now; empty when it can. */
  blockers: string[];
  warnings: string[];
  /** What Confirm sends; null while blocked. */
  confirmation: string | null;
}

/** Confirm a previewed referral pool FUSE buy. */
export interface CashbackAssetPoolBuyRequest {
  /** The preview's buy, USD: the buy takes no more. */
  usd: number;
  confirmation: string;
  reason?: string;
}

/** What is owed in one asset, across every user. */
export interface CashbackAssetOwedAsset {
  asset: CashbackAssetKey;
  label: string;
  payoutToken: string;
  /** Rewards not yet claimed (pending, ready and processing). */
  count: number;
  /** The token amount owed for the priced ones, a decimal string. */
  tokenAmount: string;
  /** What the priced ones were worth when earned, USD. */
  earnedUsd: number;
  /** Rewards not priced yet, owed by their USD value. */
  unpricedUsd: number;
  /** USD per payout token at today's pool price; null when unreadable. */
  priceUsdNow: number | null;
  /** What buying all of it would cost today, USD; null when unknown. */
  costUsdNow: number | null;
  /** The referral pool's share recorded with these rewards, USD. */
  poolUsd: number;
  /** Paid from the wallet's own balance, not bought; absent from an older backend. */
  payFromBalance?: boolean;
  /**
   * What the wallet can pay in it when paid from its balance: the token, or
   * a vault's shares held plus those its FUSE would mint. Null unknown or bought.
   */
  walletHolds?: string | null;
  /**
   * Paid as a vault's shares from the wallet's balance (soFUSE): the token
   * the shares are minted from (FUSE), what the wallet holds of it and the
   * shares that would mint now. Null unreadable; absent otherwise.
   */
  walletUnderlying?: {
    symbol: string;
    balance: string;
    asShares: string;
  } | null;
  /**
   * Set on rewards still in a token their asset no longer pays: the one it
   * pays now. Not claimable until converted (or the token is named back).
   */
  paidNowAs?: string;
}

/** A token the payout wallet pays from its own balance, and what it holds. */
export interface CashbackAssetWalletToken {
  asset: CashbackAssetKey;
  payoutToken: string;
  token: string;
  /** Decimal string; null when it could not be read. */
  balance: string | null;
  /** With a vault: the token its shares are minted from, held now. */
  underlying?: {
    token: string;
    symbol: string;
    balance: string;
    asShares: string;
  } | null;
  /** Shares held plus those `underlying` would mint; null unknown. */
  payable?: string | null;
}

/**
 * Which way owed rewards move at a vault's rate: `to_vault` into its shares
 * (FUSE to soFUSE), `to_principal` back into the token it mints from (soFUSE
 * to FUSE, once FUSE pays FUSE again).
 */
export type CashbackAssetConversionDirection = "to_vault" | "to_principal";

/**
 * What converting rewards owed in a token their asset no longer pays to the
 * one it pays now (FUSE to soFUSE, or back) would do, shown before Confirm.
 */
export interface CashbackAssetConversionPreview {
  groups: {
    asset: CashbackAssetKey;
    label: string;
    fromToken: string;
    toToken: string;
    /** Absent from servers before the way back: always `to_vault` there. */
    direction?: CashbackAssetConversionDirection;
    /**
     * The vault's rate now: how much of the token it mints from one share is
     * worth (FUSE per soFUSE), whichever way the rewards move.
     */
    rate: string;
    users: number;
    claimable: {
      rows: number;
      fromAmount: string;
      toAmount: string;
      usd: number;
    };
    pending: { rows: number; usd: number };
    /** Held by a claim now, so not converted this time. */
    claiming: number;
  }[];
  /** Rewards in an old token that cannot be converted, and why. */
  blocked: {
    asset: CashbackAssetKey;
    label: string;
    fromToken: string;
    toToken: string;
    rows: number;
    reason: string;
  }[];
  warnings: string[];
  /** What Confirm sends; null with nothing to convert. */
  confirmation: string | null;
}

/** Confirm a previewed conversion. */
export interface CashbackAssetConversionRequest {
  confirmation: string;
  reason?: string;
}

/** What a conversion did. */
export interface CashbackAssetConversionResult {
  auditId: string;
  /**
   * False when the rewards moved but the audit entry could not be marked
   * applied: it still reads as pending.
   */
  auditSettled?: boolean;
  groups: {
    asset: CashbackAssetKey;
    fromToken: string;
    toToken: string;
    planned: number;
    converted: number;
  }[];
  converted: number;
  /** Claimed or priced between the read and the write: left as they were. */
  skipped: number;
}

/** What is owed across the ledger, and what the payout wallet holds. */
export interface CashbackAssetOwedView {
  assets: CashbackAssetOwedAsset[];
  totalEarnedUsd: number;
  /** Null when one asset's price could not be read. */
  totalCostUsdNow: number | null;
  /**
   * The part of it bought with USDC: every asset not paid from the wallet's
   * own balance. Null when unknown; absent from an older backend.
   */
  usdcCostUsdNow?: number | null;
  poolUsd: number;
  /** The Cashback Asset Payout Wallet on Base; null fields are unknown. */
  wallet: {
    address: string | null;
    usdc: string | null;
    eth: string | null;
    /** The tokens it pays from its own balance; absent from an older backend. */
    tokens?: CashbackAssetWalletToken[];
  };
  /** Rewards held until their users pick an asset; absent from an older backend. */
  held?: { count: number; users: number; usd: number };
}

/** One enabled asset's route, checked on chain by the preview. */
export interface CashbackAssetRouteCheck {
  asset: CashbackAssetKey;
  label: string;
  ok: boolean;
  problems: string[];
  /** USD per payout token at the pool; null when it could not be quoted. */
  poolUsd: number | null;
  /** USD per payout token at the market price; null with no reference. */
  referenceUsd: number | null;
  /** The pool's price against the market's, in percent. */
  gapPercent: number | null;
  /**
   * USD per payout token on the route's exchange pair (MEXC); null when it
   * could not be read. Absent for a route with no pair, or from an older
   * backend.
   */
  exchangeUsd?: number | null;
  /** The exchange price against the market's, in percent. */
  exchangeGapPercent?: number | null;
  /** What the example amount is owed as today, in the payout token. */
  exampleTokenAmount: string | null;
  /** The stock market is closed now, so the off-hours rule applies. */
  marketClosed: boolean;
}

/** What a save answers: the settings as stored now, and its audit trail. */
export interface CashbackAssetSaveResult extends CashbackAssetOverview {
  /**
   * The save stands, but its admin audit log row (written before the save,
   * with who saved, why and what moved) could not be marked applied yet. A
   * periodic server check settles it from the save's write id; it runs on no
   * set time.
   */
  auditMissing?: boolean;
}

/** A rewards ledger row's state. */
export type CashbackAssetRewardStatus =
  | "held"
  | "pending"
  | "claimable"
  | "claiming"
  | "claimed"
  | "refunded";

export type CashbackAssetRewardSource =
  | "card_cashback"
  | "referral"
  | "ai_api_cashback";

/** The rewards ledger added up, everyone's or one user's (T-506). */
export interface CashbackAssetRewardTotals {
  /** Held until the user picks an asset (after the old payouts end); absent from an older backend. */
  heldUsd?: number;
  /** Waiting to be converted, or for the market to open. */
  pendingUsd: number;
  /** Converted, waiting for the user to claim. */
  readyUsd: number;
  /** Claimed, transfer not confirmed: an operator checks these. */
  processingUsd: number;
  claimedUsd: number;
  byAsset: Array<{
    status: CashbackAssetRewardStatus;
    asset: CashbackAssetKey;
    count: number;
    rewardUsd: number;
  }>;
}

/** One reward as the app's history shows it. */
export interface CashbackAssetRewardItem {
  id: string;
  source: CashbackAssetRewardSource;
  asset: CashbackAssetKey;
  label: string;
  payoutToken: string;
  usd: number;
  /** The token amount, a decimal string; null until converted. */
  tokenAmount: string | null;
  status: "held" | "pending" | "ready" | "processing" | "claimed";
  pendingReason: "converting" | "market_closed" | null;
  earnedAt: string;
  claimedAt: string | null;
  txHash: string | null;
  chainId: number | null;
}

/** How a reward is split, for an example amount, under the proposed share. */
export interface CashbackAssetExampleSplit {
  asset: CashbackAssetKey;
  amountUsd: number;
  /** Buys FUSE for the referral pool. */
  poolFuseUsd: number;
  /** Goes to the user, in their asset. */
  userUsd: number;
  route: "deposit" | "buy_fuse" | "swap" | null;
}

export interface CashbackAssetPreview {
  current: CashbackAssetConfig;
  proposed: CashbackAssetConfig;
  /** Field paths such as `fuseShare`, `assets.BTC.color`, `assets.order`, `copy.pickerTitle`. */
  changes: Array<{ field: string; from: unknown; to: unknown }>;
  warnings: string[];
  revision: string;
  confirmation: string;
  exampleSplits: CashbackAssetExampleSplit[];
  /** Users whose pick the change switches off; null when it could not be read. */
  affectedChoices: number | null;
  /** Every enabled asset's route, checked on chain; absent from an older backend. */
  routeChecks?: CashbackAssetRouteCheck[];
  /** What ending the old payouts would hold; null with no date, absent from an older backend. */
  cutoffImpact?: CashbackAssetCutoffImpact | null;
}

/** Unpaid rewards of users who have not picked an asset, as the preview counts them. */
export interface CashbackAssetCutoffUnpaid {
  users: number;
  rows: number;
  /** In dollars (dollar cardholders and AI API). */
  usd: number;
  /** In euros (euro cardholders). */
  eur: number;
}

/** What ending the old payouts on the proposed date would hold. */
export interface CashbackAssetCutoffImpact {
  /** ISO 8601. */
  endsAt: string;
  /** The date has already passed. */
  ended: boolean;
  /** Who is held: tagged team members, everyone, or nobody (the picker is off). */
  audience: "team" | "everyone" | "nobody";
  /** Users offered the picker who have not picked an asset. */
  usersWithoutPick: number;
  /** Card cashback due on or after the date (all of it, once it has passed). */
  cardHeld: CashbackAssetCutoffUnpaid;
  /** Card cashback due before the date: paid the old way if paid by then. */
  cardDueBefore: CashbackAssetCutoffUnpaid;
  aiApiHeld: CashbackAssetCutoffUnpaid;
  aiApiDueBefore: CashbackAssetCutoffUnpaid;
  /** Rewards already held now. */
  heldNow: { count: number; users: number; usd: number };
  /** More unpaid card cashback than the preview reads: the sums are partial. */
  truncated: boolean;
}

export type CashbackAssetAccessReason =
  | "team"
  | "everyone"
  | "not-tagged"
  | "disabled";

/** `GET /admin/v1/cashback-asset/users/:userId`. */
export interface CashbackAssetUserView {
  userId: string;
  country: string | null;
  access: { allowed: boolean; reason: CashbackAssetAccessReason };
  /** What their rewards are paid in now. */
  effectiveAsset: CashbackAssetKey;
  isDefault: boolean;
  /** Their pick, when it is no longer offered to them. */
  unavailablePick: CashbackAssetKey | null;
  choice: {
    asset: CashbackAssetKey;
    chosenAt: string;
    month: string;
    changesInMonth: number;
    /** Newest first. */
    history: Array<{
      asset: CashbackAssetKey;
      from: CashbackAssetKey | null;
      at: string;
      counted: boolean;
    }>;
  } | null;
  offered: CashbackAssetKey[];
  change: {
    allowed: boolean;
    remaining: number | null;
    limit: number;
    resetsAt: string | null;
  };
  /** Their rewards (T-506); null when they could not be read. */
  rewards:
    | (CashbackAssetRewardTotals & { recent: CashbackAssetRewardItem[] })
    | null;
}

/**
 * How a cashback row counted toward its month's band, on admin and app
 * cashback rows alike. Rates are FRACTIONS (0.03 = 3%), like the row's own
 * `cashbackPercentage` — which on a priced row is the blended effective rate.
 */
export interface CashbackRowBand {
  /** 'YYYY-MM' the purchase counted in. */
  month: string;
  /** Eligible spend this purchase counted, USD. */
  spendUsd: number;
  /** The month's counted spend before it, USD. */
  spendBeforeUsd: number;
  /**
   * True: the row's rate comes from the band split. False: a category,
   * campaign or custom-rate row that only counts toward the band.
   */
  priced: boolean;
  /** The tier could not be read yet; the split is filled in later. */
  pending?: boolean;
  tier?: CashbackBandsTier;
  limitUsd?: number;
  fullRate?: number;
  baseRate?: number;
  /** The part of `spendUsd` earning `fullRate`. */
  fullRateSpendUsd?: number;
  /** The part of `spendUsd` earning `baseRate`. */
  baseRateSpendUsd?: number;
}

/**
 * The bands as the app's rewards screen reads them, on the rewards payload.
 * Rates are PERCENTAGE POINTS here (3 = 3%), like `cashbackRate`. Present only
 * for a user on the bands; absent means the capped terms.
 */
export interface CashbackBandsRewards {
  /** 'YYYY-MM' (UTC) the counter covers. */
  month: string;
  /** ISO, the first instant of next month (UTC). */
  resetsAt: string;
  tier: CashbackBandsTier;
  spentUsd: number;
  limitUsd: number;
  remainingFullRateUsd: number;
  fullRate: number;
  baseRate: number;
  /** What the next purchase earns: `fullRate` inside the band, `baseRate` after. */
  currentRate: number;
  state: "inside" | "after";
  /** Every tier, for the tier pages' bands table; `baseRate` is shared. */
  tiers: Array<{ tier: CashbackBandsTier; fullRate: number; limitUsd: number }>;
}

// Campaign Types
export type CampaignStatus = "Draft" | "Active" | "Paused" | "Ended";

export interface Campaign {
  _id: string;
  name: string;
  description?: string;
  country?: string;
  venueName?: string;
  venueLocation?: string;
  merchantName: string;
  cashbackPercentage: number;
  maxDailyCashback: number;
  isInstant: boolean;
  startDate: string;
  endDate: string;
  emailTemplateId?: number;
  status: CampaignStatus;
  totalCashbackPaid: number;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// User detail page ("view as user")
// ---------------------------------------------------------------------------

export type CardProvider = "rain" | "wirex" | "bridge";

/** Card as `GET /admin/v1/users/:id/card` reports it. */
export interface UserCardOverview {
  hasCard: boolean;
  cardId?: string;
  provider?: CardProvider;
  /** Issuer customer id — what support quotes when calling the provider. */
  providerCustomerId?: string;
  status?: string;
  frozen: boolean;
  /**
   * `customer` means the cardholder froze it and can unfreeze it in the app;
   * `developer` is an admin or system freeze they cannot lift themselves.
   */
  freezeInitiator?: "customer" | "developer" | "bridge";
  balanceUsd: number;
  /** Why a Wirex card's balance is what it is. Wirex cards only. */
  wirexSpend?: WirexSpendContext;
  /**
   * The off-chain card-spend block. Wirex cards only. Absent when it could not
   * be read, so absence means "unknown", not "not blocked".
   */
  spendBlock?: CardSpendBlock;
  /**
   * The card error the cardholder's app is showing from their last failed
   * card issuance. Absent when none is recorded, or when it could not be read.
   */
  activationFailure?: CardActivationFailure;
  createdAt?: string;
  updatedAt?: string;
}

/**
 * The card error a failed issuance left on the account — the sentence the
 * cardholder's app shows instead of their card.
 *
 * Mirrors `AdminActivationFailure` in accounts-service.
 */
export interface CardActivationFailure {
  /** e.g. `MISSING_VERIFIED_NAME`; `UNKNOWN` for old errors with no code. */
  code: string;
  /** The headline the app shows. */
  reason: string;
  /** The app's "what to do next" line, when one was recorded. */
  detail?: string;
  /** True when the app hides the Activate button because of it. */
  terminal: boolean;
  occurredAt?: string;
  /** The issuer the failed attempt was made against. */
  provider?: string;
  /**
   * Who raised it: `preflight` (our own check of the issuer's profile, re-read
   * until the profile is fixed) or `issuance` (the issuer's card system
   * refused). Missing for errors recorded before it was kept.
   */
  source?: CardActivationFailureSource;
  /** The issuer's own words, for an issuance refusal. */
  issuerMessage?: string;
  /**
   * What the issuer held when it failed, as shapes and never values: card
   * capability, verification levels, name and postcode shapes, country.
   */
  issuerState?: string;
  /** How many times this error has been reopened by itself. Missing from older servers. */
  autoRetriesUsed?: number;
  /**
   * For a card name error: where the automatic reopening stands under the
   * settings on Config → General. Missing for other errors.
   */
  autoRetry?: {
    state: CardNameRetryState;
    /** When Activate reopens by itself; missing when nothing will reopen it. */
    retryAt?: string;
    maxAttempts: number;
  };
}

export type CardActivationFailureSource = "preflight" | "issuance";

/**
 * Where one application stuck on a card name error stands. Mirrors
 * `NameRetryState` in accounts-service.
 */
export type CardNameRetryState =
  | "not_name_failure"
  | "blocked"
  | "waits_for_issuer_profile"
  | "off"
  | "retries_used"
  | "scheduled"
  | "due";

/**
 * What the live check before clearing a card error says:
 * - `issuer_profile_fixed`: our own check raised it and Wirex's profile now
 *   holds the name.
 * - `issuer_profile_incomplete`: Wirex's profile still lacks the name, so
 *   clearing only brings the error back.
 * - `issuer_confirmation_needed`: Wirex's card system refused although its
 *   profile held the name; only Wirex can confirm the fix.
 * - `issuer_unreachable`: Wirex could not be asked.
 * - `not_checked`: not a name error, or not a Wirex application.
 */
export type ClearActivationFailureVerdict =
  | "issuer_profile_fixed"
  | "issuer_profile_incomplete"
  | "issuer_confirmation_needed"
  | "issuer_unreachable"
  | "not_checked";

/** Preview of clearing a card error: the error, Wirex read live, the advice. */
export interface ClearActivationFailurePreview {
  userId: string;
  failure: CardActivationFailure;
  /** A separate block holds activation; clearing is refused. */
  blocked: boolean;
  /** Presence and shapes only, never the name. Missing for non-Wirex applications. */
  issuerProfile?: {
    checked: boolean;
    firstNamePresent?: boolean;
    lastNamePresent?: boolean;
    state?: string;
    error?: string;
  };
  verdict: ClearActivationFailureVerdict;
  advice: string;
  /** Sent with the clear; refused (409) if the error changed since. */
  previewToken: string;
}

/** One card name retry setting, as Config → General shows it. */
export interface CardNameRetrySetting extends RainRtfSetting {
  kind: "boolean" | "number";
  min?: number;
  max?: number;
}

export interface CardNameRetryResolved {
  enabled: boolean;
  afterHours: number;
  maxAttempts: number;
  listLimit: number;
}

/** One application whose card screen shows a name error. */
export interface CardNameFailureRow {
  userId: string;
  username: string | null;
  rowId: string;
  wirexUserId: string | null;
  failedAt: string | null;
  source: CardActivationFailureSource | null;
  issuerMessage: string | null;
  issuerState: string | null;
  attemptsUsed: number;
  state: CardNameRetryState;
  retryAt: string | null;
}

export interface CardNameRetryConfig {
  settings: CardNameRetrySetting[];
  resolved: CardNameRetryResolved;
  failures: CardNameFailureRow[];
  counts: Partial<Record<CardNameRetryState, number>>;
  /** On a save's answer only. */
  auditRecorded?: boolean;
  warning?: string | null;
}

/** An edit: a value sets it; null hands it back to the environment. */
export interface UpdateCardNameRetryConfig {
  enabled?: boolean | null;
  afterHours?: number | null;
  maxAttempts?: number | null;
  listLimit?: number | null;
}

export interface CardNameRetryPreview {
  changes: Array<{
    name: string;
    label: string;
    before: string;
    after: string;
    cleared: boolean;
  }>;
  before: CardNameRetryResolved;
  after: CardNameRetryResolved;
  countsBefore: Partial<Record<CardNameRetryState, number>>;
  countsAfter: Partial<Record<CardNameRetryState, number>>;
  affected: Array<{
    userId: string;
    username: string | null;
    failedAt: string | null;
    stateBefore: CardNameRetryState;
    stateAfter: CardNameRetryState;
    retryAtBefore: string | null;
    retryAtAfter: string | null;
  }>;
  summary: string;
  previewToken: string;
}

/** One card balance split notice setting, as Config → General shows it. */
export interface CardSplitNoticeSetting extends RainRtfSetting {
  kind: "boolean" | "number";
  min?: number;
  max?: number;
}

export interface CardSplitNoticeResolved {
  /** Whether the app, the card panel and Solid AI say a balance is split. */
  enabled: boolean;
  /** Whole US dollars the other networks must hold beyond one payment. */
  minUsd: number;
}

export interface CardSplitNoticeConfig {
  settings: CardSplitNoticeSetting[];
  resolved: CardSplitNoticeResolved;
  /** People with card spending on Fuse and another network; null if unread. */
  multiNetworkCardholders: number | null;
  /** On a save's answer only. */
  auditRecorded?: boolean;
  warning?: string | null;
}

/** An edit: a value sets it; null hands it back to the environment. */
export interface UpdateCardSplitNoticeConfig {
  enabled?: boolean | null;
  minUsd?: number | null;
}

/** A split notice as the preview shows it. */
export interface CardSplitNoticeView {
  strandedUsd: number;
  largestNetwork: string;
  otherNetworks: Array<{ network: string; usd: number }>;
}

export interface CardSplitNoticePreview {
  changes: Array<{
    name: string;
    label: string;
    before: string;
    after: string;
    cleared: boolean;
  }>;
  before: CardSplitNoticeResolved;
  after: CardSplitNoticeResolved;
  /** Set when the preview was asked for one cardholder. */
  cardholder: {
    userId: string;
    username: string | null;
    networks: Array<{ network: string; usd: number; readable: boolean }>;
    /** Available to spend: unchanged by these settings. */
    onePaymentUsd: number;
    totalUsd: number;
    noticeBefore: CardSplitNoticeView | null;
    noticeAfter: CardSplitNoticeView | null;
  } | null;
  multiNetworkCardholders: number | null;
  summary: string;
  previewToken: string;
}

export interface CardCountryExceptionState {
  canGrant: boolean;
  exception: {
    grantId: string;
    countryCode: string;
    expiresAt: string;
    status: "active" | "expired" | "revoked";
  } | null;
}

export type CardCountryExceptionChange =
  | {
      action: "grant";
      countryCode: string;
      durationDays: number;
      reason: string;
    }
  | { action: "revoke"; grantId: string; reason: string };

/** What clearing a card error answers with. */
export interface ClearActivationFailureResult {
  userId: string;
  clearedCode: string;
  clearedReason: string;
  failedAt?: string;
  adminUsername: string;
  reason: string;
}

/**
 * Whether the backend has stopped this user's card spending, and why.
 *
 * Not the on-chain `safePaused`. This is a flag the authorize path checks
 * before it reads the chain, so a blocked user is declined however healthy
 * their Safe looks. A failed sweep sets it (arrears), and so does closing the
 * account.
 *
 * Mirrors `AdminSpendBlock` in accounts-service.
 */
export interface CardSpendBlock {
  blocked: boolean;
  /** As the blocker wrote it, e.g. `Sweep failed for op <id>: <reason>`. */
  reason?: string;
  /** The Safe the block is keyed on — what the unblock call takes. */
  safeAddress?: string;
  /**
   * The block closure placed. Recovering the account lifts it; unblocking
   * directly would let a closed account spend.
   */
  accountClosure: boolean;
  /**
   * Closure's block on an account that is open again — reopened without
   * lifting it. Recovery refuses an open account, so it is lifted from the card
   * panel instead. Absent from an older backend, which reads as false.
   */
  closureLeftover?: boolean;
}

/**
 * The state behind a Wirex card's spending power.
 *
 * A Wirex card is never funded — it spends the cardholder's own assets where
 * they sit, through `SolidCashModule` on their Safe — so its "Card balance" is
 * whatever the module will release for the next tap. A $0 there has several
 * different causes with opposite answers for support: nothing to spend
 * (deposit), a spent cap (wait for the window to roll), revoked module consent
 * (re-enable in the app), a guardian pause (arrears or a fraud hold), or
 * everything committed to charges Wirex has not settled yet (wait). These are
 * the figures that tell them apart.
 *
 * Mirrors `AdminWirexSpendContext` in accounts-service. Absent when the chain
 * state could not be read, so an empty panel means "we could not check" rather
 * than "this user has nothing".
 */
export interface WirexSpendContext {
  /**
   * What the card can spend right now: the most ONE payment can use. Each
   * network the cardholder spends from (Fuse, and Base when on) is measured
   * as the card spends — allowlisted assets, clamped by caps, net of
   * unsettled authorizations — and the largest stands, because one payment
   * is paid from one network. The next tap is decided against this number,
   * and it is the app's Available to spend.
   */
  spendableUsd: number;
  /**
   * `fuse_only` when the other networks could not be read and
   * `spendableUsd` is Fuse's alone (the app may show more). Missing on an
   * older accounts-service, where it was always Fuse's alone.
   */
  spendableScope?: "all_networks" | "fuse_only";
  /** What each network can put toward one payment, Fuse first. */
  byNetwork?: Array<{
    chainId: number;
    network: string;
    usd: number;
    readable: boolean;
  }>;
  /** Every network together: held for the card, not spendable in one go. */
  totalUsd?: number;
  /**
   * Set when the balance is split enough to tell the cardholder (Config →
   * General → Card balance split notice): the app shows the same note.
   */
  splitAcrossNetworks?: CardSplitNoticeView;
  /** Committed to authorizations Wirex has not settled yet. */
  heldUsd: number;
  /**
   * Headroom left under the tighter of the daily and monthly caps. Distinct
   * from `spendableUsd`: plenty of assets behind an exhausted cap is a
   * different problem, with a different answer, than an empty Safe.
   */
  limitRemainingUsd: number;
  /** The Safe's own caps. `null` means no cap of its own — not zero. */
  dailyLimitUsd: number | null;
  monthlyLimitUsd: number | null;
  /** Both halves done: the module is enabled on the Safe *and* it registered. */
  registered: boolean;
  /**
   * The two halves separately, because they fail differently. Consent can be
   * revoked from any Safe client with no call to us, so `registeredOnChain`
   * with `moduleEnabled: false` means re-enable the module — registering
   * again reverts it.
   */
  registeredOnChain: boolean;
  moduleEnabled: boolean;
  /** Guardian pauses. `safePaused` is usually arrears or a fraud hold. */
  modulePaused: boolean;
  safePaused: boolean;
  /**
   * `spendableUsd` in the currency the cardholder's purchases are billed in —
   * the figure the app shows them, so the number a declined cardholder quotes
   * back ("the app said €12.73") can be checked against it. Absent for a USD
   * card, before any purchase, or when Wirex's latest quote is over a day old.
   */
  availableInCardCurrency?: CardCurrencyAmount;
}

/** An amount converted at Wirex's own quote. */
export interface CardCurrencyAmount {
  /** Decimal string, floored to the cent, e.g. `"12.73"`. */
  amount: string;
  /** ISO 4217, e.g. `"EUR"`. */
  currency: string;
  /** USD per one unit of `currency`, Wirex's quote with its spread. */
  rate: number;
  /** When Wirex quoted `rate` — the latest authorization in that currency. */
  rateAt: string;
}

/** Every admin action the card panel lists against one cardholder. */
export type CardAuditAction =
  | "card_frozen"
  | "card_unfrozen"
  | "card_issued"
  | "card_canceled"
  | "card_relinked"
  | "card_activation_failure_cleared"
  | "card_country_exception_granted"
  | "card_country_exception_revoked"
  | "card_spend_closure_block_lifted";

/** One entry in the admin audit trail for a card action. */
export interface CardAuditEntry {
  _id: string;
  action: CardAuditAction;
  adminEmail: string;
  adminUsername: string;
  targetUserId: string;
  targetUsername?: string;
  reason?: string;
  success: boolean;
  error?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

/**
 * One entry in the admin audit trail — any admin action on a user, not only
 * card ones. `action` is one of accounts-service's `AdminAuditAction` values;
 * one this portal does not know yet still renders, under its raw name.
 */
export interface AdminAuditEntry {
  _id: string;
  action: string;
  adminEmail: string;
  adminUsername: string;
  targetUserId: string;
  targetUsername?: string;
  reason?: string;
  success: boolean;
  error?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

/** Why a KYC reset is refused, as the backend classifies it. */
export type KycResetBlocker =
  | "no_application"
  | "already_approved"
  | "verification_in_flight"
  /** Didit approved, but the hand-off to Rain failed at Rain: retry it, don't reset. */
  | "forward_failed"
  /** Didit approved; the application waits on the user's deposit. */
  | "awaiting_deposit"
  | "issuer_consumer_exists"
  | "decided_by_issuer";

/**
 * Whether a user's identity verification can be cleared so they can start a new
 * one — and, when it cannot, what is in the way. Read-only.
 */
export interface KycResetEligibility {
  userId: string;
  eligible: boolean;
  blocker?: KycResetBlocker;
  /** Operator-facing sentence for `blocker`. */
  blockerMessage?: string;
  kycProvider: "didit" | "sumsub" | "persona" | null;
  cardProvider: "rain" | "wirex" | null;
  kycStatus: string | null;
  diditVerificationStatus: string | null;
  rainApplicationStatus: string | null;
  /**
   * The provider's own codes for the current decision — Didit risk tags, Sumsub
   * reject labels or Rain rejection labels. What says WHY the user was declined.
   */
  reasonCodes: string[];
  /** Sumsub's RETRY/FINAL, when Sumsub decided. */
  rejectType: string | null;
  /**
   * Sumsub's review status (`init`, `pending`, `completed`, …). `init` is an
   * applicant who opened the identity check and has not submitted it. Absent
   * from backends older than the Wirex onboarding redesign.
   */
  sumsubReviewStatus?: string | null;
  /**
   * The Wirex card onboarding nudges: a push 24 hours and 3 days after the
   * applicant last opened the identity check or was asked for more documents.
   * `sent` is how many of the two went out since `anchoredAt`. Null for an
   * applicant they have never covered.
   */
  onboardingReminders?: { anchoredAt: string; sent: number } | null;
  /**
   * The provider holds a FINAL decision, so a reset only reopens our side: a new
   * session reaches the same answer unless the applicant is reset with the
   * provider too.
   */
  providerDecisionIsFinal: boolean;
  /**
   * Why an approved verification could not be handed to the issuer, as the
   * user was told. Null unless that hand-off failed. Older backends omit it.
   */
  forwardFailureReason?: string | null;
  /**
   * Approved, but on answers the issuer cannot accept (a US SSN that is not 9
   * digits): the user has to verify again, so a reset is the right tool.
   */
  requiresNewVerification?: boolean;
}

/** What the backend reports after clearing a verification. */
export interface KycResetResult {
  userId: string;
  kycProvider: "didit" | "sumsub" | "persona" | null;
  previousKycStatus: string | null;
  previousReasonCodes: string[];
  kycStatus: string;
  providerDecisionIsFinal: boolean;
}

/**
 * Where a user's Rain virtual-account onboarding stands, as one step. Mirrors
 * `VirtualAccountOnboardingStep` in accounts-service.
 */
export type VirtualAccountOnboardingStep =
  | "account_open"
  | "not_started"
  | "rain_denied"
  | "fee_unpaid"
  | "accept_terms"
  | "rain_action_required"
  | "rain_review"
  | "submit_to_rain"
  | "verification_declined"
  | "verification_in_review"
  | "verification_incomplete";

/** Who has to act for onboarding to move. */
export type VirtualAccountOnboardingActor =
  | "admin"
  | "user"
  | "rain"
  | "didit"
  | "none";

/** Where a user's virtual-account onboarding is stuck, and who moves next. */
export interface VirtualAccountOnboardingState {
  userId: string;
  step: VirtualAccountOnboardingStep;
  nextActor: VirtualAccountOnboardingActor;
  /** Only true when the next move is ours: handing an approved user to Rain. */
  canRetry: boolean;
  /** Operator-facing explanation of `step`. */
  message: string;
  fee: {
    feeUsd: number;
    paid: boolean;
    satisfied: boolean;
    paidAt?: string;
  };
  rainApplication: {
    kycStatus: string | null;
    diditSessionId: string | null;
    diditVerificationStatus: string | null;
    /** Didit's own status right now, when our record has not reached Approved. */
    liveDiditStatus: string | null;
    rainApplicationStatus: string | null;
    rainApplicationReasons: string[];
    consumerCreated: boolean;
    forwardPendingDeposit: boolean;
    diditRiskCodes: string[];
  } | null;
  account: {
    status: string;
    rail?: string;
    createdAt?: string;
  } | null;
}

/** What the backend reports after re-submitting a stuck application. */
export interface VirtualAccountOnboardingRetryResult {
  userId: string;
  action: "forwarded" | "relinked";
  forwardStatus?: string;
  forwardError?: string;
  state: VirtualAccountOnboardingState;
}

/** The two virtual-account providers: Rain's USD account, Wirex's EUR IBAN. */
export type VirtualAccountProvider = "rain" | "wirex";

/** Why a provider's virtual-account data cannot be removed. */
export type VirtualAccountRemovalBlocker =
  | "nothing_to_remove"
  | "rain_card_shares_kyc"
  | "wirex_card_shares_kyc"
  | "target_unavailable";

interface VirtualAccountProviderData {
  provider: VirtualAccountProvider;
  /** Whether the user's virtual account comes from this provider now. */
  isCurrent: boolean;
  canRemove: boolean;
  blocker?: VirtualAccountRemovalBlocker;
  /** What removing it does, or why it cannot be removed. */
  message: string;
}

/** Each provider's virtual-account data for a user, and whether it can go. */
export interface VirtualAccountRemovalState {
  userId: string;
  currentProvider: VirtualAccountProvider;
  /** An admin switch already on the user, if any. */
  override?: VirtualAccountProvider;
  country?: string;
  rain: VirtualAccountProviderData & {
    automationActive: boolean;
    rainAutomationId?: string;
    verification: boolean;
    kycStatus?: string;
    rainApplicationStatus?: string;
    hasRainCard: boolean;
  };
  wirex: VirtualAccountProviderData & {
    bankAccounts: number;
    ibanLast4?: string;
    verification: boolean;
    hasWirexCard: boolean;
  };
}

/** What the backend reports after removing one provider's data. */
export interface VirtualAccountRemovalResult {
  userId: string;
  removedProvider: VirtualAccountProvider;
  /** Set when the removal moved the user to the other provider. */
  switchedTo?: VirtualAccountProvider;
  removed: string[];
  state: VirtualAccountRemovalState;
}

/** What the backend reports after reopening a closed account. */
/** What `account/suspend` returns. */
export interface SuspendAccountResult {
  userId: string;
  username?: string;
  suspendedAt: string;
  adminUsername: string;
  reason: string;
  /** Live sessions invalidated, so none can be refreshed after a lift. */
  sessionsInvalidated: number;
}

/** What `account/unsuspend` returns. */
export interface UnsuspendAccountResult {
  userId: string;
  username?: string;
  unsuspendedAt: string;
  adminUsername: string;
  reason: string;
  /** The suspension that was lifted. */
  suspension: AccountSuspension;
}

export interface RecoverAccountResult {
  userId: string;
  username?: string;
  /** When the account had been closed — the date this recovery cleared. */
  closedAt?: string;
  recoveredAt: string;
  adminUsername: string;
  reason: string;
  cardSpend: {
    /** The card-spend block closure placed was lifted. */
    blockLifted: boolean;
    /**
     * The Safe is still blocked for another reason — arrears from a failed
     * sweep, most often — which recovery deliberately left in place.
     */
    remainingBlockReason?: string;
  };
  /**
   * Closure deletes the card link (the card itself is never cancelled at the
   * issuer). Absent when the card state could not be read.
   */
  card?: {
    linked: boolean;
    /** The user passed card KYC, so there may be an issuer card to re-link. */
    issuerCustomerOnFile: boolean;
  };
}

/**
 * Whether a locked-out user can get back in without support, and what is
 * stopping them. Answers a lockout ticket in one read, across the two systems
 * that between them decide it: the account row, and Turnkey.
 */
export interface RecoveryEligibility {
  userId: string;
  username?: string;
  hasEmail: boolean;
  /** Masked, e.g. `o•••••@gmail.com`. Absent when there is no address. */
  emailHint?: string;
  /** Credentials Turnkey holds. `null` when Turnkey could not be reached. */
  turnkeyCredentialCount: number | null;
  /** Credentials the account row remembers, which can lag Turnkey's. */
  storedCredentialCount: number;
  canSelfRecover: boolean;
  /** Why not, in words support can read out. Empty when they can. */
  blockers: string[];
  accountClosed: boolean;
  platforms?: string[];
  lastActivityAt?: string;
  /**
   * Set while the email, changed by the owner in the app, cannot start a
   * recovery or receive a recovery code (SEC-010). Setting the email from this
   * card lifts it.
   */
  recoveryEmailHoldUntil?: string;
  /** When the email last changed to a different address. */
  emailChangedAt?: string;
}

/** What the backend reports after mailing an account its recovery code. */
export interface SendRecoveryCodeResult {
  userId: string;
  username?: string;
  /** Masked address it went to. The code itself never reaches the portal. */
  emailHint: string;
  sentAt: string;
  adminUsername: string;
}

/** What the backend reports after changing the address an account recovers through. */
export interface SetAccountEmailResult {
  userId: string;
  username?: string;
  previousEmailHint?: string;
  emailHint: string;
  updatedAt: string;
  adminUsername: string;
}

/** A user's authenticator-app 2FA (TOTP), as support sees it. Never the secret. */
export interface TwoFactorStatus {
  userId: string;
  username?: string;
  /** An authenticator was set up, finished or not. */
  enrolled: boolean;
  /** Setup was finished with a valid code, so every send asks for one. */
  verified: boolean;
  enrolledAt?: string;
  lastUsedAt?: string;
  failedAttempts: number;
  /** Too many wrong codes: verification is refused until `lockedUntil`. */
  locked: boolean;
  lockedUntil?: string;
}

/** What the backend reports after removing an account's authenticator. */
export interface ResetTwoFactorResult {
  userId: string;
  username?: string;
  /** The removed authenticator was on — it was what blocked their sends. */
  wasVerified: boolean;
  enrolledAt?: string;
  lastUsedAt?: string;
  resetAt: string;
  adminUsername: string;
}

/** Ledger state of a referral cashback reward, as rewards-service stores it. */
export type ReferralRewardStatus =
  | "pending"
  | "qualified"
  | "paid"
  | "expired"
  | "reversed"
  | "under_review";

/** The spend a referral reward is judged on, read live from card data. */
export interface ReferralSpendReading {
  /** Settled purchases inside the friend's window, dated by the tap. */
  qualifiedSpendUsd: number;
  /** Refunds that came out of that spend. */
  refundedSpendUsd: number;
  /** What the bar is measured against: the two above, netted. */
  netSpendUsd: number;
  merchantCount: number;
  hasActiveCard: boolean;
}

/**
 * One referral reward as the portal shows it: the row the app shows the
 * referrer, plus the ledger detail support needs.
 */
export interface AdminReferralRewardRow {
  referredUserId: string;
  referrerId: string;
  username: string;
  /** User-facing stage, as the app shows it. */
  stage: string;
  /** Null until the engine has a tracking record for this friend. */
  status: ReferralRewardStatus | null;
  signupAt: string;
  qualifiedAt?: string;
  payoutDueAt?: string;
  /** When the payout sweep picks it up. */
  payoutEtaAt?: string;
  paidAt?: string;
  /** Spend net of refunds. */
  spendUsd: number;
  merchantCount: number;
  /**
   * The bar this reward is measured against — for one that has qualified, the
   * bar it cleared, which can be lower than today's.
   */
  spendTargetUsd: number;
  merchantTarget: number;
  hasActiveCard: boolean;
  rewardUsd: number;
  payoutToken?: string;
  payoutTokenAmount?: string;
  payoutTxUrl?: string;
  reversedAt?: string;
  /**
   * account_closed | chargeback | ineligible_spend |
   * no_activity_after_qualifying | self_referral_suspected |
   * rejected_in_review | referrer_blocked
   */
  reversalReason?: string;
  /** The admin who rejected or blocked it, and the note they gave. */
  reversedBy?: string;
  reversalNote?: string;
  /** Spend the referral rules left out (excluded merchants, tiny purchases). */
  excludedSpendUsd?: number;
  /** Merchants spent at that have not reached the per-merchant minimum. */
  merchantsBelowMinimum?: number;
  /** Qualified, but the friend has not yet made the purchase the payout needs. */
  awaitingActivity?: boolean;
  reviewReason?: string;
  /** Every reason it is held for review. */
  reviewReasons?: string[];
  /** An admin approved it out of (or ahead of) review. */
  reviewApprovedAt?: string;
  reviewApprovedBy?: string;
  /** Approved as a goodwill exception: pays without the spend checks. */
  spendCheckWaivedAt?: string;
  spendCheckWaivedBy?: string;
  /** Who decided it, as the admin wrote it. */
  spendCheckWaivedReason?: string;
  /** The referrer's share is withheld: the friend is paid, the referrer is not. */
  referrerLegWithheld?: boolean;
  /** An admin re-evaluated it and put it back on track. */
  reinstatedAt?: string;
  reinstatedBy?: string;
  /**
   * A paid reward whose clawback stood down: its spend fell under the bar
   * with no refund to explain it, and the program holds such drops.
   */
  clawbackHeldAt?: string;
  clawbackHeldReason?: string;
  /** An admin chose Keep paid on a held clawback: the sweep leaves it paid. */
  clawbackHoldClearedAt?: string;
  clawbackHoldClearedBy?: string;
  clawbackHoldClearedNote?: string;
  /** Reversed and expired rewards can be put back through the rules. */
  canReevaluate: boolean;
  /**
   * What each leg's payout netted against an earlier debt instead of sending.
   * A leg whose offset is its whole amount was settled without a transfer.
   */
  referrerDebtOffsetUsd?: number;
  newUserDebtOffsetUsd?: number;
  /**
   * For a reward reversed after it was paid: what each paid leg owes back and
   * how much of it has actually been recovered. Absent on older backends.
   */
  clawbackDebts?: AdminReferralClawbackDebt[];
}

/** One paid leg's debt from a reward reversed after payout. */
export interface AdminReferralClawbackDebt {
  id: string;
  side: "referrer" | "friend";
  /** Who owes it. */
  userId: string;
  amountUsd: number;
  remainingUsd: number;
  recoveredUsd: number;
  /** open | recovered | waived | written_off | cancelled */
  status: string;
  writeOffAt: string;
}

/** A user's referral cashback from both sides of the program. */
export interface AdminUserReferrals {
  program: {
    enabled: boolean;
    referrerRewardUsd: number;
    newUserRewardUsd: number;
    spendTargetUsd: number;
    merchantTarget: number;
    qualifyWindowDays: number;
    payoutDelayDays: number;
    reversalWindowDays: number;
  };
  /** The reward this user earns as someone's referred friend, if any. */
  invitedBy:
    | (AdminReferralRewardRow & { liveSpend: ReferralSpendReading | null })
    | null;
  /** One row per friend this user invited. */
  friends: AdminReferralRewardRow[];
}

/**
 * What an admin re-evaluation did: `reinstated` (a reversal no longer
 * supported by the rules), `still_reversed`, `qualified` (an expired friend who
 * did clear the bar in their window) or `still_expired`.
 */
export type ReferralReevaluationOutcome =
  | "reinstated"
  | "still_reversed"
  | "qualified"
  | "still_expired";

export interface ReferralReevaluationResult {
  referredUserId: string;
  referrerId: string;
  outcome: ReferralReevaluationOutcome;
  previousStatus: ReferralRewardStatus;
  status: ReferralRewardStatus;
  previousReversalReason?: string;
  /** Why the rules still void it, for `still_reversed`. */
  reversalReason?: string;
  spendTargetUsd: number;
  merchantTarget: number;
  qualifyWindowDays: number;
  spend: ReferralSpendReading;
  /** When the payout sweep will pick it up, for a reward now owed. */
  payoutEtaAt?: string;
  reinstatedAt?: string;
  reinstatedBy?: string;
  /**
   * For a reward reinstated after it was reversed after payout: what became
   * of the debts that reversal booked. Absent when it booked none.
   */
  clawbackDebts?: {
    /** Debts cancelled — no longer taken from the user's payouts. */
    cancelled: number;
    /** Already taken from later payouts: support has to pay it back. */
    recoveredUsd: number;
    /** Whom each recovered amount was taken from. Absent on older backends. */
    recoveries?: Array<{ userId: string; debtId: string; usd: number }>;
    /** Some may still be open: cancel them by hand under Referral debts. */
    needsManualCancellation: boolean;
  };
}

export type CardType = "virtual" | "physical";

/** Rain's rolling windows for a spend cap, with amounts always in cents. */
export type CardLimitFrequency =
  | "per24HourPeriod"
  | "per7DayPeriod"
  | "per30DayPeriod"
  | "perYearPeriod"
  | "allTime"
  | "perAuthorization";

export interface CardLimit {
  /** Cents. Rain's issuing API is in minor units throughout. */
  amount: number;
  frequency: CardLimitFrequency | string;
}

export interface CardShippingAddress {
  firstName?: string;
  lastName?: string;
  line1: string;
  line2?: string;
  city: string;
  region?: string;
  postalCode: string;
  countryCode: string;
  phoneNumber: string;
}

/** The card being replaced, as the issuer holds it right now. */
export interface IssuanceCurrentCard {
  cardId: string;
  type?: CardType;
  /** Our status for it. */
  status?: string;
  /** The issuer's own word: Rain's `canceled`, Wirex's `Blocked` or `Closed`. */
  issuerStatus?: string;
  /**
   * Whether the issuer already holds the card permanently closed, so the
   * dialog need not know each issuer's vocabulary. Absent when the issuer
   * could not be read.
   */
  closedAtIssuer?: boolean;
  last4?: string;
  /** MM/YY. */
  expiration?: string;
  limit?: CardLimit;
}

/**
 * What the issue-card dialog opens pre-filled with.
 *
 * Mirrors `AdminCardIssuanceContext` in accounts-service. Everything here is
 * what the cardholder already has — the point of the dialog is that support
 * reviews and edits it rather than retyping an address from a chat transcript.
 */
export interface CardIssuanceContext {
  canIssue: boolean;
  /** Why not, when `canIssue` is false. Shown verbatim. */
  blockedReason?: string;
  provider?: CardProvider;
  /**
   * Issuer customer id the new card would be issued against: the Rain consumer
   * id, or the Wirex cardholder's wallet.
   */
  providerCustomerId?: string;
  currentCard?: IssuanceCurrentCard;
  defaults: {
    type: CardType;
    displayName?: string;
    limit?: CardLimit;
    shipping?: Partial<CardShippingAddress>;
  };
  cardholder?: { firstName?: string; lastName?: string; email?: string };
  /**
   * Rain sunset: no Rain card can be issued, but the one the user holds can
   * still be cancelled for good. Only with `canIssue: false`.
   */
  cancelOnly?: boolean;
}

export interface IssueCardRequest {
  type: CardType;
  /** Cancel the card they hold today, at the issuer. Irreversible. */
  cancelExisting: boolean;
  /** Rain sunset: cancel the Rain card and issue nothing. */
  cancelOnly?: boolean;
  displayName?: string;
  limit?: CardLimit;
  shipping?: CardShippingAddress;
  reason?: string;
}

export interface IssueCardResult {
  userId: string;
  cardId: string;
  provider: CardProvider;
  type: CardType;
  status: string;
  last4?: string;
  expiration?: string;
  previousCardId?: string;
  previousCardCanceled: boolean;
  /** False for a cancel-only request: `cardId` is the card that was cancelled. */
  replacementIssued?: boolean;
  adminUsername: string;
  reason?: string;
}

/** One of the cardholder's cards at the issuer, as the re-link dialog lists it. */
export interface CardRelinkCandidate {
  cardId: string;
  /** The issuer's own word for it: Wirex's `Active`, `Blocked`, `Closed`… */
  issuerStatus?: string;
  /** The status the restored card would have in the app. */
  status: string;
  type?: CardType;
  last4?: string;
  /** MM/YY. */
  expiration?: string;
  /** When the issuer issued it. */
  issuedAt?: string;
  /** The newest card operation our ledger holds for it. */
  lastUsedAt?: string;
  /** It has taken at least one payment. */
  hasPayments: boolean;
  /** Why this card cannot be re-linked. Absent when it can. */
  blockedReason?: string;
}

/**
 * What the re-link dialog opens with. Mirrors `AdminCardRelinkContext` in
 * accounts-service.
 */
export interface CardRelinkContext {
  /** At least one card can be re-linked. */
  canRelink: boolean;
  /** Why not, when `canRelink` is false. Shown verbatim. */
  blockedReason?: string;
  provider?: CardProvider;
  /** The Wirex cardholder's wallet. */
  providerCustomerId?: string;
  wirexUserId?: string;
  /** Every card the issuer holds for the cardholder, re-linkable or not. */
  candidates: CardRelinkCandidate[];
  /** The card to preselect: the re-linkable one used most recently. */
  suggestedCardId?: string;
}

export interface RelinkCardRequest {
  cardId: string;
  /** Required: this attaches a live card to an account on support's word. */
  reason: string;
}

export interface RelinkCardResult {
  userId: string;
  cardId: string;
  provider: CardProvider;
  status: string;
  issuerStatus?: string;
  last4?: string;
  expiration?: string;
  adminUsername: string;
  reason: string;
}

export type VaultKey = "USDC" | "FUSE" | "ETH";

/**
 * One vault's savings summary, exactly as the app's savings screen reads it.
 *
 * The `*USD` names are a soUSD-era misnomer: each figure is denominated in its
 * own vault's underlying asset, so soFUSE reports FUSE and soETH reports ETH.
 * Use `SavingsVaultResult.underlyingPriceUsd` to put them in dollars.
 */
export interface SavingsSummary {
  vault: string;
  vaultToken: string;
  balanceShares: string;
  exchangeRate: string;
  totalValueUSD: string;
  actualDepositedUSD: string;
  interestEarnedUSD: string;
  apyPercent: number;
  lastDepositAt: string | null;
  activityCount: number;
  calculatedAt: string;
}

export interface SavingsVaultResult {
  vault: VaultKey;
  summary: SavingsSummary | null;
  /** The unit `summary`'s `*USD` figures are really in: USD, FUSE or ETH. */
  underlyingSymbol?: string;
  /** USD price of one `underlyingSymbol`; null when it could not be read. */
  underlyingPriceUsd?: number | null;
  /** Why the vault could not be read, when `summary` is null. */
  error?: string;
}

export type RewardsTierName = "core" | "prime" | "ultra";

/** Tier and points as the app's rewards screen shows them. */
export interface UserRewardsData {
  currentTier: RewardsTierName;
  totalPoints: number;
  nextTier: RewardsTierName | null;
  nextTierPoints: number;
  pointsToNextTier: number;
  progressToNextTierPct: number;
  /**
   * The rate this cardholder actually earns — their tier's, unless an operator
   * has pinned one to them.
   */
  cashbackRate: number;
  /** What their tier pays by default, before any override. */
  tierCashbackRate?: number;
  /** Whether `cashbackRate` is pinned to them rather than coming from the tier. */
  hasCustomCashbackRate?: boolean;
  nextTierCashbackRate: number;
  cashbackThisMonth: number;
  /** This month's cashback still in escrow, already held to the cap. */
  cashbackPendingThisMonth?: number;
  /**
   * The app's "Lifetime cashback" in dollars: everything paid on every card the
   * user has held, plus what is still in escrow. Euro cashback has its own in
   * `cashbackLifetimeEur`. Absent on older backends, or when the paid total
   * couldn't be read.
   */
  cashbackLifetime?: number;
  /**
   * The same in euros, reported for every user whatever their currency now, so
   * euros earned before a switch to dollars still count. Kept apart from
   * `cashbackLifetime`. Absent on older backends, or when unreadable.
   */
  cashbackLifetimeEur?: number;
  /** The monthly cap of the tier held now. */
  maxCashbackMonthly: number;
  /**
   * The ceiling this month's purchases are actually paid up to. Above
   * `maxCashbackMonthly` when they were made on a bigger tier — a trial that
   * has since ended keeps its cap on what was bought during it.
   */
  cashbackCapThisMonth?: number;
  /** What a purchase made now can still earn this month. */
  cashbackHeadroomThisMonth?: number;
  /**
   * The cardholder's cashback currency — EUR when their Wirex main currency
   * is EUR. The top-level cashback figures above count USD rows only; a euro
   * cardholder's month is in `cashbackEur`. Absent from an older backend,
   * which reads as USD.
   */
  cashbackCurrency?: CashbackCurrency;
  /** Present when `cashbackCurrency` is EUR. Every figure is in EUR. */
  cashbackEur?: {
    cashbackThisMonth: number;
    cashbackPendingThisMonth: number;
    cashbackLastMonth: number;
    /** The tier's euro monthly cap. */
    maxCashbackMonthly: number;
    cashbackCapThisMonth: number;
    cashbackHeadroomThisMonth: number;
  };
  /**
   * The user's cashback band this month, when they are on the bands. Its
   * presence means there is no cap: the cap fields above (and in
   * `cashbackEur`) are not shown then. Percentage points, like `cashbackRate`.
   */
  cashbackBands?: CashbackBandsRewards;
  referralPoints: number;
  hasCard: boolean;
  hasOptedIn: boolean;
  legacyPoints: number;
  legacyCarryoverPoints: number;
  startingTier: RewardsTierName;
  yieldBoostPercentage: number;
  yieldBoostCap: number;
  yieldBoostEarned: number;
  /**
   * Savings balance the tier's boost is paid on, in USD (Prime $10K, Ultra
   * $25K; 0 when unboosted). Optional until every backend sends it.
   */
  yieldBoostBalanceCap?: number;
  subscriptionDiscountRate: number;
  subscriptionCategoryLimit: number;
  fuseSkipLine?: {
    enabled: boolean;
    balanceFuse: number;
    balanceUsd: number;
    unlockedTier: RewardsTierName;
  };
  /** A gifted trial the user has not accepted yet. */
  pendingTierTrial?: TierTrial | null;
  /** The trial currently granting them their tier. */
  activeTierTrial?: TierTrial | null;
}

/** The tiers a trial can grant. Core is the floor, not a gift. */
export type GiftableTier = Exclude<RewardsTierName, "core">;

/** Where a trial came from. */
export type TierTrialSource = "admin_gift" | "promotion";

/**
 * A trial's lifecycle. It is issued `pending_activation` and stays there until
 * the user accepts it — the duration is theirs to start.
 */
export type TierTrialStatus =
  | "pending_activation"
  | "active"
  | "expired"
  | "revoked";

/**
 * A temporary tier upgrade: the user holds `tier` for `durationDays` from the
 * moment they activate it, then returns to the tier their points and FUSE
 * balance earn them. Their points and balances are never touched.
 */
export interface TierTrial {
  id: string;
  tier: GiftableTier;
  source: TierTrialSource;
  status: TierTrialStatus;
  durationDays: number;
  /** The note the admin wrote with the gift, shown to the user. */
  giftMessage?: string;
  /** When an active trial ends; null while it waits to be started. */
  expiresAt: string | null;
  /** Whole hours left on an active trial, 0 otherwise. */
  hoursRemaining: number;
  /** Internal note from the admin who issued it. Never shown to the user. */
  reason?: string;
  issuedBy?: string;
  issuedAt: string;
  activatedAt: string | null;
  revokedBy?: string;
  revokedAt: string | null;
  revokeReason?: string;
  /** The trial this one replaced, when an admin chose to replace. */
  replacedTrialId?: string;
  /** Days added to this trial by later gifts. */
  extensions?: {
    days: number;
    extendedBy?: string;
    extendedAt: string;
    reason?: string;
  }[];
}

/** The open trial, if any, plus everything that came before it. */
export interface TierTrialView {
  current: TierTrial | null;
  history: TierTrial[];
}

/**
 * What to do about a trial the user already has. There is no default: trial
 * durations are never silently combined, so a second gift has to say.
 */
export type TierTrialConflictResolution = "replace" | "extend";

/** A trial an operator is gifting. */
export interface IssueTierTrialRequest {
  tier: GiftableTier;
  durationDays: number;
  giftMessage?: string;
  reason?: string;
  onExistingTrial?: TierTrialConflictResolution;
}

/** The outcome of issuing a gift. */
export interface IssueTierTrialResult {
  trial: TierTrial;
  /** Set when the gift replaced a trial the user already had. */
  replacedTrialId?: string;
  /** Set when the days went onto an existing trial instead of a new one. */
  extendedTrialId?: string;
}

/**
 * What a batch does about the users in it who already hold a trial.
 *
 * A single gift asks about the one trial on the screen; a batch is issued
 * blind, so the answer is decided once for everyone. Skipping is the default
 * because it is the only one of the three that cannot take something away from
 * a user the operator never looked at.
 */
export type TierTrialBatchConflictPolicy = "skip" | "replace" | "extend";

/** The same trial, gifted to a list of users named by username. */
export interface BatchIssueTierTrialRequest {
  usernames: string[];
  tier: GiftableTier;
  durationDays: number;
  giftMessage?: string;
  reason?: string;
  onExistingTrial?: TierTrialBatchConflictPolicy;
}

/** What became of one line of a batch. */
export type TierTrialBatchOutcome =
  | "gifted"
  | "extended"
  | "replaced"
  | "skipped"
  | "not_found"
  | "duplicate"
  | "failed";

/** One line of the batch and what happened to it. */
export interface TierTrialBatchRow {
  /** The username as it was typed, so the operator can find their own line. */
  username: string;
  outcome: TierTrialBatchOutcome;
  userId?: string;
  trialId?: string;
  /** Why it was skipped or failed. */
  message?: string;
}

/** The outcome of a batch: every line, and the totals over them. */
export interface BatchIssueTierTrialResult {
  /** Ties every audit row this batch wrote back together. */
  batchId: string;
  /** One row per line submitted, in the order they were given. */
  rows: TierTrialBatchRow[];
  /** How many lines ended in each outcome. Every outcome is present. */
  summary: Record<TierTrialBatchOutcome, number>;
}

export interface CashbackEntry extends CashbackRowCurrencyFields {
  _id: string;
  transactionId: string;
  /** In `fiatCurrency` — EUR on a EUR row, the amount it is earned on. */
  fiatAmount: string;
  fiatCurrency: string;
  soUsdAmount?: string;
  soUsdRate?: string;
  fuseAmount?: string;
  fuseUsdPrice?: string;
  status: string;
  type?: string;
  merchantName?: string;
  subscriptionCategory?: string;
  payoutTxHash?: string;
  payoutAt?: string;
  createdAt: string;
  lastError?: string;
  /** The rate the row was created at, and which of the three levels set it. */
  cashbackPercentage?: number;
  cashbackPercentageSource?: CashbackPercentageSource;
  /** The monthly cap frozen on the row with that rate, in USD. */
  monthlyCapUsd?: number;
  /** How the purchase counted toward its month's cashback band (no cap then). */
  cashbackBand?: CashbackRowBand;
}

/**
 * Cashback rows plus the totals support is usually actually after.
 *
 * Totals are per currency and never added together: the USD ones count USD
 * rows only, the EUR ones EUR rows only. The EUR ones are absent from a
 * backend that predates euro cashback.
 */
export interface CashbackHistory {
  entries: CashbackEntry[];
  totalPaidSoUsd: number;
  totalPaidUsd: number;
  totalQualifyingSpend: number;
  /** soEUR shares paid on EUR rows. */
  totalPaidSoEur?: number;
  /** EUR value paid on EUR rows. */
  totalPaidEur?: number;
  /** Euro spend the EUR rows were earned on. */
  totalQualifyingSpendEur?: number;
  pendingCount: number;
  failedCount: number;
}

/** One cashback row put back in the retry queue. */
export interface ReevaluatedCashbackRow {
  id: string;
  transactionId: string;
  merchantName?: string;
  fiatAmount: string;
  fiatCurrency: string;
  lastError?: string;
}

/** What "Re-send failed cashback" did for one user. */
export interface ReevaluateFailedCashbackResult {
  userId: string;
  /** Rows reset to Failed with a fresh retry budget. */
  rearmed: ReevaluatedCashbackRow[];
  /** Set when nothing was re-armed because the rows could not pay anyway. */
  blockedReason?: string;
  /** The latest the retry cron will pick the rows up. */
  expectedBy?: string;
}

/** What re-reading a user's on-chain activity found. */
export interface ActivityResyncResult {
  /** Chains the sync had already read, whose record was cleared. */
  cursorsCleared: number;
  /** Rows the fresh read found, counting ones already in the feed (left as they were). */
  synced: number;
  skipped: number;
  /** Chains that could not be read. Running it again is safe. */
  errors: number;
}

/** Why a stuck cashback row gave up, read off its last error. */
export type StuckCashbackCause =
  | "rpc_unavailable"
  | "wallet_underfunded"
  | "transfer_reverted"
  | "no_payout_address"
  | "other";

/** One PermanentlyFailed cashback row, as Config → Bulk lists it. */
export interface StuckCashbackRow {
  id: string;
  userId: string;
  /** Absent when the row's account no longer resolves. */
  username?: string;
  email?: string;
  /** Rows whose user has no Safe are skipped by a re-send. */
  hasPayoutAddress: boolean;
  transactionId: string;
  merchantName?: string;
  type: string;
  fiatAmount: string;
  fiatCurrency: string;
  /** The row's cashback currency. Absent = USD. */
  currency?: CashbackCurrency;
  /** The rate frozen on the row, as a fraction. Absent on older rows. */
  cashbackPercentage?: number;
  /**
   * Owed before the monthly cap: the row's own figure, else spend times its
   * frozen rate. Null for a row older than the stored rate — the payout prices
   * it at the cardholder's rate on the day. In the row's `currency` — a EUR
   * row's figure is euros, despite the name.
   */
  owedUsd: number | null;
  cause: StuckCashbackCause;
  lastError?: string;
  retryCount: number;
  /** When the purchase was made. */
  purchasedAt: string;
  /** When the last payout attempt gave up. */
  failedAt: string;
}

export interface StuckCashbackList {
  rows: StuckCashbackRow[];
  /** Every PermanentlyFailed row, including any past the cap on `rows`. */
  total: number;
  truncated: boolean;
  summary: {
    users: number;
    owedUsd: number;
    /** Rows with no `owedUsd`, priced only at payout. */
    unpricedRows: number;
    /** Rows a re-send would skip because their user has no Safe. */
    noPayoutAddressRows: number;
  };
  generatedAt: string;
}

export type BulkReevaluateSkipReason =
  | "not_permanently_failed"
  | "user_not_found"
  | "no_payout_address";

/** What a bulk re-send of stuck cashback did. */
export interface BulkReevaluateFailedCashbackResult {
  batchId: string;
  requested: number;
  /** Rows reset to Failed with a fresh retry budget. */
  rearmed: (ReevaluatedCashbackRow & { userId: string; username?: string })[];
  skipped: {
    id: string;
    userId?: string;
    username?: string;
    reason: BulkReevaluateSkipReason;
  }[];
  /** Cardholders with at least one row re-armed. */
  users: number;
  /** The latest the retry cron will have picked every row up. */
  expectedBy?: string;
}

/**
 * One purchase whose cashback a refund voided when only part of it came back —
 * a fuel or car-rental hold that settled below what was held.
 */
export interface PartialRefundVoidedRow {
  id: string;
  userId: string;
  username?: string;
  email?: string;
  transactionId: string;
  merchantName?: string;
  merchantCategoryCode?: string;
  purchasedAt: string;
  voidedAt: string;
  /**
   * The row's cashback currency. Absent = USD. The `…Usd` amounts below are in
   * this currency — a EUR row's figures are euros, despite the names.
   */
  currency?: CashbackCurrency;
  /** What the purchase was recorded at, in USD — for a hold, what was held. */
  purchaseUsd: number;
  /** What every refund credit on the purchase returned, in USD. */
  refundedUsd: number;
  /** What the user kept, which still earns. */
  keptUsd: number;
  /** Wirex's reasons on those credits: Clearing, Refund, Reversal. */
  refundReasons: string[];
  /** The rate a restore writes: the user's rate today. Null when unreadable. */
  percentage: number | null;
  /** What the kept spend earns before the monthly cap. Null when unpriced. */
  owedUsd: number | null;
}

export interface PartialRefundVoidedList {
  rows: PartialRefundVoidedRow[];
  total: number;
  truncated: boolean;
  summary: {
    users: number;
    keptUsd: number;
    owedUsd: number;
    unpricedRows: number;
  };
  generatedAt: string;
}

export type PartialRefundRestoreSkipReason =
  | "not_refund_voided"
  | "refund_not_partial"
  | "uncollected_debit"
  /** The cardholder's rate could not be read; nothing was written. */
  | "terms_unavailable"
  | "user_not_found";

/** What a restore of partial-refund cashback did. */
export interface PartialRefundRestoreResult {
  batchId: string;
  requested: number;
  restored: (PartialRefundVoidedRow & {
    percentage: number;
    payoutAt: string;
  })[];
  skipped: {
    id: string;
    userId?: string;
    username?: string;
    reason: PartialRefundRestoreSkipReason;
  }[];
  users: number;
}

/** One cashback row a payout marked as sending and stopped on, as Config → Bulk lists it. */
export interface StuckSendRow {
  id: string;
  userId: string;
  username?: string;
  email?: string;
  transactionId: string;
  merchantName?: string;
  currency: "USD" | "EUR";
  token: "soUSD" | "soEUR";
  /** What the payout was sending, in vault shares, before debts. */
  shares: string | null;
  /** `shares` at today's vault rate, in the row's currency. */
  valueApprox: number | null;
  status: string;
  /** When the payout marked it, right before its broadcast. */
  markedAt: string;
  /** A hash a payout already wrote on it: sent, never recorded. */
  parkedTxHash: string | null;
  parkedChainId: number | null;
  /** Debts the payout took off it and has not given back. */
  pendingDebts: number;
  lastError?: string;
}

export interface StuckSendList {
  rows: StuckSendRow[];
  total: number;
  truncated: boolean;
  summary: { users: number; valueApproxUsd: number; valueApproxEur: number };
  /** The rules the check applies. */
  rules: {
    staleAfterMinutes: number;
    releaseAfterHours: number;
    windowHours: number;
  };
  generatedAt: string;
}

export type StuckSendOutcome = "sent" | "not_sent" | "unclear";
export type StuckSendAction = "close_paid" | "release";

/** One transfer from the payout wallet to the user that the check found. */
export interface StuckSendTransfer {
  txHash: string;
  chainId: number;
  chain: string;
  token: "soUSD" | "soEUR";
  amount: string;
  at: string;
  blockNumber: number;
  /** Another cashback row it is recorded on. */
  recordedOn: string | null;
  /** Exactly what this payout would have sent. */
  exactAmount: boolean;
}

/** What the chain shows for one stuck row, and what Confirm would do. */
export interface StuckSendPreview {
  cashbackId: string;
  userId: string;
  username?: string;
  email?: string;
  transactionId: string;
  merchantName?: string;
  currency: "USD" | "EUR";
  token: "soUSD" | "soEUR";
  status: string;
  markedAt: string;
  shares: string | null;
  expectedAmount: string | null;
  debtsTaken: string | null;
  payoutWallet: string | null;
  userAddress: string | null;
  searched: {
    chainId: number;
    chain: string;
    token: "soUSD" | "soEUR";
    fromBlock: number;
    toBlock: number;
    pending: number;
  }[];
  transfers: StuckSendTransfer[];
  outcome: StuckSendOutcome;
  action: StuckSendAction | null;
  transfer: StuckSendTransfer | null;
  reasons: string[];
  /** The vault rate a close writes (today's). */
  rate: string | null;
  confirmation: string | null;
  checkedAt: string;
}

export interface StuckSendResolveResult {
  cashbackId: string;
  action: StuckSendAction;
  status: string;
  txHash: string | null;
  chainId: number | null;
  /**
   * Done, but its audit entry could not be settled and is left pending (it
   * still records the resolve). Not a reason to resolve it again. Absent
   * from a backend that predates it.
   */
  auditPending?: boolean;
}

/** One activated tier trial and the cashback terms its tier grants today. */
export interface TrialCashbackWindow {
  trialId: string;
  tier: "prime" | "ultra";
  status: string;
  activatedAt: string;
  /** When it stopped applying: expiry, revocation, or now for a running one. */
  endedAt: string;
  /** The tier's rate, as a fraction. */
  percentage: number;
  monthlyCapUsd: number;
}

/**
 * - `update_terms`: still unpaid; the payout will use the trial's terms.
 * - `rearm`: canceled by the Core cap, or given up on; queued for the next
 *   hourly escrow run on the trial's terms.
 * - `top_up`: paid short; a new row pays the difference on the next run.
 */
export type TrialCorrectionAction = "update_terms" | "rearm" | "top_up";

/** One trial purchase whose cashback a correction would change. */
export interface TrialCorrectionRow {
  cashbackId: string;
  transactionId: string;
  /**
   * A subscription discount owes its own fixed figure (`owedUsd`), not a rate
   * on the spend: only its cap is corrected, and `to` carries no percentage.
   * Absent from a backend that predates subscription-discount corrections.
   */
  type?: "Cashback" | "SubscriptionDiscount";
  merchantName?: string;
  fiatAmount: string;
  fiatCurrency: string;
  purchasedAt: string;
  status: string;
  trialId: string;
  action: TrialCorrectionAction;
  /**
   * The row's cashback currency. Absent = USD. The `…Usd` amounts below are in
   * this currency, and a EUR row's caps are `monthlyCapEur`.
   */
  currency?: CashbackCurrency;
  from: { percentage?: number; monthlyCapUsd?: number; monthlyCapEur?: number };
  to: { percentage?: number; monthlyCapUsd: number; monthlyCapEur?: number };
  /** What the purchase earns on the trial's terms, before the monthly cap. */
  owedUsd: number;
  /** What it has paid so far, corrections included. Paid rows only. */
  paidUsd?: number;
  /** What the correction can add, before the monthly cap. */
  additionalUsd: number;
}

export type TrialCorrectionSkipReason =
  | "already_topped_up"
  | "refunded"
  | "canceled_other"
  | "ineligible"
  | "claimed_correction"
  /** Euro cashback: the correction pays soUSD at dollar caps, so it skips euro rows. */
  | "euro_cashback";

/** What "Apply trial terms" would change for one user. */
export interface TrialCashbackCorrectionPlan {
  userId: string;
  username?: string;
  trials: TrialCashbackWindow[];
  rows: TrialCorrectionRow[];
  /** Trial purchases the correction leaves alone, and why. */
  skipped: {
    cashbackId: string;
    transactionId: string;
    merchantName?: string;
    status: string;
    reason: TrialCorrectionSkipReason;
  }[];
  /** Trial purchases that already carry the trial's terms in full. */
  alreadyCorrect: number;
  additionalUsd: number;
  /** Set when nothing can be applied: the user has no Safe. */
  blockedReason?: string;
  generatedAt: string;
}

export interface ApplyTrialCashbackTermsResult {
  userId: string;
  applied: (TrialCorrectionRow & { topUpTransactionId?: string })[];
  /** `changed`: paid, re-queued or corrected since the preview. */
  skipped: { cashbackId: string; reason: "changed" | "already_topped_up" }[];
  additionalUsd: number;
  blockedReason?: string;
  /** When the escrow run will have paid the re-queued rows and top-ups. */
  expectedBy?: string;
}

/** One cashback row withheld by an admin. */
export interface WithheldCashbackRow {
  id: string;
  transactionId: string;
  merchantName?: string;
  fiatAmount: string;
  fiatCurrency: string;
  /** The status it was withheld from: Escrowed, Pending or Failed. */
  previousStatus: string;
}

export interface WithholdCashbackResult {
  userId: string;
  /** Rows now Ineligible, so no cron will pay them. */
  withheld: WithheldCashbackRow[];
}

export interface IntercomConversationSummary {
  id: string;
  createdAt?: number;
  updatedAt?: number;
  state?: string;
  open?: boolean;
  read?: boolean;
  title?: string;
  initiatedBy?: string;
  url?: string;
}

/** Intercom support history; `configured: false` when no API key is set. */
export interface IntercomUserHistory {
  configured: boolean;
  error?: string;
  contact: {
    id: string;
    email?: string;
    name?: string;
    created_at?: number;
    last_seen_at?: number;
    url?: string;
  } | null;
  totalConversations: number;
  openConversations: number;
  lastContactAt?: number;
  conversations: IntercomConversationSummary[];
}

// ---------------------------------------------------------------------------
// Cohorts
// ---------------------------------------------------------------------------

export type CohortGroup = "general" | "rain" | "wirex" | "inactive";

export interface CohortSnapshot {
  cohortId: string;
  cohortName: string;
  description: string;
  /** Absent on snapshots taken before cohorts were grouped; treat as general. */
  group?: CohortGroup;
  /** Absent on pre-grouping snapshots; treat as active. */
  active?: boolean;
  count: number;
  usersWithEmail: number;
  date: string;
}

/** Section headings for the cohorts page, in the order they are shown. */
export const COHORT_GROUP_META: Record<
  CohortGroup,
  { label: string; description: string }
> = {
  general: {
    label: "General",
    description: "Product-wide funnel, whichever card the user holds",
  },
  rain: {
    label: "Rain Card",
    description: "The primary card program",
  },
  wirex: {
    label: "Wirex Card",
    description: "The EU/EEA card program",
  },
  inactive: {
    label: "Inactive",
    description: "Retired programs, kept for historical exports",
  },
};

// --- Rain Real-Time Funding -------------------------------------------------

/**
 * Who a Real-Time Funding allowance is granted to.
 *
 * Two of them while Rain migrates its collateral contracts to the
 * reversal-enabled version: the `operator` is the spender that pulls today,
 * `collateral` is the user's own contract and the spender afterwards. A
 * cardholder mid-migration should hold both, and the one that is missing is
 * usually the answer to "why did this card decline".
 */
export type RainRtfSpenderKind = "collateral" | "operator";

export interface RainRtfSpender {
  kind: RainRtfSpenderKind;
  address: string;
  /**
   * Allowance granted, in the token's smallest units, as a decimal string.
   * `"0"` when none, `null` when the chain could not be read — which is not
   * the same thing and must not be rendered as if it were.
   */
  currentAllowance: string | null;
  isApproved: boolean;
}

/**
 * One asset on one chain — the unit of approval.
 *
 * An ERC-20 allowance is scoped to one (token, owner, spender) triple, so a
 * chain with two assets and two spenders carries four independent
 * allowances. A card can be fully approved for USDC and decline on EURC,
 * which is only visible if they are listed separately.
 */
export interface RainRtfAsset {
  /** USDT0 on Plasma, USDC elsewhere. A wallet holding the wrong one declines. */
  symbol: string;
  tokenAddress: string;
  tokenDecimals: number;
  spenders: RainRtfSpender[];
  /** Smallest units, as a string. `null` when the chain could not be read. */
  walletBalance: string | null;
  isApproved: boolean;
}

export interface RainRtfChain {
  chainId: number;
  name: string;
  environment: "sandbox" | "production";
  /** The cardholder's Rain collateral contract (`proxyAddress`). */
  collateralAddress: string | null;
  assets: RainRtfAsset[];
  walletAddress: string | null;
  /** How many `approve` calls this chain still needs. */
  pendingApprovals: number;
  isApproved: boolean;
  /** We hold a consent record: the cardholder accepted the RTF Terms. */
  hasConsent: boolean;
  consentAt: string | null;
  transactionHash: string | null;
  unavailableReason: string | null;
}

export interface RainRtfStatus {
  tenantEnabled: boolean;
  eligible: boolean;
  /**
   * Why not, when `eligible` is false: `tenant-disabled`, `no-rain-customer`,
   * `no-wallet`, `no-supported-chain`, `contracts-unavailable`.
   */
  ineligibleReason: string | null;
  maxAllowance: string;
  terms: {
    version: string;
    url: string;
    body: string;
    consentLabel: string;
  };
  chains: RainRtfChain[];
}

// --- Config → General ------------------------------------------------------

/** Which layer supplied the value the app is actually using. */
export type RainRtfSettingSource = "database" | "environment" | "default";

/**
 * One Real-Time Funding setting, with what every layer says about it.
 *
 * All three are reported, not just the answer. An operator looking at
 * "Enabled: true" cannot act on it without knowing whether that came from the
 * box in front of them or from Helm, and editing the layer that is being
 * overridden is the commonest way to waste an afternoon on layered config.
 */
export interface RainRtfSetting {
  /** Name shared by every source — "RAIN_RTF_ENABLED". */
  name: string;
  /** App config key the dashboard writes to — "rain_rtf.enabled". */
  configKey: string;
  label: string;
  description: string;
  /** What the dashboard holds, or null when no operator has set it. */
  stored: string | null;
  /** What this deployment's environment supplies, or null. */
  environment: string | null;
  /** What the code falls back to when neither of the above has a value. */
  publishedDefault: string | null;
  /** The value actually in force. */
  effective: string;
  source: RainRtfSettingSource;
}

/** A chain as the registry currently resolves it, overrides applied. */
export interface RainRtfResolvedChain {
  chainId: number;
  name: string;
  environment: string;
  operatorAddress: string;
  assets: Array<{ symbol: string; address: string; decimals: number }>;
}

export interface RainRtfTokenOverride {
  chainId: number;
  /** `symbol:address:decimals`, comma-separated. Empty removes the override. */
  tokens: string;
}

export interface RainRtfConfig {
  settings: RainRtfSetting[];
  tokenOverrides: RainRtfTokenOverride[];
  chains: RainRtfResolvedChain[];
}

/**
 * Rain sunset: no new Rain cards or accounts, and the move of Rain users to
 * Wirex. Same layered settings as RTF, so each row reports every layer.
 */
export type RainSunsetSetting = RainRtfSetting;

export interface RainSunsetConfig {
  settings: RainSunsetSetting[];
  /** What the settings resolve to right now. */
  resolved: {
    onboardingClosed: boolean;
    migrationEnabled: boolean;
    noticeEnabled: boolean;
    /** YYYY-MM-DD, or null while no closing date is announced. */
    closesAt: string | null;
    /**
     * The Rain card programme has closed: no Rain card takes deposits and the
     * app shows Rain cards as closed. Absent from a backend that predates the
     * switch (solid-backend #2462).
     */
    cardsClosed?: boolean;
  };
  /** How far the sunset has got, across every user. */
  summary: {
    /** Rain cards still held: active, frozen or pending, not retired. */
    rainCardsHeld: number;
    /** Rain cards retired because their holder moved to Wirex. */
    rainCardsRetired: number;
    /** Retired cards Rain has not yet confirmed cancelled. */
    rainCancellationsPending: number;
    /** Users who started a Sumsub check for their move to Wirex. */
    migrationsStarted: number;
    /** Of those, how many Wirex approved. */
    migrationsVerified: number;
  };
}

export interface GeneralConfig {
  rainRtf: RainRtfConfig;
  rainSunset: RainSunsetConfig;
}

/**
 * An edit to the Rain sunset settings. Absent leaves a setting as it is;
 * `null` (or an empty date) clears it and hands it back to the environment.
 */
export interface UpdateRainSunsetConfig {
  onboardingClosed?: boolean | null;
  migrationEnabled?: boolean | null;
  noticeEnabled?: boolean | null;
  /** YYYY-MM-DD, or "" to clear. */
  closesAt?: string | null;
  cardsClosed?: boolean | null;
}

/**
 * Existing Sumsub checks: Sumsub keeps one check per user, so a Rain user who
 * already passed it (for buy crypto, say) gets that same check back when they
 * start the move to Wirex. These settings decide when that check is linked to
 * the move. Same layered settings as RTF, so each row reports every layer.
 */
export type SumsubLinkSetting = RainRtfSetting;

export interface SumsubLinkResolved {
  linkOnSession: boolean;
  autoForward: boolean;
  holdRiskLabelCategories: string[];
  /** Null: the card level the app verifies against. */
  cardLevels: string[] | null;
  /** 0: not checked. */
  proofOfAddressMaxAgeDays: number;
}

/** A Rain user whose move to Wirex waits on a Sumsub check they already had. */
export interface SumsubLinkCandidate {
  userId: string;
  username: string | null;
  moveRowId: string;
  moveStartedAt: string | null;
  kycStatus: string | null;
  /** `waiting`: the move has no check of its own; `held`: a linked approval waits for an admin. */
  state: "waiting" | "held";
  holdReasons: string[];
  linkedAt: string | null;
  existingApplicantId: string | null;
  existingReviewAnswer: string | null;
  existingReviewStatus: string | null;
}

export interface SumsubLinkConfig {
  settings: SumsubLinkSetting[];
  resolved: SumsubLinkResolved;
  candidates: SumsubLinkCandidate[];
}

/**
 * An edit to the linking settings. Absent leaves a setting as it is; `null`
 * hands it back to the environment. An empty hold list is stored as "none".
 */
export interface UpdateSumsubLinkConfig {
  linkOnSession?: boolean | null;
  autoForward?: boolean | null;
  holdRiskLabelCategories?: string | null;
  cardLevels?: string | null;
  proofOfAddressMaxAgeDays?: number | null;
}

export type SumsubLinkOutcome =
  | "approved"
  | "approved_other_level"
  | "declined"
  | "resubmission"
  | "in_review"
  | "awaiting_user"
  | "not_submitted";

export interface SumsubLinkRow {
  rowId: string;
  cardProvider: string | null;
  rainSunsetMigration: boolean;
  kycStatus: string | null;
  sumsubApplicantId: string | null;
  sumsubReviewAnswer: string | null;
  sumsubReviewStatus: string | null;
  wirexUserId: string | null;
  linkedAt: string | null;
  linkedBy: string | null;
  holdReasons: string[];
  createdAt: string | null;
}

/** What linking a user's existing Sumsub check would do. Read live from Sumsub. */
export interface SumsubLinkPreview {
  userId: string;
  username: string | null;
  move: SumsubLinkRow | null;
  otherRows: SumsubLinkRow[];
  applicant: {
    applicantId: string;
    externalUserId: string | null;
    createdAt: string | null;
    levelName: string | null;
    reviewStatus: string | null;
    reviewAnswer: string | null;
    rejectType: string | null;
    rejectLabels: string[];
    moderationComment: string | null;
    submittedAt: string | null;
    reviewedAt: string | null;
    attemptId: string | null;
    riskLabels: Record<string, string[]>;
    proofOfAddress: {
      docType: string;
      issuedAt: string | null;
      ageDays: number | null;
    } | null;
  } | null;
  outcome: SumsubLinkOutcome | null;
  levelAccepted: boolean | null;
  acceptedLevels: string[];
  kycStatusAfter: string | null;
  action: "link_and_send_to_wirex" | "link" | "none";
  summary: string;
  /** Why confirming is refused; null when it is not. */
  blocker: string | null;
  /** What an automatic send would have been held on; confirming decides past them. */
  holds: string[];
  notes: string[];
  /** Ties the confirm to this preview. Null when confirming is refused. */
  previewToken: string | null;
}

export interface SumsubLinkResult {
  userId: string;
  applicantId: string;
  outcome: SumsubLinkOutcome;
  kycStatus: string | null;
  wirexForward:
    | "forwarded"
    | "already_registered"
    | "in_progress"
    | "missing_identity"
    | "failed"
    | null;
  wirexUserId: string | null;
  message: string;
  /**
   * False when the link is saved but its audit entry could not be settled;
   * `message` then says so. Missing from servers that predate it.
   */
  auditRecorded?: boolean;
}

/**
 * Waiting on Wirex: users we registered with Wirex (their Sumsub check passed)
 * who still have no decision. Wirex can post its first update before our
 * registration is saved; one lost that way leaves a user waiting on an update
 * Wirex never resends. Same layered settings as RTF.
 */
export type WirexRecheckSetting = RainRtfSetting;

export interface WirexRecheckResolved {
  /** Whole minutes since registration before a user is listed. */
  waitingAfterMinutes: number;
  /** The most users the list shows. */
  listLimit: number;
}

/** A Wirex update that arrived before the registration was saved, held for it. */
export interface WirexHeldUpdate {
  verificationStatus: string;
  receivedAt: string | null;
}

/** One user registered with Wirex and still waiting on its decision. */
export interface WirexWaitingUser {
  userId: string;
  username: string | null;
  rowId: string;
  wirexUserId: string;
  kycStatus: string | null;
  wirexVerificationStatus: string | null;
  registeredAt: string | null;
  /** The row predates the registration time being kept: this is when the row was created. */
  registeredAtEstimated: boolean;
  waitingMinutes: number | null;
  /** The app shows them "verify your identity" though their check passed. */
  sendsUserBackToVerify: boolean;
  heldUpdate: WirexHeldUpdate | null;
}

export interface WirexRecheckConfig {
  settings: WirexRecheckSetting[];
  resolved: WirexRecheckResolved;
  waiting: WirexWaitingUser[];
  /**
   * On a save's answer only: false when the edit was saved but its audit
   * entry could not be written; `warning` then says so. Missing from servers
   * that predate it.
   */
  auditRecorded?: boolean;
  /** On a save's answer only: what the admin should act on; null when nothing. */
  warning?: string | null;
}

/** A whole number sets it; null hands it back to the environment. */
export interface UpdateWirexRecheckConfig {
  waitingAfterMinutes?: number | null;
  listLimit?: number | null;
}

/** Preview of a Wirex re-check: Wirex's answer read live, and what confirming does. */
export interface WirexRecheckPreview {
  userId: string;
  username: string | null;
  row: {
    rowId: string;
    wirexUserId: string;
    kycStatus: string | null;
    wirexVerificationStatus: string | null;
    registeredAt: string | null;
    registeredAtEstimated: boolean;
    heldUpdate: WirexHeldUpdate | null;
  } | null;
  /** Ids and statuses only; Wirex's personal data is not passed on. */
  wirex: {
    verificationStatus: string | null;
    userStatus: string | null;
    /** Each verification level, as `type: status`. */
    levels: string[];
  } | null;
  kycStatusAfter: string | null;
  wirexVerificationStatusAfter: string | null;
  changes: boolean;
  notifiesUser: boolean;
  /** Our record holds a decision that Wirex no longer reports; it is kept. */
  keepsRecordedDecision?: boolean;
  summary: string;
  blocker: string | null;
  previewToken: string | null;
}

export interface WirexRecheckResult {
  userId: string;
  changed: boolean;
  kycStatus: string | null;
  wirexVerificationStatus: string | null;
  /**
   * Whether the decision push was handed to the notifications service: not
   * that it reached the user's phone.
   */
  notifiedUser: boolean;
  /** False when the audit entry could not be written; the message says so. */
  auditRecorded?: boolean;
  message: string;
}

/**
 * Config → General → Wirex questionnaire: Wirex's KYC questionnaire
 * (`onboarding_survey_baas_v1` today). Same layered settings as RTF, plus how
 * the dashboard edits each one.
 */
export type WirexQuestionnaireSettingKind =
  | "switch"
  | "date"
  | "integer"
  | "text"
  | "longText"
  | "statuses";

export type WirexQuestionnaireSettingGroup =
  | "rollout"
  | "app"
  | "delivery"
  | "reminders";

export interface WirexQuestionnaireSetting extends RainRtfSetting {
  group: WirexQuestionnaireSettingGroup;
  kind: WirexQuestionnaireSettingKind;
  /** Bounds of an integer setting. */
  min?: number;
  max?: number;
  /** Choices of a `statuses` setting. */
  options?: string[];
  /** Longest a `text` or `longText` setting may be. */
  maxLength?: number;
}

export interface WirexQuestionnaireCondition {
  sectionId: string;
  itemId: string;
  operator: "equals" | "notEquals";
  value: string;
  raw: string;
}

export interface WirexQuestionnaireItem {
  id: string;
  title: string;
  description: string;
  placeholder: string;
  type: "select" | "selectDropdown" | "multiSelect" | "text" | "textArea";
  required: boolean;
  condition: WirexQuestionnaireCondition | null;
  options: Array<{ value: string; title: string }>;
}

export interface WirexQuestionnaireSection {
  id: string;
  title: string;
  description: string;
  condition: WirexQuestionnaireCondition | null;
  items: WirexQuestionnaireItem[];
}

export interface WirexQuestionnaireDefinition {
  id: string;
  title: string;
  sections: WirexQuestionnaireSection[];
}

export type WirexQuestionnaireSubmissionStatus =
  | "awaiting"
  | "pending"
  | "submitted"
  | "failed";

/** The settings in force, after the database → environment → default layering. */
export interface WirexQuestionnaireResolvedSettings {
  enabled: boolean;
  autoSubmit: boolean;
  promptEnabled: boolean;
  dismissible: boolean;
  targetStatuses: string[];
  mandatoryFrom: string | null;
  graceDays: number | null;
  /** YYYY-MM-DD: the mandatory date plus the grace days. */
  deadline: string | null;
  promptTitle: string;
  promptBody: string;
  textMaxLength: number;
  autoRetryEnabled: boolean;
  maxAttempts: number;
  retryDelayMinutes: number;
  batchSize: number;
  remindersEnabled: boolean;
  reminderIntervalDays: number;
  reminderMaxCount: number;
  reminderTitle: string;
  reminderBody: string;
}

export interface WirexQuestionnaireOverview {
  settings: {
    settings: WirexQuestionnaireSetting[];
    resolved: WirexQuestionnaireResolvedSettings;
  };
  definition: {
    questionnaire: WirexQuestionnaireDefinition | null;
    hash: string | null;
    updatedAt: string | null;
    error: string | null;
  };
  stats: {
    counts: Record<WirexQuestionnaireSubmissionStatus, number>;
    /** Users in the target statuses with no answers on record. */
    outstanding: number;
    /** What "Retry failed" would send. */
    retryable: number;
  } | null;
  /** What stops the settings from taking effect, in plain words. */
  readiness: string[];
  copyPreview: {
    promptTitle: string;
    promptBody: string;
    reminderTitle: string;
    reminderBody: string;
  };
}

/** Settings by name; null clears a stored value. */
export interface UpdateWirexQuestionnaireSettings {
  values: Record<string, string | null>;
}

export type WirexQuestionnaireDefinitionSource =
  | { source: "json"; json: string }
  | { source: "sumsub"; questionnaireId: string };

export interface WirexQuestionnaireDefinitionPreview {
  source: "json" | "sumsub";
  sourceLabel: string;
  definition: WirexQuestionnaireDefinition | null;
  hash: string | null;
  errors: string[];
  warnings: string[];
  changes: Array<{ field: string; from: string; to: string }>;
  summary: {
    sections: number;
    items: number;
    required: number;
    conditional: number;
  } | null;
  current: { id: string; hash: string; updatedAt: string | null } | null;
  expectedWriteId: string | null;
}

export type WirexQuestionnaireAction = "retry" | "backfill" | "reminders";

export interface WirexQuestionnaireActionPreview {
  action: WirexQuestionnaireAction;
  count: number;
  batchSize: number;
  willProcess: number;
  blockers: string[];
  push?: { title: string; body: string };
}

export interface WirexQuestionnaireActionResult {
  action: WirexQuestionnaireAction;
  processed: number;
  outcomes: Record<string, number>;
  remaining: number;
}

export interface WirexQuestionnaireSubmission {
  id: string;
  userId: string;
  status: WirexQuestionnaireSubmissionStatus;
  source: "app" | "sumsub" | null;
  attempts: number;
  lastError: { status?: number; reason?: string; message?: string } | null;
  lastAttemptAt: string | null;
  submittedAt: string | null;
  remindersSent: number;
  lastReminderAt: string | null;
  lastAdminAction: { by: string; action: string; at: string } | null;
  updatedAt: string;
}

export interface WirexQuestionnaireSubmissionPage {
  items: WirexQuestionnaireSubmission[];
  total: number;
  page: number;
  pageSize: number;
}

/** One user's Rain sunset, for the user page's card tab. */
export interface UserRainSunsetState {
  /** Holds a Rain card, or a Rain verification that can no longer lead to one. */
  affected: boolean;
  /** Can move to Wirex now (Wirex serves their country, move open). */
  canMigrate: boolean;
  country: string | null;
  countryServedByWirex: boolean;
  hasRainCard: boolean;
  hasWirexCard: boolean;
  /** Moved: their Rain card was retired. */
  retired: boolean;
  retiredAt: string | null;
  /**
   * Moved to a Wirex card, but Wirex has no bank account for them (Wirex only
   * issues EUR IBANs, in SEPA countries), so their Rain virtual account stays
   * open. Optional: older backends do not send it.
   */
  rainVirtualAccountKept?: boolean;
  /** Their Sumsub check for the move, once started. */
  migration: {
    startedAt: string | null;
    kycStatus: string | null;
    sumsubReviewStatus: string | null;
    sumsubReviewAnswer: string | null;
    wirexUserId: string | null;
    wirexVerificationStatus: string | null;
  } | null;
  rainCards: Array<{
    cardId: string;
    status: string;
    retiredAt: string | null;
    cancelledAt: string | null;
    /** Last error cancelling at Rain; the sweep retries every 30 minutes. */
    cancelError: string | null;
    /**
     * The bulk cancel run that closed it, when the sunset closed it without a
     * move to Wirex. Optional: older backends do not send it.
     */
    bulkCancelRunId?: string | null;
  }>;
}

/**
 * Rain sunset bulk cancel: an admin previews the Rain cards still held and
 * what each holds, then confirms closing them at Rain.
 */
export type RainSunsetBulkCancelRunStatus =
  | "previewing"
  | "ready"
  | "cancelling"
  | "completed"
  | "stopped"
  | "discarded";

/** Every previewed card, or only those holding $1 or less. */
export type RainSunsetBulkCancelMode = "all" | "low_balance";

export interface RainSunsetBulkCancelResults {
  /** Cards the confirmed mode selects. */
  selected: number;
  cancelled: number;
  /** Rain had already closed them; our records now say so too. */
  alreadyCancelled: number;
  /** Low-balance mode: held more than $1 when re-read just before closing. */
  skippedBalance: number;
  /** Low-balance mode: the balance could not be re-read, so the card stays. */
  skippedUnreadable: number;
  /** Moved to Wirex or closed by support since the preview. */
  skippedNotHeld: number;
  failed: number;
  /** Selected but never reached (the run was stopped). */
  notProcessed: number;
}

export interface RainSunsetBulkCancelRun {
  id: string;
  status: RainSunsetBulkCancelRunStatus;
  mode: RainSunsetBulkCancelMode | null;
  /** The low-balance limit the preview grouped against, in USD. */
  maxBalanceUsd: number;
  createdBy: string;
  createdAt: string;
  previewFinishedAt: string | null;
  /** A ready preview can be confirmed until then. */
  previewExpiresAt: string | null;
  confirmedBy: string | null;
  confirmedAt: string | null;
  stoppedBy: string | null;
  stoppedAt: string | null;
  finishedAt: string | null;
  preview: {
    cards: number;
    users: number;
    /** Cards whose balance has been read (or found unreadable). */
    read: number;
    low: { cards: number; balanceUsd: number };
    high: { cards: number; balanceUsd: number };
    unknown: { cards: number };
    migrationStarted: number;
    accountDeleted: number;
  };
  /** Null until confirmed. */
  execution: (RainSunsetBulkCancelResults & { processed: number }) | null;
}

export interface RainSunsetBulkCancelRunSummary {
  id: string;
  status: RainSunsetBulkCancelRunStatus;
  mode: RainSunsetBulkCancelMode | null;
  createdBy: string;
  createdAt: string;
  confirmedBy: string | null;
  finishedAt: string | null;
  results: RainSunsetBulkCancelResults | null;
}

export interface RainSunsetBulkCancelOverview {
  run: RainSunsetBulkCancelRun | null;
  recentRuns: RainSunsetBulkCancelRunSummary[];
}

export type RainSunsetBalanceBucket = "low" | "high" | "unknown";

export type RainSunsetBulkCancelOutcome =
  | "cancelled"
  | "already_cancelled"
  | "skipped_balance"
  | "skipped_unreadable"
  | "skipped_not_held"
  | "failed";

/** One card in a bulk cancel run. */
export interface RainSunsetBulkCancelItem {
  cardId: string;
  userId: string;
  username: string | null;
  email: string | null;
  country: string | null;
  /** The account was closed in the app; the card was still open at Rain. */
  accountDeleted: boolean;
  /** Started the move to Wirex (a Wirex application exists). */
  migrationStarted: boolean;
  cardStatus: string;
  cardCreatedAt: string | null;
  /** Null until the preview has read it. */
  bucket: RainSunsetBalanceBucket | null;
  /** What the holder can withdraw now. */
  balanceUsd: number | null;
  totalCollateralUsd: number | null;
  spendingPowerUsd: number | null;
  balanceError: string | null;
  /** Null until a confirmed run processed it. */
  outcome: RainSunsetBulkCancelOutcome | null;
  /** The balance re-read just before closing (low-balance mode). */
  outcomeBalanceUsd: number | null;
  outcomeError: string | null;
  processedAt: string | null;
}

export type RainSunsetBulkCancelItemFilter =
  | "all"
  | "low"
  | "high"
  | "unknown"
  | "unread"
  | "cancelled"
  | "skipped"
  | "failed"
  | "kept";

export interface RainSunsetBulkCancelItemPage {
  items: RainSunsetBulkCancelItem[];
  total: number;
  page: number;
  limit: number;
}

/**
 * An edit to the Real-Time Funding settings.
 *
 * Every field is optional and absent means "leave as is", so the page sends
 * only what changed. An empty string is a distinct instruction: it clears the
 * stored value and hands the setting back to the environment.
 */
export interface UpdateRainRtfConfig {
  /** `null` clears the stored value, as an empty string does for the text
   * fields — `undefined` cannot, since it already means "leave as is". */
  enabled?: boolean | null;
  approveOperator?: boolean | null;
  chainIds?: string;
  operatorSandbox?: string;
  operatorProduction?: string;
  termsUrl?: string;
  tokenOverrides?: RainRtfTokenOverride[];
}

// --- Config → Anti-abuse ---------------------------------------------------

/**
 * A merchant category that earns nothing — from card cashback, from the
 * referral spend target, or both. Mirrors `MerchantCategoryExclusion` in
 * solid-backend's libs/common/src/rewards/reward-exclusions.ts.
 */
export interface MerchantCategoryExclusion {
  /** ISO 18245 code, four digits. */
  code: string;
  /** The category's name, recorded on a withheld cashback row as the reason. */
  label: string;
  cashback: boolean;
  referral: boolean;
}

/**
 * A merchant, by name, that earns nothing whatever category it arrives under.
 * Matched as a case-insensitive substring; `*` stands for any run of
 * characters, so `weixin*scan` matches "WEIXIN*SCAN QR CODE".
 */
export interface MerchantNameExclusion {
  pattern: string;
  /** Why it is on the list, for the next operator to read. */
  label?: string;
  cashback: boolean;
  referral: boolean;
}

/**
 * A merchant, by name, that earns under a category code that otherwise does
 * not — per programme. The same shape as an exclusion, read the other way: it
 * lifts a category exclusion only, never a name exclusion.
 */
export type MerchantNameAllowance = MerchantNameExclusion;

export interface MerchantExclusionConfig {
  /** Master switch: off pays cashback on every category. */
  cashbackEnabled: boolean;
  /** Master switch: off counts every purchase toward the referral target. */
  referralEnabled: boolean;
  categories: MerchantCategoryExclusion[];
  merchants: MerchantNameExclusion[];
  /** Always-eligible merchants. Absent from a backend that predates them. */
  allowedMerchants?: MerchantNameAllowance[];
}

/** What a purchase must be to count toward the referral target. */
export interface ReferralSpendRuleSettings {
  minPurchaseUsd: number;
  minMerchantSpendUsd: number;
  activityCheckEnabled: boolean;
  activityMinPurchaseUsd: number;
  /**
   * Hold a reward for review — instead of voiding it before payout or clawing
   * it back after — when its spend falls under the bar with no refund on any
   * of the friend's cards to explain it. Absent from a backend that predates it.
   */
  holdUnexplainedSpendDrops?: boolean;
}

export interface AntiAbuseConfig {
  merchantExclusions: MerchantExclusionConfig;
  referralRules: ReferralSpendRuleSettings;
  /**
   * Email domains new accounts may not sign up with, lower-cased. A listed
   * domain also covers its subdomains. Absent from a backend that predates it.
   */
  blockedEmailDomains?: string[];
  defaults: {
    merchantExclusions: MerchantExclusionConfig;
    referralRules: ReferralSpendRuleSettings;
    blockedEmailDomains?: string[];
  };
  lastUpdate: { at: string; by: string | null } | null;
}

/** An edit: absent leaves a setting as is; a list replaces the stored list whole. */
export interface UpdateAntiAbuseConfig {
  cashbackEnabled?: boolean;
  referralEnabled?: boolean;
  categories?: MerchantCategoryExclusion[];
  merchants?: MerchantNameExclusion[];
  allowedMerchants?: MerchantNameAllowance[];
  referralRules?: Partial<ReferralSpendRuleSettings>;
  blockedEmailDomains?: string[];
}

export interface MerchantExclusionPreview {
  days: number;
  transactions: number;
  usd: number;
  customers: number;
  merchants: Array<{
    merchantName: string;
    merchantCategoryCode: string | null;
    transactions: number;
    usd: number;
  }>;
  truncated: boolean;
}

export interface RewardExclusionMatch {
  kind: "category" | "merchant";
  value: string;
  description: string;
}

export interface MerchantExclusionCheck {
  cashback: RewardExclusionMatch | null;
  referral: RewardExclusionMatch | null;
  /**
   * The always-eligible pattern the merchant matches per programme, or null.
   * Absent from a backend that predates the list.
   */
  allowedBy?: { cashback: string | null; referral: string | null };
}

/**
 * A failure the app showed a user, as accounts-service recorded it
 * (`clientErrors`), keyed by the Ref on their screen.
 */
export interface ClientErrorReport {
  id: string;
  /** 8 uppercase hex characters, no hyphen (`9C1B4F2A`). */
  ref: string;
  /** Full GlitchTip event ID. */
  eventId: string;
  /** The failing API call's request ID, when one of ours failed. */
  requestId?: string;
  userId?: string;
  /** What the user was doing, e.g. `move_to_card`. */
  action: string;
  /** Stable cause, e.g. `PAYMASTER_REJECTED`, `HTTP_502`. */
  code: string;
  /** Cause family, e.g. `blockchain`, `server`, `offline`. */
  kind: string;
  /** Where it was shown: `sheet`, `toast`, `inline` or `screen`. */
  surface: string;
  /** What the user read. */
  title: string;
  body?: string;
  /** Sanitized technical cause. */
  message?: string;
  httpStatus?: number;
  /** True when the app knew no transaction left the device. */
  nothingSent?: boolean;
  platform?: string;
  appVersion?: string;
  route?: string;
  details?: { amount?: string; token?: string; network?: string };
  occurredAt: string;
  createdAt: string;
}

/** A lookup match, with just enough of its user to tell matches apart. */
export interface ClientErrorMatch extends ClientErrorReport {
  user?: { id: string; username?: string; email?: string };
}

// --- Config → Internal team ------------------------------------------------

/**
 * One person on the internal team — Solid staff or a tester — joined to their
 * account. Removal is soft: a removed member keeps their row with `enabled:
 * false`, so who took them off, and why, stays answerable.
 */
export interface InternalTeamMember {
  userId: string;
  enabled: boolean;
  /** Absent when the user no longer exists. */
  username?: string;
  email?: string;
  country?: string;
  userExists: boolean;
  /** What this member gets — see {@link InternalTeamFeatureKey}. */
  features: InternalTeamFeatureKey[];
  note?: string;
  /** The admin's email, or `system` for the one-time import. */
  addedBy?: string;
  /** `imported` was carried over from the list that used to be hardcoded. */
  source: "imported" | "admin";
  removedBy?: string;
  removedReason?: string;
  /** ISO timestamps. */
  removedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface InternalTeamRoster {
  /** Active first, then removed; newest first within each. */
  members: InternalTeamMember[];
  /** Whether the Wirex EUR account is staged to the team in this environment. */
  virtualAccountTeamOnly: boolean;
  /** Every feature a member can be given, in display order. */
  features: InternalTeamFeature[];
}

/**
 * A team-only rollout an internal team member can be given. Membership alone
 * only makes someone internal (internal notifications, no card-waitlist
 * emails); each of these is assigned per member.
 */
export type InternalTeamFeatureKey =
  | "wirex_virtual_account"
  | "spend_modes"
  | "deposit_tokens"
  | "ai_api"
  | "referral_v4"
  | "wallet_topup"
  | "tier_balance_route"
  | "cashback_bands"
  | "cashback_asset"
  | "cashback_purchase_limit";

export interface InternalTeamFeature {
  key: InternalTeamFeatureKey;
  label: string;
  description: string;
  /**
   * Whether the rollout is still staged to the team in this environment. When
   * it is not, everyone has the feature and the tag changes nothing.
   */
  teamOnly: boolean;
}

// --- Config → Tokens --------------------------------------------------------

/**
 * One row of the `swaptokens` list: a token on one chain. The list decides
 * what the app's swap picker, wallet and activity feed show, and — unless the
 * row is swap-only — which tokens a minted deposit address accepts.
 */
export interface ListedToken {
  id: string;
  name: string;
  /** Lowercase, or checksummed on rows written straight to the collection. */
  address: string;
  symbol: string;
  decimals: number;
  chainId: number;
  logoURI?: string;
  /** Shown in the app. Off hides it without deleting the row. */
  isActive: boolean;
  /** Pinned to the top of the swap picker. */
  isFeatured: boolean;
  /** Lower comes first, after the featured tokens. */
  displayOrder: number;
  /** Merges this token's balances across chains in the wallet, e.g. `usdc`. */
  commonId?: string;
  /** The CoinGecko coin id the app prices it by when nothing else has a price. */
  tokenId?: string;
  /** Not accepted on a minted deposit address; listed for swapping only. */
  swapOnly: boolean;
  /** Whether the app's deposit screen offers it on this chain. */
  depositOffered: boolean;
  createdBy?: string;
  updatedBy?: string;
  /** ISO timestamps. */
  createdAt?: string;
  updatedAt?: string;
}

/** What a new row would be filled in with, read on chain or from the deposit tables. */
export interface TokenDraft {
  chainId: number;
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  logoURI?: string;
  commonId?: string;
  tokenId?: string;
  swapOnly: boolean;
}

/** A token the deposit screen offers that the list has no row for. */
export interface MissingDepositToken extends TokenDraft {
  /** `chainId:address`, lowercased. */
  key: string;
  /** `deposit_address`: a minted deposit address accepts it. `wallet`: sent straight to the Safe. */
  route: "deposit_address" | "wallet";
}

export interface TokenChain {
  chainId: number;
  name: string;
  explorerUrl?: string;
}

export interface TokenCatalogue {
  tokens: ListedToken[];
  chains: TokenChain[];
  missingDepositTokens: MissingDepositToken[];
}

/** `GET /tokens/lookup`: the row a contract already has, or the draft of a new one. */
export interface TokenLookup {
  existing: ListedToken | null;
  draft: TokenDraft | null;
}

export interface NewListedToken extends TokenDraft {
  isActive?: boolean;
  isFeatured?: boolean;
  displayOrder?: number;
}

/** The fields an edit can change. An empty string clears an optional one. */
export type ListedTokenChanges = Partial<
  Pick<
    ListedToken,
    | "name"
    | "symbol"
    | "logoURI"
    | "isActive"
    | "isFeatured"
    | "displayOrder"
    | "commonId"
    | "tokenId"
    | "swapOnly"
  >
>;

/**
 * Funds in a user's Safe on networks the app does not run on (someone sent to
 * their Solid address on Plasma), from `GET /admin/v1/users/:id/safe-recovery`.
 * The user moves them back from the app's Rescue tokens screen with their
 * passkey; the Safe Recovery Relayer sends the transaction and pays its gas.
 */
export type SafeRecoveryStatus =
  | "awaiting_signature"
  | "submitting"
  | "submitted"
  | "succeeded"
  | "failed"
  | "expired";

export interface SafeRecoveryView {
  id: string;
  chainId: number;
  network: string;
  tokenAddress: string;
  symbol: string;
  decimals: number;
  /** Base units. */
  amount: string;
  amountFormatted: string;
  /** The user's rhino.fi address on that network, paying their Safe on Base. */
  destinationAddress: string;
  status: SafeRecoveryStatus;
  transactionHash?: string;
  explorerUrl?: string;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SafeRecoveryBalance {
  chainId: number;
  network: string;
  safeAddress: string;
  tokenAddress: string;
  symbol: string;
  decimals: number;
  amount: string;
  amountFormatted: string;
  recovery?: SafeRecoveryView;
}

/** A balance that could not be read just now: not known to be empty. */
export interface SafeRecoveryUnreadable {
  chainId: number;
  network: string;
  tokenAddress: string;
  symbol: string;
}

export interface SafeRecoveryNetworkStatus {
  chainId: number;
  name: string;
  nativeSymbol: string;
  explorerUrl: string;
  /** The relayer's gas balance there; absent when it could not be read. */
  relayerBalance?: string;
}

export interface SafeRecoveryAdminUser {
  /** False when switched off or the relayer key is not set. */
  enabled: boolean;
  relayerAddress?: string;
  safeAddress?: string;
  networks: SafeRecoveryNetworkStatus[];
  balances: SafeRecoveryBalance[];
  /**
   * Balances that could not be read, so are missing from `balances` for that
   * reason rather than for being empty. Absent from older backends.
   */
  unavailableBalances?: SafeRecoveryUnreadable[];
  recoveries: SafeRecoveryView[];
  /** Path in the app where the user moves the funds. */
  appPath: string;
}

/**
 * Config → Sign-in codes: the email codes Turnkey sends for signup, passkey
 * recovery and email changes. Same layered settings as Rain RTF: the dashboard
 * value, then the deployment's environment, then the published default.
 */
export type TurnkeyOtpSettingSource = "database" | "environment" | "default";

/** The flows that send a code. `generic` is an in-app email change. */
export type TurnkeyOtpFlow = "signup" | "recovery" | "generic";

export type TurnkeyOtpSettingField =
  | "plaintextBridgeEnabled"
  | "codeSeconds"
  | "recoverySessionProfileId"
  | "recoverySessionSeconds"
  | "verificationTokenSeconds"
  | "appName"
  | "logoUrl"
  | "templateId";

export type TurnkeyOtpSettingKind = "switch" | "text" | "seconds" | "url";

export interface TurnkeyOtpSetting {
  /** The environment variable that sets it outside the dashboard. */
  name: string;
  configKey: string;
  field: TurnkeyOtpSettingField;
  kind: TurnkeyOtpSettingKind;
  label: string;
  description: string;
  stored: string | null;
  environment: string | null;
  publishedDefault: string | null;
  effective: string;
  source: TurnkeyOtpSettingSource;
  /** Bounds for `seconds` settings. */
  min?: number;
  max?: number;
}

export interface TurnkeyOtpSettings {
  plaintextBridgeEnabled: boolean;
  codeSeconds: number;
  recoverySessionProfileId: string | null;
  recoverySessionSeconds: number;
  verificationTokenSeconds: number;
  appName: string;
  logoUrl: string;
  templateId: string | null;
}

/**
 * How codes reached Turnkey: `encrypted` on the device (current builds),
 * `bridged` sent as typed by an older build and encrypted by the server, or
 * `refused` sent as typed while the bridge was off.
 */
export interface TurnkeyOtpUsageCounts {
  encrypted: number;
  bridged: number;
  refused: number;
}

export interface TurnkeyOtpUsage {
  days: number;
  /**
   * False when the server could not read the counts: they are all zero then
   * and mean "unknown", not "none". Missing on servers that predate the flag.
   */
  available?: boolean;
  totals: TurnkeyOtpUsageCounts;
  byFlow: Record<TurnkeyOtpFlow, TurnkeyOtpUsageCounts>;
  /** One row per UTC day, oldest first, including days with no codes. */
  byDay: Array<TurnkeyOtpUsageCounts & { day: string }>;
}

export interface TurnkeyOtpConfig {
  settings: TurnkeyOtpSetting[];
  resolved: TurnkeyOtpSettings;
  usage: TurnkeyOtpUsage;
}

/**
 * An edit. A missing field is left as it is; `null` clears the stored value
 * and hands the setting back to the environment.
 */
export interface UpdateTurnkeyOtpSettings {
  plaintextBridgeEnabled?: boolean | null;
  codeSeconds?: number | null;
  recoverySessionProfileId?: string | null;
  recoverySessionSeconds?: number | null;
  verificationTokenSeconds?: number | null;
  appName?: string | null;
  logoUrl?: string | null;
  templateId?: string | null;
}

export interface TurnkeyOtpSettingChange {
  field: TurnkeyOtpSettingField;
  label: string;
  from: string;
  fromSource: TurnkeyOtpSettingSource;
  to: string;
  toSource: TurnkeyOtpSettingSource;
}

export interface TurnkeyOtpWarning {
  field: TurnkeyOtpSettingField;
  /** `critical` asks for a second look before saving. */
  level: "info" | "warning" | "critical";
  message: string;
}

/** What saving an edit would do, without saving it. */
export interface TurnkeyOtpPreview {
  changes: TurnkeyOtpSettingChange[];
  warnings: TurnkeyOtpWarning[];
  resolvedAfter: TurnkeyOtpSettings;
  usage: TurnkeyOtpUsage;
}

/** A Wirex bank account's status, as Wirex reports it. */
export type WirexBankAccountStatus =
  | "Pending"
  | "Active"
  | "Failed"
  | "Blocked"
  | "Closed";

/** One Wirex bank account, as last read from Wirex. */
export interface WirexBankAccountAdminView {
  /** Wirex's rail: `Sepa` (EUR IBAN), `Ach` (USD), … */
  accountType: string;
  currency: string;
  /** A Wirex status; a string so a status Wirex adds still shows. */
  status: WirexBankAccountStatus | string;
  /** What the status was before its last change, if it changed. */
  previousStatus?: string;
  /** Whether the account has the details to receive money. */
  canReceive: boolean;
  /** Last four of the IBAN or account number; never the whole thing. */
  last4?: string;
  wirexAccountId: string;
  /** When Wirex was last asked about this account. */
  statusCheckedAt?: string;
  /** When the status last changed (or the account was first seen). */
  statusChangedAt?: string;
  createdAt?: string;
}

export type WirexBankAccountWatchReason = "kyc_approved" | "activation";

export type WirexBankAccountWatchState =
  | "polling"
  | "awaiting_provider"
  | "done"
  | "failed"
  | "ended"
  | "needs_user"
  | "unavailable"
  | "not_routed"
  | "expired";

/**
 * A rail being read from Wirex until it gives a final answer: after KYC
 * approval (SEPA) or after the user asked for the account.
 */
export interface WirexBankAccountWatchAdminView {
  accountType: string;
  reason: WirexBankAccountWatchReason | string;
  state: WirexBankAccountWatchState | string;
  startedAt?: string;
  /** The watch gives up after this. */
  deadline?: string;
  nextCheckAt?: string;
  attempts: number;
  lastCheckedAt?: string;
  lastAccountStatus?: string;
  lastCapabilityStatus?: string;
  lastError?: string;
  finishedAt?: string;
}

/** What `users/:id/wirex-bank-accounts` returns. */
export interface WirexBankAccountsAdminState {
  userId: string;
  accounts: WirexBankAccountAdminView[];
  watches: WirexBankAccountWatchAdminView[];
}

/** What `users/:id/wirex-bank-accounts/refresh` returns. */
export interface WirexBankAccountsAdminRefresh {
  /** Whether Wirex could be read. */
  ok: boolean;
  /** Why not, when it could not. */
  error?: string;
  /** Whether Wirex serves this user's virtual account today. */
  routed?: boolean;
  /** How many accounts Wirex listed. */
  listed?: number;
  state: WirexBankAccountsAdminState;
}

// ─── Dormant Wirex cards (Config → General → Dormant cards) ─────────────────

export type DormantCardCancelRunStatus =
  | "previewing"
  | "ready"
  | "cancelling"
  | "completed"
  | "stopped"
  | "discarded";

/** Why a previewed card is kept open. */
export type DormantCardKeepReason =
  | "recent_purchase"
  | "recent_app_open"
  | "balance"
  | "credit"
  | "run_limit";

export type DormantCardDecision = "close" | "keep";

/** What closing a picked card came to. */
export type DormantCardCancelOutcome =
  | "closed"
  | "already_closed"
  | "kept_on_recheck"
  | "skipped_changed"
  | "failed";

/** The dormant card settings as they resolve (database, environment, default). */
export interface DormantCardCancelSettings {
  inactiveDays: number;
  minCardAgeDays: number;
  recentAppOpenDays: number;
  keepWithBalance: boolean;
  keepMinBalanceUsd: number;
  keepWithCredit: boolean;
  includeFrozen: boolean;
  maxCardsPerRun: number;
  previewMaxAgeHours: number;
  concurrency: number;
  batchPauseMs: number;
  notifyUser: boolean;
  notifyTitle: string;
  notifyBody: string;
  appMessage: string;
}

export type DormantCardCancelField = keyof DormantCardCancelSettings;

/** One dormant card setting, with every layer it could come from. */
export interface DormantCardCancelSetting extends RainRtfSetting {
  field: DormantCardCancelField;
  kind: "number" | "boolean" | "text";
  /** Selection is frozen on a run at preview; pace and message apply live. */
  group: "selection" | "pace" | "message";
  min?: number;
  max?: number;
  maxLength?: number;
}

/** An edit, by field: a field left out stays; `null` hands it back. */
export type UpdateDormantCardCancelConfig = Partial<
  Record<DormantCardCancelField, number | boolean | string | null>
>;

/** The selection a run was previewed with, kept for its whole life. */
export type DormantCardCancelCriteria = Omit<
  DormantCardCancelSettings,
  "concurrency" | "batchPauseMs" | "appMessage"
>;

export interface DormantCardCancelResults {
  closed: number;
  alreadyClosed: number;
  keptOnRecheck: number;
  skippedChanged: number;
  failed: number;
  /** Picked cards with no outcome yet. */
  pending: number;
}

export interface DormantCardCancelRun {
  id: string;
  status: DormantCardCancelRunStatus;
  criteria: DormantCardCancelCriteria;
  cutoffs: {
    asOf: string;
    inactiveSince: string;
    issuedBefore: string;
    appOpenSince: string | null;
  };
  createdBy: string;
  createdAt: string;
  previewFinishedAt: string | null;
  previewExpiresAt: string | null;
  confirmedBy: string | null;
  confirmedAt: string | null;
  stoppedBy: string | null;
  stoppedAt: string | null;
  finishedAt: string | null;
  preview: {
    scanned: number;
    tooNew: number | null;
    toClose: number;
    users: number;
    kept: Record<DormantCardKeepReason, number>;
  };
  execution: (DormantCardCancelResults & { processed: number }) | null;
}

export interface DormantCardCancelRunSummary {
  id: string;
  status: DormantCardCancelRunStatus;
  createdBy: string;
  createdAt: string;
  confirmedBy: string | null;
  finishedAt: string | null;
  toClose: number;
  results: DormantCardCancelResults | null;
}

export interface DormantCardCancelOverview {
  settings: DormantCardCancelSetting[];
  resolved: DormantCardCancelSettings;
  run: DormantCardCancelRun | null;
  recentRuns: DormantCardCancelRunSummary[];
}

export interface DormantCardCancelSettingChange {
  field: DormantCardCancelField;
  label: string;
  before: string;
  after: string;
  cleared: boolean;
}

export interface DormantCardCancelSettingsPreview {
  changes: DormantCardCancelSettingChange[];
  before: DormantCardCancelSettings;
  after: DormantCardCancelSettings;
  notes: string[];
  previewToken: string;
}

export interface DormantCardCancelSettingsSaved extends DormantCardCancelOverview {
  auditRecorded: boolean;
  warning: string | null;
}

export type DormantCardCancelItemFilter =
  | "all"
  | "close"
  | "kept"
  | "closed"
  | "pending"
  | "skipped"
  | "failed";

export interface DormantCardCancelItem {
  id: string;
  cardId: string;
  userId: string;
  username: string | null;
  email: string | null;
  accountDeleted: boolean;
  cardStatus: string;
  cardCreatedAt: string | null;
  lastPurchaseAt: string | null;
  lastAppOpenAt: string | null;
  balanceUsd: number | null;
  creditUsd: number | null;
  decision: DormantCardDecision;
  keepReason: DormantCardKeepReason | null;
  outcome: DormantCardCancelOutcome | null;
  outcomeError: string | null;
  recheckReason: DormantCardKeepReason | null;
  attempts: number;
  processedAt: string | null;
  notifiedAt: string | null;
}

export interface DormantCardCancelItemPage {
  items: DormantCardCancelItem[];
  total: number;
  page: number;
  limit: number;
}
