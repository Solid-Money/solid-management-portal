import api from "@/lib/api";
import { formatDateTime as formatDateTimeUtil, formatNumber } from "@/lib/utils";
import {
  AutoRefillOverview,
  AutoRefillRun,
  ChainBalance,
  WalletAsset,
  WalletFailuresResponse,
  WalletForecastEstimate,
  WalletForecastExpectedParts,
  WalletForecastPreview,
  WalletForecastReading,
  WalletInfo,
  WalletRole,
  WalletTreasuryAuditEntry,
  WalletTreasurySettings,
} from "@/types";

/**
 * Wallet names carry spaces and parentheses ("Paymaster (Fuse)"), so every
 * request encodes the name. It is the same key the wallet config, the Slack
 * alerts and this page already agree on.
 */
const path = (walletName: string, suffix: string) =>
  `/admin/v1/wallets/${encodeURIComponent(walletName)}/${suffix}`;

export const getWalletFailures = (
  walletName: string,
  params: { chainId?: number; sinceDays?: number; limit?: number } = {}
) =>
  api
    .get<WalletFailuresResponse>(path(walletName, "failures"), { params })
    .then((response) => response.data);

/** Set one asset's full amount, or clear it back to the configured default. */
export const setWalletThreshold = (
  walletName: string,
  body: {
    chainId: number;
    asset: WalletAsset;
    threshold?: string;
    reset?: boolean;
  }
) =>
  api
    .put<{ threshold: string; source: "registry" | "override" }>(
      path(walletName, "thresholds"),
      body
    )
    .then((response) => response.data);

/**
 * Record that we have sent a top-up by hand. Not a funding event: only the
 * next balance read changes the colour.
 */
export const acknowledgeRefill = (
  walletName: string,
  body: { chainId: number; asset: WalletAsset; amount?: number }
) =>
  api
    .post<WalletTreasuryAuditEntry>(
      path(walletName, "refill-acknowledgements"),
      body
    )
    .then((response) => response.data);

/** Who changed a full amount, a setting or a switch, newest first. */
export const getWalletAudit = (limit = 50) =>
  api
    .get<{ entries: WalletTreasuryAuditEntry[] }>("/admin/v1/wallets/audit", {
      params: { limit },
    })
    .then((response) => response.data.entries);

export const getTreasurySettings = () =>
  api
    .get<WalletTreasurySettings>("/admin/v1/wallets/settings")
    .then((response) => response.data);

export type TreasurySettingsUpdate = Partial<
  Omit<WalletTreasurySettings, "autoRefillAssets" | "updatedBy" | "updatedAt">
>;

export const updateTreasurySettings = (body: TreasurySettingsUpdate) =>
  api
    .put<WalletTreasurySettings>("/admin/v1/wallets/settings", body)
    .then((response) => response.data);

/**
 * What each payout estimate would say at `hours`, beside what it says at the
 * hours in force. Reads only: shown before a change of hours is saved.
 */
export const getForecastPreview = (hours: number) =>
  api
    .get<{ previews: WalletForecastPreview[] }>(
      "/admin/v1/wallets/forecasts/preview",
      { params: { hours } }
    )
    .then((response) => response.data.previews);

/** Switch one token's auto-refill on or off. */
export const setAutoRefillAsset = (
  walletName: string,
  body: { chainId: number; asset: WalletAsset; enabled: boolean }
) =>
  api
    .put<WalletTreasurySettings>(path(walletName, "auto-refill"), body)
    .then((response) => response.data);

export const getAutoRefillOverview = () =>
  api
    .get<AutoRefillOverview>("/admin/v1/wallets/auto-refill")
    .then((response) => response.data);

/** Work out what a run would send. Sends nothing. */
export const previewAutoRefill = () =>
  api
    .post<AutoRefillRun>("/admin/v1/wallets/auto-refill/preview")
    .then((response) => response.data);

