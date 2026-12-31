import axios from "axios";
import { auth } from "./firebase";
import { toast } from "sonner";
import { formatErrorRef, requestIdOf } from "@/lib/error-ref";
import type {
  TierRefundActionResult,
  TierRefundConfig,
  TierRefundConfigPreview,
  TierRefundConfigUpdate,
  TierRefundOverview,
  TierRefundPreview,
  TierRefundRequest,
  TierRefundSettleOutcome,
  TierRefundView,
} from "@/types/tier-refunds";
import {
  AdminAuditEntry,
  AdminUserReferrals,
  ClientErrorMatch,
  ClientErrorReport,
  BatchIssueTierTrialRequest,
  BatchIssueTierTrialResult,
  CardAuditEntry,
  CardIssuanceContext,
  CardRelinkContext,
  FullRewardsConfig,
  IssueCardRequest,
  IssueCardResult,
  RelinkCardRequest,
  RelinkCardResult,
  ClearActivationFailurePreview,
  ClearActivationFailureResult,
  CardNameRetryConfig,
  CardNameRetryPreview,
  UpdateCardNameRetryConfig,
  CardSplitNoticeConfig,
  CardSplitNoticePreview,
  UpdateCardSplitNoticeConfig,
  CardCountryExceptionChange,
  CardCountryExceptionState,
  RainRtfStatus,
  SafeRecoveryAdminUser,
  IssueTierTrialRequest,
  IssueTierTrialResult,
  InternalTeamFeatureKey,
  InternalTeamMember,
  InternalTeamRoster,
  ListedToken,
  ListedTokenChanges,
  NewListedToken,
  TokenCatalogue,
  TokenLookup,
  KycResetEligibility,
  UserRainSunsetState,
  SumsubLinkPreview,
  SumsubLinkResult,
  WirexRecheckPreview,
  WirexRecheckResult,
  KycResetResult,
  VirtualAccountOnboardingRetryResult,
  VirtualAccountOnboardingState,
  VirtualAccountProvider,
  VirtualAccountRemovalResult,
  VirtualAccountRemovalState,
  WirexBankAccountsAdminRefresh,
  WirexBankAccountsAdminState,
  RecoverAccountResult,
  SuspendAccountResult,
  UnsuspendAccountResult,
  RecoveryEligibility,
  ResetTwoFactorResult,
  SendRecoveryCodeResult,
  SetAccountEmailResult,
  TwoFactorStatus,
  ReferralReevaluationResult,
  SetTransactionCashbackPercentageResult,
  TransactionCashbackPercentagePreview,
  SetUserCashbackPercentageResult,
  ReevaluateFailedCashbackResult,
  ActivityResyncResult,
  BulkReevaluateFailedCashbackResult,
  PartialRefundRestoreResult,
  PartialRefundVoidedList,
  StuckCashbackList,
  StuckSendAction,
  StuckSendList,
  StuckSendPreview,
  StuckSendResolveResult,
  WithholdCashbackResult,
  TrialCashbackCorrectionPlan,
  ApplyTrialCashbackTermsResult,
  TierTrial,
  TierLockReevaluationPreview,
  TierLockReevaluationResult,
  TierLockThresholds,
  TierMembershipView,
  TierTrialView,
  TierBalanceAdminOverview,
  TierBalanceConfig,
  TierBalanceConfigPreview,
  TierBalanceConfigUpdate,
  TierBalanceReevaluationPreview,
  TierBalanceRunRequest,
  TierBalanceRunResult,
  TierBalanceUserView,
  CashbackAssetConfigUpdate,
  CashbackAssetConfigPatch,
  CashbackAssetOverview,
  CashbackAssetSaveResult,
  CashbackAssetPreview,
  CashbackAssetPoolBuy,
  CashbackAssetPoolBuyPreview,
  CashbackAssetConversionPreview,
  CashbackAssetConversionRequest,
  CashbackAssetConversionResult,
  CashbackAssetPoolBuyRequest,
  CashbackAssetUserView,
  CashbackBandsConfigUpdate,
  CashbackBandsOverview,
  CashbackBandsPreview,
  CashbackBandsPreviewRequest,
  CashbackBandsUserView,
  PreviousTermsPreview,
  TermsPostponementInput,
  TermsPostponementOverview,
  TermsPostponementPreview,
  TermsPostponementRemovePreview,
  HoldingCorrectionItemPage,
  HoldingCorrectionRun,
  StartHoldingCorrection,
  HoldingBackfillItemPage,
  HoldingBackfillRun,
  StartHoldingBackfill,
} from "@/types";

import type {
  BrevoListPurpose,
  BrevoListSyncOverview,
  BrevoListSyncPatch,
  BrevoListSyncPreview,
  BrevoListSyncRunPreview,
  BrevoListSyncRunRequest,
  BrevoListSyncSaveRequest,
  CohortEmailExport,
} from "@/types/brevo-sync";
import type {
  CreatePrivacyRequestBody,
  PrivacyConfigPatch,
  PrivacyConfigPreview,
  PrivacyConfigSaveRequest,
  PrivacyErasurePreview,
  PrivacyErasureRequestBody,
  PrivacyExport,
  PrivacyExportPreview,
  PrivacyRequestView,
  PrivacyRequestsOverview,
} from "@/types/privacy-requests";
import type { AuditLogFilterOptions, AuditLogPage } from "@/types/audit-log";

declare module "axios" {
  interface AxiosRequestConfig {
    /**
     * Skip the global error toast: for background reads (polling, side
     * cards) whose screen shows its own state when they fail.
     */
    quietErrors?: boolean;
  }
}
import {
  CardHolds,
  ReleaseCardHoldRequest,
  ReleaseCardHoldResult,
} from "@/types/cash-holds";
import {
  CountryAccessList,
  CountryAccessListKey,
  CountryAccessOverview,
  CreatedDiditQuestionnaire,
  DiditLinkCheck,
  UpdateCountryAccessListRequest,
} from "@/types/country-access";
import {
  CollectSettlementRequest,
  CollectSettlementResult,
  UncollectedSettlements,
} from "@/types/cash-collect";
import type {
  AdminCardCredit,
  AdminReferralV4Debt,
  AdminReferralV4Reward,
  AdminUserReferralsV4,
  CardCreditAdjustment,
  ReferralBoostAdmin,
  ReferralBoostInput,
  ReferralReviewDecisionRequest,
  ReferralReviewDecisionResult,
  ReferralReviewQueue,
  ReferralV4Access,
  ReferralV4Analytics,
} from "@/types/referral-v4";
import type {
  BulkRevokeResult,
  BulkSessionPreview,
} from "@/types/bulk-session";
import type {
  PointsSeasonRunRequest,
  PointsSeasonRunResult,
  PointsSeasonStatus,
} from "@/types/points-program";
import type {
  CardSpendBlockList,
  CardSpendBlockListQuery,
  ClosureBlockLiftPreview,
  LiftClosureBlockResult,
} from "@/types/card-spend-blocks";

const api = axios.create({
  baseURL:
    process.env.NEXT_PUBLIC_ADMIN_API_BASE_URL || "http://localhost:5009",
});

// Add Firebase ID token to all requests
api.interceptors.request.use(
  async (config) => {
    if (auth) {
      const user = auth.currentUser;
      if (user) {
        try {
          console.log("[API] Getting Firebase ID token for request...");
          const token = await user.getIdToken();
          config.headers.Authorization = `Bearer ${token}`;
          console.log("[API] Token attached to request");
        } catch (error) {
          console.error("[API] Failed to get ID token:", error);
        }
      } else {
        console.warn(
          "[API] No user signed in, request will be sent without auth",
        );
      }
    }
    return config;
  },
  (error) => {
    console.error("[API] Request interceptor error:", error);
    return Promise.reject(error);
  },
);

/**
 * The backend's own reason for a failed admin call. Validation errors arrive as
 * an array of messages; axios's "Request failed with status code 500" says
 * nothing an admin can act on, so it is replaced.
 */
export function describeApiError(error: unknown): string {
  const response = (
    error as { response?: { status?: number; data?: { message?: unknown } } }
  )?.response;
  const message = response?.data?.message;
  if (Array.isArray(message)) {
    const joined = message.filter((m) => typeof m === "string").join(" ");
    if (joined) return joined;
  }
  if (typeof message === "string" && message.trim()) return message;
  if (!response) return "Couldn't reach the server. Check your connection.";
  return `The server couldn't complete this (${response.status ?? "error"}).`;
}

// Add response interceptor for better error handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.config?.quietErrors) {
      return Promise.reject(error);
    }
    if (error.response?.status === 401) {
      console.error(
        "[API] Unauthorized request - token may be invalid or expired",
      );
      toast.error("Session expired. Please sign in again.", {
        id: "session-expired",
      });
    } else {
      const message = describeApiError(error);
      // The request ID ties this toast to the backend's log lines
      // (`rid=<id>` in Loki); shown as the same short Ref the app uses.
      const requestId = requestIdOf(error);
      const ref = requestId ? formatErrorRef(requestId) : undefined;
      toast.error(message, {
        // One toast per distinct failure: retries and duplicate calls update it
        // instead of stacking copies.
        id: `api-error:${error.response?.status ?? "network"}:${message}`,
        description: ref ? `Ref ${ref}` : undefined,
        // The full request ID: unambiguous in Loki and GlitchTip, where the
        // 8-character Ref may match more than one event.
        action: requestId
          ? {
              label: "Copy ID",
              onClick: () => void navigator.clipboard?.writeText(requestId),
            }
          : undefined,
      });
    }
    return Promise.reject(error);
  },
);

// --- User detail page ------------------------------------------------------

export const getUserCard = (userId: string) =>
  api.get(`/admin/v1/users/${userId}/card`);

/**
 * The names the user's app gives transfer counterparties (their contacts, their
 * own wallets, Solid's), so the activity tab reads like the user's feed.
 */
export const getUserCounterpartyNames = (userId: string) =>
  api.get<{ data: unknown }>(`/admin/v1/users/${userId}/counterparty-names`);

export const getUserSavings = (userId: string) =>
  api.get(`/admin/v1/users/${userId}/savings`);

export const getUserRewards = (userId: string) =>
  api.get(`/admin/v1/users/${userId}/rewards`);

