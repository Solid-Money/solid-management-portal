"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";

import { useAuth } from "@/components/auth-provider";
import { useSettingsReview } from "@/components/settings-review/settings-review-provider";
import api from "@/lib/api";
import { configSectionChanges } from "@/lib/config-changes";
import { ALL_HOLDING_POINTS_VAULTS } from "@/lib/holding-points";
import {
  FullRewardsConfig,
  PointsEarningConfig,
  ProductFeesConfig,
  ReferralCashbackConfig,
  TierMembershipConfig,
  YieldBoostConfig,
  GiftPacketsConfig,
} from "@/types";
import {
  fillBalanceRates,
  POINTS_PROGRAM_DEFAULTS,
} from "@/lib/points-program";
import type { ReferralV4Config } from "@/types/referral-v4";

/** Shipped defaults for the referral cashback program (mirrors the backend). */
export const REFERRAL_CASHBACK_DEFAULTS: ReferralCashbackConfig = {
  enabled: true,
  referrerRewardUsd: 15,
  newUserRewardUsd: 15,
  spendTargetUsd: 75,
  merchantTarget: 3,
  qualifyWindowDays: 30,
  payoutDelayDays: 30,
  reversalWindowDays: 60,
  autoReviewMonthlyThreshold: 20,
};

/**
 * Shipped defaults for the holding points settings (mirror the backend), for a
 * backend that does not send them yet: every vault counts, a measurement is
 * good for 6 hours, a correction treats a balance 10% or more under its
 * expected value as a failed read, a preview can be confirmed for 24 hours,
 * and corrected points count toward referral rewards. New savers are found
 * from measured savings (opted-in users only) and from vault deposits, and a
 * first award pays back up to 24 hours; the backfill samples share history
 * every 3 hours, its preview can be confirmed for 24 hours, and its points
 * count toward referral rewards.
 */
export const HOLDING_POINTS_DEFAULTS: Pick<
  PointsEarningConfig,
  | "holdingFundsCountedVaults"
  | "holdingFundsMaxBalanceAgeHours"
  | "holdingCorrectionFailedReadTolerancePercent"
  | "holdingCorrectionPreviewTtlHours"
  | "holdingCorrectionEarnsReferralRewards"
  | "holdingFundsDiscoveryAccountsEnabled"
  | "holdingFundsDiscoveryOptedInOnly"
  | "holdingFundsDiscoverySubgraphEnabled"
  | "holdingFundsFirstAccrualLookbackHours"
  | "holdingBackfillSampleIntervalHours"
  | "holdingBackfillPreviewTtlHours"
  | "holdingBackfillEarnsReferralRewards"
> = {
  holdingFundsCountedVaults: ALL_HOLDING_POINTS_VAULTS,
  holdingFundsMaxBalanceAgeHours: 6,
  holdingCorrectionFailedReadTolerancePercent: 10,
  holdingCorrectionPreviewTtlHours: 24,
  holdingCorrectionEarnsReferralRewards: true,
  holdingFundsDiscoveryAccountsEnabled: true,
  holdingFundsDiscoveryOptedInOnly: true,
  holdingFundsDiscoverySubgraphEnabled: true,
  holdingFundsFirstAccrualLookbackHours: 24,
  holdingBackfillSampleIntervalHours: 3,
  holdingBackfillPreviewTtlHours: 24,
  holdingBackfillEarnsReferralRewards: true,
};

/** `values` without its undefined and null entries, to spread over defaults. */
function definedOnly<T extends Record<string, unknown>>(values: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(
      ([, value]) => value !== undefined && value !== null,
    ),
  ) as Partial<T>;
}

/**
 * Shipped defaults for referral v4 (mirrors the contract). Off until launch.
 *
 * Only ever fills fields missing from a `referralV4` the backend did send — a
 * backend that sends none has no v4 endpoint to save to, and the section says
 * so instead of offering a form.
 */
