/**
 * Mirrors solid-backend libs/common/src/types/liquidation.types.ts.
 *
 * Admin → Treasury → Liquidations: every card credit loan on the cash cores
 * (Fuse v2, Base v2, Base v3), its health, its grace clock, what a
 * liquidation of it would take, and the proposals made to the Liquidation
 * Safe.
 *
 * Amounts: USD figures are integer strings in micro-dollars (6 decimals), as
 * the cash module reports them. Token amounts are integer strings in the
 * token's smallest unit. Health factors and thresholds are WAD (1e18) strings.
 */

/**
 * Where a loan stands, from the cash module's own rules plus Solid's policy
 * (see the liquidation spec):
 *
 *  - `healthy`: health 1.05 or above.
 *  - `caution`: 1.00 to 1.05; the user is warned.
 *  - `below-line`: under 1.00 with no grace stamp. Nothing can be sold until
 *    someone calls `pokeHealth`; the keeper does that within one cycle.
 *  - `in-grace`: under 1.00, stamped, the 24 hours not yet over.
 *  - `liquidatable`: the core would accept a liquidation now.
 *  - `blocked`: under 1.00, but the core refuses (paused, or a price is unusable).
 *  - `bad-debt`: debt with no locked collateral left; needs a write-off.
 */
export type LiquidationState =
  | "healthy"
  | "caution"
  | "below-line"
  | "in-grace"
  | "liquidatable"
  | "blocked"
  | "bad-debt";

export type CashCoreVersion = "v2" | "v3";

export interface LiquidationCoreView {
  /** Stable key: `fuse-v2`, `base-v2`, `base-v3`. */
  key: string;
  label: string;
  chainId: number;
  version: CashCoreVersion;
  moduleAddress: string;
  liquidationsPaused: boolean | null;
  totalDebtUsd: string | null;
  /** Safes that have ever borrowed on this core. */
  borrowerCount: number;
  /** Safes with debt now. */
  openLoanCount: number;
  lastIndexedBlock: number | null;
  /** When the last full read of this core finished. */
  readAt: string | null;
  /** The last read's error, if it failed; the positions shown are then older. */
  error: string | null;
  /** The liquidator proposals call on this core, and whether it is wired right. */
  liquidator: LiquidationLiquidatorView;
}

export interface LiquidationLiquidatorView {
  address: string | null;
  /** The stablecoin each liquidation repays with. */
  repayToken: string;
  /** Every check passed: this core's loans can be proposed. */
  ready: boolean;
  /** What stops proposals on this core, in words. */
  problems: string[];
}

/**
 * The Liquidation Safe on one chain: it holds the float (the repay token
 * each batch sends the liquidator) and receives what is seized.
 */
export interface LiquidationSafeView {
  chainId: number;
  address: string | null;
  repayToken: string | null;
  repayTokenSymbol: string | null;
  repayTokenDecimals: number | null;
  /** The Safe's repay-token balance, token units. */
  floatBalance: string | null;
  /** The Safe's on-chain nonce. */
  nonce: number | null;
  error: string | null;
}

export type LiquidationActionStatus =
  "proposed" | "executed" | "replaced" | "failed";

/**
 * One liquidation proposal and what became of it. Kept for good: it is the
 * record of taking a customer's collateral.
 */