export const getUserCashback = (userId: string) =>
  api.get(`/admin/v1/users/${userId}/cashback`);

export const getUserIntercomHistory = (userId: string) =>
  api.get(`/admin/v1/users/${userId}/intercom`);

/**
 * Every admin action on this user's card — frozen, unfrozen, canceled,
 * issued — newest first.
 *
 * Wider than the freeze history on purpose: a cancel and the issue that
 * followed it are one replacement, and either half read alone tells the wrong
 * story about why this cardholder's card looks the way it does.
 */
export const getCardAuditHistory = (userId: string) =>
  api.get<{ data: CardAuditEntry[] }>(
    `/admin/v1/users/${userId}/card/audit-history`,
  );

/**
 * Real-Time Funding: whether this cardholder's wallet is authorized to be
 * pulled from at swipe time, on which chains, and for which spenders.
 *
 * The allowances come back read live from the chain. That is the point of
 * having this on the user page at all — our own record says only that the
 * cardholder once consented, and "they revoked it from MetaMask yesterday" is
 * exactly the case support gets called about.
 */
export const getUserRtf = (userId: string) =>
  api.get<{ data: RainRtfStatus }>(`/admin/v1/users/${userId}/rtf`);

/**
 * Funds in this user's Safe on networks the app does not run on (Plasma), read
 * live from the chain, with the recoveries the user started from the app.
 * Read-only: only the user's passkey can move these funds.
 */
export const getUserSafeRecovery = (userId: string) =>
  api.get<{ data: SafeRecoveryAdminUser }>(
    `/admin/v1/users/${userId}/safe-recovery`,
  );

/**
 * What the issue-card dialog opens with: the card this user holds today, and
 * the name, spend limit and shipping address a replacement should start from.
 *
 * Read when the dialog opens rather than with the card panel — it calls the
 * issuer for the live card and the cardholder record, which is worth doing
 * when support is about to act on it and not on every page view.
 */
export const getCardIssuanceContext = (userId: string) =>
  api.get<{ data: CardIssuanceContext }>(
    `/admin/v1/users/${userId}/card/issuance-context`,
  );

/**
 * Issue a card to this user, cancelling the one they hold first unless
 * `cancelExisting` says otherwise.
 *
 * This is the answer to a cardholder whose card details have leaked: the app
 * only offers a freeze, and a frozen card still carries the leaked number.
 * Cancelling is irreversible, and the backend does it *before* issuing — if
 * the cancel fails nothing is issued, so the user is never left holding the
 * compromised card alongside a new one.
 *
 * The admin identity comes from the Firebase token server-side, never from
 * here, so the audit row names whoever is actually signed in.
 */
export const issueUserCard = (userId: string, request: IssueCardRequest) =>
  api.post<{ data: IssueCardResult }>(
    `/admin/v1/users/${userId}/card/issue`,
    request,
  );

/**
 * What the re-link dialog opens with: every card the issuer holds for this
 * cardholder, which can be attached back to the account, and why the rest
 * cannot.
 *
 * Read when the dialog opens rather than with the card panel — it calls the
 * issuer for the live card list.
 */
export const getCardRelinkContext = (userId: string) =>
  api.get<{ data: CardRelinkContext }>(
    `/admin/v1/users/${userId}/card/relink-context`,
  );

/**
 * Attach a card the issuer still holds back to this user's account — for an
 * account that was closed and reopened, which loses its card link. Nothing is
 * issued or cancelled. The admin identity comes from the Firebase token
 * server-side, never from here.
 */
export const relinkUserCard = (userId: string, request: RelinkCardRequest) =>
  api.post<{ data: RelinkCardResult }>(
    `/admin/v1/users/${userId}/card/relink`,
    request,
  );

export const getCardCountryException = (userId: string) =>
  api.get<{ data: CardCountryExceptionState }>(
    `/admin/v1/users/${userId}/card/country-exception`,
    { quietErrors: true },
  );

export const changeCardCountryException = (
  userId: string,
  { action, ...input }: CardCountryExceptionChange,
) =>
  api.post<{ data: { success: boolean } }>(
    `/admin/v1/users/${userId}/card/country-exception/${action}`,
    input,
  );

/**
 * Clear the card error a failed issuance left on this user's account, so
 * their app offers Activate again — for when the issuer has fixed the cause.
 * Nothing is issued. The admin identity comes from the Firebase token
 * server-side, never from here.
 */
export const clearUserCardActivationFailure = (
  userId: string,
  reason: string,
  previewToken?: string,
) =>
  api.post<{ data: ClearActivationFailureResult }>(
    `/admin/v1/users/${userId}/card/activation-failure/clear`,
    { reason, ...(previewToken ? { previewToken } : {}) },
  );

/**
 * What clearing this user's card error would do, read live: the error with
 * its diagnostics, and for a Wirex name error whether Wirex's profile now
 * holds the name (presence only). Changes nothing; its `previewToken` goes
 * with the clear, which is refused (409) if the error changed since.
 */
export const previewClearUserCardActivationFailure = (userId: string) =>
  api.get<{ data: ClearActivationFailurePreview }>(
    `/admin/v1/users/${userId}/card/activation-failure/clear-preview`,
  );

/**
 * What saving an edit to the card name retry settings would do: each setting
 * now and after, and the stuck applications whose state it changes.
 */
export const previewCardNameRetryConfig = (
  changes: UpdateCardNameRetryConfig,
) =>
  api.post<CardNameRetryPreview>(
    "/admin/v1/general-config/card-name-retry/preview",
    changes,
  );

/**
 * Save a previewed edit. Refused (409) when the stored settings changed since
 * the preview; audited with the optional note.
 */
export const saveCardNameRetryConfig = (
  changes: UpdateCardNameRetryConfig,
  previewToken: string,
  reason?: string,
) =>
  api.patch<CardNameRetryConfig>("/admin/v1/general-config/card-name-retry", {
    ...changes,
    previewToken,
    ...(reason ? { reason } : {}),
  });

/**
 * What saving a card balance split notice edit would do, worked out by the
 * server; for one cardholder (username or user id) when named. Read-only.
 */
export const previewCardSplitNoticeConfig = (
  changes: UpdateCardSplitNoticeConfig,
  cardholder?: string,
) =>
  api.post<CardSplitNoticePreview>(
    "/admin/v1/general-config/card-split-notice/preview",
    { ...changes, ...(cardholder ? { cardholder } : {}) },
  );

/**
 * Save a previewed split notice edit. Refused (409) when the stored settings
 * changed since the preview; audited with the optional note.
 */
export const saveCardSplitNoticeConfig = (
  changes: UpdateCardSplitNoticeConfig,
  previewToken: string,
  reason?: string,
) =>
  api.patch<CardSplitNoticeConfig>(
    "/admin/v1/general-config/card-split-notice",
    {
      ...changes,
      previewToken,
      ...(reason ? { reason } : {}),
    },
  );

/**
 * Freeze or unfreeze a user's card. The admin identity is taken from the
 * Firebase token server-side — never sent from here — so the audit row and the
 * Slack message name whoever is actually signed in.
 */
export const setUserCardFreeze = (
  userId: string,
  freeze: boolean,
  reason?: string,
) =>
  api.post(`/admin/v1/users/${userId}/card/freeze`, {
    freeze,
    ...(reason ? { reason } : {}),
  });

/**
 * Lift the card-spend block a failed sweep put on a Safe.
 *
 * Only clears the block. The arrears hold stays pinned and keeps reducing
 * the card's spending power, so this is for once the debt is recovered or
 * written off, not a way to let the user spend it again. The admin identity
 * comes from the Firebase token server-side.
 */
export const unblockCardSpend = (safeAddress: string) =>
  api.post<{ unblocked: boolean }>(
    `/admin/v1/cash-ops/safes/${safeAddress}/unblock`,
  );

/**
 * Every card blocked from spending, the ones that need support first. Closed
 * accounts, whose closure block is expected, only when `includeClosed` is set.
 */
export const getCardSpendBlocks = (query: CardSpendBlockListQuery) =>
  api.get<{ data: CardSpendBlockList }>(`/admin/v1/users/card-spend-blocks`, {
    params: {
      ...(query.includeClosed ? { includeClosed: true } : {}),
      ...(query.windowDays ? { windowDays: query.windowDays } : {}),
    },
    // The page shows its own error and a retry, so no second toast.
    quietErrors: true,
  });

/**
 * What lifting this user's leftover closure block would do, and whether it
 * may. Read-only; the lift re-checks everything.
 */
export const getClosureBlockPreview = (userId: string, windowDays?: number) =>
  api.get<{ data: ClosureBlockLiftPreview }>(
    `/admin/v1/users/${userId}/card/closure-block`,
    // The dialog shows its own error and a retry, so no second toast.
    { params: windowDays ? { windowDays } : {}, quietErrors: true },
  );

/**
 * Lift the card-spend block a closure left on an account that is open again.
 * The admin identity comes from the Firebase token server-side, and the lift
 * is written to the audit trail and posted to Slack with the reason.
 */
export const liftClosureBlock = (userId: string, reason: string) =>
  api.post<{ data: LiftClosureBlockResult }>(
    `/admin/v1/users/${userId}/card/closure-block/lift`,
    { reason },
  );

/**
 * Everything reserved against this user's card spending power, on every
 * instance, each joined to its payment and marked stale when nothing will
 * ever clear it.
 */
export const getUserCardHolds = (userId: string) =>
  api.get<CardHolds>(`/admin/v1/cash-ops/users/${userId}/holds`);

/**
 * Release one hold-store entry, handing its amount back to the card. Refused
 * with a 409 when the entry changed since it was loaded, so re-read and
 * check it again. The admin identity comes from the Firebase token
 * server-side.
 */
export const releaseUserCardHold = (
  userId: string,
  uniqueOperationId: string,
  body: ReleaseCardHoldRequest,
) =>
  api.post<ReleaseCardHoldResult>(
    `/admin/v1/cash-ops/users/${userId}/holds/${uniqueOperationId}/release`,
    body,
  );

/**
 * Card spends Wirex paid for that we never swept from this user's Safe, with
 * what the Safe can cover right now.
 */