export const REFERRAL_V4_DEFAULTS: ReferralV4Config = {
  enabled: false,
  launchAt: null,
  paused: false,
  welcomeReferrerUsd: 10,
  welcomeFriendUsd: 10,
  welcomeSpendTargetUsd: 150,
  welcomeMerchantTarget: 3,
  welcomeWindowDays: 30,
  bigSpenderReferrerUsd: 50,
  bigSpenderFriendUsd: 50,
  bigSpenderSpendTargetUsd: 5000,
  bigSpenderWindowDays: 90,
  upgradePrimeUsd: 20,
  upgradeUltraUsd: 100,
  upgradePrimeLockFuse: 50000,
  upgradeUltraLockFuse: 400000,
  upgradeLockHoldDays: 90,
  spendShareRate: 0.01,
  spendShareCapPerFriendUsd: 2000,
  spendShareMaxWeeklyPayoutUsd: 1000,
  minWeeklyPayoutUsd: 1,
  holdDays: 14,
  payoutWeekday: 4,
  payoutHourUtc: 10,
  settlementGraceDays: 7,
  bonusLimitEnabled: true,
  bonusLimitBase: 10,
  bonusLimitPerActiveFriend: 3,
  bonusLimitActiveSpendUsd: 250,
  monthTwoFromDays: 30,
  monthTwoToDays: 60,
  reviewMonthlyThreshold: 20,
  reviewWindowDays: 30,
  maxBoostMultiplier: 5,
  excludedCountries: ["BD", "PH", "KE", "NG"],
  linkMaxDaysAfterSignup: 7,
  clawbackEnabled: true,
  clawbackWatchDays: 120,
  debtWriteOffDays: 180,
  debtWaiveBelowUsd: 1,
};

/**
 * Day-one rates: 0.5% on Core, halving at Prime, zero at Ultra — and off.
 *
 * `enabled: false` is the real default. The fees page has no master switch, so
 * saving one product turns the program on, and a product still sitting on a
 * default would come on with it.
 */
const DEFAULT_RATES = {
  enabled: false,
  tier1: 0.005,
  tier2: 0.0025,
  tier3: 0,
};

/**
 * Shipped defaults for the product fee program (mirrors the backend).
 *
 * Charging users money is a launch decision made per product on the fees page,
 * not by a deploy.
 */
export const PRODUCT_FEES_DEFAULTS: ProductFeesConfig = {
  enabled: false,
  swap: { ...DEFAULT_RATES },
  stocks: { ...DEFAULT_RATES },
  fx: { ...DEFAULT_RATES },
  offRamp: { ...DEFAULT_RATES },
  bankDeposit: { ...DEFAULT_RATES },
  transfi: { ...DEFAULT_RATES },
  // The two card purchase fees: the same on Core and Prime, free on Ultra. Only the Credit one is on
  // by default.
  cardSpend: { enabled: false, tier1: 0.005, tier2: 0.005, tier3: 0 },
  creditSpend: { enabled: true, tier1: 0.005, tier2: 0.005, tier3: 0 },
  // $10 is the number the product shipped on, and the same number the savings
  // gate this replaced asked applicants to hold.
  rainCardOnboarding: { enabled: false, amountUsd: 10, countryOverrides: {} },
  rainVirtualAccountOnboarding: {
    enabled: false,
    amountUsd: 10,
    countryOverrides: {},
  },
  minChargeUsd: 0.01,
};

/**
 * Shipped defaults for the v3 purchase routes (mirrors the backend).
 *
 * Both routes ship OFF while the points ladder stays ON, so deploying this does
 * not change what anybody can reach. Turning a route on is a launch decision
 * made here, once its contract is deployed and its address configured.
 */
/**
 * An annual tier price meaning "this tier is not sold for cash".
 *
 * Mirrors the backend's constant of the same name. Negative rather than 0 so a
 * blank or cleared field cannot be mistaken for a free tier — the backend reads
 * any non-positive price the same way, so an existing 0 still behaves.
 */
