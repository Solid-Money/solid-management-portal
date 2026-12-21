/**
 * Treasury → Withdrawals, as admins-service serves it (GET
 * /admin/v1/withdraw-queues). Mirrors solid-backend's
 * libs/common/src/types/withdraw-queue.types.ts.
 *
 * Amounts are integer strings in the token's smallest unit.
 */

export interface WithdrawQueueToken {
  address: string;
  symbol: string;
  decimals: number;
}

export interface WithdrawQueuePendingSolve {
  nonce: number;
  safeTxHash: string;
  /** The asset its requests pay out in; null when the Safe's list has no calldata. */
  assetOut: string | null;
  url: string | null;
  confirmations: number | null;
  confirmationsRequired: number | null;
  submittedAt: string | null;
}

export interface WithdrawQueueAssetGroup {
  asset: WithdrawQueueToken;
  matured: {
    count: number;
    shares: string;
    owed: string;
    vaultPays: string | null;
    oldestMaturedAt: string | null;
  };
  maturing: {
    count: number;
    owed: string;
    nextMaturesAt: string | null;
  };
  vaultIdle: string | null;
  shortfall: string | null;
  safeCover: {
    needed: string;
    balance: string | null;
    allowance: string | null;
  } | null;
  covered: boolean;
  blockers: string[];
}

export interface VaultFundsProtocol {
  protocolId: string;
  name: string;
  title: string | null;
  image: string | null;
  chainId: number;
  currentDepositAmount: string;
  allocation: number | null;
  isPaused: boolean;
  isWithdrawPending: boolean;
}

export interface VaultFundsChain {
  chainId: number;
  vaultAddress: string;
  tokenAddress: string | null;
  /** Idle balance of the vault's underlying token on this chain. */
  idle: string | null;
  /**
   * On its way to this chain from another of the vault's chains. Older
   * backends read it only on the queue's own chain and send null (or leave
   * it out) for the others: unknown, not zero.
   */
  inboundInTransit?: string | null;
  bridgeSupported: boolean;
  /**
   * The token's symbol on this chain when it differs from `VaultFundsView.symbol`
   * (soFUSE holds WFUSE on Fuse, FUSE on Base). Not sent yet: absent means
   * the view's symbol.
   */
  symbol?: string | null;
}

export type VaultFundsRunStatus = "running" | "success" | "partial" | "failed";

export interface VaultFundsRun {
  id: string;
  kind: "withdraw" | "bridge";
  tokenId: string;
  startedAt: string;
  finishedAt: string | null;
  status: VaultFundsRunStatus;
  adminEmail: string;
  summary: string;
  detail: string[];
}

export interface VaultFundsView {
  chainId: number;
  vaultAddress: string;
  tokenId: string;
  symbol: string;
  vaultTokenSymbol: string | null;
  decimals: number;
  isPaused: boolean;
  chains: VaultFundsChain[];
  protocols: VaultFundsProtocol[];
  runs: VaultFundsRun[];
}

export interface WithdrawQueue {
  solverId: string;
  name: string;
  chainId: number;
  queueAddress: string;
  solverAddress: string;
  safeAddress: string;
  tellerAddress: string | null;
  vaultAddress: string | null;
  share: WithdrawQueueToken | null;
  queuePaused: boolean | null;
  expiredCount: number;
  untrackedCount: number;
  assets: WithdrawQueueAssetGroup[];
  pendingSolves: WithdrawQueuePendingSolve[];
  pendingSolvesError: string | null;
  error: string | null;
  funds: VaultFundsView | null;
}

export interface WithdrawQueuesView {
  checkedAt: string;
  canAct: boolean;
  queues: WithdrawQueue[];
  fundsError: string | null;
}

export interface ProposeSolveResult {
  solverName: string;
  chainId: number;
  asset: WithdrawQueueToken;
  requestCount: number;
  owed: string;
  nonce: number;
  safeTxHash: string;
  proposalUrl: string | null;
  replaces: WithdrawQueuePendingSolve[];
}

export interface StartedVaultFundsRun {
  run: VaultFundsRun;
}