export const getUserUncollectedSettlements = (userId: string) =>
  api.get<UncollectedSettlements>(
    `/admin/v1/cash-ops/users/${userId}/uncollected`,
  );

/**
 * Collect one of them: books the debit and starts the normal sweep from the
 * user's Safe. Refused with a 409 when the Safe cannot cover it, unless
 * `force` is set. The admin identity comes from the Firebase token
 * server-side.
 */
export const collectUserSettlement = (
  userId: string,
  uniqueOperationId: string,
  body: CollectSettlementRequest,
) =>
  api.post<CollectSettlementResult>(
    `/admin/v1/cash-ops/users/${userId}/uncollected/${uniqueOperationId}/collect`,
    body,
  );

/**
 * This user's tier trials: the one that is open — waiting to be started or
 * running — plus the history behind it.
 *
 * Read before offering the gift form: an open trial is what makes the operator
 * choose between replacing it and extending it, and the backend refuses a gift
 * that does not say which.
 */
export const getUserTierTrials = (userId: string) =>
  api.get<{ data: TierTrialView }>(`/admin/v1/users/${userId}/tier-trial`);

/**
 * This user's tier membership: what they have locked, what they are paying for,
 * and the history behind both.
 *
 * The same payload the app renders, deliberately — the first question support
 * is asked about a tier is "why am I not Prime?", and answering it means
 * looking at exactly what the user is looking at. The lock figures are read
 * from the chain on every request rather than from a cache of it.
 */
export const getUserTierMembership = (userId: string) =>
  api.get<{ data: TierMembershipView }>(
    `/admin/v1/users/${userId}/tier-membership`,
  );

/**
 * Re-read a user's locked FUSE from the chain and record what each tranche was
 * worth when it was locked, so the tier stops following the live soFUSE rate.
 * Only ever holds a tier up; safe to repeat. The admin's name on the audit row
 * comes from the Firebase token, never from here.
 */
export const reevaluateTierLock = (
  userId: string,
  reason?: string,
  /**
   * The prices to pin, only when the preview says `needsThresholds`: the lock
   * has no record and the price on the day it was opened is not on record.
   */
  thresholds?: TierLockThresholds,
) =>
  api.post<{ data: TierLockReevaluationResult }>(
    `/admin/v1/users/${userId}/tier-lock/reevaluate`,
    { reason: reason || undefined, ...(thresholds ?? {}) },
  );

/**
 * What re-evaluating this user's lock would do, without doing it — chiefly
 * whether the price it was bought at is on record or has to be entered.
 *
 * Quiet: the dialog still works without it (a backend from before it existed
 * has no such route), so a failure here should not toast.
 */
export const getTierLockReevaluationPreview = (userId: string) =>
  api.get<{ data: TierLockReevaluationPreview }>(
    `/admin/v1/users/${userId}/tier-lock/reevaluate`,
    { quietErrors: true },
  );

/** Days of readings the user page asks for: the contract's default window. */
export const TIER_BALANCE_USER_DAYS = 45;

/**
 * This user's Hold in Earn route: whether they have access and why, the route
 * as the app computes it (even without access), their daily readings and
 * event log, newest first, and the periods the route granted a tier.
 *
 * Quiet: a side card on the user page and in the support inbox, which shows
 * its own state when the read fails (or the backend predates the route).
 */
export const getUserTierBalance = (
  userId: string,
  days = TIER_BALANCE_USER_DAYS,
) =>
  api.get<{ data: TierBalanceUserView }>(
    `/admin/v1/users/${userId}/tier-balance`,
    { params: { days }, quietErrors: true },
  );

/**
 * What re-evaluating this user's route would do, without doing it: a fresh
 * chain read of their qualifying Earn balance, and the route before and after.
 */
export const getTierBalanceReevaluationPreview = (userId: string) =>
  api.get<{ data: TierBalanceReevaluationPreview }>(
    `/admin/v1/users/${userId}/tier-balance/reevaluate`,
  );

/**
 * Re-read this user's Earn balance from the chain and apply the route's rules
 * to it now. The reason is required and lands on the user's audit trail with
 * the admin's name, which the backend takes from the Firebase token.
 */
export const reevaluateTierBalance = (userId: string, reason: string) =>
  api.post<{ data: TierBalanceReevaluationPreview }>(
    `/admin/v1/users/${userId}/tier-balance/reevaluate`,
    { reason },
  );

/**
 * Gift this user a temporary tier upgrade.
 *
 * The trial is issued waiting for the user to accept it — the duration runs
 * from their activation, not from now — and grants its tier on top of whatever
 * their points and FUSE balance already earn, without touching either. When it
 * ends they simply return to their earned tier.
 *
 * `onExistingTrial` is required when the user already has one open: pass
 * `replace` to swap their trial for this one, or `extend` to add these days to
 * it at the tier it already grants.
 *
 * The admin identity comes from the Firebase token server-side, never from
 * here, so the audit row names whoever is actually signed in.
 */
export const issueUserTierTrial = (
  userId: string,
  request: IssueTierTrialRequest,
) =>
  api.post<{ data: IssueTierTrialResult }>(
    `/admin/v1/users/${userId}/tier-trial`,
    request,
  );

/**
 * Gift the same tier trial to a list of users, named by username.
 *
 * Succeeds as a whole and reports per user: the response carries a row for
 * every line submitted saying whether it was gifted, extended, replaced,
 * skipped because they already had a trial, not found, or failed — so one
 * mistyped username costs that line and nothing else. Only a gift that is
 * wrong for everybody — a duration outside the bounds, an empty list — is
 * refused outright, before anything has been issued.
 *
 * `onExistingTrial` decides once, for the whole batch, what happens to the
 * users who already hold a trial. Omitted, they are left alone.
 */
export const batchIssueTierTrials = (request: BatchIssueTierTrialRequest) =>
  api.post<{ data: BatchIssueTierTrialResult }>(
    "/admin/v1/users/tier-trial/batch",
    request,
  );

/**
 * Take a tier trial back — one the user has not opened, or one already running.
 * Either way they return to the tier their points and FUSE balance earn them.
 */
export const revokeUserTierTrial = (
  userId: string,
  options: { trialId?: string; reason?: string } = {},
) =>
  api.post<{ data: TierTrial }>(
    `/admin/v1/users/${userId}/tier-trial/revoke`,
    options,
  );

/**
 * Put this user's PermanentlyFailed cashback back in the retry queue. The
 * retry cron pays it through the normal payout path within 30 minutes; safe to
 * repeat. The admin's name on the audit row comes from the Firebase token.
 */
export const reevaluateFailedCashback = (userId: string, reason?: string) =>
  api.post<{ data: ReevaluateFailedCashbackResult }>(
    `/admin/v1/users/${userId}/cashback/reevaluate`,
    { reason: reason || undefined },
  );

/**
 * Re-read this user's on-chain activity on every chain, for "a transfer is
 * missing from my history". The app's sync only reads what is new since its
 * last run; this clears how far it got and reads the newest transfers again.
 * Only adds rows that are missing; safe to repeat. Audited.
 */
export const resyncUserActivity = (userId: string, reason?: string) =>
  api.post<{ data: ActivityResyncResult }>(
    `/admin/v1/users/${userId}/activity/resync`,
    { reason: reason || undefined },
  );

/**
 * Every PermanentlyFailed cashback row across all cardholders, with who it
 * belongs to, what it is owed and why it gave up. Backs Config → Bulk.
 */
export const getStuckCashback = () =>
  api.get<{ data: StuckCashbackList }>("/admin/v1/cashback/permanently-failed");

/**
 * Put the chosen PermanentlyFailed rows back in the retry queue, across any
 * number of users. The retry cron pays them through the normal payout path;
 * rows already re-sent or paid, and rows whose user has no Safe, come back as
 * skipped. Each user's audit trail records it under the admin's name.
 */
export const bulkReevaluateFailedCashback = (
  cashbackIds: string[],
  reason?: string,
) =>
  api.post<{ data: BulkReevaluateFailedCashbackResult }>(
    "/admin/v1/cashback/permanently-failed/reevaluate",
    { cashbackIds, reason: reason || undefined },
  );

/**
 * Cashback a refund voided when only part of the purchase came back, across
 * every user, with what each kept and what it earns. Read-only.
 */
export const getPartialRefundVoidedCashback = () =>
  api.get<{ data: PartialRefundVoidedList }>(
    "/admin/v1/cashback/partial-refund-voided",
  );

/**
 * Put the chosen rows back in the escrow queue, owed on the part of each
 * purchase the user kept. The hourly escrow run pays them through the normal
 * payout path; rows already restored, or whose refund turns out not to be
 * partial, come back as skipped.
 */
export const restorePartialRefundVoidedCashback = (
  cashbackIds: string[],
  reason?: string,
) =>
  api.post<{ data: PartialRefundRestoreResult }>(
    "/admin/v1/cashback/partial-refund-voided/restore",
    { cashbackIds, reason: reason || undefined },
  );

/**
 * Cashback a payout marked as sending and stopped on before recording its
 * transfer, across every user. Read-only.
 */
export const getStuckCashbackSends = () =>
  api.get<{ data: StuckSendList }>("/admin/v1/cashback/stuck-sends");

/**
 * Check one on chain: the payout wallet's transfers to the user since the
 * mark, and what Confirm would do. Writes nothing. Its refusals are shown in
 * the dialog, so they are not also toasted.
 */
export const previewStuckCashbackSend = (cashbackId: string) =>
  api.post<{ data: StuckSendPreview }>(
    `/admin/v1/cashback/stuck-sends/${cashbackId}/preview`,
    {},
    { quietErrors: true },
  );

/**
 * Close it as paid, or release it to be paid again, as its check decided. The
 * server runs the check again and writes only if it still matches
 * `confirmation`.
 */
export const resolveStuckCashbackSend = (
  cashbackId: string,
  body: { action: StuckSendAction; confirmation: string; reason?: string },
) =>
  api.post<{ data: StuckSendResolveResult }>(
    `/admin/v1/cashback/stuck-sends/${cashbackId}/resolve`,
    { ...body, reason: body.reason || undefined },
  );

/**
 * What putting this user's tier-trial cashback terms back on the purchases made
 * during their trials would change. Read-only.
 */