export const TIER_PRICE_NOT_PURCHASABLE = -1;

export const TIER_MEMBERSHIP_DEFAULTS: TierMembershipConfig = {
  pointsUnlockEnabled: true,
  lockEnabled: false,
  lockDurationDays: 365,
  // Equal to the skip-the-line thresholds, which is how they ship. They are
  // separate keys so they can be moved apart, not because they start apart.
  lockTier2Amount: 50000,
  lockTier3Amount: 400000,
  // Both dates are computed by the backend, so there is nothing sensible to
  // default them to — the form shows a dash until the config loads.
  legacyGrandfatherFrom: "",
  legacyGrandfatherDays: 180,
  legacyGrandfatherUntil: "",
  subscriptionEnabled: false,
  primeAnnualUsd: 199,
  // -1, not 0: Ultra ships not for sale (the FUSE lock is its only route until
  // a price is set), and a price of zero would read as "free" both here and to
  // anyone reading the config later.
  ultraAnnualUsd: TIER_PRICE_NOT_PURCHASABLE,
  // No sale until one is set up: -1 for the same reason as above, and no
  // window.
  primeSaleUsd: TIER_PRICE_NOT_PURCHASABLE,
  ultraSaleUsd: TIER_PRICE_NOT_PURCHASABLE,
  saleStartsAt: null,
  saleEndsAt: null,
  graceDays: 7,
  renewalNoticeDays: 7,
  // The backend's default: live Base -> Fuse quotes cost well under 1%, and a
  // volatile source token adds its own swap on top.
  bridgeFeeCoverPct: 5,
};

/**
 * Shipped yield boost (mirrors the backend): Prime +2% on the first $10K of
 * savings, Ultra +3% on the first $25K, Core nothing.
 */
export const YIELD_BOOST_DEFAULTS: YieldBoostConfig = {
  enabled: true,
  claimsEnabled: true,
  tier1: { apy: 0, maxDepositUsd: 0 },
  tier2: { apy: 0.02, maxDepositUsd: 10000 },
  tier3: { apy: 0.03, maxDepositUsd: 25000 },
  maxClaimUsd: 250,
  maxClaimSoFuse: 100000,
  maxDailyPayoutUsd: 2500,
};

/** Shipped gift packet settings (mirror the backend's GIFT_PACKETS_DEFAULTS). */
export const GIFT_PACKETS_DEFAULTS: GiftPacketsConfig = {
  enabled: true,
  minPacketUsd: 5,
  maxPacketUsd: 100,
  maxDailySendUsd: 300,
  bonusEnabled: true,
  bonusPaidTo: "both",
  bonusUsd: 5,
  senderBonusUsd: 5,
  bonusMaxSoFuse: 20000,
  bonusBudgetUsd: 20000,
  bonusMinPacketUsd: 5,
  bonusMaxPerSender: 10,
  bonusSignupWindowDays: 7,
  bonusPurchaseWindowDays: 30,
};

/**
 * Shipped euro caps (mirror the backend): what a euro cardholder's card
 * cashback and subscription cashback are held to each month, per tier, and the
 * grandfathered per-payment cap — in EUR, configured on their own rather than
 * converted from the USD ones.
 */
export const EURO_CASHBACK_CAP_DEFAULTS = {
  cashback: { tier1: 50, tier2: 100, tier3: 200 },
  subscriptionDiscount: { tier1: 50, tier2: 100, tier3: 200 },
  eligibleAmountCapEur: 50,
} as const;

/**
 * Fill in fields an older backend may not send yet, so the inputs stay
 * controlled and a save never posts `undefined`/`NaN` for them. Applied to both
 * the working copy and the pristine copy so the defaults don't read as unsaved
 * changes.
 */
