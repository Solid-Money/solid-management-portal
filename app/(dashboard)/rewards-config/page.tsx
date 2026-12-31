"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  Coins,
  CreditCard,
  History,
  Eye,
  HandCoins,
  Gift,
  KeyRound,
  Mail,
  Percent,
  Play,
  RefreshCw,
  Save,
  Settings,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";

import {
  ConfigSection,
  InfoTooltip,
  InputField,
  TierCard,
  TierGrid,
  ToggleField,
} from "@/components/config/config-fields";
import CashbackAssetConfigSection from "@/components/config/cashback-asset-config";
import CashbackBandsConfigSection, {
  CASHBACK_BANDS_OVERVIEW_KEY,
  CashbackBandsCapsNote,
} from "@/components/config/cashback-bands-config";
import TermsPostponementConfigSection from "@/components/config/terms-postponement-config";
import GiftPacketsConfigSection from "@/components/config/gift-packets-config";
import PointsProgramConfigSection from "@/components/config/points-program-config";
import ReferralV4ConfigSection from "@/components/config/referral-v4-config";
import TierBalanceConfigSection from "@/components/config/tier-balance-config";
import { HoldingPointsCorrectionSection } from "@/components/config/holding-points-correction";
import { HoldingPointsBackfillSection } from "@/components/config/holding-points-backfill";
import TierEmailModal from "@/components/tier-email-modal";
import TierUsersModal from "@/components/tier-users-modal";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import ConfirmationModal from "@/components/ui/confirmation-modal";
import { useConfigEditor } from "@/hooks/use-config-editor";
import api from "@/lib/api";
import { configSectionChanges } from "@/lib/config-changes";
import { formatUtc, isoToUtcInput, utcInputToIso } from "@/lib/referral-v4";
import {
  HOLDING_POINTS_VAULTS,
  pointsConfigChanges,
  pointsConfigError,
  pointsConfigWarning,
  toggleVault,
} from "@/lib/holding-points";
import {
  type TierPricing,
  type TierSaleStatus,
  tierPricingError,
  tierSaleOffersLabel,
  tierSaleStatus,
  tierSaleStatusLabel,
} from "@/lib/tier-sale";
import {
  SubscriptionCategoryRatesMigrationResult,
  SubscriptionDiscountCategory,
  YieldBoostRunResult,
} from "@/types";

/**
 * An ISO timestamp as the day it names, or a dash.
 *
 * The two grandfather dates are the only values on this page the backend
 * computes rather than stores, and they are read to the day — the window is
 * measured in days and the time of day is noise.
 */
function asDay(iso?: string): string {
  if (!iso) return "—";
  const at = new Date(iso);

  return Number.isNaN(at.getTime()) ? "—" : at.toISOString().slice(0, 10);
}

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

/**
 * A stored fraction as the percent its box shows, or blank mid-edit. Rounded,
 * because 0.07 * 100 is 7.000000000000001 in floating point.
 */
function fractionAsPercent(value: number): number | string {
  return (value as unknown) === "" ? "" : Math.round(value * 1e6) / 1e4;
}

const YIELD_BOOST_TIERS = [
  { key: "tier1", label: "Tier 1" },
  { key: "tier2", label: "Tier 2" },
  { key: "tier3", label: "Tier 3" },
] as const;

/** One line on what an accrual run did, for the admin who started it. */
function describeAccrualRun(result: YieldBoostRunResult): string {
  const { dayKey, outcome, stats, error } = result;

  if (outcome === "disabled") {
    return `Accrual is switched off, so nothing was earned for ${dayKey}.`;
  }
  if (outcome === "skipped") {
    // A finished day is re-run on request, so the only reason to skip now is
    // another run holding the day.
    return `Another run is working on ${dayKey} right now. Try again in a minute.`;
  }
  if (outcome === "failed" || !stats) {
    return `${dayKey} could not run: ${error ?? "unknown error"}. The hourly pass retries it.`;
  }

  const earned =
    `${dayKey}: ${stats.accrued} users earned ${usd.format(stats.totalUsd)} ` +
    `(${stats.totalSoFuse} soFUSE); ${stats.alreadyAccrued} already had the day` +
    // Holders whose tier earns no boost — the usual reason a run pays nobody.
    (stats.notEligible > 0
      ? `; ${stats.notEligible} hold savings but their tier earns no boost.`
      : ".");

  return outcome === "partial"
    ? // A balance that couldn't be read, or soBTC held while its price couldn't be.
      `${earned} ${stats.incomplete} Safes could not be fully valued and are retried hourly.`
    : earned;
}

const SALE_STATUS_VARIANT: Record<
  TierSaleStatus["kind"],
  "muted" | "info" | "success"
> = {
  none: "muted",
  scheduled: "info",
  live: "success",
  ended: "muted",
};

/**
 * Where the tier sale stands, read from the form as it is now — so the admin
 * sees what a save would publish, not only what is already live.
 *
 * Keeps its own clock so a page left open moves from Scheduled to Live to
 * Ended on time.
 */
function TierSaleStatusLine({
  pricing,
  subscriptionEnabled,
  unsaved,
}: {
  pricing: TierPricing;
  subscriptionEnabled: boolean;
  unsaved: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const status = tierSaleStatus(pricing, now);

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-600">
      <Badge variant={SALE_STATUS_VARIANT[status.kind]}>
        {tierSaleStatusLabel(status)}
      </Badge>
      {status.kind !== "none" && (
        <span>{tierSaleOffersLabel(status.offers)}</span>
      )}
      {unsaved && <span className="text-amber-700">Not saved yet.</span>}
      {!subscriptionEnabled &&
        (status.kind === "scheduled" || status.kind === "live") && (
          <span className="text-amber-700">
            Annual Charge is switched off, so nobody can buy at any price.
          </span>
        )}
    </div>
  );
}

