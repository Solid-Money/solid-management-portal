import api from "@/lib/api";
import type {
  TierRefundEndPreview,
  TierRefundEndResult,
  TierRefundList,
  TierRefundListStatus,
  TierRefundMode,
  TierRefundPayoutPreview,
  TierRefundPayoutResult,
  TierRefundPolicyChange,
  TierRefundPolicyEdit,
  TierRefundPolicyPreview,
  TierRefundPolicyView,
  TierRefundView,
} from "@/types/tier-refunds";

/**
 * Ending a paid tier membership early, and the refund it owes
 * (flash-admins-service → accounts-service). Ending records the refund; the
 * team pays it from the revenue wallet and records the payout by its
 * transaction hash, which the backend checks on-chain. Every write is
 * previewed first and confirmed against the preview's fingerprint.
 */

/** What ending this member's membership now would refund. Read-only. */
export const previewTierMembershipEnd = async (
  userId: string,
  body: { mode?: TierRefundMode; customUsd?: string },
) =>
  (
    await api.post<{ data: TierRefundEndPreview }>(
      `/admin/v1/users/${userId}/tier-membership/end/preview`,
      body,
      { quietErrors: true },
    )
  ).data.data;

/** End the membership as previewed and record the refund it owes. */
export const confirmTierMembershipEnd = async (
  userId: string,
  body: {
    mode: TierRefundMode;
    customUsd?: string;
    fingerprint: string;
    reason: string;
  },
) =>
  (
    await api.post<{ data: TierRefundEndResult }>(
      `/admin/v1/users/${userId}/tier-membership/end`,
      body,
    )
  ).data.data;

/** This member's recorded refunds, newest first. Quiet: a side list. */
export const getUserTierRefunds = async (userId: string) =>
  (
    await api.get<{ data: TierRefundView[] }>(
      `/admin/v1/users/${userId}/tier-refunds`,
      { quietErrors: true },
    )
  ).data.data;

/** Check a payout transaction against the refund it should settle. Read-only. */
export const previewTierRefundPayout = async (
  userId: string,
  refundId: string,
  transactionHash: string,
) =>
  (
    await api.post<{ data: TierRefundPayoutPreview }>(
      `/admin/v1/users/${userId}/tier-refunds/${refundId}/payout/preview`,
      { transactionHash },
      { quietErrors: true },
    )
  ).data.data;

/** Record the checked payout and mark the refund paid. */
export const recordTierRefundPayout = async (
  userId: string,
  refundId: string,
  body: { transactionHash: string; fingerprint: string; note?: string },
) =>
  (
    await api.post<{ data: TierRefundPayoutResult }>(
      `/admin/v1/users/${userId}/tier-refunds/${refundId}/payout`,
      body,
    )
  ).data.data;

/** Every recorded refund, owed ones oldest first, with the total still owed. */
export const listTierRefunds = async (
  status: TierRefundListStatus,
  limit = 100,
) =>
  (
    await api.get<{ data: TierRefundList }>("/admin/v1/tier-refunds", {
      params: { status, limit },
    })
  ).data.data;

/** The policy in force, its defaults and history. Quiet: each screen shows its own state. */
export const getTierRefundPolicy = async () =>
  (
    await api.get<{ data: TierRefundPolicyView }>(
      "/admin/v1/tier-refunds/policy",
      { quietErrors: true },
    )
  ).data.data;

/** What saving `edit` would change, with any warnings. Saves nothing. */
export const previewTierRefundPolicy = async (edit: TierRefundPolicyEdit) =>
  (
    await api.post<{ data: TierRefundPolicyPreview }>(
      "/admin/v1/tier-refunds/policy/preview",
      { edit },
      { quietErrors: true },
    )
  ).data.data;

/** Save `edit`, if nobody has saved since `expectedRevision` was read. */
export const saveTierRefundPolicy = async (body: {
  edit: TierRefundPolicyEdit;
  expectedRevision: string | null;
  reason: string;
}) =>
  (
    await api.patch<{
      data: TierRefundPolicyView & { saved: TierRefundPolicyChange };
    }>("/admin/v1/tier-refunds/policy", body)
  ).data.data;