/** Send a preview the admin has reviewed. */
export const confirmAutoRefill = (runId: string) =>
  api
    .post<AutoRefillRun>("/admin/v1/wallets/auto-refill/confirm", { runId })
    .then((response) => response.data);

export const getAutoRefillRun = (runId: string) =>
  api
    .get<AutoRefillRun | null>(
      `/admin/v1/wallets/auto-refill/runs/${encodeURIComponent(runId)}`
    )
    .then((response) => response.data);

export const getAutoRefillHistory = (limit = 20) =>
  api
    .get<{ runs: AutoRefillRun[] }>("/admin/v1/wallets/auto-refill/runs", {
      params: { limit },
    })
    .then((response) => response.data.runs);

/** The key a token's auto-refill switch is stored under, as the backend spells it. */
export const autoRefillKey = (
  walletName: string,
  chainId: number,
  asset: WalletAsset
): string => `${walletName}:${chainId}:${asset}`;

// --- Settings ---------------------------------------------------------------

export type NumericSettingKey = Exclude<
  keyof TreasurySettingsUpdate,
  "pingOnUrgent" | "autoRefillEnabled" | "forecastEnabled"
>;

export interface NumericSettingField {
  key: NumericSettingKey;
  label: string;
  help: string;
  unit?: string;
  /**
   * Input bounds only, to catch a typo before the round trip. The backend
   * checks the same ranges (and the cross-field rules) and has the last word.
   */
  min: number;
  max: number;
  step: number;
  /** Whole numbers only. */
  integer?: boolean;
}

/** The numbers on the Settings sheet, in the order it lists them. */
export const ALERT_SETTING_FIELDS: NumericSettingField[] = [
  {
    key: "redPercent",
    label: "Red at",
    help: "A token is red, and Slack is alerted, at or below this much of its full amount.",
    unit: "% left",
    min: 1,
    max: 50,
    step: 1,
  },
  {
    key: "yellowPercent",
    label: "Yellow at",
    help: "A token is yellow at or below this much of its full amount. Page only.",
    unit: "% left",
    min: 2,
    max: 90,
    step: 1,
  },
  {
    key: "alertIntervalMinutes",
    label: "Slack alert every",
    help: "The least time between two Slack alerts about red tokens.",
    unit: "minutes",
    min: 15,
    max: 1440,
    step: 1,
  },
];

export const AUTO_REFILL_SETTING_FIELDS: NumericSettingField[] = [
  {
    key: "refillBelowPercent",
    label: "Refill tokens below",
    help: "Auto-refill tops up tokens at or below this much of their full amount, and any yellow or red token, and brings them back to full.",
    unit: "% left",
    min: 5,
    max: 100,
    step: 1,
  },
  {
    key: "maxPerRunUsd",
    label: "Max per run",
    help: "The most one auto-refill may send in total.",
    unit: "USD",
    min: 10,
    max: 100_000,
    step: 1,
  },
  {
    key: "maxPerDayUsd",
    label: "Max per day",
    help: "The most auto-refill may send across all runs in any 24 hours.",
    unit: "USD",
    min: 10,
    max: 500_000,
    step: 1,
  },
  {
    key: "maxPerAssetPerDay",
    label: "Max per token per day",
    help: "How many full amounts one token may receive in 24 hours, so one wallet can't take every run while others wait.",
    unit: "× full",
    min: 0.1,
    max: 10,
    step: 0.1,
  },
  {
    key: "minLegUsd",
    label: "Smallest refill",
    help: "Top-ups worth less than this are skipped, since fees would eat them.",
    unit: "USD",
    min: 1,
    max: 1_000,
    step: 1,
  },
  {
    key: "maxSlippagePercent",
    label: "Max slippage",
    help: "Swaps and bridges that would lose more than this are refused.",
    unit: "%",
    min: 0.1,
    max: 5,
    step: 0.1,
  },
  {
    key: "masterGasReserve",
    label: "Master gas reserve",
    help: "ETH on Base the master wallet keeps for its own fees. Below this, a run first tops it up from its USDC.",
    unit: "ETH",
    min: 0,
    max: 0.1,
    step: 0.001,
  },
];

