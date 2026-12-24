"use client";

import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ExternalLink,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  RotateCcw,
} from "lucide-react";

import { getUserTierMembership } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import {
  TierMembershipView,
  TierSubscriptionFundingView,
  TierSubscriptionStatus,
  TierSubscriptionView,
} from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import ReevaluateTierLockDialog from "@/components/user/reevaluate-tier-lock-dialog";
import RefundTierMembershipDialog from "@/components/user/refund-tier-membership-dialog";
import UserTierRefunds from "@/components/tier-refunds/user-tier-refunds";

/** Memberships a refund can end: open ones, whose tier may still be running. */
const REFUNDABLE_STATUSES: TierSubscriptionStatus[] = [
  "active",
  "past_due",
  "cancelled",
];

const TIER_VARIANT: Record<string, "info" | "success"> = {
  prime: "info",
  ultra: "success",
};

/**
 * A membership's state in the words support uses for it.
 *
 * `cancelled` and `past_due` both still grant the tier, which is the part that
 * surprises people — so they are labelled by what they mean for the user rather
 * than by the enum value. `replaced` is neutral: the user upgraded, and the
 * membership that replaced it is the one that bills now.
 */
const STATUS_LABEL: Record<TierSubscriptionStatus, string> = {
  active: "Active",
  past_due: "Payment failed — in grace",
  cancelled: "Ends at period end",
  expired: "Ended",
  replaced: "Replaced by upgrade",
  refunded: "Refunded — ended",
};

const STATUS_VARIANT: Record<
  TierSubscriptionStatus,
  "success" | "warning" | "muted" | "destructive"
> = {
  active: "success",
  past_due: "warning",
  cancelled: "muted",
  expired: "destructive",
  replaced: "muted",
  refunded: "muted",
};

/**
 * What the membership costs: "$199/yr", or "First year $159, then $199/yr"
 * when the first year was sold at a different (sale) price.
 */
function priceLabel(subscription: TierSubscriptionView): string {
  return subscription.introPriceUsd
    ? `First year $${subscription.introPriceUsd}, then $${subscription.priceUsd}/yr`
    : `$${subscription.priceUsd}/yr`;
}

/** "Replaced <when> by ultra", or null when it was not replaced. */
function replacedLabel(
  subscription: TierSubscriptionView,
  replacementTier?: string,
): string | null {
  if (!subscription.replacedAt) return null;
  const when = formatDateTime(subscription.replacedAt);
  return replacementTier
    ? `Replaced ${when} by ${replacementTier}`
    : `Replaced ${when}`;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase text-gray-500">{label}</dt>
      <dd className="mt-1 text-sm font-semibold text-gray-900">{value}</dd>
    </div>
  );
}

/** The chains a first payment can be bridged in from — the in-app swap's. */
const FUNDING_CHAIN_NAME: Record<number, string> = {
  1: "Ethereum",
  56: "BNB Chain",
  137: "Polygon",
  8453: "Base",
  42161: "Arbitrum",
};

/**
 * A first payment the user bridged in from another chain.
 *
 * Spelled out because it is the one case where the first charge is below the
 * price on purpose: the bridge and any swap on the way took their cut, and the
 * charge absorbed it. Without this, a $197.40 first charge on a $199
 * membership reads as a billing bug. Links to LI.FI's own record of the transfer, which is what
 * the backend checked it against.
 */