export function withConfigDefaults(
  config: FullRewardsConfig,
): FullRewardsConfig {
  const fees = config.productFees;
  const boost = config.yieldBoost;
  const cashback = config.cashback;
  const subscription = config.subscriptionDiscount;
  const euroCaps = EURO_CASHBACK_CAP_DEFAULTS;

  return {
    ...config,
    cashback: {
      ...cashback,
      tier1: {
        ...cashback.tier1,
        monthlyCapEur: cashback.tier1.monthlyCapEur ?? euroCaps.cashback.tier1,
      },
      tier2: {
        ...cashback.tier2,
        monthlyCapEur: cashback.tier2.monthlyCapEur ?? euroCaps.cashback.tier2,
      },
      tier3: {
        ...cashback.tier3,
        monthlyCapEur: cashback.tier3.monthlyCapEur ?? euroCaps.cashback.tier3,
      },
    },
    subscriptionDiscount: {
      ...subscription,
      eligibleAmountCapEur:
        subscription.eligibleAmountCapEur ?? euroCaps.eligibleAmountCapEur,
      tier1: {
        ...subscription.tier1,
        monthlyCapEur:
          subscription.tier1.monthlyCapEur ??
          euroCaps.subscriptionDiscount.tier1,
      },
      tier2: {
        ...subscription.tier2,
        monthlyCapEur:
          subscription.tier2.monthlyCapEur ??
          euroCaps.subscriptionDiscount.tier2,
      },
      tier3: {
        ...subscription.tier3,
        monthlyCapEur:
          subscription.tier3.monthlyCapEur ??
          euroCaps.subscriptionDiscount.tier3,
      },
    },
    points: {
      ...config.points,
      cardBalanceEnabled: config.points.cardBalanceEnabled ?? false,
      cardBalancePointsPerDollarPerHour:
        config.points.cardBalancePointsPerDollarPerHour ?? 1,
      ...HOLDING_POINTS_DEFAULTS,
      ...definedOnly({
        holdingFundsCountedVaults: config.points.holdingFundsCountedVaults,
        holdingFundsMaxBalanceAgeHours:
          config.points.holdingFundsMaxBalanceAgeHours,
        holdingCorrectionFailedReadTolerancePercent:
          config.points.holdingCorrectionFailedReadTolerancePercent,
        holdingCorrectionPreviewTtlHours:
          config.points.holdingCorrectionPreviewTtlHours,
        holdingCorrectionEarnsReferralRewards:
          config.points.holdingCorrectionEarnsReferralRewards,
        holdingFundsDiscoveryAccountsEnabled:
          config.points.holdingFundsDiscoveryAccountsEnabled,
        holdingFundsDiscoveryOptedInOnly:
          config.points.holdingFundsDiscoveryOptedInOnly,
        holdingFundsDiscoverySubgraphEnabled:
          config.points.holdingFundsDiscoverySubgraphEnabled,
        holdingFundsFirstAccrualLookbackHours:
          config.points.holdingFundsFirstAccrualLookbackHours,
        holdingBackfillSampleIntervalHours:
          config.points.holdingBackfillSampleIntervalHours,
        holdingBackfillPreviewTtlHours:
          config.points.holdingBackfillPreviewTtlHours,
        holdingBackfillEarnsReferralRewards:
          config.points.holdingBackfillEarnsReferralRewards,
      }),
    },
    referralCashback: {
      ...REFERRAL_CASHBACK_DEFAULTS,
      ...config.referralCashback,
    },
    ...(config.referralV4
      ? {
          referralV4: {
            ...REFERRAL_V4_DEFAULTS,
            ...config.referralV4,
            excludedCountries:
              config.referralV4.excludedCountries ??
              REFERRAL_V4_DEFAULTS.excludedCountries,
          },
        }
      : {}),
    ...(config.pointsProgram
      ? {
          pointsProgram: {
            ...POINTS_PROGRAM_DEFAULTS,
            ...config.pointsProgram,
            balanceRates: fillBalanceRates(config.pointsProgram.balanceRates),
            bonuses: {
              ...POINTS_PROGRAM_DEFAULTS.bonuses,
              ...config.pointsProgram.bonuses,
            },
            // One spelling for "not set", so a date cleared in the form (null)
            // does not read as an unsaved change against a stored "".
            startAt: config.pointsProgram.startAt || null,
            endAt: config.pointsProgram.endAt || null,
          },
        }
      : {}),
    productFees: {
      ...PRODUCT_FEES_DEFAULTS,
      ...fees,
      swap: { ...PRODUCT_FEES_DEFAULTS.swap, ...fees?.swap },
      stocks: { ...PRODUCT_FEES_DEFAULTS.stocks, ...fees?.stocks },
      fx: { ...PRODUCT_FEES_DEFAULTS.fx, ...fees?.fx },
      // The backend reads this out as `bankWithdrawal` but takes it back as
      // `offRamp`. Every save on the fees page sends every product, so missing
      // it here would publish the defaults over the live rates.
      offRamp: {
        ...PRODUCT_FEES_DEFAULTS.offRamp,
        ...(fees?.offRamp ?? fees?.bankWithdrawal),
      },
      bankDeposit: {
        ...PRODUCT_FEES_DEFAULTS.bankDeposit,
        ...fees?.bankDeposit,
      },
      transfi: { ...PRODUCT_FEES_DEFAULTS.transfi, ...fees?.transfi },
      cardSpend: { ...PRODUCT_FEES_DEFAULTS.cardSpend, ...fees?.cardSpend },
      creditSpend: {
        ...PRODUCT_FEES_DEFAULTS.creditSpend,
        ...fees?.creditSpend,
      },
      rainCardOnboarding: {
        ...PRODUCT_FEES_DEFAULTS.rainCardOnboarding,
        ...fees?.rainCardOnboarding,
      },
      rainVirtualAccountOnboarding: {
        ...PRODUCT_FEES_DEFAULTS.rainVirtualAccountOnboarding,
        ...fees?.rainVirtualAccountOnboarding,
      },
    },
    tierMembership: {
      ...TIER_MEMBERSHIP_DEFAULTS,
      ...config.tierMembership,
      // The backend spells "no window" as null or "". One spelling here, so a
      // date cleared in the form (null) does not read as an unsaved change
      // against a stored "".
      saleStartsAt: config.tierMembership?.saleStartsAt || null,
      saleEndsAt: config.tierMembership?.saleEndsAt || null,
    },
    yieldBoost: {
      ...YIELD_BOOST_DEFAULTS,
      ...boost,
      tier1: { ...YIELD_BOOST_DEFAULTS.tier1, ...boost?.tier1 },
      tier2: { ...YIELD_BOOST_DEFAULTS.tier2, ...boost?.tier2 },
      tier3: { ...YIELD_BOOST_DEFAULTS.tier3, ...boost?.tier3 },
    },
    // Left absent when the backend doesn't send it, so the section can say it
    // isn't available yet instead of editing settings nothing reads.
    ...(config.giftPackets
      ? {
          giftPackets: { ...GIFT_PACKETS_DEFAULTS, ...config.giftPackets },
        }
      : {}),
  };
}