export const FORECAST_SETTING_FIELDS: NumericSettingField[] = [
  {
    key: "forecastHours",
    label: "Cover the next",
    help: "How many hours of payouts a payout wallet should hold. Reward claims read this many past hours to judge how fast new rewards come in; card refunds read the busiest stretch this long in the last 14 days.",
    unit: "hours",
    min: 1,
    max: 168,
    step: 1,
    integer: true,
  },
];

// --- Reading a chain row by asset -------------------------------------------

export type BalanceStatus = "OK" | "LOW" | "CRITICAL" | "N/A";

export interface ChainAssetReading {
  asset: WalletAsset;
  label: string;
  balance: string;
  /** The token's full amount (100%). */
  threshold: string;
  status: BalanceStatus;
  /** The ERC-20 the balance was read from; absent for the native gas token. */
  tokenAddress?: string;
}

export const WALLET_ASSETS: WalletAsset[] = [
  "gas",
  "soFUSE",
  "soUSD",
  "USDC",
  "USDT",
  "EURC",
  "soEUR",
  "FUSE",
];

/** Read one asset off a chain row. */
export function readChainAsset(
  chain: ChainBalance,
  asset: WalletAsset
): ChainAssetReading {
  switch (asset) {
    case "gas":
      return {
        asset,
        label: chain.gasTokenSymbol,
        balance: chain.gasBalance,
        threshold: chain.gasThreshold,
        status: chain.gasStatus,
      };
    case "USDC":
      return {
        asset,
        label: "USDC",
        balance: chain.usdcBalance,
        threshold: chain.usdcThreshold,
        status: chain.usdcStatus,
        tokenAddress: chain.usdcAddress,
      };
    case "USDT":
      return {
        asset,
        label: "USDT",
        balance: chain.usdtBalance ?? "0",
        threshold: chain.usdtThreshold ?? "0",
        status: chain.usdtStatus ?? "N/A",
        tokenAddress: chain.usdtAddress,
      };
    case "soUSD":
      return {
        asset,
        label: "soUSD",
        balance: chain.soUsdBalance ?? "0",
        threshold: chain.soUsdThreshold ?? "0",
        status: chain.soUsdStatus ?? "N/A",
        tokenAddress: chain.soUsdAddress,
      };
    case "soFUSE":
      return {
        asset,
        label: "soFUSE",
        balance: chain.soFuseBalance ?? "0",
        threshold: chain.soFuseThreshold ?? "0",
        status: chain.soFuseStatus ?? "N/A",
        tokenAddress: chain.soFuseAddress,
      };
    case "EURC":
      return {
        asset,
        label: "EURC",
        balance: chain.eurcBalance ?? "0",
        threshold: chain.eurcThreshold ?? "0",
        status: chain.eurcStatus ?? "N/A",
        tokenAddress: chain.eurcAddress,
      };
    case "soEUR":
      return {
        asset,
        label: "soEUR",
        balance: chain.soEurBalance ?? "0",
        threshold: chain.soEurThreshold ?? "0",
        status: chain.soEurStatus ?? "N/A",
        tokenAddress: chain.soEurAddress,
      };
    case "FUSE":
      return {
        asset,
        label: "FUSE",
        balance: chain.fuseBalance ?? "0",
        threshold: chain.fuseThreshold ?? "0",
        status: chain.fuseStatus ?? "N/A",
        tokenAddress: chain.fuseAddress,
      };
  }
}

/**
 * The assets actually monitored on a chain row. `N/A` means the wallet is not
 * watched for that asset there, which is not a balance of zero.
 */