function FundingNote({ funding }: { funding: TierSubscriptionFundingView }) {
  const chain =
    FUNDING_CHAIN_NAME[funding.fromChainId] ?? `chain ${funding.fromChainId}`;
  const token = funding.fromTokenSymbol ?? "tokens";
  return (
    <p className="mt-2 text-xs text-gray-600">
      First payment bridged from {token} on {chain}: ${funding.sentUsd} sent,{" "}
      {funding.receivedUsd} USDC arrived on Fuse, ${funding.coverUsd} of bridge
      and swap fees covered by the first charge.{" "}
      <a
        href={`https://scan.li.fi/tx/${funding.transactionHash}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-blue-600 hover:underline"
      >
        View transfer
        <ExternalLink className="h-3 w-3" />
      </a>
    </p>
  );
}

const formatFuse = (amount: number) =>
  `${amount.toLocaleString("en-US", { maximumFractionDigits: 0 })} FUSE`;

/** One past membership, for the history list. */
function SubscriptionRow({
  subscription,
  replacementTier,
}: {
  subscription: TierSubscriptionView;
  /** The tier of the membership that replaced this one, when known. */
  replacementTier?: string;
}) {
  const replaced = replacedLabel(subscription, replacementTier);
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-1 border-t border-gray-100 py-2 text-xs">
      <Badge variant={TIER_VARIANT[subscription.tier] ?? "muted"}>
        {subscription.tier}
      </Badge>
      <Badge variant={STATUS_VARIANT[subscription.status] ?? "muted"}>
        {STATUS_LABEL[subscription.status] ?? subscription.status}
      </Badge>
      <span className="text-gray-900">{priceLabel(subscription)}</span>
      <span className="text-gray-500">
        {formatDateTime(subscription.currentPeriodStart)} →{" "}
        {formatDateTime(subscription.currentPeriodEnd)}
      </span>
      {replaced && <span className="text-gray-500">{replaced}</span>}
      {subscription.refund && (
        <span className="text-gray-500">
          ${subscription.refund.amountUsd} refunded{" "}
          {formatDateTime(subscription.refund.refundedAt)}
        </span>
      )}
      {subscription.failedAttempts > 0 && (
        <span className="text-amber-700">
          {subscription.failedAttempts} failed charge
          {subscription.failedAttempts === 1 ? "" : "s"}
        </span>
      )}
      {subscription.funding && (
        <span className="text-gray-500">
          bridged in · ${subscription.funding.coverUsd} fees covered
        </span>
      )}
    </li>
  );
}

/**
 * Why this user is on the tier they are on.
 *
 * Rewards v3 sells tiers rather than awarding them, so "why am I not Prime?"
 * now has three possible answers — nothing locked, nothing paid, or a renewal
 * that failed — and this card shows all three at once rather than making
 * support check them in turn. The lock figures come from the chain on every
 * load, so they are the same numbers the app is showing the user.
 */
export default function UserTierMembershipCard({
  userId,
}: {
  userId: string;
}) {
  const [refundOpen, setRefundOpen] = useState(false);
  const refundButtonRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  // Where focus returns when the refund dialog closes: the Refund button while
  // it is still there and usable, else the card's title, which stays mounted
  // whatever the refund did to the membership.
  const refundFocusTarget = (): HTMLElement | null => {
    const button = refundButtonRef.current;
    return button?.isConnected && !button.disabled ? button : titleRef.current;
  };
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["user-tier-membership", userId],
    queryFn: async () => {
      const response = await getUserTierMembership(userId);
      return response.data.data;
    },
    enabled: Boolean(userId),
  });

  const membership: TierMembershipView | undefined = data;
  const state = membership?.state;
  const subscription = state?.subscription;
  const lock = state?.lock;
  // Every membership's tier by id, so a replaced one can name the tier it was
  // upgraded to.
  const replacementTiers = new Map<string, string>(
    [...(membership?.history ?? []), ...(subscription ? [subscription] : [])].map(
      (row) => [row.id, row.tier],
    ),
  );

  return (
    <Card className="@container">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle
          ref={titleRef}
          tabIndex={-1}
          className="flex items-center gap-2 outline-none"
        >
          <KeyRound className="h-4 w-4 text-emerald-600" />
          Tier membership
        </CardTitle>
        <button
          onClick={() => void refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-900 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`}
          />
          Refresh
        </button>
      </CardHeader>

      <CardContent>
        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Reading the chain…
          </div>
        ) : isError || !state ? (
          <div className="space-y-4">
            <p className="text-sm text-gray-500">
              Could not read this user&apos;s membership.
            </p>
            {/* Its own query: the refund history and its Retry stay up when
                only the membership read failed. */}
            <UserTierRefunds userId={userId} />
          </div>
        ) : (
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 @lg:grid-cols-4">
              <Stat label="Current tier" value={state.currentTier} />
              <Stat
                label="Member since"
                value={
                  state.memberSince ? formatDateTime(state.memberSince) : "—"
                }
              />
              <Stat
                label="Points unlock tiers"
                value={state.pointsUnlockEnabled ? "Yes" : "No (v3)"}
              />
              <Stat
                label="Routes on offer"
                value={
                  state.offers
                    .filter((o) => o.lockAvailable || o.cashAvailable)
                    .map((o) => o.tier)
                    .join(", ") || "None"
                }
              />
            </dl>

            {lock && lock.lockedFuse > 0 ? (
              <div className="rounded-md border border-gray-200 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
                    <Lock className="h-3.5 w-3.5 text-gray-500" />
                    Locked FUSE
                  </div>
                  <ReevaluateTierLockDialog userId={userId} />
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 @lg:grid-cols-4">
                  <Stat label="Locked" value={formatFuse(lock.lockedFuse)} />
                  <Stat
                    label="Unlocks tier"
                    value={lock.unlockedTier}
                  />
                  <Stat
                    label="Next unlock"
                    value={
                      lock.nextUnlockAt
                        ? formatDateTime(lock.nextUnlockAt)
                        : lock.maturedFuse > 0
                          ? "Due now"
                          : "—"
                    }
                  />
                  {/* Matured-but-unreturned is the one state worth acting on:
                      the sweep runs daily, so anything here for longer than
                      that is a sweep that is not running. */}
                  <Stat
                    label="Awaiting return"
                    value={
                      lock.maturedFuse > 0 ? formatFuse(lock.maturedFuse) : "—"
                    }
                  />
                </dl>
              </div>
            ) : (
              <p className="text-sm text-gray-500">No FUSE locked.</p>
            )}

            {subscription ? (
              <div className="rounded-md border border-gray-200 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
                    Paid membership
                    <Badge
                      variant={STATUS_VARIANT[subscription.status] ?? "muted"}
                    >
                      {STATUS_LABEL[subscription.status] ?? subscription.status}
                    </Badge>
                  </div>
                  {REFUNDABLE_STATUSES.includes(subscription.status) && (
                    <Button
                      ref={refundButtonRef}
                      size="sm"
                      variant="outline"
                      onClick={() => setRefundOpen(true)}
                      className="cursor-pointer text-red-700 hover:text-red-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Refund
                    </Button>
                  )}
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 @lg:grid-cols-4">
                  <Stat label="Tier" value={subscription.tier} />
                  <Stat label="Price" value={priceLabel(subscription)} />
                  <Stat
                    label="Paid through"
                    value={formatDateTime(subscription.currentPeriodEnd)}
                  />
                  <Stat
                    label={
                      subscription.status === "past_due"
                        ? "Grace ends"
                        : "Next charge"
                    }
                    value={
                      subscription.status === "past_due"
                        ? subscription.graceEndsAt
                          ? formatDateTime(subscription.graceEndsAt)
                          : "—"
                        : subscription.nextChargeAt
                          ? formatDateTime(subscription.nextChargeAt)
                          : "Will not renew"
                    }
                  />
                </dl>
                {subscription.replacedAt && (
                  <p className="mt-2 text-xs text-gray-600">
                    {`${replacedLabel(
                      subscription,
                      replacementTiers.get(subscription.replacedBy ?? ""),
                    )}.`}
                  </p>
                )}
                {subscription.funding && (
                  <FundingNote funding={subscription.funding} />
                )}
                {subscription.failedAttempts > 0 && (
                  <p className="mt-2 text-xs text-amber-700">
                    {subscription.failedAttempts} renewal attempt
                    {subscription.failedAttempts === 1 ? "" : "s"} have failed —
                    the usual cause is a Safe short of USDC. The charge is
                    retried on a backoff until the grace period ends.
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-gray-500">No paid membership.</p>
            )}

            <UserTierRefunds userId={userId} />

            {membership && membership.history.length > 0 && (
              <div>
                <h4 className="mb-1 text-xs font-medium uppercase text-gray-500">
                  History
                </h4>
                <ul>
                  {membership.history.map((row) => (
                    <SubscriptionRow
                      key={row.id}
                      subscription={row}
                      replacementTier={replacementTiers.get(
                        row.replacedBy ?? "",
                      )}
                    />
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
        {/* Outside every branch above, so the result view stays up until
            Done, even when the refund ends the membership and the card's
            refresh comes back empty or fails. */}
        <RefundTierMembershipDialog
          userId={userId}
          open={refundOpen}
          onOpenChange={setRefundOpen}
          returnFocusTo={refundFocusTarget}
        />
      </CardContent>
    </Card>
  );
}