export const getTrialCashbackTerms = (userId: string) =>
  api.get<{ data: TrialCashbackCorrectionPlan }>(
    `/admin/v1/users/${encodeURIComponent(userId)}/cashback/trial-terms`,
  );

/**
 * Apply the trial-terms corrections the admin approved. Nothing is sent from
 * here: the hourly escrow run pays re-queued rows and top-ups through the
 * normal payout path. Rows changed since the preview come back as skipped.
 */
export const applyTrialCashbackTerms = (
  userId: string,
  cashbackIds: string[],
  reason?: string,
) =>
  api.post<{ data: ApplyTrialCashbackTermsResult }>(
    `/admin/v1/users/${encodeURIComponent(userId)}/cashback/trial-terms`,
    { cashbackIds, reason: reason || undefined },
  );

/**
 * Withhold this user's unpaid cashback: every Escrowed, Pending or Failed row
 * is marked Ineligible so no cron pays it. For accounts found abusing rewards;
 * rows already paid are left alone. The reason is required and goes on the
 * audit trail with the admin's name from the Firebase token.
 */
export const withholdUserCashback = (userId: string, reason: string) =>
  api.post<{ data: WithholdCashbackResult }>(
    `/admin/v1/users/${encodeURIComponent(userId)}/cashback/withhold`,
    { reason },
  );

/**
 * Pin a cashback rate to this cardholder, or clear it by passing `null`.
 *
 * The rate is a fraction, not a percent — 0.03 is 3% — matching how tier rates
 * are stored. It overrides what their tier pays for every purchase from now on;
 * escrows already outstanding keep the rate they were created at.
 *
 * The admin identity comes from the Firebase token server-side, never from
 * here, so the audit row names whoever is actually signed in.
 */
export const setUserCashbackPercentage = (
  userId: string,
  percentage: number | null,
  reason?: string,
) =>
  api.post<{ data: SetUserCashbackPercentageResult }>(
    `/admin/v1/users/${userId}/cashback-percentage`,
    { percentage, ...(reason ? { reason } : {}) },
  );

/**
 * Pin a cashback rate to one purchase, or clear it by passing `null`.
 *
 * The most specific of the three levels: it outranks the cardholder's own rate
 * and their tier's. When the purchase's cashback has already accrued and is
 * still owed, that row is re-priced too — the result says whether it was.
 */
export const setTransactionCashbackPercentage = (
  transactionId: string,
  percentage: number | null,
  reason?: string,
) =>
  api.post<SetTransactionCashbackPercentageResult>(
    `/admin/v1/card-transactions/${encodeURIComponent(
      transactionId,
    )}/cashback-percentage`,
    { percentage, ...(reason ? { reason } : {}) },
  );

/**
 * What saving a rate on this purchase, or clearing the one it has, would do
 * under the per-purchase cashback limit: whether it earns on the part the
 * limit leaves or on all of the purchase. Writes nothing.
 *
 * Quiet: the rate dialog works without it, and says so when it fails.
 */
export const previewTransactionCashbackPercentage = (transactionId: string) =>
  api.get<TransactionCashbackPercentagePreview>(
    `/admin/v1/card-transactions/${encodeURIComponent(
      transactionId,
    )}/cashback-percentage/preview`,
    { quietErrors: true },
  );

/**
 * Reopen an account its owner closed with the in-app "Delete account".
 *
 * Closure never removed what the account is made of — the passkeys, the Safe
 * and its funds, activity and rewards — so this lets the user sign straight
 * back in with the passkey they already have. The reason is required: it is
 * written to the audit trail and posted to Slack with the admin's name.
 *
 * Refused with a 409 for an account that is not closed. The admin identity
 * comes from the Firebase token server-side, never from here.
 */
export const recoverUserAccount = (userId: string, reason: string) =>
  api.post<{ data: RecoverAccountResult }>(
    `/admin/v1/users/${userId}/account/recover`,
    { reason },
  );

/**
 * Suspend an account — the reversible block. Every request it makes is
 * refused, its sessions are invalidated, and it cannot sign in or start a
 * recovery until the suspension is lifted. Passkeys, the Safe, the card and
 * rewards are untouched; the card is frozen separately.
 *
 * The reason is required: it goes to the audit trail and Slack with the admin's
 * name. Refused with a 409 for an account that is already suspended. The admin
 * identity comes from the Firebase token server-side, never from here.
 */
export const suspendUserAccount = (userId: string, reason: string) =>
  api.post<{ data: SuspendAccountResult }>(
    `/admin/v1/users/${userId}/account/suspend`,
    { reason },
  );

/**
 * Lift a suspension. The owner signs back in with the passkey they already
 * have; the sessions the suspension ended stay ended. Refused with a 409 for an
 * account that is not suspended.
 */
export const unsuspendUserAccount = (userId: string, reason: string) =>
  api.post<{ data: UnsuspendAccountResult }>(
    `/admin/v1/users/${userId}/account/unsuspend`,
    { reason },
  );

/**
 * Rain sunset for one user: whether they are affected, whether they can move
 * to Wirex, and how far their move got. Read-only.
 */
export const getUserRainSunset = (userId: string) =>
  api.get<{ data: UserRainSunsetState }>(
    `/admin/v1/users/${userId}/rain-sunset`,
  );

/**
 * Preview linking the user's existing Sumsub check to their move to Wirex:
 * what Sumsub says (read live), what confirming would do, and what blocks it.
 * Read-only.
 */
export const previewSumsubLink = (userId: string) =>
  api.get<{ data: SumsubLinkPreview }>(
    `/admin/v1/users/${userId}/sumsub-link`,
  );

/**
 * Confirm a preview: link the check, and send an approval to Wirex. Refused
 * (409) if anything changed since the preview; audited with the reason either
 * way.
 */
export const linkSumsubCheck = (
  userId: string,
  previewToken: string,
  reason: string,
) =>
  api.post<{ data: SumsubLinkResult }>(
    `/admin/v1/users/${userId}/sumsub-link`,
    { previewToken, reason },
  );

/**
 * Preview re-checking the user's Wirex status: what Wirex says now (read
 * live), what our record says, and what confirming would change. Read-only.
 */
export const previewWirexRecheck = (userId: string) =>
  api.get<{ data: WirexRecheckPreview }>(
    `/admin/v1/users/${userId}/wirex-recheck`,
  );

/**
 * Confirm a Wirex re-check preview: record what Wirex says and tell the user
 * about a decision. Refused (409) if anything changed since the preview;
 * audited with the reason either way.
 */
export const recheckWirexStatus = (
  userId: string,
  previewToken: string,
  reason: string,
) =>
  api.post<{ data: WirexRecheckResult }>(
    `/admin/v1/users/${userId}/wirex-recheck`,
    { previewToken, reason },
  );

/**
 * Whether this user's identity verification can be cleared so they can start a
 * new one, and what is in the way when it cannot. Read-only — it also carries
 * the provider's reason codes, so the card can show why they were declined.
 */
export const getKycResetEligibility = (userId: string) =>
  api.get<{ data: KycResetEligibility }>(
    `/admin/v1/users/${userId}/kyc/reset-eligibility`,
  );

/**
 * Clear a declined identity verification so the user can start a new one.
 *
 * Narrow by design: it clears our record of the decision — including a failed
 * hand-off to the card issuer and any deposit hold on it — and nothing else: no
 * issuer consumer is deleted, no card is touched, nothing is sent to the
 * issuer, and the provider's own decision is not overturned. The reason is required; it is written to the
 * audit trail with the admin's name, and refusals are recorded too.
 */
export const resetKycVerification = (userId: string, reason: string) =>
  api.post<{ data: KycResetResult }>(`/admin/v1/users/${userId}/kyc/reset`, {
    reason,
  });

/**
 * Where this user's Rain virtual-account onboarding is stuck, and who has to act
 * next. Read-only; asks Didit for the live session status when our record lags.
 */
export const getVirtualAccountOnboarding = (userId: string) =>
  api.get<{ data: VirtualAccountOnboardingState }>(
    `/admin/v1/users/${userId}/virtual-account/onboarding`,
  );

/**
 * Re-submit a Didit-approved virtual-account application that never reached
 * Rain. Refused (409) unless that is the step the user is stuck on; audited
 * either way.
 */
export const retryVirtualAccountOnboarding = (
  userId: string,
  reason?: string,
) =>
  api.post<{ data: VirtualAccountOnboardingRetryResult }>(
    `/admin/v1/users/${userId}/virtual-account/onboarding/retry`,
    reason ? { reason } : {},
  );

/**
 * Each provider's virtual-account data for this user — Rain's USD account and
 * Wirex's EUR IBAN — and whether support can remove it. Read-only.
 */
export const getVirtualAccountRemoval = (userId: string) =>
  api.get<{ data: VirtualAccountRemovalState }>(
    `/admin/v1/users/${userId}/virtual-account/removal`,
  );

/**
 * Remove one provider's virtual-account data, so the user can open the other
 * provider's account (or to clear a leftover application). Deletes data at
 * Rain that cannot be restored; refused (409) where a card shares the
 * verification. Audited either way.
 */
export const removeVirtualAccountData = (
  userId: string,
  provider: VirtualAccountProvider,
  reason: string,
) =>
  api.post<{ data: VirtualAccountRemovalResult }>(
    `/admin/v1/users/${userId}/virtual-account/remove`,
    { provider, reason },
  );

/**
 * The user's Wirex bank accounts as last read from Wirex, and any rail still
 * being watched. Read-only; asks Wirex nothing.
 */
export const getWirexBankAccounts = (userId: string) =>
  api.get<{ data: WirexBankAccountsAdminState }>(
    `/admin/v1/users/${userId}/wirex-bank-accounts`,
  );

/**
 * Read the user's Wirex bank accounts from Wirex now. Wirex sends nothing when
 * an account fails, is blocked or is closed, so this is how a ticket checks.
 * Changes nothing at Wirex: it never re-opens an account.
 */
export const refreshWirexBankAccounts = (userId: string) =>
  api.post<{ data: WirexBankAccountsAdminRefresh }>(
    `/admin/v1/users/${userId}/wirex-bank-accounts/refresh`,
    {},
  );