export function monitoredAssets(chain: ChainBalance): ChainAssetReading[] {
  return WALLET_ASSETS.map((asset) => readChainAsset(chain, asset)).filter(
    (reading) => reading.status !== "N/A"
  );
}

/**
 * A token's balance as a percent of its full amount: the backend's figure,
 * or worked out here for a backend that predates it.
 */
export function percentOf(
  chain: ChainBalance,
  reading: ChainAssetReading
): number {
  const given = chain.percents?.[reading.asset];
  if (given != null) return given;
  const full = Number.parseFloat(reading.threshold);
  const balance = Number.parseFloat(reading.balance);
  if (!Number.isFinite(full) || full <= 0 || !Number.isFinite(balance)) return 100;
  // The epsilon keeps 0.3 of 3 at 10% rather than float noise's 9.9%: the
  // red line is "at or below", so a hair under it would change the colour.
  return Math.floor((balance / full) * 1000 + 1e-6) / 10;
}

/** What it takes to bring a token back to full, never negative. */
export function topUpAmount(reading: ChainAssetReading): number {
  return Number(topUpExact(reading));
}

/**
 * The same, exact, as a decimal string: what the Refill dialog shows and
 * copies. Float subtraction turns 0.3 − 0.1 into 0.19999999999999998, which
 * a send form holding the token's decimals rejects.
 */
export function topUpExact(reading: ChainAssetReading): string {
  return subtractDecimal(reading.threshold, reading.balance);
}

const DECIMAL = /^\d+(\.\d+)?$/;

/** `a − b` for non-negative decimal strings, exactly; "0" when b ≥ a. */
export function subtractDecimal(a: string, b: string): string {
  const left = a.trim();
  const right = b.trim();
  if (!DECIMAL.test(left) || !DECIMAL.test(right)) {
    // Not plain decimals (never expected from the API): fall back to floats.
    const difference = Number.parseFloat(left) - Number.parseFloat(right);
    return Number.isFinite(difference) && difference > 0 ? String(difference) : "0";
  }
  const places = Math.max(
    left.split(".")[1]?.length ?? 0,
    right.split(".")[1]?.length ?? 0
  );
  const scaled = (value: string) => {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole + fraction.padEnd(places, "0"));
  };
  const difference = scaled(left) - scaled(right);
  if (difference <= BigInt(0)) return "0";
  const digits = difference.toString().padStart(places + 1, "0");
  if (places === 0) return digits;
  const whole = digits.slice(0, -places);
  const fraction = digits.slice(-places).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

// --- Payout estimates -------------------------------------------------------

/** A token's payout estimate, when it is judged by one. */
export const forecastOf = (
  chain: ChainBalance,
  asset: WalletAsset
): WalletForecastReading | undefined => chain.forecasts?.[asset];

/**
 * A decimal string without a trailing ".0" or trailing zeros ("9687.0" →
 * "9687"), so it reads and pastes as the amount to send.
 */
export function plainDecimal(value: string): string {
  const match = /^(\d+)(?:\.(\d*?)0*)?$/.exec(value.trim());
  if (!match) return value;
  return match[2] ? `${match[1]}.${match[2]}` : match[1];
}

/**
 * What to send a token: its payout estimate's figure where it has one (the
 * same number Slack and auto-refill use), otherwise what brings it back to
 * its full amount.
 */
export function refillAmount(
  chain: ChainBalance,
  reading: ChainAssetReading
): string {
  const forecast = forecastOf(chain, reading.asset);
  if (forecast?.available && Number(forecast.send) > 0) {
    return plainDecimal(forecast.send);
  }
  return topUpExact(reading);
}

/** "24 hours", "1 hour". */
export const hoursText = (hours: number): string =>
  `${hours} hour${hours === 1 ? "" : "s"}`;

