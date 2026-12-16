/**
 * Mirrors solid-backend libs/common/src/types/liquidation.types.ts.
 *
 * Admin → Treasury → Liquidations: every card credit loan on the cash cores
 * (Fuse v2, Base v2, Base v3), its health, its grace clock and what a
 * liquidation of it would take.
 *
 * The solver service watches the cores and answers two signed TCP reads.
 * admins-service signs each call with `ADMIN_LIQUIDATION_SECRET`, which only
 * admins-service and the solver service hold (see `signRelayCall`).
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
  cores: LiquidationCoreView[];
  /** Loans with debt, and stamped loans whose debt is gone. Most urgent first. */
  positions: LiquidationPositionView[];
}

/** GET /admin/v1/liquidations: the overview plus this admin's rights. */
export interface LiquidationsView extends LiquidationOverview {
  /** In WITHDRAW_QUEUE_ADMIN_EMAILS: may propose once proposals exist. */
  canAct: boolean;
}