/** Every admin action taken on this user, newest first. */
export const getUserAuditLog = (userId: string) =>
  api.get<{ data: AdminAuditEntry[] }>(`/admin/v1/users/${userId}/audit-log`);

/** One page of everything admins have changed, newest first. */
export const getAuditLog = (params: Record<string, string>) =>
  api.get<AuditLogPage>("/admin/v1/audit-log", { params });

/** The admins, actions and areas the audit log can be filtered by. */
export const getAuditLogFilterOptions = () =>
  api.get<AuditLogFilterOptions>("/admin/v1/audit-log/filters");

/**
 * Whether this user can get back in on their own, and what is stopping them.
 * Read-only — the first thing to check on a lockout ticket.
 */
export const getRecoveryEligibility = (userId: string) =>
  api.get<{ data: RecoveryEligibility }>(
    `/admin/v1/users/${userId}/account/recovery-eligibility`,
  );

/**
 * Mail a recovery code to the account's own address, for a user who cannot
 * reach the recovery screen. The code never comes back to us.
 */
export const sendRecoveryCode = (userId: string, reason: string) =>
  api.post<{ data: SendRecoveryCodeResult }>(
    `/admin/v1/users/${userId}/account/send-recovery-code`,
    { reason },
  );

/**
 * Set or correct the address this account recovers through. Whoever holds it
 * can start a recovery, so this is only ever used once the request has been
 * tied to the account's owner some other way.
 */
export const setAccountEmail = (
  userId: string,
  email: string,
  reason: string,
) =>
  api.post<{ data: SetAccountEmailResult }>(
    `/admin/v1/users/${userId}/account/email`,
    { email, reason },
  );

/**
 * Whether this user has authenticator-app 2FA, when it was set up and last
 * used, and whether wrong codes have locked it. Read-only; never the secret.
 */
export const getTwoFactorStatus = (userId: string) =>
  api.get<{ data: TwoFactorStatus }>(
    `/admin/v1/users/${userId}/account/two-factor`,
  );

/**
 * Remove this user's authenticator-app 2FA, for an owner who lost the device
 * it lived on. Sends stop asking for a code until they set 2FA up again, so it
 * is only ever run once the request has been tied to the owner. The reason is
 * required; it is written to the audit trail and posted to Slack with the
 * admin's name. Refused with a 409 when there is nothing to reset.
 */
export const resetTwoFactor = (userId: string, reason: string) =>
  api.post<{ data: ResetTwoFactorResult }>(
    `/admin/v1/users/${userId}/account/two-factor/reset`,
    { reason },
  );

// --- Security: bulk session revoke -----------------------------------------

/**
 * Preview a bulk session revoke: for each account id, who it is, its balance,
 * and how many live sessions a revoke would end. Read-only — nothing is signed
 * out by this call.
 */
export const bulkSessionPreview = (userIds: string[]) =>
  api.post<{ data: BulkSessionPreview }>(
    "/admin/v1/security/sessions/preview",
    {
      userIds,
    },
  );

/**
 * Revoke every login session for each listed account: their refresh tokens are
 * invalidated, so each session ends when its access token expires and the
 * account must sign in again. Not selective — the real owner is signed out too —
 * so it is an incident-response action. The reason is written to every account's
 * audit row; the admin identity comes from the Firebase token server-side.
 */
export const bulkRevokeSessions = (userIds: string[], reason: string) =>
  api.post<{ data: BulkRevokeResult }>("/admin/v1/security/sessions/revoke", {
    userIds,
    reason,
  });

/**
 * The failures behind an error Ref a user shared (`9C1B-4F2A`), or behind a
 * full GlitchTip event ID or request ID. An 8-character Ref can repeat over
 * months, so each match carries its user.
 */
export const lookupClientErrors = (query: string) =>
  api.get<{ data: ClientErrorMatch[] }>("/admin/v1/errors", {
    params: { query },
  });

/** The failures the app showed this user, newest first. */
export const getUserClientErrors = (userId: string, limit = 20) =>
  api.get<{ data: ClientErrorReport[] }>(`/admin/v1/errors/users/${userId}`, {
    params: { limit },
  });

/**
 * This user's referral cashback from both sides: the reward they earn as
 * someone's referred friend, and one row per friend they invited.
 */
export const getUserReferrals = (userId: string) =>
  api.get<{ data: AdminUserReferrals }>(`/admin/v1/users/${userId}/referrals`);

/**
 * Put a referred friend's reversed or expired reward back through the current
 * rules, reinstating it if it stands. Never pays out itself: a reinstated
 * reward is paid by the next payout sweep. The reason is required and lands on
 * the friend's audit trail with the admin's name, which the backend takes from
 * the Firebase token, never from here.
 */
export const reevaluateReferralReward = (
  referredUserId: string,
  reason: string,
) =>
  api.post<{ data: ReferralReevaluationResult }>(
    `/admin/v1/users/${referredUserId}/referral-reward/reevaluate`,
    { reason },
  );

// --- Referral v4 + card credit ---------------------------------------------

/**
 * The payload of a response, whether or not the endpoint wraps it in
 * `{ data }`. The user endpoints here do and the analytics ones don't, and the
 * v4 endpoints were specified bare; reading both keeps the screens working
 * whichever way they ship. Only a body that is *exactly* `{ data: … }` is
 * unwrapped, so a payload with its own `data` field is left alone.
 */
export function unwrapData<T>(body: unknown): T {
  if (
    body !== null &&
    typeof body === "object" &&
    !Array.isArray(body) &&
    "data" in body &&
    Object.keys(body).length === 1
  ) {
    return (body as { data: T }).data;
  }
  return body as T;
}

/**
 * What the signed-in admin may do with referral v4: edit its config, grant
 * and remove card credit, and decide the review queue. Read quietly — every
 * screen that asks shows its own state when it fails.
 */
export const getReferralV4Access = async () =>
  unwrapData<ReferralV4Access>(
    (
      await api.get("/admin/v1/referral-v4/access", {
        quietErrors: true,
      })
    ).data,
  );

/** This user's card credit: balance, lifetime totals and the full ledger. */
export const getUserCardCredit = async (userId: string) =>
  unwrapData<AdminCardCredit>(
    (
      await api.get(`/admin/v1/users/${userId}/card-credit`, {
        quietErrors: true,
      })
    ).data,
  );

/**
 * Give this user card credit (0 < amount ≤ 500). The reason is required and
 * lands on the ledger entry and the audit trail with the admin's name, which
 * the backend takes from the Firebase token.
 */
export const grantUserCardCredit = async (
  userId: string,
  body: CardCreditAdjustment,
) =>
  unwrapData<AdminCardCredit>(
    (await api.post(`/admin/v1/users/${userId}/card-credit/grant`, body)).data,
  );

/** Take card credit back, up to what is available (409 otherwise). */
export const removeUserCardCredit = async (
  userId: string,
  body: CardCreditAdjustment,
) =>
  unwrapData<AdminCardCredit>(
    (await api.post(`/admin/v1/users/${userId}/card-credit/remove`, body)).data,
  );

/**
 * Referral v4 from both sides: this user as a referrer (bonus limit, totals,
 * every friend with their rewards) and their own invite as a friend.
 */
export const getUserReferralsV4 = async (userId: string) =>
  unwrapData<AdminUserReferralsV4>(
    (
      await api.get(`/admin/v1/users/${userId}/referrals-v4`, {
        quietErrors: true,
      })
    ).data,
  );

/**
 * Cancel a v4 reward that has not been credited yet (on hold, over the bonus
 * limit, or under review). The reason is required.
 */
export const cancelReferralV4Reward = async (
  rewardId: string,
  reason: string,
) =>
  unwrapData<AdminReferralV4Reward>(
    (
      await api.post(
        `/admin/v1/referral-v4/rewards/${encodeURIComponent(rewardId)}/cancel`,
        { reason },
      )
    ).data,
  );

/**
 * Write off an open referral debt by hand: it stops being recovered from the
 * user's future bonuses and spend share. The note is optional; the backend
 * records the write-off on the audit trail with the admin's name.
 */
export const writeOffReferralV4Debt = async (debtId: string, note?: string) =>
  unwrapData<AdminReferralV4Debt>(
    (
      await api.post(
        `/admin/v1/referral-v4/debts/${encodeURIComponent(debtId)}/write-off`,
        note ? { note } : {},
      )
    ).data,
  );

/**
 * The rewards config, read quietly — for screens that only need a few of its
 * values (the referral v4 schedule and limits) and show their own fallback
 * when it can't be read. The config pages load it through `useConfigEditor`.
 */
export const getRewardsConfigQuietly = async () =>
  (
    await api.get<FullRewardsConfig>("/admin/v1/rewards-config", {
      quietErrors: true,
    })
  ).data;

/** Rewards held for review — v4 and today's stuck legacy ones — by referrer. */
export const getReferralReviewQueue = async () =>
  unwrapData<ReferralReviewQueue>(
    (
      await api.get("/admin/v1/referral-v4/review", {
        quietErrors: true,
      })
    ).data,
  );

/** Approve or reject a set of review items; reports each one's outcome. */
export const decideReferralReview = async (
  body: ReferralReviewDecisionRequest,
) =>
  unwrapData<ReferralReviewDecisionResult>(
    (await api.post("/admin/v1/referral-v4/review", body)).data,
  );

/** Every referral boost, past, live and scheduled. */
export const getReferralBoosts = async () =>
  unwrapData<ReferralBoostAdmin[]>(
    (
      await api.get("/admin/v1/referral-boosts", {
        quietErrors: true,
      })
    ).data,
  );

export const createReferralBoost = async (body: ReferralBoostInput) =>
  unwrapData<ReferralBoostAdmin>(
    (await api.post("/admin/v1/referral-boosts", body)).data,
  );

export const updateReferralBoost = async (
  id: string,
  body: Partial<ReferralBoostInput>,
) =>
  unwrapData<ReferralBoostAdmin>(
    (
      await api.patch(
        `/admin/v1/referral-boosts/${encodeURIComponent(id)}`,
        body,
      )
    ).data,
  );

export const deleteReferralBoost = (id: string) =>
  api.delete(`/admin/v1/referral-boosts/${encodeURIComponent(id)}`);