/** How a payout estimate's lines read, in the terms of what it predicts. */
export interface ForecastWording {
  /** What is owed right now. */
  readyNow: string;
  /** What is expected over the estimate's hours. */
  expected: string;
  /** Beside "Send X", when the balance is below what is owed right now. */
  shortNow: string;
  /** What a top-up of the estimate's figure covers. */
  covers: string;
  /** The parts of `expected` the estimate has, labelled, in order. */
  parts: Array<{
    key: keyof WalletForecastExpectedParts;
    label: string;
    amount: string;
  }>;
}

const CASHBACK_PART_LABELS: Array<[keyof WalletForecastExpectedParts, string]> =
  [
    ["cardCashback", "Card cashback leaving its waiting period"],
    ["otherRewards", "Referral and AI API rewards"],
    ["heldReleased", "Rewards released when users pick an asset"],
    ["awaitingPrice", "Rewards waiting for a price"],
  ];

/** The lines of a payout estimate's working, for its kind. */
export function forecastWording(
  forecast: WalletForecastEstimate
): ForecastWording {
  const hours = hoursText(forecast.hours);
  const labels: Array<[keyof WalletForecastExpectedParts, string]> =
    forecast.kind === "card_refunds"
      ? [
          [
            "busiestRefunds",
            `Busiest ${hours} of the last ${forecast.lookbackDays ?? 14} days`,
          ],
        ]
      : CASHBACK_PART_LABELS;
  const parts = labels.flatMap(([key, label]) => {
    const amount = forecast.expectedParts[key];
    return amount !== undefined && Number(amount) > 0
      ? [{ key, label, amount }]
      : [];
  });

  if (forecast.kind === "card_refunds") {
    const count = forecast.readyNowCount;
    return {
      readyNow:
        count === undefined
          ? "Refunds waiting to be paid"
          : `Refunds waiting to be paid (${count})`,
      expected: `Refunds expected in the next ${hours}`,
      shortNow: "not enough for the refunds already waiting",
      covers: `Enough for the refunds waiting and the next ${hours} of refunds at the busiest pace of the last ${forecast.lookbackDays ?? 14} days`,
      parts,
    };
  }
  return {
    readyNow: "Ready to claim now",
    expected: `Expected to become claimable in the next ${hours}`,
    shortNow: "not enough for what users can claim right now",
    covers: `Enough for what users are expected to claim over the next ${hours}`,
    parts,
  };
}

/**
 * Whether a top-up brings the token up to its saved full amount rather than
 * to the estimate's need: under a floor, when the saved one is larger.
 */
export const savedFullApplies = (forecast: WalletForecastEstimate): boolean =>
  (forecast.savedFullRole ?? "floor") === "floor" &&
  Number(forecast.savedFull) > Number(forecast.need);

/**
 * The chain's gas, when it is yellow or red: a payout wallet sends nothing
 * without it, however much of the token it holds.
 */
export function lowGas(chain: ChainBalance): ChainAssetReading | undefined {
  const gas = readChainAsset(chain, "gas");
  return gas.status === "LOW" || gas.status === "CRITICAL" ? gas : undefined;
}

/** One red token, as the manual Refill dialog walks them. */
export interface RefillItem {
  wallet: WalletInfo;
  chain: ChainBalance;
  reading: ChainAssetReading;
  percent: number;
  /**
   * What to send, exactly, as a decimal string: back to full, or the payout
   * estimate's figure for a token judged by one.
   */
  amount: string;
}

/** A token's identity, which a refill is recorded against. */
export const refillKey = (item: RefillItem): string =>
  autoRefillKey(item.wallet.name, item.chain.chainId, item.reading.asset);

/** Every red token on active wallets, emptiest first. */
export function redTokens(wallets: WalletInfo[]): RefillItem[] {
  return wallets
    .filter((wallet) => wallet.active !== false)
    .flatMap((wallet) =>
      wallet.chains.flatMap((chain) =>
        monitoredAssets(chain)
          .filter((reading) => reading.status === "CRITICAL")
          .map((reading) => ({
            wallet,
            chain,
            reading,
            percent: percentOf(chain, reading),
            amount: refillAmount(chain, reading),
          }))
      )
    )
    .sort((a, b) => a.percent - b.percent);
}

