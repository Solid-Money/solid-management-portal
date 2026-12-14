/**
 * Treasury → Vaults. Mirrors `libs/common/src/types/vault-strategy.types.ts`
 * in solid-backend: positions from the vault-manager, history from analytics.
 */

export type VaultStrategyTab =
  | "sousd"
  | "soeth"
  | "sofuse"
  | "soeur"
  | "sobtc"
  | "stocks";

export interface VaultStrategyVault {
  /** Share symbol, e.g. soUSD; the `vault` on every row. */
  vault: string;
  /** Base asset the strategy amounts are counted in, e.g. USDC. */
  asset: string;
  assetDecimals: number;
}

export interface VaultStrategyPosition {
  vault: string;
  asset: string;
  name: string;
  title: string | null;
  type: string;
  chainId: number | null;
  amount: number;
  value: number;
  gain: number;
  netGainPct: number | null;
  sharePct: number;
  maxApyPct: number;
  effectiveApyPct: number;
  expiresAt: string | null;
  isPaused: boolean;
  isWithdrawPending: boolean;
  updatedAt: string | null;
}

export interface VaultStrategyPerformancePoint {
  date: string;
  vault: string;
  protocol: string;
  amount: number;
  value: number;
  gain: number;
  gainPct: number | null;
}

export interface VaultStrategyPositions {
  tab: VaultStrategyTab;
  vaults: VaultStrategyVault[];
  missing: string[];
  positions: VaultStrategyPosition[];
  pendingClaims: VaultStrategyPosition[];
  performance: VaultStrategyPerformancePoint[];
  performanceDays: number;
  readAt: string;
}

export interface VaultStrategyFlowPoint {
  date: string;
  series: string;
  deposits: number;
  withdrawals: number;
  netFlow: number;
  tvl: number;
}

export interface VaultStrategyPricePoint {
  at: string;
  series: string;
  price: number;
}

export interface VaultStrategyDailyApyPoint {
  date: string;
  series: string;
  apy15d: number | null;
  apy30d: number | null;
}

export interface VaultStrategyApys {
  series: string;
  oneDay: number;
  sevenDay: number;
  fifteenDay: number;
  thirtyDay: number;
  allTime: number;
  firstRateAt: string | null;
}

export interface VaultStrategyHistoryError {
  part: "flows" | "sharePrice" | "dailyApy" | "apys";
  message: string;
}

export interface VaultStrategyHistory {
  tab: VaultStrategyTab;
  flowsUnit: string;
  priceUnit: string;
  flows: VaultStrategyFlowPoint[];
  sharePrice: VaultStrategyPricePoint[];
  dailyApy: VaultStrategyDailyApyPoint[];
  apys: VaultStrategyApys[];
  errors: VaultStrategyHistoryError[];
  readAt: string;
}