/** Card credit and spend-share totals, the next payout and a weekly series. */
export const getReferralV4Analytics = async () =>
  unwrapData<ReferralV4Analytics>(
    (
      await api.get("/admin/v1/analytics/rewards/referrals-v4", {
        quietErrors: true,
      })
    ).data,
  );

// --- Config → Tokens --------------------------------------------------------

/**
 * The `swaptokens` list: every row, the chains a token can be added on, and
 * the deposit tokens the list has no row for yet.
 */
export const getTokenCatalogue = () =>
  api.get<{ data: TokenCatalogue }>("/admin/v1/tokens");

/**
 * The row a contract already has, or a new one read from the chain: name,
 * symbol and decimals from the contract, with the logo, price id and
 * cross-chain id the list already uses for that symbol. 400 when nothing
 * answers as an ERC-20 at that address.
 */
export const lookupToken = (chainId: number, address: string) =>
  api.get<{ data: TokenLookup }>("/admin/v1/tokens/lookup", {
    params: { chainId, address },
  });

/** Add a token. 409 when it is already listed, in any address case. */
export const createListedToken = (token: NewListedToken) =>
  api.post<{ data: ListedToken }>("/admin/v1/tokens", token);

/** Change a row. Chain, address and decimals are the token's own and stay. */
export const updateListedToken = (id: string, changes: ListedTokenChanges) =>
  api.patch<{ data: ListedToken }>(`/admin/v1/tokens/${id}`, changes);

/** Delete a row outright. Turning it off (`isActive: false`) keeps it. */
export const deleteListedToken = (id: string) =>
  api.delete<{ data: { id: string } }>(`/admin/v1/tokens/${id}`);

/**
 * Add deposit tokens the list is missing, by `chainId:address`. The backend
 * builds each row from its own deposit tables; keys no longer missing come
 * back as skipped.
 */
export const addMissingDepositTokens = (keys: string[]) =>
  api.post<{ data: { added: ListedToken[]; skipped: string[] } }>(
    "/admin/v1/tokens/deposit-tokens",
    { keys },
  );

// --- Config → Internal team ------------------------------------------------

/**
 * The internal team — Solid staff and testers — active members first, then the
 * ones an admin removed, with whether the Wirex EUR account is staged to the
 * team in this environment.
 */
export const getInternalTeam = () =>
  api.get<{ data: InternalTeamRoster }>("/admin/v1/internal-team");

/**
 * Put a user on the internal team. `user` is whatever the admin has to hand —
 * a username, an email or a user id — and the backend resolves it. Refused
 * with a 404 when no account matches and a 409 when they are already an
 * active member. The admin identity comes from the Firebase token server-side.
 */
export const addInternalTeamMember = (user: string, note?: string) =>
  api.post<{ data: InternalTeamMember }>("/admin/v1/internal-team", {
    user,
    ...(note ? { note } : {}),
  });

/**
 * Take a member off the internal team. Soft: the row stays, marked removed, so
 * it can be restored and the reason is still on the page. The reason is
 * required and lands on the user's audit trail with the admin's name.
 */
export const removeInternalTeamMember = (userId: string, reason: string) =>
  api.post<{ data: InternalTeamMember }>(
    `/admin/v1/internal-team/${userId}/remove`,
    { reason },
  );

/**
 * Give an internal team member a feature — the Wirex EUR account, the Credit &
 * Smart spend modes, the new deposit tokens, the AI API, referral v4, the Hold
 * in Earn tier route. Assigning one they already have is a no-op. Audited on
 * the member's profile.
 */
export const assignInternalTeamFeature = (
  userId: string,
  feature: InternalTeamFeatureKey,
) =>
  api.post<{ data: InternalTeamMember }>(
    `/admin/v1/internal-team/${userId}/features/${feature}`,
  );

/** Take a feature off an internal team member. They stay on the team. */
export const removeInternalTeamFeature = (
  userId: string,
  feature: InternalTeamFeatureKey,
) =>
  api.delete<{ data: InternalTeamMember }>(
    `/admin/v1/internal-team/${userId}/features/${feature}`,
  );

/** Put a removed member back on the internal team. */
export const restoreInternalTeamMember = (userId: string, note?: string) =>
  api.post<{ data: InternalTeamMember }>(
    `/admin/v1/internal-team/${userId}/restore`,
    note ? { note } : {},
  );

// --- Config → Rewards: Hold in Earn route ----------------------------------

/**
 * The Hold in Earn route's config and where it stands: the last runs, the next
 * intraday sample, how much history is collected, and how many users each
 * state holds — everyone measured, and members who actually hold the tier.
 *
 * Quiet: the section says so itself when the backend does not serve it yet.
 */
export const getTierBalanceOverview = () =>
  api.get<{ data: TierBalanceAdminOverview }>("/admin/v1/tier-balance", {
    quietErrors: true,
  });

/**
 * What saving these changes would do — the changes, state counts before and
 * after, the users whose route tier moves, and warnings — without saving.
 */
export const previewTierBalanceConfig = (changes: Partial<TierBalanceConfig>) =>
  api.post<{ data: TierBalanceConfigPreview }>(
    "/admin/v1/tier-balance/preview",
    changes,
  );

/**
 * Save config changes. Only send what was previewed, with the preview's
 * `revision` as `expectedRevision`: the server answers 409 when the settings
 * changed since. The admin identity comes from the Firebase token server-side.
 */
export const updateTierBalanceConfig = (body: TierBalanceConfigUpdate) =>
  api.patch<{ data: TierBalanceAdminOverview }>("/admin/v1/tier-balance", body);

/**
 * Run a measurement (`sample`, every user for `scope: "full"`) or the daily
 * evaluation (`evaluate`) now, instead of waiting for the schedule.
 */
export const runTierBalance = (body: TierBalanceRunRequest) =>
  api.post<{ data: TierBalanceRunResult }>("/admin/v1/tier-balance/run", body);

// --- Config → Rewards: Cashback bands (T-284) --------------------------------

/**
 * The cashback bands' config (with the bands' own tier rates) and where they
 * stand this month: users and spend counted, users past their band, tagged
 * team members, grandfathered paid Prime subscriptions. A count the server
 * could not read is null.
 *
 * Quiet: the section says so itself when the backend does not serve it yet.
 */
export const getCashbackBandsOverview = () =>
  api.get<{ data: CashbackBandsOverview }>("/admin/v1/cashback-bands", {
    quietErrors: true,
  });

/**
 * What saving these changes would do — the changes, warnings, and a month of
 * purchases priced on the caps and on the proposed bands — without saving.
 * `month` ('YYYY-MM') picks the simulated month; omit it for the server's
 * default (the last full month).
 */
export const previewCashbackBandsConfig = (body: CashbackBandsPreviewRequest) =>
  api.post<{ data: CashbackBandsPreview }>(
    "/admin/v1/cashback-bands/preview",
    body,
  );

/**
 * Save config changes. Only send what was previewed, with the preview's
 * `revision` as `expectedRevision` and its `confirmation`. 409: the settings
 * changed since, what is sent is not the change that was previewed, or
 * another save is in progress. 403: the admin account is not active. 503: the
 * account check failed. The admin identity comes from the Firebase token
 * server-side.
 */
export const updateCashbackBandsConfig = (body: CashbackBandsConfigUpdate) =>
  api.patch<{ data: CashbackBandsOverview }>("/admin/v1/cashback-bands", body);

/**
 * This user's band this month: whether they are on the bands and why, their
 * spend against the tier's limit, the rate they earn now, and the purchases
 * counted, newest first.
 *
 * Quiet: a side card on the user page, which shows its own state when the read
 * fails (or the backend predates the bands).
 */
export const getUserCashbackBands = (userId: string) =>
  api.get<{ data: CashbackBandsUserView }>(
    `/admin/v1/cashback-bands/users/${encodeURIComponent(userId)}`,
    { quietErrors: true },
  );

// --- Config → Rewards: Postponed terms --------------------------------------

/**
 * The previous terms (the bands' rates and limits and the card payment fee
 * before a change), today's, and every rule keeping members on the previous
 * terms. Quiet: the section says so itself when the backend does not serve it.
 */
export const getTermsPostponements = () =>
  api.get<{ data: TermsPostponementOverview }>(
    "/admin/v1/cashback-bands/postponements",
    { quietErrors: true },
  );

/** Who a new rule would keep on the previous terms. Saves nothing. */
export const previewTermsPostponement = (rule: TermsPostponementInput) =>
  api.post<{ data: TermsPostponementPreview }>(
    "/admin/v1/cashback-bands/postponements/preview",
    { rule },
  );

/** Add a rule a preview showed. 409: who it covers moved since; preview again. */
export const saveTermsPostponement = (body: {
  rule: TermsPostponementInput;
  confirmation: string;
  reason?: string;
}) =>
  api.post<{ data: TermsPostponementOverview }>(
    "/admin/v1/cashback-bands/postponements",
    body,
  );

/** What removing a rule would do. Saves nothing. */
export const previewRemoveTermsPostponement = (id: string) =>
  api.post<{ data: TermsPostponementRemovePreview }>(
    `/admin/v1/cashback-bands/postponements/${encodeURIComponent(id)}/remove-preview`,
    {},
  );

/** Remove a rule a preview showed: its members get today's terms. */
export const removeTermsPostponement = (
  id: string,
  body: { confirmation: string; reason?: string },
) =>
  api.post<{ data: TermsPostponementOverview }>(
    `/admin/v1/cashback-bands/postponements/${encodeURIComponent(id)}/remove`,
    body,
  );

/** What keeping today's terms as the previous terms would do. Saves nothing. */
export const previewPreviousTerms = () =>
  api.post<{ data: PreviousTermsPreview }>(
    "/admin/v1/cashback-bands/previous-terms/preview",
    {},
  );

/** Keep today's terms as the previous terms, as a preview showed. */
export const savePreviousTerms = (body: {
  confirmation: string;
  reason?: string;
}) =>
  api.post<{ data: TermsPostponementOverview }>(
    "/admin/v1/cashback-bands/previous-terms",
    body,
  );

// --- Config → Rewards: Cashback asset (T-505) -------------------------------