// --- Severity ---------------------------------------------------------------

export const severityOf = (statuses: BalanceStatus[]): 0 | 1 | 2 => {
  if (statuses.includes("CRITICAL")) return 0;
  if (statuses.includes("LOW")) return 1;
  return 2;
};

export const chainStatuses = (chain: ChainBalance): BalanceStatus[] =>
  monitoredAssets(chain).map((reading) => reading.status);

export const walletStatuses = (wallet: WalletInfo): BalanceStatus[] =>
  wallet.chains.flatMap(chainStatuses);

export const walletSeverity = (wallet: WalletInfo): 0 | 1 | 2 =>
  severityOf(walletStatuses(wallet));

/** Grouped by role, roles in blast-radius order, wallets worst-first within each. */
export function groupByRole(
  wallets: WalletInfo[],
  roleOrder: WalletRole[],
  severityOfWallet: (wallet: WalletInfo) => 0 | 1 | 2 = walletSeverity
): Array<{ role: WalletRole; wallets: WalletInfo[] }> {
  const byRole = new Map<WalletRole, WalletInfo[]>();

  wallets.forEach((wallet) => {
    const role = wallet.role ?? "Unclassified";
    byRole.set(role, [...(byRole.get(role) ?? []), wallet]);
  });

  return roleOrder
    .filter((role) => byRole.has(role))
    .map((role) => ({
      role,
      // Ties keep configured order, which keeps related wallets adjacent.
      wallets: (byRole.get(role) ?? [])
        .map((wallet, index) => ({ wallet, index }))
        .sort(
          (a, b) =>
            severityOfWallet(a.wallet) - severityOfWallet(b.wallet) ||
            a.index - b.index
        )
        .map(({ wallet }) => wallet),
    }));
}

// --- Formatting -------------------------------------------------------------

export const truncateAddress = (address?: string): string =>
  address ? `${address.slice(0, 6)}...${address.slice(-4)}` : "";

/**
 * A token amount at a precision that suits its size: 5,655 FUSE and 0.0042
 * ETH are both normal, and one fixed precision makes one of them unreadable.
 */
export function formatAmount(value: string | number): string {
  const amount = typeof value === "number" ? value : Number.parseFloat(value);
  if (!Number.isFinite(amount)) return "—";
  if (amount === 0) return "0";
  const abs = Math.abs(amount);
  const decimals = abs >= 1000 ? 0 : abs >= 1 ? 2 : abs >= 0.001 ? 4 : 8;
  return formatNumber(amount, decimals, 0);
}

/**
 * A decimal string exactly as stored, digit for digit, with thousands
 * separators: for the History trail, where a change from 1,000.1 to 1,000.2,
 * or in the 18th decimal of a gas amount, must not read as no change. Never
 * goes through a float or `formatAmount`'s rounding.
 */
export function exactAmount(value?: string): string {
  if (value == null || value === "") return "—";
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!match) return value;
  const whole = match[1].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fraction = match[2]?.replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

/** "3 days ago", "2h ago". */
export function formatAge(iso?: string): string {
  if (!iso) return "—";
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "—";
  const minutes = Math.round((Date.now() - then) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export const formatDateTime = (iso?: string): string =>
  iso ? formatDateTimeUtil(iso) : "—";

/** The explorer link for a transaction on one of the auto-refill chains. */
export function explorerTxUrl(chainId: number, hash: string): string {
  const base: Record<number, string> = {
    1: "https://etherscan.io",
    56: "https://bscscan.com",
    122: "https://explorer.fuse.io",
    137: "https://polygonscan.com",
    8453: "https://basescan.org",
    42161: "https://arbiscan.io",
  };
  return `${base[chainId] ?? "https://basescan.org"}/tx/${hash}`;
}