export interface SaveSectionOptions {
  /**
   * The nested field that was actually published. Omit to re-baseline the
   * whole section; pass one when several fields share an endpoint, so the
   * others' Save buttons keep reflecting their own unsaved edits.
   */
  field?: string;
  /**
   * The section as the save published it, when that differs from the draft
   * (trimmed text, numbers parsed): both the draft and the pristine copy take
   * it, so later checks compare against what is actually stored. Whole
   * sections only; ignored with `field`.
   */
  published?: unknown;
  /** The page has already shown these changes and had them confirmed. */
  reviewed?: boolean;
}

export interface ConfigEditor {
  config: FullRewardsConfig | null;
  /**
   * The last copy the server confirmed.
   *
   * Exposed because one endpoint can own several independently-saved blocks —
   * the fee page saves one product at a time through the same `card-fees`
   * endpoint that carries all six. Building that payload from this copy for
   * every block except the one being saved is what stops a Save on one product
   * publishing another product's half-finished edits.
   */
  savedConfig: FullRewardsConfig | null;
  loading: boolean;
  saving: boolean;
  /**
   * Whether a section — or one field within it — differs from what the server
   * last confirmed.
   */
  hasChanges: (section: keyof FullRewardsConfig, field?: string) => boolean;
  /**
   * Set one field. `field` may be dotted for one level of nesting.
   *
   * A plain record is a value too: the onboarding fees carry a map of country
   * to amount, which is edited and saved whole rather than field by field.
   * Null clears an optional date, such as the tier sale window.
   */
  updateConfig: (
    section: keyof FullRewardsConfig,
    field: string,
    value: string | number | boolean | string[] | Record<string, number> | null,
  ) => void;
  /** Set a numeric field, optionally converting a percentage to a fraction. */
  handleNumericUpdate: (
    section: keyof FullRewardsConfig,
    field: string,
    value: string,
    isPercentage?: boolean,
  ) => void;
  setConfig: React.Dispatch<React.SetStateAction<FullRewardsConfig | null>>;
  /**
   * Shows what the save changes, saves once the admin confirms, and answers
   * whether it was saved: false when they cancelled, nothing differed, or the
   * save failed (already said in a toast).
   */
  saveSection: (
    section: string,
    endpoint: string,
    data: Record<string, unknown>,
    configKey: keyof FullRewardsConfig,
    options?: SaveSectionOptions,
  ) => Promise<boolean>;
  clearCache: () => Promise<void>;
  refetch: () => Promise<void>;
}