/**
 * The cashback asset settings and where they stand: picks per asset, this
 * month's changes, tagged team members. A count the server could not read is
 * null.
 *
 * Quiet: the section says so itself when the backend does not serve it yet.
 */
export const getCashbackAssetOverview = () =>
  api.get<{ data: CashbackAssetOverview }>("/admin/v1/cashback-asset", {
    quietErrors: true,
  });

/**
 * What saving these changes would do — the field diff, warnings, a $10 split
 * per asset and the users whose pick is switched off — without saving.
 */
export const previewCashbackAssetConfig = (body: CashbackAssetConfigPatch) =>
  api.post<{ data: CashbackAssetPreview }>(
    "/admin/v1/cashback-asset/preview",
    body,
  );

/**
 * Save what was previewed, with the preview's `revision` as
 * `expectedRevision` and its `confirmation`. 409: the settings changed since,
 * or what is sent is not the change that was previewed. `auditMissing`: saved,
 * but the audit log row could not be marked applied yet (a periodic server
 * check settles it from the save's write id).
 */
export const updateCashbackAssetConfig = (body: CashbackAssetConfigUpdate) =>
  api.patch<{ data: CashbackAssetSaveResult }>(
    "/admin/v1/cashback-asset",
    body,
  );

/**
 * What buying the referral pool's FUSE now would do: the rewards it takes,
 * the USDC it swaps, the FUSE quoted and anything blocking it. Read-only.
 */
export const previewCashbackAssetPoolBuy = () =>
  api.post<{ data: CashbackAssetPoolBuyPreview }>(
    "/admin/v1/cashback-asset/pool-buys/preview",
    {},
  );

/**
 * Buy what the preview showed. 409: what the pool is owed or the payout
 * wallet holds changed since, or a buy is already running. Answers with the
 * buy as started; the swap goes on server-side and the overview follows it.
 */
export const buyCashbackAssetPoolFuse = (body: CashbackAssetPoolBuyRequest) =>
  api.post<{ data: CashbackAssetPoolBuy }>(
    "/admin/v1/cashback-asset/pool-buys",
    body,
  );

/**
 * What converting rewards owed in a token their asset no longer pays to the
 * one it pays now (FUSE to soFUSE) would do. Read-only.
 */
export const previewCashbackAssetConversion = () =>
  api.post<{ data: CashbackAssetConversionPreview }>(
    "/admin/v1/cashback-asset/conversions/preview",
    {},
  );

/**
 * Convert what the preview showed. 409: a reward was claimed, priced or
 * added since, or the vault's rate moved: preview again.
 */
export const convertCashbackAssetRewards = (
  body: CashbackAssetConversionRequest,
) =>
  api.post<{ data: CashbackAssetConversionResult }>(
    "/admin/v1/cashback-asset/conversions",
    body,
  );

/**
 * One user's cashback asset: whether they have the picker and why, what they
 * are paid in, their picks and the month's change allowance.
 *
 * Quiet: a side card on the user page, which shows its own state.
 */
export const getUserCashbackAsset = (userId: string) =>
  api.get<{ data: CashbackAssetUserView }>(
    `/admin/v1/cashback-asset/users/${encodeURIComponent(userId)}`,
    { quietErrors: true },
  );

// --- Config → Countries ----------------------------------------------------

/**
 * Every country list (Wirex card, Rain card, Rain virtual account, TransFi),
 * the country catalog with display names, and the read-only code lists.
 */
export const getCountryAccess = () =>
  api.get<{ data: CountryAccessOverview }>("/admin/v1/country-access");

/**
 * Replace one list. Live for new sign-ups at once; added countries stay
 * pending until the provider side is confirmed. Refused with a 409 when
 * someone else saved the list after `expectedUpdatedAt`.
 */
export const updateCountryAccessList = (
  list: CountryAccessListKey,
  body: UpdateCountryAccessListRequest,
) =>
  api.put<{ data: CountryAccessList }>(
    `/admin/v1/country-access/${list}`,
    body,
  );

/** Generate a Didit questionnaire from a Rain list as it is stored now. */
export const createCountryAccessDiditQuestionnaire = (
  list: CountryAccessListKey,
) =>
  api.post<{ data: CreatedDiditQuestionnaire }>(
    `/admin/v1/country-access/${list}/didit-questionnaire`,
  );

/** Ask Didit whether the workflow runs the generated questionnaire yet. */
export const verifyCountryAccessDiditLink = (list: CountryAccessListKey) =>
  api.post<{ data: DiditLinkCheck }>(
    `/admin/v1/country-access/${list}/didit-link/verify`,
  );

/** Record that the provider side (Didit or Sumsub) now matches the list. */
export const confirmCountryAccessProvider = (
  list: CountryAccessListKey,
  note?: string,
) =>
  api.post<{ data: CountryAccessList }>(
    `/admin/v1/country-access/${list}/provider-confirmation`,
    note ? { note } : {},
  );

/** Rewrite the card and VA lists from the code constants. */
export const resetCountryAccessToDefaults = () =>
  api.post<{ data: CountryAccessOverview }>(
    "/admin/v1/country-access/reset-defaults",
  );

// --- Rewards / cohorts -----------------------------------------------------

export const getTierRecipients = (tier: number) =>
  api.get(`/admin/v1/points/tier-recipients`, { params: { tier } });

export const sendTierEmail = (tier: number, templateId: number) =>
  api.post(`/admin/v1/points/send-tier-email`, { tier, templateId });

/**
 * Where Points Season 2 stands: live or scheduled, the first balance day,
 * points awarded so far and the known open items. Read quietly — the panel
 * shows its own state when it fails, including on a backend without it.
 */
export const getPointsSeasonStatus = async () =>
  unwrapData<PointsSeasonStatus>(
    (
      await api.get("/admin/v1/points/season/status", { quietErrors: true })
    ).data,
  );

/**
 * Preview (`dryRun: true`) or run one Season 2 job: a day of balance points,
 * an activity catch-up, or Season 1 missed holding points. A refusal is shown
 * by the global error toast with the backend's reason.
 */
export const runPointsSeasonJob = async (request: PointsSeasonRunRequest) =>
  unwrapData<PointsSeasonRunResult>(
    (await api.post("/admin/v1/points/season/run", request)).data,
  );

export const getLatestCohortSnapshots = () =>
  api.get("/admin/v1/cohort-snapshots/latest");

/**
 * A cohort's addresses under the rules of a Brevo list of `purpose`:
 * `marketing` holds only open accounts whose owners agreed to marketing,
 * `service` every open account (account notices only).
 */
export const getCohortEmails = (cohortId: string, purpose: BrevoListPurpose) =>
  api.get<CohortEmailExport>(
    `/admin/v1/cohort-snapshots/${encodeURIComponent(cohortId)}/emails`,
    { params: { purpose } },
  );

export const triggerCohortSnapshots = () =>
  api.post("/admin/v1/cohort-snapshots/trigger");

// --- Cohorts → Brevo list sync ----------------------------------------------

/** The sync settings, the cohorts they can map, and the last run. */
export const getBrevoListSync = () =>
  api.get<{ data: BrevoListSyncOverview }>(
    "/admin/v1/cohort-snapshots/brevo-sync",
  );

/**
 * What saving these changes would do to every list, without saving. Reads
 * every enabled list from Brevo, so it can take a few seconds.
 */
export const previewBrevoListSync = (patch: BrevoListSyncPatch) =>
  api.post<{ data: BrevoListSyncPreview }>(
    "/admin/v1/cohort-snapshots/brevo-sync/preview",
    patch,
  );

/**
 * Save exactly what was previewed, quoting its `revision` and
 * `confirmation`. 409: the settings changed since, or this is not the change
 * that was previewed. The admin comes from the Firebase token server-side.
 */
export const saveBrevoListSync = (body: BrevoListSyncSaveRequest) =>
  api.patch<{ data: BrevoListSyncOverview }>(
    "/admin/v1/cohort-snapshots/brevo-sync",
    body,
  );

/** What a run now would add and remove, without running. */
export const previewBrevoListSyncRun = () =>
  api.post<{ data: BrevoListSyncRunPreview }>(
    "/admin/v1/cohort-snapshots/brevo-sync/run-preview",
  );

/**
 * Start a previewed run. It runs in the background; its outcome shows as
 * `lastRun` on the overview. 409: settings moved, or a run is going.
 */
export const runBrevoListSync = (body: BrevoListSyncRunRequest) =>
  api.post<{ data: BrevoListSyncOverview }>(
    "/admin/v1/cohort-snapshots/brevo-sync/run",
    body,
  );

// --- Support → Privacy requests (GDPR erasure and copies) -------------------
//
// accounts-service decides who may act: operators (named in Settings) run,
// approve and download; anyone signed in can read and record requests. The
// admin on every action comes from the Firebase token, never these bodies.

const PRIVACY_BASE = "/admin/v1/privacy-requests";

/** Settings, the data catalog, providers set up, and recent requests. */
export const getPrivacyRequests = () =>
  api.get<{ data: PrivacyRequestsOverview }>(PRIVACY_BASE);

/** What saving these settings would change, without saving. */
export const previewPrivacySettings = (patch: PrivacyConfigPatch) =>
  api.post<{ data: PrivacyConfigPreview }>(`${PRIVACY_BASE}/settings/preview`, {
    patch,
  });

/** Save exactly what was previewed. 409: the settings moved since. */
export const savePrivacySettings = (body: PrivacyConfigSaveRequest) =>
  api.patch<{ data: PrivacyRequestsOverview }>(
    `${PRIVACY_BASE}/settings`,
    body,
  );

export const getPrivacyRequest = (id: string) =>
  api.get<{ data: PrivacyRequestView }>(`${PRIVACY_BASE}/${id}`);

export const getUserPrivacyRequests = (userId: string) =>
  api.get<{ data: PrivacyRequestView[] }>(`${PRIVACY_BASE}/user/${userId}`);

/** Record a request that reached us by chat or email. 409: one is open. */
export const createPrivacyRequest = (body: CreatePrivacyRequestBody) =>
  api.post<{ data: PrivacyRequestView }>(PRIVACY_BASE, body);

export const holdPrivacyRequest = (id: string, reason: string) =>
  api.post<{ data: PrivacyRequestView }>(`${PRIVACY_BASE}/${id}/hold`, {
    reason,
  });

