"use client";

import {
  ArrowLeftRight,
  ArrowUpFromLine,
  CreditCard,
  Globe,
  Landmark,
  ShoppingCart,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from "lucide-react";

import {
  InputField,
  TierCard,
  TierGrid,
  ToggleField,
} from "@/components/config/config-fields";
import { FeeRates, ProductFeesConfig } from "@/types";

/** A tier key on a fee rate block. */
export type FeeTierKey = "tier1" | "tier2" | "tier3";

/** The config field holding one product's rates. */
export type FeeProductKey =
  | "bankDeposit"
  | "swap"
  | "stocks"
  | "fx"
  | "offRamp"
  | "transfi"
  | "cardSpend"
  | "creditSpend";

export interface FeeProductDefinition {
  key: FeeProductKey;
  label: string;
  /** One line for the section header — what this fee is charged on. */
  summary: string;
  icon: LucideIcon;
  /** How this fee actually reaches us — the operational difference that matters. */
  collection: string;
  toggleTooltip: string;
  tierTooltips: Record<FeeTierKey, string>;
  /** Something an admin must know before switching this fee on, shown as a callout. */
  caution?: string;
}

/**
 * The fees page's anchor for one product's section (or one onboarding
 * charge's), as the admin search links to it: `bankDeposit` → `fee-bank-deposit`.
 */
export const feeSectionId = (key: string): string =>
  `fee-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;

/**
 * The fee products, in the order the app's own fee table shows them.
 *
 * Each carries the copy explaining how its fee is collected, because that is
 * what differs between them and what an admin needs to know before switching
 * one on: an on-chain fee cannot fail, a withheld fee never touches a balance,
 * and a billed fee can push one negative.
 */
export const FEE_PRODUCTS: FeeProductDefinition[] = [
  {
    key: "bankDeposit",
    label: "Bank Deposit",
    summary: "Charged on fiat arriving from a bank",
    icon: Landmark,
    collection:
      "Withheld from the arriving amount before the user is credited, so it can never push a balance negative.",
    toggleTooltip:
      "Charged on fiat arriving from a bank. Taken out of the deposit rather than billed back afterwards.",
    tierTooltips: {
      tier1: "Headline bank deposit rate.",
      tier2: "Reduced rate for Prime.",
      tier3: "Keep at 0 so Ultra deposits for free.",
    },
  },
  {
    key: "swap",
    label: "Swaps",
    summary: "Charged on in-app token swaps",
    icon: ArrowLeftRight,
    collection:
      "Deducted from the source token and transferred on-chain inside the user's own swap transaction — no extra signature, and nothing to retry. Needs REVENUE_WALLET_ADDRESS set, or no transfer is built and nothing is collected.",
    toggleTooltip:
      "Charged on in-app token swaps. Collected on-chain at the moment of the swap.",
    tierTooltips: {
      tier1: "Headline swap rate.",
      tier2: "Reduced rate for Prime.",
      tier3: "Keep at 0 so Ultra swaps for free.",
    },
  },
  {
    key: "stocks",
    label: "Stocks",
    summary: "Charged on tokenised-equity trades",
    icon: TrendingUp,
    collection:
      "Taken from the sell side (USDC when buying, the stock when selling) inside the CoW pre-sign batch, on mainnet. Needs REVENUE_WALLET_ADDRESS set, as the swap fee does.",
    toggleTooltip:
      "Charged on tokenised-equity trades. Collected on-chain in the same batch that pre-signs the CoW order.",
    tierTooltips: {
      tier1: "Headline stocks trading rate.",
      tier2: "Reduced rate for Prime.",
      tier3: "Keep at 0 so Ultra trades for free.",
    },
  },
  {
    key: "fx",
    label: "FX Conversion",
    summary: "Charged when a card purchase settles in another currency",
    icon: Globe,
    collection:
      "Rain bills it against the card balance after the purchase settles. Wirex has no charge API, so its fees are collected by a separate on-chain spend from the cardholder's Safe — a different transaction from the settlement sweep, so a Safe too short for the fee never fails the purchase recovery.",
    toggleTooltip:
      "Charged when a card purchase settles in a currency other than USD. A purchase in USD is never charged an FX fee.",
    tierTooltips: {
      tier1: "Headline FX rate, applied on both the Rain and Wirex rails.",
      tier2: "Reduced rate for Prime.",
      tier3: "Keep at 0 so Ultra converts currency for free.",
    },
    // The app's tier pages quote Wirex cardholders the flat tier FX price, which
    // this fee is charged on top of — see `cardFx` on the tier-benefits payload.
    caution:
      "This is not the \"Card FX fee\" on the app's tier pages. Wirex purchases are priced by flat tier FX pricing (card_fees.fx_pricing): each tier's rate replaces Wirex's own fee, and the tier pages quote that rate to Wirex cardholders. This fee is charged on top of it, so any tier given a rate above 0 here pays more on Wirex than its tier page says. Those tier rates are edited in Wirex Card FX Pricing below.",
  },
  {
    key: "offRamp",
    label: "Bank Withdrawal",
    summary: "Charged on money leaving Solid for a bank account",
    icon: ArrowUpFromLine,
    collection:
      "Charged when funds leave Solid for a bank account, which includes a completed card off-ramp.",
    toggleTooltip:
      "Charged on money leaving Solid. Only ever applied after the withdrawal completes, so it bills against money that actually moved.",
    tierTooltips: {
      tier1: "Headline withdrawal rate.",
      tier2: "Reduced rate for Prime.",
      tier3: "Keep at 0 so Ultra withdraws for free.",
    },
  },
  {
    key: "transfi",
    label: "Buy Crypto (TransFi)",
    summary: "Charged on buy-crypto orders through TransFi",
    icon: ShoppingCart,
    collection:
      "Charged after the order settles, against the USDC that arrived rather than the fiat paid — TransFi takes its own cut in between. Billed on a Rain card; on Wirex it is collected from the cardholder's Safe, and a wallet-only buyer with no card Safe stays accrued.",
    toggleTooltip:
      "Charged on buy-crypto orders through TransFi's card and local payment rails.",
    tierTooltips: {
      tier1: "Headline buy-crypto rate, on top of TransFi's own fee.",
      tier2: "Reduced rate for Prime.",
      tier3: "Keep at 0 so Ultra buys crypto for free.",
    },
  },
  {
    key: "cardSpend",
    label: "Card Payments",
    summary: "Charged on every card purchase",
    icon: Wallet,
    collection:
      "Taken together with the purchase, on top of its amount: from the cardholder's Safe, added to their debt when they pay with Credit, or from their card credit when that pays for all of it. A refund gives its share back. A purchase is never declined over it: when there is only enough for the purchase and others in flight, no fee is charged. The minimum charge below does not apply.",
    toggleTooltip:
      "Charged on every Wirex purchase, in any currency. While Credit Purchases below is on, purchases paid with Credit pay that fee instead, never both.",
    tierTooltips: {
      tier1: "Rate for Core.",
      tier2: "Rate for Prime. Starts the same as Core.",
      tier3: "Keep at 0 so Ultra pays by card for free.",
    },
    caution:
      "Switching this on ends free spending on every tier with a rate above 0, on top of any card FX fee. It applies from the next purchase, so give users notice first.",
  },
  {
    key: "creditSpend",
    label: "Credit Purchases",
    summary: "A separate rate for card purchases paid with Credit",
    icon: CreditCard,
    collection:
      "Added to the cardholder's debt together with the purchase, so it is collected when they repay. A refund gives its share back. A purchase is never declined over it: when the credit line covers only the purchase, no fee is charged. The minimum charge below does not apply.",
    toggleTooltip:
      "While on, Wirex purchases paid with Credit pay these rates instead of the Card Payments fee. While off, they pay the Card Payments fee like any other purchase.",
    tierTooltips: {
      tier1: "Rate for Core.",
      tier2: "Rate for Prime. Starts the same as Core.",
      tier3: "Keep at 0 so Ultra spends on Credit for free.",
    },
    caution:
      "Switching this off does not make Credit purchases free while Card Payments is on: they move to its rates. To make them free on a tier, leave this on and set that tier to 0. The fee is on top of any card FX fee and the borrow APY, and applies from the next purchase; loans already open are not changed.",
  },
];

export const FEE_TIERS: { key: FeeTierKey; card: string; tierName: string }[] =
  [
    { key: "tier1", card: "Tier 1", tierName: "Core" },
    { key: "tier2", card: "Tier 2", tierName: "Prime" },
    { key: "tier3", card: "Tier 3", tierName: "Ultra" },
  ];

/** Every product's rates, keyed the way the config document holds them. */
export type ProductFeeRatesMap = Pick<ProductFeesConfig, FeeProductKey>;

/**
 * One product's enable toggle and its three per-tier rates.
 *
 * Rendered per product rather than written out each time: the blocks are
 * identical apart from their labels, and separate copies is how a rate ends up
 * validated on one product and not another.
 *
 * The product's own toggle is the only gate. There is no program-wide switch
 * above it — each fee is turned on and off on its own, so switching on the one
 * you are ready to charge cannot be blocked by, or accidentally enable, the
 * five you are not.
 *
 * Rates are stored as fractions and edited as percentages, so the input
 * multiplies by 100 on the way in. The empty-string check keeps the field
 * controlled while an admin is mid-edit — without it, clearing the box would
 * snap the value back to 0 and read as "this tier is free".
 */
export function FeeProductRates({
  product,
  rates,
  onToggle,
  onRateChange,
}: {
  product: FeeProductDefinition;
  rates: FeeRates;
  onToggle: (value: boolean) => void;
  onRateChange: (tier: FeeTierKey, value: string) => void;
}) {
  return (
    <div className="space-y-4">
      <ToggleField
        label={`${product.label} Fees Enabled`}
        value={rates.enabled}
        onChange={onToggle}
        tooltip={product.toggleTooltip}
      />
      <p className="text-sm text-gray-500">{product.collection}</p>
      {product.caution ? (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {product.caution}
        </p>
      ) : null}
      <TierGrid>
        {FEE_TIERS.map((tier) => (
          <TierCard key={tier.key} tier={tier.card}>
            <InputField
              label={`${tier.tierName} ${product.label} Fee`}
              value={
                (rates[tier.key] as unknown as string) === ""
                  ? ""
                  : rates[tier.key] * 100
              }
              onChange={(v) => onRateChange(tier.key, v)}
              type="number"
              suffix="%"
              min={0}
              step="0.01"
              disabled={!rates.enabled}
              tooltip={product.tierTooltips[tier.key]}
            />
          </TierCard>
        ))}
      </TierGrid>
    </div>
  );
}
