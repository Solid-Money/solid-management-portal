import api from "@/lib/api";
import type {
  PayoutView,
  StrandedScanResult,
  StrandedTokenList,
  StrandedTokenRow,
  StrandedTokenStatus,
  StuckBankDepositList,
  StuckBankDepositRow,
  StuckTransferPayoutKind,
  StuckTransferPayoutStatus,
  StuckTransfersAccess,
  StuckTransfersSettingField,
  StuckTransfersSettingKey,
  StuckTransfersSettingsResponse,
} from "@/types/stuck-transfers";

/**
 * Admin → Stuck transfers: customer money our wallets hold that never reached
 * the customer. Every money movement is a preview the backend computes from
 * the chain, then a confirm by the same admin before it expires; this module
 * only calls those endpoints and shapes what the page shows.
 */
const BASE = "/admin/v1/stuck-transfers";

// ---------- API ----------

export const getStuckTransfersAccess = () =>
  api.get<StuckTransfersAccess>(`${BASE}/access`).then((r) => r.data);

export const getStuckBankDeposits = () =>
  api.get<StuckBankDepositList>(`${BASE}/bank-deposits`).then((r) => r.data);

export const previewBankDepositPayout = (transferId: string) =>
  api
    .post<PayoutView>(
      `${BASE}/bank-deposits/${encodeURIComponent(transferId)}/preview`
    )
    .then((r) => r.data);

export const previewRecordExistingPayout = (
  transferId: string,
  txHash: string
) =>
  api
    .post<PayoutView>(
      `${BASE}/bank-deposits/${encodeURIComponent(transferId)}/record-payout/preview`,
      { txHash }
    )
    .then((r) => r.data);

export const confirmPayout = (payoutId: string, reason?: string) =>
  api
    .post<PayoutView>(`${BASE}/payouts/${encodeURIComponent(payoutId)}/confirm`, {
      ...(reason?.trim() ? { reason: reason.trim() } : {}),
    })
    .then((r) => r.data);

export const refreshPayout = (payoutId: string) =>
  api
    .post<PayoutView>(`${BASE}/payouts/${encodeURIComponent(payoutId)}/refresh`)
    .then((r) => r.data);

export const getRecentPayouts = (limit = 50) =>
  api
    .get<{ payouts: PayoutView[] }>(`${BASE}/payouts`, { params: { limit } })
    .then((r) => r.data);

export const getStrandedTokens = (params: {
  status?: StrandedTokenStatus;
  includeSpam?: boolean;
  userId?: string;
}) =>
  api
    .get<StrandedTokenList>(`${BASE}/stranded-tokens`, {
      params: {
        ...(params.status ? { status: params.status } : {}),
        ...(params.includeSpam ? { includeSpam: "true" } : {}),
        ...(params.userId?.trim() ? { userId: params.userId.trim() } : {}),
      },
    })
    .then((r) => r.data);

export const scanUserDepositAddresses = (userId: string) =>
  api
    .post<StrandedScanResult>(`${BASE}/stranded-tokens/scan`, {
      userId: userId.trim(),
    })
    .then((r) => r.data);

export const previewStrandedRecovery = (input: {
  chainId: number;
  tokenAddress: string;
  address: string;
}) =>
  api
    .post<PayoutView>(`${BASE}/stranded-tokens/preview`, {
      chainId: input.chainId,
      tokenAddress: input.tokenAddress.trim(),
      address: input.address.trim(),
    })
    .then((r) => r.data);

export const dismissStrandedToken = (id: string, reason: string) =>
  api
    .post<StrandedTokenRow>(
      `${BASE}/stranded-tokens/${encodeURIComponent(id)}/dismiss`,
      { reason: reason.trim() }
    )
    .then((r) => r.data);

export const getStuckTransfersSettings = () =>
  api
    .get<StuckTransfersSettingsResponse>(`${BASE}/settings`)
    .then((r) => r.data);

export const updateStuckTransfersSettings = (
  changes: Partial<Record<StuckTransfersSettingKey, number | boolean>>
) =>
  api
    .patch<StuckTransfersSettingsResponse>(`${BASE}/settings`, { changes })
    .then((r) => r.data);

// ---------- Presentation (pure, tested) ----------

/** The chains a token can be stranded on, for the manual recovery form. */
export const STRANDED_CHAINS: ReadonlyArray<{ id: number; name: string }> = [
  { id: 122, name: "Fuse" },
  { id: 1, name: "Ethereum" },
  { id: 8453, name: "Base" },
  { id: 42161, name: "Arbitrum" },
  { id: 10, name: "Optimism" },
  { id: 137, name: "Polygon" },
  { id: 56, name: "BNB Chain" },
];

export const PAYOUT_KIND_LABELS: Record<StuckTransferPayoutKind, string> = {
  bank_deposit: "Bank deposit payout",
  bank_deposit_record: "Recorded payout made by hand",
  stranded_token: "Deposit address recovery",
};