export const releasePrivacyHold = (id: string, reason: string) =>
  api.post<{ data: PrivacyRequestView }>(
    `${PRIVACY_BASE}/${id}/release-hold`,
    { reason },
  );

/** Push the deadline out, within the legal limit in Settings. */
export const extendPrivacyRequest = (
  id: string,
  body: { extendTo: string; reason: string },
) => api.post<{ data: PrivacyRequestView }>(`${PRIVACY_BASE}/${id}/extend`, body);

export const cancelPrivacyRequest = (id: string, reason: string) =>
  api.post<{ data: PrivacyRequestView }>(`${PRIVACY_BASE}/${id}/cancel`, {
    reason,
  });

/** Close a request answered outside the dashboard (a copy sent by email). */
export const completePrivacyRequest = (id: string, note: string) =>
  api.post<{ data: PrivacyRequestView }>(`${PRIVACY_BASE}/${id}/complete`, {
    note,
  });

/** The checks and what an erasure would do now. Changes nothing. */
export const previewPrivacyErasure = (id: string, releaseChecks: string[]) =>
  api.post<{ data: PrivacyErasurePreview }>(
    `${PRIVACY_BASE}/${id}/erasure/preview`,
    { releaseChecks },
  );

/**
 * Ask for the erasure a preview showed, quoting its fingerprint. Runs at once
 * when no second approval is required; otherwise waits for one.
 */
export const requestPrivacyErasure = (
  id: string,
  body: PrivacyErasureRequestBody,
) =>
  api.post<{ data: PrivacyRequestView }>(
    `${PRIVACY_BASE}/${id}/erasure/request`,
    body,
  );

/** A second operator approves the same preview; the erasure then runs. */
export const approvePrivacyErasure = (id: string, planFingerprint: string) =>
  api.post<{ data: PrivacyRequestView }>(
    `${PRIVACY_BASE}/${id}/erasure/approve`,
    { planFingerprint },
  );

export const withdrawPrivacyErasure = (id: string, reason: string) =>
  api.post<{ data: PrivacyRequestView }>(
    `${PRIVACY_BASE}/${id}/erasure/withdraw`,
    { reason },
  );

/** Run the steps that failed again; finished steps are not repeated. */
export const retryPrivacyErasure = (id: string) =>
  api.post<{ data: PrivacyRequestView }>(
    `${PRIVACY_BASE}/${id}/erasure/retry`,
  );

/** What a copy of the customer's data holds, counts only. */
export const previewPrivacyExport = (id: string) =>
  api.get<{ data: PrivacyExportPreview }>(
    `${PRIVACY_BASE}/${id}/export/preview`,
  );

/** The copy itself. Recorded on the request and in the audit log. */
export const downloadPrivacyExport = (id: string) =>
  api.post<{ data: PrivacyExport }>(`${PRIVACY_BASE}/${id}/export`);

// --- Tier refunds (T-453) ---------------------------------------------------
//
// Refund a paid Prime/Ultra membership in USDC from the Tier Refund Payout
// Wallet. The admin named on every refund comes from the Firebase token,
// verified again by accounts-service, never from these bodies.

/** Settings, the payout wallet, and the refunds open and recent. */
export const getTierRefundsOverview = () =>
  api.get<{ data: TierRefundOverview }>("/admin/v1/tier-refunds");

/** What saving these settings would do, without saving. */
export const previewTierRefundConfig = (changes: Partial<TierRefundConfig>) =>
  api.post<{ data: TierRefundConfigPreview }>(
    "/admin/v1/tier-refunds/config/preview",
    changes,
  );

/**
 * Save settings after their preview was confirmed. Only send what was
 * previewed, with the preview's `revision` as `expectedRevision`: the server
 * answers 409 when the settings changed since.
 */
export const updateTierRefundConfig = (body: TierRefundConfigUpdate) =>
  api.patch<{ data: TierRefundOverview }>(
    "/admin/v1/tier-refunds/config",
    body,
  );

/**
 * A second team member applies a settings change waiting for approval (one
 * that loosens the rules). Refused to the admin who asked for it.
 */
export const approveTierRefundConfig = (requestId: string) =>
  api.post<{ data: TierRefundOverview }>(
    `/admin/v1/tier-refunds/config/requests/${requestId}/approve`,
  );

/** Reject, or withdraw, a settings change waiting for approval. */
export const rejectTierRefundConfig = (requestId: string, reason?: string) =>
  api.post<{ data: TierRefundOverview }>(
    `/admin/v1/tier-refunds/config/requests/${requestId}/reject`,
    reason ? { reason } : {},
  );

/** What refunding this user's paid membership would mean. Read-only. */
export const getTierRefundPreview = (userId: string) =>
  api.get<{ data: TierRefundPreview }>(
    `/admin/v1/tier-refunds/users/${userId}/preview`,
  );

/** Every refund this user has had. */
export const getUserTierRefunds = (userId: string) =>
  api.get<{ data: TierRefundView[] }>(`/admin/v1/tier-refunds/users/${userId}`);

/**
 * Ask for a refund, confirmed from the preview (its `revision`). Sent at once
 * unless a second team member must approve it.
 */
export const requestTierRefund = (userId: string, body: TierRefundRequest) =>
  api.post<{ data: TierRefundActionResult }>(
    `/admin/v1/tier-refunds/users/${userId}`,
    body,
  );

/**
 * A second team member approves a refund waiting for one; it is sent. Names
 * the approval round they were shown: a refund that came back for approval
 * since is refused, so it is checked again as it is now.
 */
export const approveTierRefund = (
  refundId: string,
  expectedApprovalRound: number,
) =>
  api.post<{ data: TierRefundActionResult }>(
    `/admin/v1/tier-refunds/${refundId}/approve`,
    { expectedApprovalRound },
  );

/** Reject (or withdraw) a refund not yet sent. */
export const rejectTierRefund = (refundId: string, reason: string) =>
  api.post<{ data: TierRefundActionResult }>(
    `/admin/v1/tier-refunds/${refundId}/reject`,
    { reason },
  );

/**
 * Send an approved refund still waiting, or a failed one again.
 * `checkedTxHashes`: for one whose transfer failed on readings alone, the
 * transfers the team member checked on the explorer and found did not pay
 * the user. The server refuses it if the refund's transfers are others.
 */
export const retryTierRefund = (refundId: string, checkedTxHashes?: string[]) =>
  api.post<{ data: TierRefundActionResult }>(
    `/admin/v1/tier-refunds/${refundId}/retry`,
    checkedTxHashes
      ? { confirmNotPaid: true, checkedTxHashes }
      : { confirmNotPaid: false },
  );

/**
 * Settle as paid a refund whose transfer went out but whose membership could
 * not be ended for it: end the membership for it, or keep it. Nothing is sent.
 */
export const settleTierRefundPaid = (
  refundId: string,
  outcome: TierRefundSettleOutcome,
  note: string,
  /** Ending the membership: the period start the team member checked. */
  expectedPeriodStart?: string,
) =>
  api.post<{ data: TierRefundActionResult }>(
    `/admin/v1/tier-refunds/${refundId}/settle-paid`,
    outcome === "ended_membership"
      ? { outcome, note, expectedPeriodStart }
      : { outcome, note },
  );

export default api;

// --- Config → Rewards: Holding points correction ---------------------------

const HOLDING_CORRECTIONS = "/admin/v1/points/holding-corrections";

/** Recent holding points corrections, newest first. */
export const listHoldingCorrections = () =>
  api.get<{ data: HoldingCorrectionRun[] }>(HOLDING_CORRECTIONS);

export const getHoldingCorrection = (runId: string) =>
  api.get<{ data: HoldingCorrectionRun }>(`${HOLDING_CORRECTIONS}/${runId}`);

/** The awards a correction found short, most points first. */
export const getHoldingCorrectionItems = (
  runId: string,
  params: { page: number; pageSize: number },
) =>
  api.get<{ data: HoldingCorrectionItemPage }>(
    `${HOLDING_CORRECTIONS}/${runId}/items`,
    { params },
  );

/**
 * Start a preview: what holding awards paid in the window fell short. Runs in
 * the background and credits nothing; poll the run.
 */
export const startHoldingCorrection = (body: StartHoldingCorrection) =>
  api.post<{ data: HoldingCorrectionRun }>(
    `${HOLDING_CORRECTIONS}/preview`,
    body,
  );

/**
 * Credit a ready preview, each award at most once. The admin identity comes
 * from the Firebase token server-side.
 */
export const confirmHoldingCorrection = (runId: string) =>
  api.post<{ data: HoldingCorrectionRun }>(
    `${HOLDING_CORRECTIONS}/${runId}/confirm`,
  );

// --- Config → Rewards: Missed holding points backfill ----------------------

const HOLDING_BACKFILLS = "/admin/v1/points/holding-backfills";

/** Recent missed holding points backfills, newest first. */
export const listHoldingBackfills = () =>
  api.get<{ data: HoldingBackfillRun[] }>(HOLDING_BACKFILLS);

export const getHoldingBackfill = (runId: string) =>
  api.get<{ data: HoldingBackfillRun }>(`${HOLDING_BACKFILLS}/${runId}`);

/** The unpaid gaps a backfill found, most points first. */
export const getHoldingBackfillItems = (
  runId: string,
  params: { page: number; pageSize: number },
) =>
  api.get<{ data: HoldingBackfillItemPage }>(
    `${HOLDING_BACKFILLS}/${runId}/items`,
    { params },
  );

/**
 * Start a preview: the hours since each saver opted in that no holding award
 * paid, valued from share history. Runs in the background and credits
 * nothing; poll the run.
 */
export const startHoldingBackfill = (body: StartHoldingBackfill) =>
  api.post<{ data: HoldingBackfillRun }>(`${HOLDING_BACKFILLS}/preview`, body);

/**
 * Credit a ready preview, each gap at most once. The admin identity comes
 * from the Firebase token server-side.
 */
export const confirmHoldingBackfill = (runId: string) =>
  api.post<{ data: HoldingBackfillRun }>(
    `${HOLDING_BACKFILLS}/${runId}/confirm`,
  );