export interface LiquidationActionView {
  actionId: string;
  coreKey: string;
  chainId: number;
  safe: string;
  adminEmail: string;
  /** The operator's reason, required when they chose the asset. */
  reason: string | null;
  /** The asset the operator chose to seize first; null for the policy order. */
  collateralOverride: string | null;
  plan: LiquidationPlanView;
  /** Health when proposed, WAD. */
  healthWad: string | null;
  debtUsd: string;
  repayToken: string;
  repayTokenSymbol: string;
  repayTokenDecimals: number;
  /** Repay token sent to the liquidator, token units; what is left is swept back. */
  floatAmount: string;
  liquidator: string;
  liquidationSafe: string;
  nonce: number;
  safeTxHash: string;
  proposalUrl: string | null;
  /** The nonce of the proposal this one replaced, if any. */
  replacedNonce: number | null;
  status: LiquidationActionStatus;
  /** A waiting proposal that would now revert, and why. */
  stale: string | null;
  confirmations: number | null;
  confirmationsRequired: number | null;
  executedTxHash: string | null;
  executedAt: string | null;
  /** What the core actually repaid and seized, from its `Liquidated` events. */
  executed: Array<{
    collateralToken: string;
    symbol: string;
    repaidUsd: string;
    /** Collateral token units. */
    seized: string;
    /** The collateral token's decimals; null or missing when unread. */
    decimals?: number | null;
  }>;
  /** Why it failed or was replaced. */
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LiquidationTokenView {
  address: string;
  symbol: string;
  decimals: number;
  /** Locked (escrowed) in the module. */
  amount: string;
  /** Micro-dollars per whole token, as the module prices it. */
  priceUsd: string;
  usable: boolean;
  inBand: boolean;
  valueUsd: string;
  ltvWad: string;
  liquidationThresholdWad: string;
  liquidationBonusBps: number;
  /** (1 + bonus) × threshold, WAD: the seizure order sorts on this, lowest first. */
  seizeOrderKeyWad: string;
  /** soUSD, soEUR and the stablecoins: they hold their value. */
  steady: boolean;
}

export interface LiquidationPlanCall {
  collateralToken: string;
  symbol: string;
  /** Debt this call repays, micro-dollars. */
  repayUsd: string;
  /** Collateral the core releases, token units. */
  seizedAmount: string;
  seizedValueUsd: string;
  /** The part of the seized value the user pays on top of the debt repaid. */
  bonusUsd: string;
  /** Health after this call, WAD; null when the debt is cleared. */
  healthAfterWad: string | null;
}

export interface LiquidationPlanView {
  /** The health each call aims for, WAD (policy: 1.10). */
  targetHealthWad: string;
  calls: LiquidationPlanCall[];
  totalRepayUsd: string;
  totalBonusUsd: string;
  /** USDC the Liquidation Safe must send, micro-dollars. */
  floatUsd: string;
  healthAfterWad: string | null;
  debtAfterUsd: string;
  /** True when no asset can lift health and the loan is closed instead. */
  windDown: boolean;
  /** Why the plan stopped short of its target, if it did. */
  shortfall: string | null;
}

export interface LiquidationPositionView {
  coreKey: string;
  chainId: number;
  safe: string;
  state: LiquidationState;
  debtUsd: string;
  /** Sum of locked value × threshold: the loan's cover. */
  capacityUsd: string;
  /** Sum of locked value × LTV: its borrowing power. */
  powerUsd: string;
  lockedValueUsd: string;
  /** null when the module reports its no-debt sentinel. */
  healthWad: string | null;
  fullyPriced: boolean;
  /** Unix seconds; 0 when no grace stamp is set. */
  unhealthySince: number;
  /** Unix seconds when grace ends; null with no stamp. */
  graceEndsAt: number | null;
  forcedDebtUsd: string;
  /** Every locked asset holds its value: the full 24 hours always applies. */
  steadyOnly: boolean;
  /** A stamp left over from an earlier dip, on a loan now at 1.0 or above. */
  staleStamp: boolean;
  tokens: LiquidationTokenView[];
  /** Why the core would refuse a liquidation now, in words. */
  blockers: string[];
  /** Only for a loan under 1.0 that has collateral to take. */
  plan: LiquidationPlanView | null;
  lastPoke: { txHash: string; at: string; reason: "start" | "clear" } | null;
  readAt: string;
}

export interface LiquidationOverview {
  checkedAt: string;
  /** Whether the keeper may send `pokeHealth` (LIQUIDATION_ENABLED and a key). */
  keeperEnabled: boolean;
  /** Whether proposals can be made at all (LIQUIDATION_ENABLED and a proposer key). */
  proposalsEnabled: boolean;
  /** Why not, when they cannot. */
  proposalsDisabledReason: string | null;
  cores: LiquidationCoreView[];
  /** The Liquidation Safe on each chain. */
  safes: LiquidationSafeView[];
  /** Loans with debt on the watched cores. Most urgent first. */
  positions: LiquidationPositionView[];
  /** Proposals still waiting, then the most recent others; newest first within each. */
  actions: LiquidationActionView[];
}

/** One loan read live, with every proposal ever made for it. */
export interface LiquidationPositionDetail extends LiquidationPositionView {
  history: LiquidationActionView[];
}

export interface LiquidationProposeResult {
  action: LiquidationActionView;
  /** Set when the proposal stands but its row on the user's audit trail was not written. */
  auditWarning?: string | null;
}

/** GET /admin/v1/liquidations */
export interface LiquidationsView extends LiquidationOverview {
  /** Whether this admin may propose (WITHDRAW_QUEUE_ADMIN_EMAILS). */
  canAct: boolean;
}

/** POST /admin/v1/liquidations/:coreKey/:safe/propose */
export interface ProposeLiquidationBody {
  actionId: string;
  collateralToken?: string;
  reason?: string;
}