export const PAYOUT_STATUS_LABELS: Record<StuckTransferPayoutStatus, string> = {
  preview: "Preview",
  confirmed: "Sending",
  submitted: "Sent, awaiting confirmation",
  succeeded: "Paid",
  failed: "Failed — nothing moved",
  discarded: "Discarded",
};

export type BadgeTone = "success" | "warning" | "danger" | "info" | "muted";

export function payoutStatusTone(status: StuckTransferPayoutStatus): BadgeTone {
  switch (status) {
    case "succeeded":
      return "success";
    case "failed":
      return "danger";
    case "confirmed":
    case "submitted":
      return "warning";
    case "preview":
      return "info";
    default:
      return "muted";
  }
}

/** A bank deposit's status, in the words an operator acts on. */
export function bankDepositStatusLabel(row: StuckBankDepositRow): string {
  if (row.payout?.status === "submitted") return "Payout sent, confirming";
  if (row.status === "failed") return "Payout failed";
  if (row.status === "received") return "Arrived, never routed";
  if (row.status === "crediting_safe") return "Payout in progress";
  return row.status;
}

/** Where the money is, in one line. */
export function describeLocation(row: StuckBankDepositRow): string {
  const { location } = row;
  const amount = location.amountFormatted
    ? `${location.amountFormatted} USDC`
    : "an unknown amount of USDC";
  switch (location.basis) {
    case "bridge_settled":
      return `${amount} on ${location.network} (bridged${location.bridge?.protocol ? ` via ${location.bridge.protocol}` : ""})`;
    case "bridge_pending":
      return `Bridge to ${location.network} not settled yet — do not pay`;
    case "rain_delivery":
      return `${amount} on ${location.network} (as Rain delivered it${location.feeUsd ? `, less $${location.feeUsd} fee` : ""})`;
    case "unknown":
      return `Where the money is could not be worked out — do not pay${location.reason ? ` (${location.reason})` : ""}`;
  }
}

/**
 * Whether the row can be previewed for payment now: not while a payout for it
 * is out, and not after it was paid.
 */
export function canPreviewPayout(row: StuckBankDepositRow): boolean {
  const status = row.payout?.status;
  return (
    status !== "confirmed" && status !== "submitted" && status !== "succeeded"
  );
}

/** Seconds until a preview expires, never negative. */
export function secondsLeft(expiresAt: string, now = Date.now()): number {
  const at = new Date(expiresAt).getTime();
  if (Number.isNaN(at)) return 0;
  return Math.max(0, Math.floor((at - now) / 1000));
}

export function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function shortAddress(address?: string | null): string {
  if (!address) return "—";
  return address.length > 12
    ? `${address.slice(0, 6)}…${address.slice(-4)}`
    : address;
}

export const isTxHash = (value: string) => /^0x[0-9a-fA-F]{64}$/.test(value.trim());
export const isAddress = (value: string) =>
  /^0x[0-9a-fA-F]{40}$/.test(value.trim());

/**
 * The changes a settings form would save: only fields that differ from what
 * is stored, numbers parsed, and every out-of-range number reported instead
 * of sent. Errors are keyed by field.
 */
export function settingsChanges(
  fields: StuckTransfersSettingField[],
  draft: Partial<Record<StuckTransfersSettingKey, string | boolean>>
): {
  changes: Partial<Record<StuckTransfersSettingKey, number | boolean>>;
  errors: Partial<Record<StuckTransfersSettingKey, string>>;
} {
  const changes: Partial<Record<StuckTransfersSettingKey, number | boolean>> = {};
  const errors: Partial<Record<StuckTransfersSettingKey, string>> = {};
  for (const field of fields) {
    if (!(field.key in draft)) continue;
    const raw = draft[field.key];
    if (typeof field.value === "boolean") {
      if (typeof raw === "boolean" && raw !== field.value) {
        changes[field.key] = raw;
      }
      continue;
    }
    const text = typeof raw === "string" ? raw.trim() : String(raw ?? "");
    const value = Number(text);
    if (text === "" || !Number.isFinite(value)) {
      errors[field.key] = "Enter a number";
      continue;
    }
    if (field.min !== undefined && value < field.min) {
      errors[field.key] = `At least ${field.min}`;
      continue;
    }
    if (field.max !== undefined && value > field.max) {
      errors[field.key] = `At most ${field.max}`;
      continue;
    }
    if (value !== field.value) changes[field.key] = value;
  }
  return { changes, errors };
}

/** The already-paid candidates a bank-deposit preview found, when any. */
export function alreadyPaidCandidates(
  payout: PayoutView
): Array<{ chainId: number; txHash: string; amount: string; at?: string }> {
  const list = payout.details?.alreadyPaid;
  if (!Array.isArray(list)) return [];
  return list.filter(
    (entry): entry is { chainId: number; txHash: string; amount: string; at?: string } =>
      !!entry &&
      typeof entry === "object" &&
      typeof (entry as { txHash?: unknown }).txHash === "string" &&
      typeof (entry as { chainId?: unknown }).chainId === "number"
  );
}