export default function RewardsConfigPage() {
  const {
    config,
    savedConfig,
    loading,
    saving,
    hasChanges,
    updateConfig,
    handleNumericUpdate,
    setConfig,
    saveSection,
    clearCache,
    refetch,
  } = useConfigEditor();
  const queryClient = useQueryClient();
  const [tierUsersModal, setTierUsersModal] = useState<number | null>(null);
  const [tierEmailModal, setTierEmailModal] = useState<number | null>(null);
  const [accrualDay, setAccrualDay] = useState<"yesterday" | "today">(
    "yesterday",
  );
  const [runningAccrual, setRunningAccrual] = useState(false);
  const [reviewingPoints, setReviewingPoints] = useState(false);
  const [migratingRates, setMigratingRates] = useState(false);
  // From the Apply click until the refresh that follows it has landed: the
  // page takes no input for the whole span, not only while the refetch runs.
  const [applyingMigration, setApplyingMigration] = useState(false);
  const [migrationResult, setMigrationResult] =
    useState<SubscriptionCategoryRatesMigrationResult | null>(null);
  const [accrualResult, setAccrualResult] =
    useState<YieldBoostRunResult | null>(null);

  // Whether any section of the shared config has edits the server has not
  // confirmed. Applying the category-rates migration reloads the whole
  // document, which would replace them, so Apply waits until there are none.
  const hasUnsavedConfig = useMemo(
    () =>
      !!config &&
      !!savedConfig &&
      JSON.stringify(config) !== JSON.stringify(savedConfig),
    [config, savedConfig],
  );

  const updateCategory = (
    index: number,
    patch: Partial<SubscriptionDiscountCategory>,
  ) => {
    setConfig((prev) => {
      if (!prev) return prev;
      const categories = prev.subscriptionDiscount.categories.map((cat, i) =>
        i === index ? { ...cat, ...patch } : cat,
      );
      return {
        ...prev,
        subscriptionDiscount: { ...prev.subscriptionDiscount, categories },
      };
    });
  };

  const updateCategoryMerchants = (index: number, rawMerchants: string) => {
    updateCategory(index, {
      merchants: rawMerchants
        .split(",")
        .map((m) => m.trim())
        .filter((m) => m.length > 0),
    });
  };

  /**
   * Set (or clear) one tier's rate on one category.
   *
   * The field is in percentage points and stored as a fraction. Clearing it
   * drops the key so the category falls back to the tier's flat percentage —
   * which is NOT the same as typing 0, and the difference is load-bearing:
   * 0 locks the category for that tier (Airlines for Prime), while absent means
   * "price it like everything else".
   */
  const updateCategoryRate = (
    index: number,
    tierKey: "tier1" | "tier2" | "tier3",
    rawPercent: string,
  ) => {
    const current = config?.subscriptionDiscount.categories[index];
    if (!current) return;

    const rates = { ...(current.rates ?? {}) };
    const trimmed = rawPercent.trim();
    const parsed = Number(trimmed);

    if (trimmed === "" || !Number.isFinite(parsed) || parsed < 0) {
      delete rates[tierKey];
    } else {
      rates[tierKey] = parsed / 100;
    }

    updateCategory(index, {
      rates: Object.keys(rates).length > 0 ? rates : undefined,
    });
  };

  /**
   * Whether a category is live.
   *
   * Absent means live: categories stored before the toggle existed carry no
   * flag, and reading a missing value as "off" would silently pause every one
   * of them the first time this page loads.
   */
  const isCategoryEnabled = (category: SubscriptionDiscountCategory): boolean =>
    category.enabled !== false;

  /** Categories currently switched on, for the count above the list. */
  const liveCategoryCount = (
    config?.subscriptionDiscount.categories ?? []
  ).filter(isCategoryEnabled).length;

  /** A stored fraction as the percentage-point string the input shows. */
  const rateFieldValue = (
    category: SubscriptionDiscountCategory,
    tierKey: "tier1" | "tier2" | "tier3",
  ): string => {
    const rate = category.rates?.[tierKey];
    return typeof rate === "number" && Number.isFinite(rate)
      ? String(Number((rate * 100).toFixed(4)))
      : "";
  };

  const saveTierThresholds = async () => {
    if (!config) return;

    await saveSection(
      "Tier Thresholds",
      "tiers",
      {
        tier1MinPoints: Number(config.tiers.tier1.min),
        tier1MaxPoints: Number(config.tiers.tier1.max),
        tier2MinPoints: Number(config.tiers.tier2.min),
        tier2MaxPoints: Number(config.tiers.tier2.max),
        tier3MinPoints: Number(config.tiers.tier3.min),
      },
      "tiers",
    );
  };

  const saveCashbackConfig = async () => {
    if (!config) return;

    // A cleared euro cap would go out as 0 and stop every euro cardholder on
    // that tier earning card cashback, so it is refused instead.
    const euroCaps = [
      config.cashback.tier1.monthlyCapEur,
      config.cashback.tier2.monthlyCapEur,
      config.cashback.tier3.monthlyCapEur,
    ];
    if (euroCaps.some((cap) => (cap as unknown) === "" || Number(cap) < 0)) {
      toast.error("Every euro monthly cap needs a value of €0 or more");
      return;
    }

    await saveSection(
      "Cashback",
      "cashback",
      {
        enabled: config.cashback.enabled,
        settlementDays: Number(config.cashback.settlementDays),
        tier1Percentage: Number(config.cashback.tier1.percentage),
        tier1MonthlyCap: Number(config.cashback.tier1.monthlyCap),
        tier2Percentage: Number(config.cashback.tier2.percentage),
        tier2MonthlyCap: Number(config.cashback.tier2.monthlyCap),
        tier3Percentage: Number(config.cashback.tier3.percentage),
        tier3MonthlyCap: Number(config.cashback.tier3.monthlyCap),
        tier1MonthlyCapEur: Number(config.cashback.tier1.monthlyCapEur),
        tier2MonthlyCapEur: Number(config.cashback.tier2.monthlyCapEur),
        tier3MonthlyCapEur: Number(config.cashback.tier3.monthlyCapEur),
      },
      "cashback",
    );
    // The bands read their own settings, but the caps note under this
    // section reads the bands' overview: refresh it with the caps.
    void queryClient.invalidateQueries({
      queryKey: CASHBACK_BANDS_OVERVIEW_KEY,
    });
  };

  const saveSubscriptionDiscountConfig = async () => {
    if (!config) return;

    const caps = [
      config.subscriptionDiscount.eligibleAmountCap,
      config.subscriptionDiscount.tier1.monthlyCap,
      config.subscriptionDiscount.tier2.monthlyCap,
      config.subscriptionDiscount.tier3.monthlyCap,
      config.subscriptionDiscount.eligibleAmountCapEur,
      config.subscriptionDiscount.tier1.monthlyCapEur,
      config.subscriptionDiscount.tier2.monthlyCapEur,
      config.subscriptionDiscount.tier3.monthlyCapEur,
    ];

    // A cleared box would go out as 0 and quietly switch a tier's subscription
    // cashback — or the grandfathered rate — off, so it is refused instead. A
    // negative cap is refused for the same reason.
    if (caps.some((cap) => (cap as unknown) === "" || Number(cap) < 0)) {
      toast.error("Every subscription cap needs a value of 0 or more");
      return;
    }

    await saveSection(
      "Subscription Discount",
      "subscription-discount",
      {
        enabled: config.subscriptionDiscount.enabled,
        categories: config.subscriptionDiscount.categories,
        eligibleAmountCap: Number(
          config.subscriptionDiscount.eligibleAmountCap,
        ),
        tier1Percentage: Number(config.subscriptionDiscount.tier1.percentage),
        tier1CategoryLimit: Number(
          config.subscriptionDiscount.tier1.categoryLimit,
        ),
        tier1MonthlyCap: Number(config.subscriptionDiscount.tier1.monthlyCap),
        tier2Percentage: Number(config.subscriptionDiscount.tier2.percentage),
        tier2CategoryLimit: Number(
          config.subscriptionDiscount.tier2.categoryLimit,
        ),
        tier2MonthlyCap: Number(config.subscriptionDiscount.tier2.monthlyCap),
        tier3Percentage: Number(config.subscriptionDiscount.tier3.percentage),
        tier3CategoryLimit: Number(
          config.subscriptionDiscount.tier3.categoryLimit,
        ),
        tier3MonthlyCap: Number(config.subscriptionDiscount.tier3.monthlyCap),
        eligibleAmountCapEur: Number(
          config.subscriptionDiscount.eligibleAmountCapEur,
        ),
        tier1MonthlyCapEur: Number(
          config.subscriptionDiscount.tier1.monthlyCapEur,
        ),
        tier2MonthlyCapEur: Number(
          config.subscriptionDiscount.tier2.monthlyCapEur,
        ),
        tier3MonthlyCapEur: Number(
          config.subscriptionDiscount.tier3.monthlyCapEur,
        ),
      },
      "subscriptionDiscount",
    );
  };

  // Resolves to false when the save is refused, cancelled or failed, so a
  // caller saving more stops there instead of going on to show a success.
  const saveFuseStakingConfig = async (): Promise<boolean> => {
    if (!config) return false;

    // An emptied box would go out as Number("") = 0, which stops counting a
    // user's last known balance during an outage. Refused, as the other
    // sections refuse a blank: 0 has to be typed.
    const lastKnownHours = config.fuseStaking.lastKnownHours as unknown;
    if (lastKnownHours === "") {
      toast.error(
        "Set Keep Last Known FUSE Balance (0 turns it off) before saving",
      );
      return false;
    }
    if (lastKnownHours !== undefined) {
      const hours = Number(lastKnownHours);
      if (!Number.isInteger(hours) || hours < 0 || hours > 720) {
        toast.error(
          "Keep Last Known FUSE Balance must be a whole number of hours from 0 to 720",
        );
        return false;
      }
    }

    return saveSection(
      "FUSE Staking",
      "fuse-staking",
      {
        enabled: config.fuseStaking.enabled,
        tier2Amount: Number(config.fuseStaking.tier2Amount),
        tier3Amount: Number(config.fuseStaking.tier3Amount),
        // Sent only to a backend that sends it.
        ...(config.fuseStaking.lastKnownHours !== undefined && {
          lastKnownHours: Number(config.fuseStaking.lastKnownHours),
        }),
      },
      "fuseStaking",
    );
  };

  /**
   * Saves the whole v3 section, which spans two config groups.
   *
   * The FUSE amounts live under `fuseStaking` because a tier costs the same
   * FUSE whether it is held or locked — one pair of numbers, two features. The
   * v3 section edits them in place rather than sending the admin up the page,
   * so its save has to cover them too. Skipped when the save would change
   * nothing there, so the annual charge can still be saved.
   */
  const saveTierMembershipConfig = async () => {
    if (!config) return;

    // An emptied box would go out as Number("") = 0, which switches the bridge
    // fee cover off. Refused here, as the other sections refuse a blank, so
    // clearing it to retype stays possible but saving it blank does not.
    if ((config.tierMembership.bridgeFeeCoverPct as unknown) === "") {
      toast.error("Set a Bridge Fee Cover (0 turns it off) before saving");
      return;
    }
    // The API refuses anything past 20% as well; checked here so the admin is
    // told which box is wrong rather than getting the section's failure toast.
    const bridgeFeeCoverPct = Number(config.tierMembership.bridgeFeeCoverPct);
    if (
      !Number.isFinite(bridgeFeeCoverPct) ||
      bridgeFeeCoverPct < 0 ||
      bridgeFeeCoverPct > 20
    ) {
      toast.error("Bridge Fee Cover must be between 0 and 20%");
      return;
    }
    // The prices and the sale, checked by the backend's rules: a blank list
    // price would go out as 0 and quietly stop selling the tier, and a sale
    // price must sit below its list price inside a well-formed window.
    const pricingError = tierPricingError(config.tierMembership);
    if (pricingError) {
      toast.error(pricingError);
      return;
    }

    // A refused FUSE save stops this one: no success follows a refusal. Each
    // is its own save, so each has its own review.
    const fuseChanges = configSectionChanges(
      "fuseStaking",
      savedConfig?.fuseStaking,
      config.fuseStaking,
    );
    if (fuseChanges.length > 0 && !(await saveFuseStakingConfig())) return;
    // Nothing in either is left to the save below, which says so.
    if (fuseChanges.length > 0 && !hasChanges("tierMembership")) return;

    await saveSection(
      "Tier Membership",
      "tier-membership",
      {
        pointsUnlockEnabled: config.tierMembership.pointsUnlockEnabled,
        lockEnabled: config.tierMembership.lockEnabled,
        lockDurationDays: Number(config.tierMembership.lockDurationDays),
        lockTier2Amount: Number(config.tierMembership.lockTier2Amount),
        lockTier3Amount: Number(config.tierMembership.lockTier3Amount),
        legacyGrandfatherDays: Number(
          config.tierMembership.legacyGrandfatherDays,
        ),
        subscriptionEnabled: config.tierMembership.subscriptionEnabled,
        primeAnnualUsd: Number(config.tierMembership.primeAnnualUsd),
        ultraAnnualUsd: Number(config.tierMembership.ultraAnnualUsd),
        primeSaleUsd: Number(config.tierMembership.primeSaleUsd),
        ultraSaleUsd: Number(config.tierMembership.ultraSaleUsd),
        saleStartsAt: config.tierMembership.saleStartsAt || null,
        saleEndsAt: config.tierMembership.saleEndsAt || null,
        graceDays: Number(config.tierMembership.graceDays),
        renewalNoticeDays: Number(config.tierMembership.renewalNoticeDays),
        bridgeFeeCoverPct,
      },
      "tierMembership",
    );
  };

  const saveReferralConfig = async () => {
    if (!config) return;

    await saveSection(
      "Referral",
      "referral",
      {
        recurringEnabled: config.referral.recurringEnabled,
        boostEnabled: config.referral.boostEnabled,
        recurringPercentage: Number(config.referral.recurringPercentage),
        boostPercentage: Number(config.referral.boostPercentage),
      },
      "referral",
    );
  };

  const saveReferralCashbackConfig = async () => {
    if (!config) return;

    await saveSection(
      "Referral Cashback",
      "referral-cashback",
      {
        enabled: config.referralCashback.enabled,
        referrerRewardUsd: Number(config.referralCashback.referrerRewardUsd),
        newUserRewardUsd: Number(config.referralCashback.newUserRewardUsd),
        spendTargetUsd: Number(config.referralCashback.spendTargetUsd),
        merchantTarget: Number(config.referralCashback.merchantTarget),
        qualifyWindowDays: Number(config.referralCashback.qualifyWindowDays),
        payoutDelayDays: Number(config.referralCashback.payoutDelayDays),
        reversalWindowDays: Number(config.referralCashback.reversalWindowDays),
        autoReviewMonthlyThreshold: Number(
          config.referralCashback.autoReviewMonthlyThreshold,
        ),
      },
      "referralCashback",
    );
  };

  const savePointsConfig = async () => {
    if (!config) return;

    await saveSection(
      "Points",
      "points",
      {
        cardSpendEnabled: config.points.cardSpendEnabled,
        swapEnabled: config.points.swapEnabled,
        holdingFundsEnabled: config.points.holdingFundsEnabled,
        cardBalanceEnabled: config.points.cardBalanceEnabled,
        cardSpendPointsPerDollar: Number(
          config.points.cardSpendPointsPerDollar,
        ),
        swapPointsPerDollar: Number(config.points.swapPointsPerDollar),
        holdingFundsMultiplier: Number(config.points.holdingFundsMultiplier),
        cardBalancePointsPerDollarPerHour: Number(
          config.points.cardBalancePointsPerDollarPerHour,
        ),
        holdingFundsCountedVaults: config.points.holdingFundsCountedVaults,
        holdingFundsMaxBalanceAgeHours: Number(
          config.points.holdingFundsMaxBalanceAgeHours,
        ),
        holdingCorrectionFailedReadTolerancePercent: Number(
          config.points.holdingCorrectionFailedReadTolerancePercent,
        ),
        holdingCorrectionPreviewTtlHours: Number(
          config.points.holdingCorrectionPreviewTtlHours,
        ),
        holdingCorrectionEarnsReferralRewards:
          config.points.holdingCorrectionEarnsReferralRewards,
        holdingFundsDiscoveryAccountsEnabled:
          config.points.holdingFundsDiscoveryAccountsEnabled,
        holdingFundsDiscoveryOptedInOnly:
          config.points.holdingFundsDiscoveryOptedInOnly,
        holdingFundsDiscoverySubgraphEnabled:
          config.points.holdingFundsDiscoverySubgraphEnabled,
        holdingFundsFirstAccrualLookbackHours: Number(
          config.points.holdingFundsFirstAccrualLookbackHours,
        ),
        holdingBackfillSampleIntervalHours: Number(
          config.points.holdingBackfillSampleIntervalHours,
        ),
        holdingBackfillPreviewTtlHours: Number(
          config.points.holdingBackfillPreviewTtlHours,
        ),
        holdingBackfillEarnsReferralRewards:
          config.points.holdingBackfillEarnsReferralRewards,
      },
      "points",
      // The Review Points Changes dialog comes first.
      { reviewed: true },
    );
  };

  const pointsChanges = config
    ? pointsConfigChanges(savedConfig?.points, config.points)
    : [];
  const pointsProblem = config ? pointsConfigError(config.points) : null;
  const pointsWarning = config ? pointsConfigWarning(config.points) : null;

  const saveYieldBoostConfig = async () => {
    if (!config) return;

    const boost = config.yieldBoost;
    const amounts = {
      tier1Apy: boost.tier1.apy,
      tier1MaxDepositUsd: boost.tier1.maxDepositUsd,
      tier2Apy: boost.tier2.apy,
      tier2MaxDepositUsd: boost.tier2.maxDepositUsd,
      tier3Apy: boost.tier3.apy,
      tier3MaxDepositUsd: boost.tier3.maxDepositUsd,
      maxClaimUsd: boost.maxClaimUsd,
      maxClaimSoFuse: boost.maxClaimSoFuse,
      maxDailyPayoutUsd: boost.maxDailyPayoutUsd,
    };

    // These size real transfers. A cleared box would go out as 0 and quietly
    // switch a tier's boost — or every claim — off, so it is refused instead.
    if (Object.values(amounts).some((value) => (value as unknown) === "")) {
      toast.error("Fill in every Yield Boost field before saving");
      return;
    }

    await saveSection(
      "Yield Boost",
      "yield-boost",
      {
        enabled: boost.enabled,
        claimsEnabled: boost.claimsEnabled,
        ...Object.fromEntries(
          Object.entries(amounts).map(([field, value]) => [
            field,
            Number(value),
          ]),
        ),
      },
      "yieldBoost",
    );
  };

  const runYieldBoostAccrual = async () => {
    try {
      setRunningAccrual(true);
      setAccrualResult(null);
      const response = await api.post<YieldBoostRunResult>(
        "/admin/v1/rewards-config/yield-boost/run-accrual",
        { day: accrualDay },
      );
      setAccrualResult(response.data);
    } catch (error) {
      console.error("Failed to run the yield boost accrual:", error);
      toast.error("Failed to run the yield boost accrual");
    } finally {
      setRunningAccrual(false);
    }
  };

  /**
   * Preview or commit the move onto per-category subscription rates.
   *
   * Rewards config is seeded from code once and owned by the database after
   * that, so deploying new rates does not move an environment that has run
   * before — this is what moves it. Both buttons hit the same endpoint and the
   * same planner, so the preview is exactly what Apply will write.
   *
   * Safe to press more than once: the backend recomputes the plan from live
   * config every call, so committing against already-migrated config writes
   * nothing and comes back `alreadyApplied`.
   */
  const runCategoryRatesMigration = async (apply: boolean) => {
    if (apply && hasUnsavedConfig) {
      // The button is disabled in this case too; this covers a stale click.
      toast.error("Save your unsaved changes first", {
        description:
          "Applying reloads the whole config, which would replace them.",
      });
      return;
    }
    try {
      setMigratingRates(true);
      if (apply) setApplyingMigration(true);
      const response = await api.post<SubscriptionCategoryRatesMigrationResult>(
        "/admin/v1/rewards-config/subscription-discount/migrate-category-rates",
        { apply },
      );
      setMigrationResult(response.data);

      if (response.data.applied) {
        toast.success("Category rates migrated", {
          description: `${response.data.changes.length} change(s) written. The config cache has been cleared.`,
        });
        // Pull the written config back so the fields below show the new rates.
        await refetch();
      } else if (response.data.alreadyApplied) {
        toast.success("Already up to date", {
          description: "Stored config already matches the shipped rates.",
        });
      }
    } catch (error) {
      console.error("Failed to migrate category rates:", error);
      toast.error(
        apply
          ? "Failed to apply the category rates migration"
          : "Failed to preview the category rates migration",
      );
    } finally {
      setMigratingRates(false);
      setApplyingMigration(false);
    }
  };

  const saveCardWelcomeBonusConfig = async () => {
    if (!config) return;

    await saveSection(
      "Card Welcome Bonus",
      "card-welcome-bonus",
      {
        enabled: config.cardWelcomeBonus.enabled,
        percentage: Number(config.cardWelcomeBonus.percentage),
        cap: Number(config.cardWelcomeBonus.cap),
      },
      "cardWelcomeBonus",
    );
  };

  // The full-page spinner is for the first load only. A refresh (after the
  // category-rates migration) keeps the page mounted: the sections render from
  // `config` and pick up the new values when it lands, and sections with their
  // own state (the Hold in Earn route's unsaved edits and run result) keep it.
  if (loading && !config) {
    return (
      <div className="flex justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  if (!config) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-500">Failed to load configuration</p>
        <button
          onClick={refetch}
          className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    // While a migration is applied and the config refreshed after it, the page
    // stays mounted but takes no input: the refresh replaces the shared config,
    // so anything typed from the Apply click on would be lost.
    <div
      className="space-y-6"
      inert={loading || applyingMigration}
      aria-busy={loading || applyingMigration}
    >
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Rewards Configuration
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Configure loyalty program parameters. Changes take effect after
            saving and may take up to 5 minutes to propagate.
          </p>
        </div>
        <div className="flex space-x-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={clearCache}
                className="inline-flex items-center px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 transition-colors cursor-pointer"
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Clear Cache
              </button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="max-w-xs">
              <p>
                Force the system to reload configuration values immediately
                instead of waiting for the automatic 5-minute refresh cycle.
              </p>
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      <div className="space-y-4">
        {/* Tier Thresholds */}
        <ConfigSection
          id="tier-thresholds"
          title="Tier Thresholds"
          description="Define points required to reach each loyalty tier"
          icon={<Settings className="h-5 w-5 text-indigo-600" />}
          defaultOpen
        >
          <TierGrid>
            <TierCard tier="Tier 1">
              <InputField
                label="Min Points"
                value={config.tiers.tier1.min}
                onChange={(v) => handleNumericUpdate("tiers", "tier1.min", v)}
                type="number"
                tooltip="Minimum points to enter this tier (usually 0 for Tier 1)"
              />
              <InputField
                label="Max Points"
                value={config.tiers.tier1.max}
                onChange={(v) => handleNumericUpdate("tiers", "tier1.max", v)}
                type="number"
                tooltip="Maximum points before user advances to next tier"
              />
              <div className="flex gap-2 pt-2 border-t border-gray-200">
                <button
                  onClick={() => setTierUsersModal(1)}
                  className="flex-1 inline-flex items-center justify-center px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  <Eye className="h-3 w-3 mr-1" />
                  View Users
                </button>
                <button
                  onClick={() => setTierEmailModal(1)}
                  className="flex-1 inline-flex items-center justify-center px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-md hover:bg-indigo-100 transition-colors cursor-pointer"
                >
                  <Mail className="h-3 w-3 mr-1" />
                  Send Email
                </button>
              </div>
            </TierCard>
            <TierCard tier="Tier 2">
              <InputField
                label="Min Points"
                value={config.tiers.tier2.min}
                onChange={(v) => handleNumericUpdate("tiers", "tier2.min", v)}
                type="number"
                tooltip="Points required to unlock Tier 2 benefits"
              />
              <InputField
                label="Max Points"
                value={config.tiers.tier2.max}
                onChange={(v) => handleNumericUpdate("tiers", "tier2.max", v)}
                type="number"
                tooltip="Maximum points before user advances to Tier 3"
              />
              <div className="flex gap-2 pt-2 border-t border-gray-200">
                <button
                  onClick={() => setTierUsersModal(2)}
                  className="flex-1 inline-flex items-center justify-center px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  <Eye className="h-3 w-3 mr-1" />
                  View Users
                </button>
                <button
                  onClick={() => setTierEmailModal(2)}
                  className="flex-1 inline-flex items-center justify-center px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-md hover:bg-indigo-100 transition-colors cursor-pointer"
                >
                  <Mail className="h-3 w-3 mr-1" />
                  Send Email
                </button>
              </div>
            </TierCard>
            <TierCard tier="Tier 3">
              <InputField
                label="Min Points"
                value={config.tiers.tier3.min}
                onChange={(v) => handleNumericUpdate("tiers", "tier3.min", v)}
                type="number"
                tooltip="Points required to unlock the highest tier benefits"
              />
              <div className="flex gap-2 pt-2 border-t border-gray-200">
                <button
                  onClick={() => setTierUsersModal(3)}
                  className="flex-1 inline-flex items-center justify-center px-3 py-1.5 text-xs font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 transition-colors cursor-pointer"
                >
                  <Eye className="h-3 w-3 mr-1" />
                  View Users
                </button>
                <button
                  onClick={() => setTierEmailModal(3)}
                  className="flex-1 inline-flex items-center justify-center px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-md hover:bg-indigo-100 transition-colors cursor-pointer"
                >
                  <Mail className="h-3 w-3 mr-1" />
                  Send Email
                </button>
              </div>
            </TierCard>
          </TierGrid>
          <button
            onClick={saveTierThresholds}
            disabled={saving || !hasChanges("tiers")}
            className="mt-4 inline-flex items-center px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4 mr-2" />
            Save Tier Thresholds
          </button>
        </ConfigSection>

        {/* Points Earning — Season 1 rules, in force until Season 2 starts */}
        <ConfigSection
          id="points-earning"
          title="Points Earning — Season 1"
          description={
            savedConfig?.pointsProgram?.enabled &&
            savedConfig.pointsProgram.startAt
              ? `Season 1 rules: they apply to everything before the Points Season 2 start (${formatUtc(
                  savedConfig.pointsProgram.startAt,
                )}). The hourly holding and card-balance points stop there, and card spend and swaps earn at the Season 2 rates from then.`
              : "Season 1 rules: how users earn points today, and until a Points Season 2 start is set and switched on below."
          }
          icon={<Coins className="h-5 w-5 text-yellow-600" />}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div
              className={`p-4 rounded-lg border-2 transition-all ${config.points.cardSpendEnabled ? "border-indigo-100 bg-white shadow-sm" : "border-gray-200 bg-gray-50 opacity-75"}`}
            >
              <ToggleField
                label="Card Spend Rewards Enabled"
                value={config.points.cardSpendEnabled}
                onChange={(v) => updateConfig("points", "cardSpendEnabled", v)}
                tooltip="Enable or disable earning points for card spend transactions"
              />
              <div className="mt-3">
                <InputField
                  label="Card Spend Points (per $1)"
                  value={config.points.cardSpendPointsPerDollar}
                  onChange={(v) =>
                    handleNumericUpdate("points", "cardSpendPointsPerDollar", v)
                  }
                  type="number"
                  step="0.01"
                  disabled={!config.points.cardSpendEnabled}
                  tooltip="Points earned for each dollar spent using the card"
                />
              </div>
            </div>

            <div
              className={`p-4 rounded-lg border-2 transition-all ${config.points.swapEnabled ? "border-indigo-100 bg-white shadow-sm" : "border-gray-200 bg-gray-50 opacity-75"}`}
            >
              <ToggleField
                label="Swap Rewards Enabled"
                value={config.points.swapEnabled}
                onChange={(v) => updateConfig("points", "swapEnabled", v)}
                tooltip="Enable or disable earning points for token swaps"
              />
              <div className="mt-3">
                <InputField
                  label="Swap Points (per $1)"
                  value={config.points.swapPointsPerDollar}
                  onChange={(v) =>
                    handleNumericUpdate("points", "swapPointsPerDollar", v)
                  }
                  type="number"
                  step="0.01"
                  disabled={!config.points.swapEnabled}
                  tooltip="Points earned for each dollar swapped"
                />
              </div>
            </div>

            <div
              className={`p-4 rounded-lg border-2 transition-all ${config.points.holdingFundsEnabled ? "border-indigo-100 bg-white shadow-sm" : "border-gray-200 bg-gray-50 opacity-75"}`}
            >
              <ToggleField
                label="Holding Funds Rewards Enabled"
                value={config.points.holdingFundsEnabled}
                onChange={(v) =>
                  updateConfig("points", "holdingFundsEnabled", v)
                }
                tooltip="Enable or disable earning points for holding funds"
              />
              <div className="mt-3">
                <InputField
                  label="Holding Funds Multiplier (per $1 per 1h)"
                  value={config.points.holdingFundsMultiplier}
                  onChange={(v) =>
                    handleNumericUpdate("points", "holdingFundsMultiplier", v)
                  }
                  type="number"
                  suffix="x"
                  step="0.1"
                  disabled={!config.points.holdingFundsEnabled}
                  tooltip="Multiplier applied to points earned per dollar for each hour funds are held"
                />
              </div>
            </div>

            <div
              className={`p-4 rounded-lg border-2 transition-all ${config.points.cardBalanceEnabled ? "border-indigo-100 bg-white shadow-sm" : "border-gray-200 bg-gray-50 opacity-75"}`}
            >
              <ToggleField
                label="Card Balance Rewards Enabled"
                value={config.points.cardBalanceEnabled}
                onChange={(v) =>
                  updateConfig("points", "cardBalanceEnabled", v)
                }
                tooltip="Enable or disable earning points for the balance held on the card"
              />
              <div className="mt-3">
                <InputField
                  label="Card Balance Points (per $1 per 1h)"
                  value={config.points.cardBalancePointsPerDollarPerHour}
                  onChange={(v) =>
                    handleNumericUpdate(
                      "points",
                      "cardBalancePointsPerDollarPerHour",
                      v,
                    )
                  }
                  type="number"
                  step="0.1"
                  disabled={!config.points.cardBalanceEnabled}
                  tooltip="Points earned per dollar of card balance for each hour it is held — the same unit as the Holding Funds multiplier"
                />
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div
              className={`p-4 rounded-lg border-2 transition-all ${config.points.holdingFundsEnabled ? "border-indigo-100 bg-white shadow-sm" : "border-gray-200 bg-gray-50 opacity-75"}`}
            >
              <div className="text-sm font-medium text-gray-700">
                Vaults that earn holding points
                <InfoTooltip text="Savings in these vaults earn holding points, each valued at its vault rate on Ethereum, Fuse and Base. Locked soFUSE is soFUSE locked in the tier lock: it has left the Safe, but is still saved." />
              </div>
              <div className="mt-3 flex flex-wrap gap-4">
                {HOLDING_POINTS_VAULTS.map((vault) => (
                  <div key={vault.key} className="flex items-center gap-2">
                    <Checkbox
                      id={`holding-vault-${vault.key}`}
                      checked={config.points.holdingFundsCountedVaults.includes(
                        vault.key,
                      )}
                      disabled={!config.points.holdingFundsEnabled}
                      onCheckedChange={(checked) =>
                        updateConfig(
                          "points",
                          "holdingFundsCountedVaults",
                          toggleVault(
                            config.points.holdingFundsCountedVaults,
                            vault.key,
                            checked === true,
                          ),
                        )
                      }
                    />
                    <Label
                      htmlFor={`holding-vault-${vault.key}`}
                      className="text-sm"
                    >
                      {vault.label}
                    </Label>
                  </div>
                ))}
              </div>
              <div className="mt-4">
                <InputField
                  label="Balance measurement good for"
                  value={config.points.holdingFundsMaxBalanceAgeHours}
                  onChange={(v) =>
                    handleNumericUpdate(
                      "points",
                      "holdingFundsMaxBalanceAgeHours",
                      v,
                    )
                  }
                  type="number"
                  suffix="hours"
                  step="1"
                  min={1}
                  max={168}
                  disabled={!config.points.holdingFundsEnabled}
                  tooltip="Holding points are paid on the last complete savings measurement. One older than this, or one with a vault read that failed, defers the award to the next run instead of paying on a wrong balance; the deferred hours are paid then."
                />
              </div>
            </div>

            <div className="p-4 rounded-lg border-2 border-indigo-100 bg-white shadow-sm">
              <div className="text-sm font-medium text-gray-700">
                Holding points corrections
                <InfoTooltip text="Settings for the correction below, which makes up past holding awards that paid short." />
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <InputField
                  label="Failed-read tolerance"
                  value={
                    config.points.holdingCorrectionFailedReadTolerancePercent
                  }
                  onChange={(v) =>
                    handleNumericUpdate(
                      "points",
                      "holdingCorrectionFailedReadTolerancePercent",
                      v,
                    )
                  }
                  type="number"
                  suffix="%"
                  step="1"
                  min={0}
                  max={100}
                  tooltip="A past award paid on a balance this far or more under what the old snapshot should have read is treated as a failed read, and corrected up to the full balance. Smaller gaps get only the vault-rate difference."
                />
                <InputField
                  label="Preview can be confirmed for"
                  value={config.points.holdingCorrectionPreviewTtlHours}
                  onChange={(v) =>
                    handleNumericUpdate(
                      "points",
                      "holdingCorrectionPreviewTtlHours",
                      v,
                    )
                  }
                  type="number"
                  suffix="hours"
                  step="1"
                  min={1}
                  max={168}
                  tooltip="After this a preview expires and must be run again before anything is credited."
                />
              </div>
              <div className="mt-4">
                <ToggleField
                  label="Corrections count toward referral rewards"
                  value={config.points.holdingCorrectionEarnsReferralRewards}
                  onChange={(v) =>
                    updateConfig(
                      "points",
                      "holdingCorrectionEarnsReferralRewards",
                      v,
                    )
                  }
                  tooltip="When on, a referrer earns their share and boosts on the points a correction credits, as on any other points the friend earns."
                />
              </div>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
            <div
              className={`p-4 rounded-lg border-2 transition-all ${config.points.holdingFundsEnabled ? "border-indigo-100 bg-white shadow-sm" : "border-gray-200 bg-gray-50 opacity-75"}`}
            >
              <div className="text-sm font-medium text-gray-700">
                Finding new savers
                <InfoTooltip text="How the daily run finds savers who have never been paid holding points, and how far back their first award pays." />
              </div>
              <div className="mt-3 space-y-3">
                <ToggleField
                  label="From measured savings"
                  value={config.points.holdingFundsDiscoveryAccountsEnabled}
                  disabled={!config.points.holdingFundsEnabled}
                  onChange={(v) =>
                    updateConfig(
                      "points",
                      "holdingFundsDiscoveryAccountsEnabled",
                      v,
                    )
                  }
                  tooltip="Every user the balance snapshot measured savings for — in the Safe on any chain, or soFUSE locked for a tier — however the savings got there: a deposit, a bridge to Base, or cashback. Without this, savers who never made a vault deposit are never paid."
                />
                <ToggleField
                  label="Opted-in users only"
                  value={config.points.holdingFundsDiscoveryOptedInOnly}
                  disabled={
                    !config.points.holdingFundsEnabled ||
                    !config.points.holdingFundsDiscoveryAccountsEnabled
                  }
                  onChange={(v) =>
                    updateConfig(
                      "points",
                      "holdingFundsDiscoveryOptedInOnly",
                      v,
                    )
                  }
                  tooltip="When on, measured savings only start paying for users who opted in to rewards, and never before their opt-in."
                />
                <ToggleField
                  label="From vault deposits"
                  value={config.points.holdingFundsDiscoverySubgraphEnabled}
                  disabled={!config.points.holdingFundsEnabled}
                  onChange={(v) =>
                    updateConfig(
                      "points",
                      "holdingFundsDiscoverySubgraphEnabled",
                      v,
                    )
                  }
                  tooltip="The old route: users with a vault deposit on an indexed subgraph. A user found both ways is paid once."
                />
                <InputField
                  label="First award pays back up to"
                  value={config.points.holdingFundsFirstAccrualLookbackHours}
                  onChange={(v) =>
                    handleNumericUpdate(
                      "points",
                      "holdingFundsFirstAccrualLookbackHours",
                      v,
                    )
                  }
                  type="number"
                  suffix="hours"
                  step="1"
                  min={1}
                  max={168}
                  disabled={!config.points.holdingFundsEnabled}
                  tooltip="A saver found from measured savings is first paid on today's balance for at most this many hours, and never before their opt-in. Older unpaid hours are paid exactly, from share history, by the backfill below."
                />
              </div>
            </div>

            <div className="p-4 rounded-lg border-2 border-indigo-100 bg-white shadow-sm">
              <div className="text-sm font-medium text-gray-700">
                Missed holding points backfill
                <InfoTooltip text="Settings for the backfill below, which pays the hours since each saver opted in that no holding award paid." />
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <InputField
                  label="Sample share history every"
                  value={config.points.holdingBackfillSampleIntervalHours}
                  onChange={(v) =>
                    handleNumericUpdate(
                      "points",
                      "holdingBackfillSampleIntervalHours",
                      v,
                    )
                  }
                  type="number"
                  suffix="hours"
                  step="1"
                  min={1}
                  max={24}
                  tooltip="The backfill values each saver's vaults at this interval through every unpaid stretch, and pays each interval on the lower of its two ends, so a deposit pays from the next sample and a withdrawal stops paying at the one before. Shorter is closer to what was held, and slower to preview."
                />
                <InputField
                  label="Preview can be confirmed for"
                  value={config.points.holdingBackfillPreviewTtlHours}
                  onChange={(v) =>
                    handleNumericUpdate(
                      "points",
                      "holdingBackfillPreviewTtlHours",
                      v,
                    )
                  }
                  type="number"
                  suffix="hours"
                  step="1"
                  min={1}
                  max={168}
                  tooltip="After this a preview expires and must be run again before anything is credited."
                />
              </div>
              <div className="mt-4">
                <ToggleField
                  label="Backfills count toward referral rewards"
                  value={config.points.holdingBackfillEarnsReferralRewards}
                  onChange={(v) =>
                    updateConfig(
                      "points",
                      "holdingBackfillEarnsReferralRewards",
                      v,
                    )
                  }
                  tooltip="When on, a referrer earns their share and boosts on the points a backfill credits, as on any other points the friend earns."
                />
              </div>
            </div>
          </div>

          {pointsProblem && hasChanges("points") ? (
            <p className="mt-3 text-sm text-red-700">{pointsProblem}</p>
          ) : null}
          {pointsWarning ? (
            <p className="mt-3 text-sm text-amber-700">{pointsWarning}</p>
          ) : null}
          <button
            onClick={() => setReviewingPoints(true)}
            disabled={saving || !hasChanges("points") || !!pointsProblem}
            className="mt-4 inline-flex items-center px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Eye className="h-4 w-4 mr-2" />
            Review Points Changes
          </button>
          <ConfirmationModal
            isOpen={reviewingPoints}
            title="Save points changes?"
            confirmText="Save"
            confirmDisabled={saving || pointsChanges.length === 0}
            onCancel={() => setReviewingPoints(false)}
            onConfirm={() => {
              setReviewingPoints(false);
              void savePointsConfig();
            }}
            message={
              <div className="space-y-3 text-sm">
                <p>These take effect at the next points run.</p>
                {pointsWarning ? (
                  <p className="text-amber-700">{pointsWarning}</p>
                ) : null}
                <ul className="space-y-1">
                  {pointsChanges.map((change) => (
                    <li key={change.label}>
                      <span className="font-medium text-gray-900">
                        {change.label}
                      </span>
                      : {change.from} → {change.to}
                    </li>
                  ))}
                </ul>
              </div>
            }
          />
        </ConfigSection>

        {/* Holding points correction */}
        <ConfigSection
          id="holding-points-correction"
          title="Holding points correction"
          description="Preview and credit holding points that past awards paid short"
          icon={<History className="h-5 w-5 text-indigo-600" />}
        >
          <HoldingPointsCorrectionSection />
        </ConfigSection>

        {/* Missed holding points backfill */}
        <ConfigSection
          id="holding-points-backfill"
          title="Missed holding points backfill"
          description="Preview and credit the holding points savers were never paid"
          icon={<HandCoins className="h-5 w-5 text-indigo-600" />}
        >
          <HoldingPointsBackfillSection />
        </ConfigSection>

        {/* Points Season 2 — scheduled from its cut-off, with its admin jobs */}
        <PointsProgramConfigSection
          config={config}
          savedConfig={savedConfig}
          saving={saving}
          hasChanges={hasChanges}
          updateConfig={updateConfig}
          handleNumericUpdate={handleNumericUpdate}
          saveSection={saveSection}
        />

        {/* Referral System */}
        <ConfigSection
          id="referral-system"
          title="Referral System — points"
          description="Points rewards for users who refer new members to the platform. Separate from referral cashback and referral v4 below."
          icon={<Users className="h-5 w-5 text-teal-600" />}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div
              className={`p-4 rounded-lg border-2 transition-all ${config.referral.recurringEnabled ? "border-indigo-100 bg-white shadow-sm" : "border-gray-200 bg-gray-50 opacity-75"}`}
            >
              <ToggleField
                label="Recurring Rewards Enabled"
                value={config.referral.recurringEnabled}
                onChange={(v) =>
                  updateConfig("referral", "recurringEnabled", v)
                }
                tooltip="Enable or disable ongoing referral rewards based on referred user's activity"
              />
              <div className="mt-3">
                <InputField
                  label="Recurring %"
                  value={
                    (config.referral.recurringPercentage as any) === ""
                      ? ""
                      : config.referral.recurringPercentage * 100
                  }
                  onChange={(v) =>
                    handleNumericUpdate(
                      "referral",
                      "recurringPercentage",
                      v,
                      true,
                    )
                  }
                  type="number"
                  suffix="%"
                  step="0.1"
                  disabled={!config.referral.recurringEnabled}
                  tooltip="Percentage of referred user's ongoing rewards earned by referrer"
                />
              </div>
            </div>

            <div
              className={`p-4 rounded-lg border-2 transition-all ${config.referral.boostEnabled ? "border-indigo-100 bg-white shadow-sm" : "border-gray-200 bg-gray-50 opacity-75"}`}
            >
              <ToggleField
                label="Boost Rewards Enabled"
                value={config.referral.boostEnabled}
                onChange={(v) => updateConfig("referral", "boostEnabled", v)}
                tooltip="Enable or disable reward boost for referred users"
              />
              <div className="mt-3">
                <InputField
                  label="Points Boost %"
                  value={
                    (config.referral.boostPercentage as any) === ""
                      ? ""
                      : config.referral.boostPercentage * 100
                  }
                  onChange={(v) =>
                    handleNumericUpdate("referral", "boostPercentage", v, true)
                  }
                  type="number"
                  suffix="%"
                  step="0.1"
                  disabled={!config.referral.boostEnabled}
                  tooltip="Bonus points percentage awarded to the referred user. Unrelated to the referral v4 boosts on Growth → Referral boosts."
                />
              </div>
            </div>
          </div>
          <button
            onClick={saveReferralConfig}
            disabled={saving || !hasChanges("referral")}
            className="mt-4 inline-flex items-center px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4 mr-2" />
            Save Referral Config
          </button>
        </ConfigSection>

        {/* Referral v4 — card credit, for friends who sign up from launch */}
        <ReferralV4ConfigSection
          config={config}
          savedConfig={savedConfig}
          saving={saving}
          hasChanges={hasChanges}
          updateConfig={updateConfig}
          handleNumericUpdate={handleNumericUpdate}
          saveSection={saveSection}
        />

        {/* Referral Cashback Program — legacy since v4 */}
        <ConfigSection
          id="referral-cashback"
          title="Referral cashback — legacy (friends before v4 launch)"
          description="Two-sided USD cashback, paid in soFUSE once a referred friend gets a card and proves everyday use — so the reward lands as a savings position that earns yield and counts towards the FUSE skip-the-line unlock, and turning it into dollars is a swap the user pays a fee on. Rewards earned before the payout switch (REFERRAL_FUSE_PAYOUT_START_DATE) still settle in soUSD. Once referral v4 is on, these settings apply only to friends who signed up before its launch time. Separate from the points-based referral rewards above."
          icon={<Gift className="h-5 w-5 text-pink-600" />}
        >
          <p className="rounded-md bg-indigo-50 px-3 py-2 text-sm text-indigo-900">
            Which purchases count toward the target — excluded merchants, the
            smallest purchase, the spend needed per merchant and the purchase
            required after qualifying — is set on{" "}
            <Link
              href="/anti-abuse"
              className="font-medium underline hover:text-indigo-700"
            >
              Config → Anti-abuse
            </Link>
            .
          </p>
          <div className="flex items-center justify-between">
            <ToggleField
              label="Referral Cashback Enabled"
              value={config.referralCashback.enabled}
              onChange={(v) => updateConfig("referralCashback", "enabled", v)}
              tooltip="Master switch for referral payouts. When off, referrals still qualify and queue up — they are paid once it is switched back on, nothing is lost."
            />
            <div className="text-right">
              <div className="text-sm font-medium text-gray-700">
                All-in cost per activated user
                <InfoTooltip text="Both legs of the reward added together — the number to compare against your cost of customer acquisition (COCA)." />
              </div>
              <div className="text-2xl font-semibold text-gray-900">
                $
                {(Number(config.referralCashback.referrerRewardUsd) || 0) +
                  (Number(config.referralCashback.newUserRewardUsd) || 0)}
              </div>
            </div>
          </div>

          <div className="rounded-lg border-2 border-indigo-100 bg-white p-4 shadow-sm">
            <h4 className="mb-3 font-semibold text-gray-800">Rewards</h4>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <InputField
                label="Referrer Reward"
                value={config.referralCashback.referrerRewardUsd}
                onChange={(v) =>
                  handleNumericUpdate(
                    "referralCashback",
                    "referrerRewardUsd",
                    v,
                  )
                }
                type="number"
                suffix="$"
                min={0}
                step="1"
                disabled={!config.referralCashback.enabled}
                tooltip="Paid to the referrer for each friend who qualifies (you get)."
              />
              <InputField
                label="Friend Reward"
                value={config.referralCashback.newUserRewardUsd}
                onChange={(v) =>
                  handleNumericUpdate("referralCashback", "newUserRewardUsd", v)
                }
                type="number"
                suffix="$"
                min={0}
                step="1"
                disabled={!config.referralCashback.enabled}
                tooltip="Welcome cashback paid to the referred friend when they qualify (your friend gets)."
              />
            </div>
          </div>

          <div className="rounded-lg border-2 border-gray-200 bg-white p-4 shadow-sm">
            <h4 className="mb-3 font-semibold text-gray-800">
              Qualification bar
              <InfoTooltip text="What a referred friend must do before either side is paid. The multi-merchant gate proves everyday use and blocks single-payment fraud." />
            </h4>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <InputField
                label="Spend Target"
                value={config.referralCashback.spendTargetUsd}
                onChange={(v) =>
                  handleNumericUpdate("referralCashback", "spendTargetUsd", v)
                }
                type="number"
                suffix="$"
                min={0}
                step="5"
                tooltip="Card spend the friend must reach inside the qualify window."
              />
              <InputField
                label="Distinct Merchants"
                value={config.referralCashback.merchantTarget}
                onChange={(v) =>
                  handleNumericUpdate("referralCashback", "merchantTarget", v)
                }
                type="number"
                min={1}
                step="1"
                tooltip="How many different merchants that spend has to be spread across."
              />
              <InputField
                label="Qualify Window"
                value={config.referralCashback.qualifyWindowDays}
                onChange={(v) =>
                  handleNumericUpdate(
                    "referralCashback",
                    "qualifyWindowDays",
                    v,
                  )
                }
                type="number"
                suffix="days"
                min={1}
                step="1"
                tooltip="Days from signup the friend has to clear the bar before the referral expires."
              />
            </div>
          </div>

          <div className="rounded-lg border-2 border-gray-200 bg-white p-4 shadow-sm">
            <h4 className="mb-3 font-semibold text-gray-800">
              Payout &amp; risk
            </h4>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <InputField
                label="Payout Delay"
                value={config.referralCashback.payoutDelayDays}
                onChange={(v) =>
                  handleNumericUpdate("referralCashback", "payoutDelayDays", v)
                }
                type="number"
                suffix="days"
                min={0}
                step="1"
                tooltip="Days between qualifying and the money going out — covers disputes and chargebacks. The app counts down to this."
              />
              <InputField
                label="Reversal Window"
                value={config.referralCashback.reversalWindowDays}
                onChange={(v) =>
                  handleNumericUpdate(
                    "referralCashback",
                    "reversalWindowDays",
                    v,
                  )
                }
                type="number"
                suffix="days"
                min={0}
                step="1"
                tooltip="Window after qualifying in which a churn or chargeback claws the referrer bonus back."
              />
              <InputField
                label="Auto-review Threshold"
                value={config.referralCashback.autoReviewMonthlyThreshold}
                onChange={(v) =>
                  handleNumericUpdate(
                    "referralCashback",
                    "autoReviewMonthlyThreshold",
                    v,
                  )
                }
                type="number"
                suffix="/ 30 days"
                min={1}
                step="1"
                tooltip="Referrers above this many qualified referrals in a rolling 30 days are held for manual anti-abuse review instead of being auto-paid."
              />
            </div>
          </div>
          <button
            onClick={saveReferralCashbackConfig}
            disabled={saving || !hasChanges("referralCashback")}
            className="mt-4 inline-flex items-center px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4 mr-2" />
            Save Referral Cashback Config
          </button>
        </ConfigSection>

        {/* Cashback */}
        <ConfigSection
          id="card-cashback"
          title="Cashback on Card Transactions"
          description="Users earn cashback on card purchases based on their tier, in their card's currency: USD cardholders are paid in soUSD (from Base first, Fuse as the fallback); euro cardholders (Wirex main currency EUR) earn on the euro amount and are paid in soEUR on Base. The two are never converted or added together. These tier rates and monthly caps (USD caps for USD cardholders, euro caps for euro cardholders) apply only to purchases that stay on capped terms; purchases on Cashback bands earn the bands' own rates, with no cap."
          icon={<Percent className="h-5 w-5 text-green-600" />}
        >
          <div className="flex items-center justify-between mb-4">
            <ToggleField
              label="Cashback Enabled"
              value={config.cashback.enabled}
              onChange={(v) => updateConfig("cashback", "enabled", v)}
              tooltip="Enable or disable cashback rewards for all users"
            />
            <InputField
              label="Settlement Period"
              value={config.cashback.settlementDays}
              onChange={(v) =>
                handleNumericUpdate("cashback", "settlementDays", v)
              }
              type="number"
              suffix="days"
              tooltip="Number of days after a transaction before cashback is credited to user"
            />
          </div>
          <TierGrid>
            <TierCard tier="Tier 1">
              <InputField
                label="Cashback %"
                value={
                  (config.cashback.tier1.percentage as any) === ""
                    ? ""
                    : config.cashback.tier1.percentage * 100
                }
                onChange={(v) =>
                  handleNumericUpdate("cashback", "tier1.percentage", v, true)
                }
                type="number"
                suffix="%"
                step="0.1"
                tooltip="Percentage of card transaction returned as cashback — soUSD for USD cardholders, soEUR for euro cardholders"
              />
              <InputField
                label="Monthly Cap"
                value={config.cashback.tier1.monthlyCap}
                onChange={(v) =>
                  handleNumericUpdate("cashback", "tier1.monthlyCap", v)
                }
                type="number"
                suffix="$"
                tooltip="Maximum cashback a USD cardholder can earn per month, in USD"
              />
              <InputField
                label="Monthly Cap (EUR)"
                value={config.cashback.tier1.monthlyCapEur}
                onChange={(v) =>
                  handleNumericUpdate("cashback", "tier1.monthlyCapEur", v)
                }
                type="number"
                suffix="€"
                tooltip="Maximum cashback a euro cardholder can earn per month, in EUR. Set on its own — never converted from the USD cap."
              />
            </TierCard>
            <TierCard tier="Tier 2">
              <InputField
                label="Cashback %"
                value={
                  (config.cashback.tier2.percentage as any) === ""
                    ? ""
                    : config.cashback.tier2.percentage * 100
                }
                onChange={(v) =>
                  handleNumericUpdate("cashback", "tier2.percentage", v, true)
                }
                type="number"
                suffix="%"
                step="0.1"
                tooltip="Percentage of card transaction returned as cashback — soUSD for USD cardholders, soEUR for euro cardholders"
              />
              <InputField
                label="Monthly Cap"
                value={config.cashback.tier2.monthlyCap}
                onChange={(v) =>
                  handleNumericUpdate("cashback", "tier2.monthlyCap", v)
                }
                type="number"
                suffix="$"
                tooltip="Maximum cashback a USD cardholder can earn per month, in USD"
              />
              <InputField
                label="Monthly Cap (EUR)"
                value={config.cashback.tier2.monthlyCapEur}
                onChange={(v) =>
                  handleNumericUpdate("cashback", "tier2.monthlyCapEur", v)
                }
                type="number"
                suffix="€"
                tooltip="Maximum cashback a euro cardholder can earn per month, in EUR. Set on its own — never converted from the USD cap."
              />
            </TierCard>
            <TierCard tier="Tier 3">
              <InputField
                label="Cashback %"
                value={
                  (config.cashback.tier3.percentage as any) === ""
                    ? ""
                    : config.cashback.tier3.percentage * 100
                }
                onChange={(v) =>
                  handleNumericUpdate("cashback", "tier3.percentage", v, true)
                }
                type="number"
                suffix="%"
                step="0.1"
                tooltip="Percentage of card transaction returned as cashback — soUSD for USD cardholders, soEUR for euro cardholders"
              />
              <InputField
                label="Monthly Cap"
                value={config.cashback.tier3.monthlyCap}
                onChange={(v) =>
                  handleNumericUpdate("cashback", "tier3.monthlyCap", v)
                }
                type="number"
                suffix="$"
                tooltip="Maximum cashback a USD cardholder can earn per month, in USD"
              />
              <InputField
                label="Monthly Cap (EUR)"
                value={config.cashback.tier3.monthlyCapEur}
                onChange={(v) =>
                  handleNumericUpdate("cashback", "tier3.monthlyCapEur", v)
                }
                type="number"
                suffix="€"
                tooltip="Maximum cashback a euro cardholder can earn per month, in EUR. Set on its own — never converted from the USD cap."
              />
            </TierCard>
          </TierGrid>
          {/* The caps stay: cardholders the bands do not cover are still
              held to them. The tier percentages above price only capped
              purchases; the bands have their own rates. */}
          <CashbackBandsCapsNote />
          <button
            onClick={saveCashbackConfig}
            disabled={saving || !hasChanges("cashback")}
            className="mt-4 inline-flex items-center px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4 mr-2" />
            Save Cashback Config
          </button>
        </ConfigSection>

        {/* Spend bands in place of the caps above (T-284). Their own
            endpoints, with a server preview before every save. */}
        <CashbackBandsConfigSection />

        {/* Chosen members, or a referrer's referrals, kept on the previous
            card terms (bands and card payment fee) until a date. Its own
            endpoints, previewed by the server before every change. */}
        <TermsPostponementConfigSection />

        {/* The asset cashback and referral rewards are paid in (T-505): its
            own endpoints, previewed by the server before every save. */}
        <CashbackAssetConfigSection />

        {/* Yield Boost */}
        <ConfigSection
          id="yield-boost"
          title="Yield Boost"
          description="Extra APY on each user's total savings across soUSD, soETH, soFUSE, soEURC and soBTC (valued in USD at the EUR/USD and BTC/USD rates), earned daily and claimed in soFUSE from the payout wallet"
          icon={<TrendingUp className="h-5 w-5 text-emerald-600" />}
        >
          <div className="flex flex-wrap items-center gap-6">
            <ToggleField
              label="Accrual Enabled"
              value={config.yieldBoost.enabled}
              onChange={(v) => updateConfig("yieldBoost", "enabled", v)}
              tooltip="Off stops new boost being earned. Boost already earned stays claimable."
            />
            <ToggleField
              label="Claims Enabled"
              value={config.yieldBoost.claimsEnabled}
              onChange={(v) => updateConfig("yieldBoost", "claimsEnabled", v)}
              tooltip="Off refuses every claim, so nothing leaves the payout wallet. Accrual carries on, so nobody loses a day."
            />
          </div>
          <TierGrid>
            {YIELD_BOOST_TIERS.map(({ key, label }) => {
              const tier = config.yieldBoost[key];
              const yearly = Number(tier.apy) * Number(tier.maxDepositUsd);

              return (
                <TierCard key={key} tier={label}>
                  <InputField
                    label="Boost APY"
                    value={fractionAsPercent(tier.apy)}
                    onChange={(v) =>
                      handleNumericUpdate("yieldBoost", `${key}.apy`, v, true)
                    }
                    type="number"
                    suffix="%"
                    step="0.1"
                    tooltip="Extra APY on top of the vaults' own, paid in soFUSE. 0 means no boost for this tier."
                  />
                  <InputField
                    label="Max Boosted Savings"
                    value={tier.maxDepositUsd}
                    onChange={(v) =>
                      handleNumericUpdate(
                        "yieldBoost",
                        `${key}.maxDepositUsd`,
                        v,
                      )
                    }
                    type="number"
                    suffix="$"
                    tooltip="Savings in USD across all five vaults together (soEURC at the EUR/USD rate, soBTC at BTC/USD) that the boost applies to. Anything above earns the base yield only."
                  />
                  <p className="text-xs text-gray-500">
                    {Number.isFinite(yearly) && yearly > 0
                      ? `At most ${usd.format(yearly)} a year per user`
                      : "No boost"}
                  </p>
                </TierCard>
              );
            })}
          </TierGrid>
          <div>
            <h4 className="mb-2 text-sm font-semibold text-gray-800">
              Payout Limits
              <InfoTooltip text="The brakes on the payout wallet. Whatever the accrual computes — even if a vault's price or APY jumps — no claim and no day can pay more than these allow." />
            </h4>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <InputField
                label="Max Per Claim"
                value={config.yieldBoost.maxClaimUsd}
                onChange={(v) =>
                  handleNumericUpdate("yieldBoost", "maxClaimUsd", v)
                }
                type="number"
                suffix="$"
                tooltip="Most one claim transaction may pay, and so one user in any rolling 24 hours. Anything above stays claimable later."
              />
              <InputField
                label="Max Per Claim (soFUSE)"
                value={config.yieldBoost.maxClaimSoFuse}
                onChange={(v) =>
                  handleNumericUpdate("yieldBoost", "maxClaimSoFuse", v)
                }
                type="number"
                suffix="soFUSE"
                tooltip="The same ceiling in tokens, so a wrong FUSE price cannot size an oversized transfer."
              />
              <InputField
                label="Daily Payout Budget"
                value={config.yieldBoost.maxDailyPayoutUsd}
                onChange={(v) =>
                  handleNumericUpdate("yieldBoost", "maxDailyPayoutUsd", v)
                }
                type="number"
                suffix="$"
                tooltip="Most the payout wallet may send across all users in one UTC day. Claims past it are refused until the next day, and the team is alerted."
              />
            </div>
          </div>
          <button
            onClick={saveYieldBoostConfig}
            disabled={saving || !hasChanges("yieldBoost")}
            className="mt-4 inline-flex items-center px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4 mr-2" />
            Save Yield Boost Config
          </button>
          <div className="border-t border-gray-200 pt-4">
            <h4 className="text-sm font-semibold text-gray-800">
              Run Accrual Now
              <InfoTooltip text="The accrual runs every hour and earns each finished UTC day, so this is for testing on QA, recovering a day after an outage, or applying a rate change to today. A day can be run again: users who already have it are left as they are, and anyone eligible who doesn't earns it on their balance right now." />
            </h4>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <select
                value={accrualDay}
                onChange={(event) =>
                  setAccrualDay(event.target.value as "yesterday" | "today")
                }
                disabled={runningAccrual}
                className="block w-40 rounded-md border-gray-300 text-sm shadow-sm focus:border-indigo-500 focus:ring-indigo-500"
              >
                <option value="yesterday">Yesterday</option>
                <option value="today">Today</option>
              </select>
              <button
                onClick={runYieldBoostAccrual}
                disabled={runningAccrual}
                className="inline-flex items-center px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Play className="h-4 w-4 mr-2" />
                {runningAccrual ? "Running…" : "Run Accrual"}
              </button>
            </div>
            {accrualResult && (
              <p className="mt-2 text-sm text-gray-700">
                {describeAccrualRun(accrualResult)}
              </p>
            )}
          </div>
        </ConfigSection>

        {/* Gift Packets — Christmas gift links and their bonus */}
        <GiftPacketsConfigSection
          config={config}
          savedConfig={savedConfig}
          saving={saving}
          hasChanges={hasChanges}
          updateConfig={updateConfig}
          handleNumericUpdate={handleNumericUpdate}
          saveSection={saveSection}
        />

        {/* Card Welcome Bonus */}
        <ConfigSection
          id="card-welcome-bonus"
          title="Card Welcome Bonus"
          description="Bonus for users who make their first deposit via card (borrow deposits)"
          icon={<CreditCard className="h-5 w-5 text-blue-600" />}
        >
          <div className="space-y-4">
            <ToggleField
              label="Card Welcome Bonus Enabled"
              value={config.cardWelcomeBonus.enabled}
              onChange={(v) => updateConfig("cardWelcomeBonus", "enabled", v)}
              tooltip="Enable or disable welcome bonus for card deposits"
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <InputField
                label="Bonus Percentage"
                value={
                  (config.cardWelcomeBonus.percentage as any) === ""
                    ? ""
                    : config.cardWelcomeBonus.percentage * 100
                }
                onChange={(v) =>
                  handleNumericUpdate("cardWelcomeBonus", "percentage", v, true)
                }
                type="number"
                suffix="%"
                step="0.1"
                disabled={!config.cardWelcomeBonus.enabled}
                tooltip="Percentage bonus applied to card deposits"
              />
              <InputField
                label="Lifetime Cap"
                value={config.cardWelcomeBonus.cap}
                onChange={(v) =>
                  handleNumericUpdate("cardWelcomeBonus", "cap", v)
                }
                type="number"
                suffix="$"
                disabled={!config.cardWelcomeBonus.enabled}
                tooltip="Maximum total bonus a user can earn from card welcome bonus (lifetime)"
              />
            </div>
          </div>
          <button
            onClick={saveCardWelcomeBonusConfig}
            disabled={saving || !hasChanges("cardWelcomeBonus")}
            className="mt-4 inline-flex items-center px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4 mr-2" />
            Save Card Welcome Bonus Config
          </button>
        </ConfigSection>

        {/* Subscription Discount */}
        <ConfigSection
          id="subscription-discounts"
          title="Category-based Subscription Discounts"
          description="Cashback on eligible card spend, priced per category: Prime earns 10% on AI, Streaming and Music and 8% on Rides; Ultra earns 20%, 10% on Rides and 10% on Airlines. A category with no rates of its own falls back to the tier default. Prime unlocks 2 categories/month, Ultra unlocks 4 — one subscription per category per month (first-paid-wins). Each tier has its own monthly cap on subscription cashback across all categories together (Core $50, Prime $100, Ultra $200; for euro cardholders €50, €100, €200) — there is no per-service cap, except on grandfathered subscriptions still paid at the old flat rate. Paid as soUSD on Fuse — soEUR on Base for euro cardholders, against the euro caps — and also drawn from the card cashback monthly cap."
          icon={<Calendar className="h-5 w-5 text-purple-600" />}
        >
          <ToggleField
            label="Subscription Discount Enabled"
            value={config.subscriptionDiscount.enabled}
            onChange={(v) => updateConfig("subscriptionDiscount", "enabled", v)}
            tooltip="Enable or disable subscription discounts for all users"
          />
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <InputField
              label="Grandfathered Cap / Payment"
              value={config.subscriptionDiscount.eligibleAmountCap}
              onChange={(v) =>
                handleNumericUpdate(
                  "subscriptionDiscount",
                  "eligibleAmountCap",
                  v,
                )
              }
              type="number"
              suffix="$"
              tooltip="Applies ONLY to grandfathered subscriptions — ones a member was already being paid on before the category rates took effect, which keep the old flat rate (Prime 25%, Ultra 50%). Most cashback one such payment can earn at that rate (e.g. $50). If the category rate pays more on the charge, the member gets that instead. Category-rate charges are not capped per payment, only by each tier's Monthly Cap below. Rewards Terms §6 promises $50 per payment — changing it changes what the published terms owe."
            />
            <InputField
              label="Grandfathered Cap / Payment (EUR)"
              value={config.subscriptionDiscount.eligibleAmountCapEur}
              onChange={(v) =>
                handleNumericUpdate(
                  "subscriptionDiscount",
                  "eligibleAmountCapEur",
                  v,
                )
              }
              type="number"
              suffix="€"
              tooltip="The same per-payment cap for euro cardholders, in EUR (e.g. €50). Set on its own — never converted from the USD cap."
            />
          </div>
          <div className="mt-4 space-y-3">
            <label className="text-sm font-medium text-gray-700 block">
              Categories, Rates &amp; Eligible Merchants
              <InfoTooltip text="Each category's merchants (comma-separated) and what each tier earns on it. A card transaction is matched to a category when its merchant name contains one of these aliases (case/punctuation-insensitive), and the matched category's rate for the cardholder's tier is what gets paid. A blank rate falls back to the tier default below; 0 locks the category for that tier. The per-category switch is separate from both: off takes the category off the app and stops it paying anyone, where 0 only locks it for one tier and still advertises the upgrade." />
            </label>
            <p className="text-xs text-gray-600">
              {liveCategoryCount} of{" "}
              {config.subscriptionDiscount.categories?.length ?? 0} categories
              live.{" "}
              {liveCategoryCount === 0
                ? "With none on, the app hides subscription cashback entirely and every eligible charge earns regular tier cashback."
                : "A paused category is hidden in the app and pays nobody."}
            </p>
            {config.subscriptionDiscount.categories?.map((cat, index) => (
              <div
                key={cat.key}
                className={`border rounded-md p-3 ${
                  isCategoryEnabled(cat)
                    ? "border-gray-200 bg-gray-50"
                    : "border-gray-300 bg-gray-100"
                }`}
              >
                <div className="mb-1 flex items-start justify-between gap-3">
                  <div className="text-sm font-semibold text-gray-800">
                    {cat.label}
                    <span className="ml-2 font-mono text-xs font-normal text-gray-500">
                      {cat.key}
                    </span>
                    {!isCategoryEnabled(cat) && (
                      <span className="ml-2 rounded-full bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-600">
                        Paused
                      </span>
                    )}
                  </div>
                  <ToggleField
                    label={isCategoryEnabled(cat) ? "On" : "Off"}
                    value={isCategoryEnabled(cat)}
                    onChange={(v) => updateCategory(index, { enabled: v })}
                    tooltip={`Turn ${cat.label} on or off. Off hides it from the app and pauses the payout — a matching charge earns regular tier cashback instead and does not use up one of the cardholder's category slots. Cashback already accrued on it is not touched, and this month's claims keep their slots. Save the section to apply.`}
                  />
                </div>
                <textarea
                  value={cat.merchants.join(", ")}
                  onChange={(e) =>
                    updateCategoryMerchants(index, e.target.value)
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  rows={2}
                />
                <div className="mt-3 grid grid-cols-3 gap-3">
                  {(
                    [
                      ["tier1", "Core %"],
                      ["tier2", "Prime %"],
                      ["tier3", "Ultra %"],
                    ] as const
                  ).map(([tierKey, label]) => (
                    <InputField
                      key={tierKey}
                      label={label}
                      value={rateFieldValue(cat, tierKey)}
                      onChange={(v) => updateCategoryRate(index, tierKey, v)}
                      type="number"
                      min={0}
                      step="0.5"
                      suffix="%"
                      tooltip={`What ${label.replace(" %", "")} earns on ${cat.label}. Leave BLANK to use this tier's default rate below. Enter 0 to lock the category for the tier — that is not the same thing, and it is how Airlines stays Ultra-only.`}
                    />
                  ))}
                </div>
                {!cat.rates && (
                  <p className="mt-2 text-xs text-gray-500">
                    No rates set — this category pays each tier&apos;s default
                    rate below.
                  </p>
                )}
              </div>
            ))}
          </div>
          <TierGrid>
            <TierCard tier="Tier 1">
              <InputField
                label="Default Discount %"
                value={
                  (config.subscriptionDiscount.tier1.percentage as any) === ""
                    ? ""
                    : config.subscriptionDiscount.tier1.percentage * 100
                }
                onChange={(v) =>
                  handleNumericUpdate(
                    "subscriptionDiscount",
                    "tier1.percentage",
                    v,
                    true,
                  )
                }
                type="number"
                suffix="%"
                step="1"
                tooltip="This tier's DEFAULT rate, used only by categories that set no rate of their own above (Gaming today). Every category that prices itself ignores it. Paid instead of this tier's regular card cashback on that charge, not on top of it."
              />
              <InputField
                label="Categories / month"
                value={config.subscriptionDiscount.tier1.categoryLimit}
                onChange={(v) =>
                  handleNumericUpdate(
                    "subscriptionDiscount",
                    "tier1.categoryLimit",
                    v,
                  )
                }
                type="number"
                tooltip="Number of subscription categories this tier can earn a discount on per month (Core 0, Prime 2, Ultra 4)"
              />
              <InputField
                label="Monthly Cap"
                value={config.subscriptionDiscount.tier1.monthlyCap}
                onChange={(v) =>
                  handleNumericUpdate(
                    "subscriptionDiscount",
                    "tier1.monthlyCap",
                    v,
                  )
                }
                type="number"
                suffix="$"
                tooltip="Most subscription cashback Core can earn in a calendar month, across all its categories together — not per service (default $50). Caps the cashback, not the charge. A charge that would cross it earns what is left; once it is used up, eligible charges earn regular card cashback instead. Rewards Terms §5 publishes this figure — changing it changes what the published terms owe."
              />
              <InputField
                label="Monthly Cap (EUR)"
                value={config.subscriptionDiscount.tier1.monthlyCapEur}
                onChange={(v) =>
                  handleNumericUpdate(
                    "subscriptionDiscount",
                    "tier1.monthlyCapEur",
                    v,
                  )
                }
                type="number"
                suffix="€"
                tooltip="The same monthly cap for euro cardholders on Core, in EUR (default €50). Set on its own — never converted from the USD cap."
              />
            </TierCard>
            <TierCard tier="Tier 2">
              <InputField
                label="Default Discount %"
                value={
                  (config.subscriptionDiscount.tier2.percentage as any) === ""
                    ? ""
                    : config.subscriptionDiscount.tier2.percentage * 100
                }
                onChange={(v) =>
                  handleNumericUpdate(
                    "subscriptionDiscount",
                    "tier2.percentage",
                    v,
                    true,
                  )
                }
                type="number"
                suffix="%"
                step="1"
                tooltip="This tier's DEFAULT rate, used only by categories that set no rate of their own above (Gaming today). Every category that prices itself ignores it. Paid instead of this tier's regular card cashback on that charge, not on top of it."
              />
              <InputField
                label="Categories / month"
                value={config.subscriptionDiscount.tier2.categoryLimit}
                onChange={(v) =>
                  handleNumericUpdate(
                    "subscriptionDiscount",
                    "tier2.categoryLimit",
                    v,
                  )
                }
                type="number"
                tooltip="Number of subscription categories this tier can earn a discount on per month (Prime: 2)"
              />
              <InputField
                label="Monthly Cap"
                value={config.subscriptionDiscount.tier2.monthlyCap}
                onChange={(v) =>
                  handleNumericUpdate(
                    "subscriptionDiscount",
                    "tier2.monthlyCap",
                    v,
                  )
                }
                type="number"
                suffix="$"
                tooltip="Most subscription cashback Prime can earn in a calendar month, across all its categories together — not per service (default $100). Caps the cashback, not the charge. A charge that would cross it earns what is left; once it is used up, eligible charges earn regular card cashback instead. Rewards Terms §5 publishes this figure — changing it changes what the published terms owe."
              />
              <InputField
                label="Monthly Cap (EUR)"
                value={config.subscriptionDiscount.tier2.monthlyCapEur}
                onChange={(v) =>
                  handleNumericUpdate(
                    "subscriptionDiscount",
                    "tier2.monthlyCapEur",
                    v,
                  )
                }
                type="number"
                suffix="€"
                tooltip="The same monthly cap for euro cardholders on Prime, in EUR (default €100). Set on its own — never converted from the USD cap."
              />
            </TierCard>
            <TierCard tier="Tier 3">
              <InputField
                label="Default Discount %"
                value={
                  (config.subscriptionDiscount.tier3.percentage as any) === ""
                    ? ""
                    : config.subscriptionDiscount.tier3.percentage * 100
                }
                onChange={(v) =>
                  handleNumericUpdate(
                    "subscriptionDiscount",
                    "tier3.percentage",
                    v,
                    true,
                  )
                }
                type="number"
                suffix="%"
                step="1"
                tooltip="This tier's DEFAULT rate, used only by categories that set no rate of their own above (Gaming today). Every category that prices itself ignores it. Paid instead of this tier's regular card cashback on that charge, not on top of it."
              />
              <InputField
                label="Categories / month"
                value={config.subscriptionDiscount.tier3.categoryLimit}
                onChange={(v) =>
                  handleNumericUpdate(
                    "subscriptionDiscount",
                    "tier3.categoryLimit",
                    v,
                  )
                }
                type="number"
                tooltip="Number of subscription categories this tier can earn a discount on per month (Ultra: 4)"
              />
              <InputField
                label="Monthly Cap"
                value={config.subscriptionDiscount.tier3.monthlyCap}
                onChange={(v) =>
                  handleNumericUpdate(
                    "subscriptionDiscount",
                    "tier3.monthlyCap",
                    v,
                  )
                }
                type="number"
                suffix="$"
                tooltip="Most subscription cashback Ultra can earn in a calendar month, across all its categories together — not per service (default $200). Caps the cashback, not the charge. A charge that would cross it earns what is left; once it is used up, eligible charges earn regular card cashback instead. Rewards Terms §5 publishes this figure — changing it changes what the published terms owe."
              />
              <InputField
                label="Monthly Cap (EUR)"
                value={config.subscriptionDiscount.tier3.monthlyCapEur}
                onChange={(v) =>
                  handleNumericUpdate(
                    "subscriptionDiscount",
                    "tier3.monthlyCapEur",
                    v,
                  )
                }
                type="number"
                suffix="€"
                tooltip="The same monthly cap for euro cardholders on Ultra, in EUR (default €200). Set on its own — never converted from the USD cap."
              />
            </TierCard>
          </TierGrid>
          {/*
            One-time move onto per-category rates. Config is seeded from code
            once and owned by the database afterwards, so a deploy alone does
            not move an environment that has run before.
          */}
          <div className="mt-6 rounded-md border border-amber-200 bg-amber-50 p-4">
            <div className="text-sm font-semibold text-gray-800">
              Migrate to per-category rates
              <InfoTooltip text="Writes the shipped category list and per-tier rates over this environment's stored config, and moves the tier default rates to 10% / 20%. Merchant aliases you added by hand are kept, categories you added that we do not ship are left alone, and category limits are not touched. A category this environment has never had is added PAUSED — switch it on above once you are happy with it. Categories that already exist keep whatever you set their switch to. Preview first — it writes nothing." />
            </div>
            <p className="mt-1 text-xs text-gray-600">
              Rewards config is seeded from code the first time it is read and
              owned by the database after that, so deploying new rates does not
              move an environment that has run before. Safe to press more than
              once: the plan is recomputed from live config each time, so
              applying twice writes nothing. Already-accrued cashback is not
              repriced. Categories it adds arrive switched off, so nothing
              starts paying until you turn it on above and save.
            </p>
            <p className="mt-2 rounded border border-green-200 bg-green-50 p-2 text-xs text-green-900">
              <strong>Existing subscriptions are not re-priced.</strong> The
              first apply that lowers a tier rate also pins today&rsquo;s rates
              as the grandfather. A subscription a member is already being paid
              on keeps its current rate for as long as it keeps charging; only
              subscriptions started after the cutover earn the category rates.
              The cutover is pinned once and never moved, so pressing Apply
              again cannot re-price anything.
              {config.subscriptionDiscount.legacy?.cutoverAt ? (
                <>
                  {" "}
                  Pinned{" "}
                  {new Date(
                    config.subscriptionDiscount.legacy.cutoverAt,
                  ).toLocaleString()}{" "}
                  at Prime {config.subscriptionDiscount.legacy.tier2 * 100}%,
                  Ultra {config.subscriptionDiscount.legacy.tier3 * 100}%.
                </>
              ) : (
                <> Nothing pinned yet.</>
              )}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                onClick={() => runCategoryRatesMigration(false)}
                disabled={migratingRates}
                className="inline-flex items-center px-4 py-2 border border-gray-300 bg-white text-gray-700 rounded-md hover:bg-gray-50 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Play className="h-4 w-4 mr-2" />
                {migratingRates ? "Working…" : "Preview changes"}
              </button>
              <button
                onClick={() => runCategoryRatesMigration(true)}
                disabled={
                  migratingRates ||
                  // Applying reloads the whole config: unsaved edits on this
                  // page would be replaced.
                  hasUnsavedConfig ||
                  // Nothing to apply until a preview has shown changes. This is
                  // belt-and-braces: the backend no-ops an unnecessary apply.
                  !migrationResult ||
                  migrationResult.alreadyApplied
                }
                className="inline-flex items-center px-4 py-2 bg-amber-600 text-white rounded-md hover:bg-amber-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {migratingRates ? "Working…" : "Apply migration"}
              </button>
              {hasUnsavedConfig &&
                migrationResult &&
                !migrationResult.alreadyApplied && (
                  <span className="text-sm text-amber-700">
                    Save the unsaved changes on this page first (or reload it to
                    discard them): applying reloads the whole config.
                  </span>
                )}
              {migrationResult?.alreadyApplied && (
                <span className="text-sm font-medium text-green-700">
                  ✓ Already migrated — nothing to change
                </span>
              )}
            </div>
            {migrationResult && !migrationResult.alreadyApplied && (
              <div className="mt-3">
                <p className="text-sm font-medium text-gray-800">
                  {migrationResult.applied
                    ? `Applied ${migrationResult.changes.length} change(s):`
                    : `${migrationResult.changes.length} change(s) would be made:`}
                </p>
                <ul className="mt-1 list-disc pl-5 text-sm text-gray-700">
                  {migrationResult.changes.map((change) => (
                    <li key={`${change.kind}:${change.key}`}>
                      {change.detail}
                    </li>
                  ))}
                </ul>
                {!migrationResult.applied && (
                  <p className="mt-2 text-xs text-gray-600">
                    Nothing has been written yet.
                  </p>
                )}
              </div>
            )}
          </div>
          <button
            onClick={saveSubscriptionDiscountConfig}
            disabled={saving || !hasChanges("subscriptionDiscount")}
            className="mt-4 inline-flex items-center px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4 mr-2" />
            Save Subscription Discount Config
          </button>
        </ConfigSection>

        {/* FUSE Staking */}
        <ConfigSection
          id="fuse-staking"
          title="FUSE Staking for Tier Unlock"
          description={`"Skip the line": HOLDING FUSE in the soFUSE savings vault unlocks a tier outright, bypassing the points ladder — the tier lasts only while the balance stays above the threshold. The toggle here gates that route alone. The two amounts are shared with the v3 FUSE lock below and apply to it whether this toggle is on or off, which is why they are editable in both places.`}
          icon={<Wallet className="h-5 w-5 text-orange-600" />}
        >
          <div className="mb-4">
            <ToggleField
              label="Skip the Line Enabled"
              value={config.fuseStaking.enabled}
              onChange={(v) => updateConfig("fuseStaking", "enabled", v)}
              tooltip="When off, a FUSE balance grants no tier to anyone — grandfathered users included — and the app hides the Skip the line section. Leave it on through the grandfather window: the app already hides it from everyone not on the list."
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <InputField
              label="Prime FUSE Amount"
              value={config.fuseStaking.tier2Amount}
              onChange={(v) =>
                handleNumericUpdate("fuseStaking", "tier2Amount", v)
              }
              type="number"
              suffix="FUSE"
              tooltip="FUSE that must sit in the soFUSE vault to hold Prime. 0 disables this rung — it never unlocks."
            />
            <InputField
              label="Ultra FUSE Amount"
              value={config.fuseStaking.tier3Amount}
              onChange={(v) =>
                handleNumericUpdate("fuseStaking", "tier3Amount", v)
              }
              type="number"
              suffix="FUSE"
              tooltip="FUSE that must sit in the soFUSE vault to hold Ultra. 0 disables this rung — it never unlocks."
            />
            {config.fuseStaking.lastKnownHours !== undefined && (
              <InputField
                label="Keep Last Known FUSE Balance"
                value={config.fuseStaking.lastKnownHours}
                onChange={(v) =>
                  handleNumericUpdate("fuseStaking", "lastKnownHours", v)
                }
                type="number"
                suffix="hours"
                tooltip="When the Fuse network cannot be read, a user's last good soFUSE balance still counts toward their tier for this long, so Prime and Ultra holders keep their tier through an outage. 0: an unreadable balance counts as none. Up to 720 (30 days)."
              />
            )}
          </div>
          <button
            onClick={saveFuseStakingConfig}
            disabled={saving || !hasChanges("fuseStaking")}
            className="mt-4 inline-flex items-center px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4 mr-2" />
            Save FUSE Staking Config
          </button>
        </ConfigSection>

        {/* Tier Membership (rewards v3) */}
        <ConfigSection
          id="tier-membership"
          title="Tier Membership (v3)"
          description="How a tier is bought. Each route has its own switch and its own numbers; a tier costs the same whichever way it is reached."
          icon={<KeyRound className="h-5 w-5 text-emerald-600" />}
        >
          <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <strong>
              Both purchase routes need their contract deployed first.
            </strong>{" "}
            A route with no address configured stays hidden in the app whatever
            its switch says, so turning one on before its deployment is safe but
            does nothing.
          </div>

          {/* 1 — the v2 ladder */}
          <div className="mb-6 rounded-lg border border-gray-200 p-4">
            <h4 className="mb-1 text-sm font-semibold text-gray-900">Points</h4>
            <p className="mb-3 text-xs text-gray-500">
              The v2 route, and the rollback switch for the whole of v3.
            </p>
            <ToggleField
              label="Points Still Unlock Tiers"
              value={config.tierMembership.pointsUnlockEnabled}
              onChange={(v) =>
                updateConfig("tierMembership", "pointsUnlockEnabled", v)
              }
              tooltip="Off retires the points ladder for everyone, grandfathered users included — a tier can then only be bought. Leave it on through the grandfather window: points already take nobody higher than the tier the list caps them at, and the app shows the membership card instead of the points card to everyone they cannot raise."
            />
          </div>

          {/* 2 — the lock route, with the numbers it actually uses */}
          <div className="mb-6 rounded-lg border border-gray-200 p-4">
            <h4 className="mb-1 text-sm font-semibold text-gray-900">
              Lock FUSE
            </h4>
            <p className="mb-3 text-xs text-gray-500">
              Lock soFUSE for a term to hold a tier. These amounts are the
              lock&rsquo;s own, separate from &ldquo;FUSE Staking for Tier
              Unlock&rdquo; above: editing one pair does not change the other. A
              lock is graded against the amounts in force when it was opened, so
              a change here prices new locks only.
            </p>
            <div className="mb-4">
              <ToggleField
                label="FUSE Lock Enabled"
                value={config.tierMembership.lockEnabled}
                onChange={(v) =>
                  updateConfig("tierMembership", "lockEnabled", v)
                }
                tooltip="Whether locking FUSE for a term buys a tier. Locks already taken keep their own term and are unaffected by turning this off."
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <InputField
                label="Prime FUSE Amount"
                value={config.tierMembership.lockTier2Amount}
                onChange={(v) =>
                  handleNumericUpdate("tierMembership", "lockTier2Amount", v)
                }
                type="number"
                suffix="FUSE"
                tooltip="FUSE that must be LOCKED to hold Prime. 0 disables this rung. Separate from the FUSE Staking amount above, which is what a held balance is measured against — raise this one when the lock is re-priced and grandfathered holders keep the terms they joined at."
              />
              <InputField
                label="Ultra FUSE Amount"
                value={config.tierMembership.lockTier3Amount}
                onChange={(v) =>
                  handleNumericUpdate("tierMembership", "lockTier3Amount", v)
                }
                type="number"
                suffix="FUSE"
                tooltip="FUSE that must be LOCKED to hold Ultra. 0 disables this rung. Separate from the FUSE Staking amount above — see the Prime field."
              />
              <InputField
                label="Lock Duration"
                value={config.tierMembership.lockDurationDays}
                onChange={(v) =>
                  handleNumericUpdate("tierMembership", "lockDurationDays", v)
                }
                type="number"
                suffix="days"
                tooltip="The term a NEW lock carries. Each lock stores its own expiry, so raising this cannot extend a commitment a user has already made. Keep it equal to the contract's own lockDuration — this value is what the app promises, the contract's is what binds."
              />
            </div>
          </div>

          {/* 3 — retiring the routes v3 replaces */}
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
            <h4 className="mb-1 text-sm font-semibold text-gray-900">
              Retiring Skip-the-Line and Points
            </h4>
            <p className="mb-3 text-xs text-gray-500">
              Holding FUSE in Savings, and the points ladder, keep granting a
              tier only to users who held one through them on the launch date —
              up to the tier they had then — and only for the window below.
              Everyone else gets v3 only, however old their account, and the app
              shows them only the v3 routes. The list records what each route
              would grant whatever its toggle says, so a toggle only ever hides
              a route — for everyone on the list too — and never erases the
              list. Both dates are read-only here except the window: the launch
              date is stamped the first time the backend needs it, so it records
              when v3 actually went live.
            </p>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <InputField
                label="Launched"
                value={asDay(config.tierMembership.legacyGrandfatherFrom)}
                onChange={() => {}}
                disabled
                tooltip="The day rewards v3 went live in this environment, and the day the grandfather list was taken: users holding a tier through the old routes that day keep it; nobody else gets them. Stamped by the backend the first time it is needed, so it records the real launch rather than a value someone typed."
              />
              <InputField
                label="Grandfather Window"
                value={config.tierMembership.legacyGrandfatherDays}
                onChange={(v) =>
                  handleNumericUpdate(
                    "tierMembership",
                    "legacyGrandfatherDays",
                    v,
                  )
                }
                type="number"
                suffix="days"
                tooltip="How long users on the grandfather list keep the old routes. Counted from the launch date. The rewards spec commits to at least 30 days' notice before any change of this kind, and six months (180) for this one."
              />
              <InputField
                label="Old Routes Stop"
                value={asDay(config.tierMembership.legacyGrandfatherUntil)}
                onChange={() => {}}
                disabled
                tooltip="Launch date plus the window. After this, holding FUSE and points grant nothing to anyone, and every tier comes from a lock or an annual charge."
              />
            </div>
          </div>

          {/* 4 — the cash route */}
          <div className="mb-4 rounded-lg border border-gray-200 p-4">
            <h4 className="mb-1 text-sm font-semibold text-gray-900">
              Annual Charge
            </h4>
            <p className="mb-3 text-xs text-gray-500">
              Pay once a year in USDC to hold a tier. Nothing to do with the
              Fees config — this is a membership price, not a rate taken on a
              transaction.
            </p>
            <div className="mb-4">
              <ToggleField
                label="Annual Charge Enabled"
                value={config.tierMembership.subscriptionEnabled}
                onChange={(v) =>
                  updateConfig("tierMembership", "subscriptionEnabled", v)
                }
                tooltip="Whether a tier can be bought with an annual USDC charge. Off stops new sign-ups; memberships already running keep billing until they are cancelled."
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <InputField
                label="Prime Annual Charge"
                value={config.tierMembership.primeAnnualUsd}
                onChange={(v) =>
                  handleNumericUpdate("tierMembership", "primeAnnualUsd", v)
                }
                type="number"
                suffix="USD"
                tooltip="The list price: what the user signs the mandate for and what every renewal charges, sale or not. Set -1 (or any value at or below 0) to stop selling Prime for cash, leaving the FUSE lock as its only route. A price change does not re-price anyone already subscribed: their mandate is signed at the price they agreed to, and a higher one asks them to sign again."
              />
              <InputField
                label="Ultra Annual Charge"
                value={config.tierMembership.ultraAnnualUsd}
                onChange={(v) =>
                  handleNumericUpdate("tierMembership", "ultraAnnualUsd", v)
                }
                type="number"
                suffix="USD"
                tooltip="The list price: what the user signs the mandate for and what every renewal charges, sale or not. -1 means Ultra is not sold for cash, and the FUSE lock is its only route. A positive price sells it for cash alongside the FUSE lock, and the app shows both routes. Anything at or below 0 means not sold, and the app hides the cash route entirely rather than showing a $0 offer. A price change does not re-price anyone already subscribed."
              />
              <InputField
                label="Grace Period"
                value={config.tierMembership.graceDays}
                onChange={(v) =>
                  handleNumericUpdate("tierMembership", "graceDays", v)
                }
                type="number"
                suffix="days"
                tooltip="How long a membership keeps its tier after a renewal charge first fails. The usual cause is a Safe briefly short of USDC; the charge is retried on a backoff throughout. Never applies to a first charge — a membership that has paid for nothing gets no grace."
              />
              <InputField
                label="Renewal Notice"
                value={config.tierMembership.renewalNoticeDays}
                onChange={(v) =>
                  handleNumericUpdate("tierMembership", "renewalNoticeDays", v)
                }
                type="number"
                suffix="days"
                tooltip="How far ahead of a renewal the user is told it is coming."
              />
              <InputField
                label="Bridge Fee Cover"
                value={config.tierMembership.bridgeFeeCoverPct}
                onChange={(v) =>
                  handleNumericUpdate("tierMembership", "bridgeFeeCoverPct", v)
                }
                type="number"
                min={0}
                max={20}
                suffix="%"
                tooltip="When a user pays from another chain (USDC on Base, ETH on Ethereum…), the bridge and swap take a cut on the way to Fuse. The first charge absorbs that cut, up to this share of the price, so a user who sends a tier's price still gets that tier. Only what the transfer actually lost is covered — never money the user did not send — and renewals always charge the full price. 0 turns it off. Capped at 20."
              />
            </div>

            {/* The time-boxed first-year price, e.g. Black Friday. */}
            <div className="mt-4 rounded-md border border-gray-200 bg-gray-50 p-3">
              <h5 className="mb-1 text-sm font-semibold text-gray-900">
                Sale (first year only)
              </h5>
              <p className="mb-3 text-xs text-gray-500">
                A lower price for the first year of a new membership, while the
                window below is open. The user still signs the mandate at the
                annual charge above and renews at it. A sale price has to be
                below its tier&rsquo;s annual charge; -1 turns the sale off for
                that tier.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <InputField
                  label="Prime Sale Price"
                  value={config.tierMembership.primeSaleUsd}
                  onChange={(v) =>
                    handleNumericUpdate("tierMembership", "primeSaleUsd", v)
                  }
                  type="number"
                  suffix="USD"
                  tooltip="What a new Prime membership is charged for its first year while the sale is open. First year only: the user signs the mandate at the Prime Annual Charge and renews at it. Must be below the Prime Annual Charge. Set -1 to turn the sale off for Prime."
                />
                <InputField
                  label="Ultra Sale Price"
                  value={config.tierMembership.ultraSaleUsd}
                  onChange={(v) =>
                    handleNumericUpdate("tierMembership", "ultraSaleUsd", v)
                  }
                  type="number"
                  suffix="USD"
                  tooltip="What a new Ultra membership is charged for its first year while the sale is open. First year only: the user signs the mandate at the Ultra Annual Charge and renews at it. Must be below the Ultra Annual Charge, so Ultra has to be on sale for cash. Set -1 to turn the sale off for Ultra."
                />
                <div className="flex flex-col">
                  <label
                    htmlFor="tier-sale-starts-at"
                    className="mb-1 text-sm font-medium text-gray-700"
                  >
                    Sale Starts (UTC)
                    <InfoTooltip text="Typed and shown in UTC, not your local time. The sale price is offered from this minute. Required while either sale price is above 0." />
                  </label>
                  <input
                    id="tier-sale-starts-at"
                    type="datetime-local"
                    value={isoToUtcInput(config.tierMembership.saleStartsAt)}
                    onChange={(event) =>
                      updateConfig(
                        "tierMembership",
                        "saleStartsAt",
                        utcInputToIso(event.target.value),
                      )
                    }
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-gray-100"
                  />
                </div>
                <div className="flex flex-col">
                  <label
                    htmlFor="tier-sale-ends-at"
                    className="mb-1 text-sm font-medium text-gray-700"
                  >
                    Sale Ends (UTC)
                    <InfoTooltip text="Typed and shown in UTC, not your local time. Exclusive: the sale stops at this minute, so a sale meant to run through Nov 30 ends at Dec 1, 00:00. Must be after Sale Starts." />
                  </label>
                  <input
                    id="tier-sale-ends-at"
                    type="datetime-local"
                    value={isoToUtcInput(config.tierMembership.saleEndsAt)}
                    onChange={(event) =>
                      updateConfig(
                        "tierMembership",
                        "saleEndsAt",
                        utcInputToIso(event.target.value),
                      )
                    }
                    className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:bg-gray-100"
                  />
                </div>
              </div>
              <TierSaleStatusLine
                pricing={config.tierMembership}
                subscriptionEnabled={config.tierMembership.subscriptionEnabled}
                unsaved={(
                  [
                    "primeAnnualUsd",
                    "ultraAnnualUsd",
                    "primeSaleUsd",
                    "ultraSaleUsd",
                    "saleStartsAt",
                    "saleEndsAt",
                  ] as const
                ).some((field) => hasChanges("tierMembership", field))}
              />
            </div>
          </div>

          <button
            onClick={saveTierMembershipConfig}
            disabled={
              saving ||
              (!hasChanges("tierMembership") && !hasChanges("fuseStaking"))
            }
            className="mt-4 inline-flex items-center px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4 mr-2" />
            Save Tier Membership Config
          </button>
        </ConfigSection>

        {/* The third tier route, next to the paid membership and the lock.
            Its own endpoints, with a server preview before every save. */}
        <TierBalanceConfigSection />
      </div>

      <TierUsersModal
        isOpen={tierUsersModal !== null}
        onClose={() => setTierUsersModal(null)}
        tier={tierUsersModal ?? 1}
      />
      <TierEmailModal
        isOpen={tierEmailModal !== null}
        onClose={() => setTierEmailModal(null)}
        tier={tierEmailModal ?? 1}
      />
    </div>
  );
}