/**
 * Loading, dirty-tracking and saving for the admin config pages.
 *
 * One document (`/admin/v1/rewards-config`) is edited by more than one page, so
 * this owns the whole cycle rather than each page repeating it: fetch,
 * normalise against defaults, track per-section changes against a pristine
 * copy, and re-baseline only the section that was saved. That last part is what
 * lets a page save one section without the others' Save buttons going quiet.
 */
export function useConfigEditor(): ConfigEditor {
  const { user } = useAuth();
  const review = useSettingsReview();
  const [config, setConfig] = useState<FullRewardsConfig | null>(null);
  const [originalConfig, setOriginalConfig] =
    useState<FullRewardsConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const fetchConfig = useCallback(async () => {
    try {
      setLoading(true);
      const response = await api.get("/admin/v1/rewards-config");
      const normalized = withConfigDefaults(response.data);
      setConfig(normalized);
      // A structural clone, not a reference: the pristine copy has to survive
      // every in-place edit to the working one.
      setOriginalConfig(JSON.parse(JSON.stringify(normalized)));
    } catch (error) {
      console.error("Failed to fetch rewards config:", error);
      toast.error("Failed to fetch configuration");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void fetchConfig();
    }
  }, [user, fetchConfig]);

  const hasChanges = useCallback(
    (section: keyof FullRewardsConfig, field?: string): boolean => {
      if (!config || !originalConfig) return false;

      const current = config[section];
      const saved = originalConfig[section];

      if (!field) return JSON.stringify(current) !== JSON.stringify(saved);

      const read = (value: unknown) =>
        typeof value === "object" && value !== null
          ? (value as Record<string, unknown>)[field]
          : undefined;

      return JSON.stringify(read(current)) !== JSON.stringify(read(saved));
    },
    [config, originalConfig],
  );

  const updateConfig = useCallback(
    (
      section: keyof FullRewardsConfig,
      field: string,
      value:
        | string
        | number
        | boolean
        | string[]
        | Record<string, number>
        | null,
    ) => {
      setConfig((prev) => {
        if (!prev) return prev;

        const sectionData = prev[section];
        if (typeof sectionData !== "object" || sectionData === null) {
          return prev;
        }

        const keys = field.split(".");

        if (keys.length === 1) {
          return {
            ...prev,
            [section]: { ...sectionData, [field]: value },
          };
        }

        if (keys.length === 2) {
          const [group, prop] = keys;
          const nested = (sectionData as unknown as Record<string, unknown>)[
            group
          ];
          return {
            ...prev,
            [section]: {
              ...sectionData,
              [group]: {
                ...(typeof nested === "object" && nested !== null
                  ? nested
                  : {}),
                [prop]: value,
              },
            },
          };
        }

        return prev;
      });
    },
    [],
  );

  const handleNumericUpdate = useCallback(
    (
      section: keyof FullRewardsConfig,
      field: string,
      value: string,
      isPercentage = false,
    ) => {
      // An empty box stays empty rather than snapping to 0 — otherwise clearing
      // a rate mid-edit reads as "this tier is free".
      if (value === "") {
        updateConfig(section, field, "");
        return;
      }

      const num = isPercentage ? parseFloat(value) / 100 : parseFloat(value);
      if (isNaN(num)) return;

      updateConfig(section, field, num);
    },
    [updateConfig],
  );

  const saveSection = useCallback(
    async (
      section: string,
      endpoint: string,
      data: Record<string, unknown>,
      configKey: keyof FullRewardsConfig,
      { field, published, reviewed = false }: SaveSectionOptions = {},
    ) => {
      if (!reviewed) {
        const changes = configSectionChanges(
          configKey,
          originalConfig?.[configKey],
          published !== undefined && !field ? published : config?.[configKey],
          field,
        );
        if (changes.length === 0) {
          toast.info("Nothing to save.");
          return false;
        }
        if (!(await review({ title: section, changes }))) return false;
      }
      try {
        setSaving(true);
        await api.patch(`/admin/v1/rewards-config/${endpoint}`, data);
        toast.success(`${section} configuration saved`, {
          description:
            "The changes have been applied successfully and will propagate shortly.",
          duration: 5000,
          className: "p-5 text-lg",
          descriptionClassName: "text-base",
        });
        // Re-baseline only what was published, so everything else keeps
        // reflecting its own unsaved edits — the section, or one field within it
        // when several share an endpoint.
        setOriginalConfig((prev) => {
          if (!prev || !config) return prev;

          const clone = (value: unknown) =>
            JSON.parse(JSON.stringify(value)) as unknown;

          if (!field) {
            return {
              ...prev,
              [configKey]: clone(
                published !== undefined ? published : config[configKey],
              ),
            };
          }

          const current = config[configKey] as unknown as Record<
            string,
            unknown
          >;
          return {
            ...prev,
            [configKey]: {
              ...(prev[configKey] as unknown as Record<string, unknown>),
              [field]: clone(current?.[field]),
            },
          };
        });
        if (published !== undefined && !field) {
          setConfig((prev) =>
            prev
              ? {
                  ...prev,
                  [configKey]: JSON.parse(JSON.stringify(published)) as unknown,
                }
              : prev,
          );
        }
        return true;
      } catch (error) {
        console.error(`Failed to save ${section} config:`, error);
        toast.error(`Failed to save ${section} configuration`);
        return false;
      } finally {
        setSaving(false);
      }
    },
    [config, originalConfig, review],
  );

  const clearCache = useCallback(async () => {
    try {
      await api.post("/admin/v1/rewards-config/clear-cache");
      toast.success("Configuration cache cleared", {
        description:
          "The system cache has been refreshed with the latest values.",
        duration: 4000,
        className: "p-4 text-base",
      });
    } catch (error) {
      console.error("Failed to clear cache:", error);
      toast.error("Failed to clear configuration cache");
    }
  }, []);

  return {
    config,
    savedConfig: originalConfig,
    loading,
    saving,
    hasChanges,
    updateConfig,
    handleNumericUpdate,
    setConfig,
    saveSection,
    clearCache,
    refetch: fetchConfig,
  };
}
