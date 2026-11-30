"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  Copy,
  Flame,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import api from "@/lib/api";
import {
  ChainBalance,
  WalletAsset,
  WalletAssetFlow,
  WalletAssetPlan,
  WalletFilter,
  WalletInfo,
  WalletPlansResponse,
  WalletRefillPlan,
  WalletStatusResponse,
  WALLET_ROLE_ORDER,
} from "@/types";
import {
  BalanceStatus,
  chainStatuses,
  formatAge,
  formatAmount,
  formatAtLeast,
  formatRunway,
  getWalletFlow,
  getWalletPlans,
  groupByRole,
  groupPlanGaps,
  indexPlans,
  listJoin,
  monitoredAssets,
  planKey,
  severityOf,
  truncateAddress,
  assetVerdict,
  assetCostPerDay,
  assetHistoryNote,
  assetOwedNow,
  assetReading,
  assetRefillPlan,
  assetRunwayDays,
  walletSeverity,
  walletStatuses,
  walletVerdictSeverity,
} from "@/lib/wallets";
import WalletAssetModal from "@/components/wallets/wallet-asset-modal";
import ThresholdEditor from "@/components/wallets/threshold-editor";
import { useAnchorPing } from "@/components/wallets/use-anchor-ping";
import { useTreasurySettings } from "@/components/wallets/use-treasury-settings";
import {
  anchorNamesWallet,
  assetAnchorId,
  walletAnchorId,
} from "@/lib/treasury-anchors";

/** The unit the popup opens on: a token, on a chain, on a wallet. */
interface AssetTarget {
  wallet: WalletInfo;
  chainId: number;
  chainName: string;
  asset: WalletAsset;
}

export default function WalletsBoard({
  filter,
  onRefillableChange,
}: {
  filter: WalletFilter;
  /**
   * The tokens that currently need funding, lifted to the page so the Refill
   * button beside the Treasury heading can open the same queue the board is
   * showing. The board is where they are computed; the button only presents
   * them, and the two must not be able to disagree about how many there are.
   */
  onRefillableChange?: (items: WalletAssetPlan[]) => void;
}) {
  const [target, setTarget] = useState<AssetTarget | null>(null);
  const { anchor, pinging } = useAnchorPing();
  const settings = useTreasurySettings();

  /**
   * The open popup's flow, read live rather than captured at click time.
   *
   * Same query key as the card's own flow call, so this shares its cache and
   * fetches nothing extra. Captured at click, a popup opened before that call
   * finished kept an empty flow — and with it no queued-refund warning and no
   * send amount — until it was closed and reopened.
   */
  const { data: targetWalletFlow } = useQuery({
    queryKey: ["wallet-flow", target?.wallet.name],
    queryFn: () => getWalletFlow(target?.wallet.name ?? "", 7),
    enabled: target != null,
    staleTime: 5 * 60 * 1000,
  });
  const flowForTarget = useMemo(
    () =>
      target
        ? targetWalletFlow?.assets.find(
            (asset) =>
              asset.chainId === target.chainId && asset.asset === target.asset
          )
        : undefined,
    [target, targetWalletFlow]
  );

  const { data, isLoading, error } = useQuery<WalletStatusResponse>({
    queryKey: ["wallets"],
    queryFn: async () => {
      const response = await api.get("/admin/v1/wallets/status");
      return response.data;
    },
    refetchInterval: 60000,
  });

  /**
   * The verdicts, for every wallet, fetched once rather than per opened card.
   *
   * Separate from the status call so the board paints as soon as balances
   * land: this one fans out over the whole registry behind a five-minute
   * cache and can take a moment on a cold one. Until it arrives no card
   * claims a verdict — see `WalletCard`.
   *
   * A failure here is not fatal. `plans` stays undefined, every card falls
   * back to its configured threshold, and the banner below says the page is
   * reading fixed numbers.
   */
  const {
    data: plans,
    isLoading: plansLoading,
    isError: plansFailed,
  } = useQuery<WalletPlansResponse>({
    queryKey: ["wallet-plans"],
    queryFn: () => getWalletPlans(7),
    refetchInterval: 5 * 60 * 1000,
    staleTime: 5 * 60 * 1000,
  });

  const planIndex = useMemo(() => indexPlans(plans), [plans]);
  const plansReady = !plansLoading;

  /**
   * What needs funding, in the order the refill queue should walk.
   *
   * A residue wallet is excluded even though it is critical: it is a router
   * holding funds that should have moved on, and the one action never to take
   * on it is to send it more. Putting it in a queue whose only button is
   * "Confirm Paid" would be an instruction to do exactly that.
   */
  const refillable = useMemo(
    () =>
      (plans?.assets ?? [])
        .filter((asset) => asset.urgency === "critical" && !asset.isResidue)
        .sort(
          (a, b) =>
            (a.daysOfRunway ?? Number.POSITIVE_INFINITY) -
            (b.daysOfRunway ?? Number.POSITIVE_INFINITY)
        ),
    [plans]
  );

  useEffect(() => {
    onRefillableChange?.(refillable);
  }, [refillable, onRefillableChange]);

  const groups = useMemo(() => {
    if (!data) return [];
    const visible = data.wallets.filter((wallet) => {
      // A wallet a link names is shown whatever the filter: landing on a page
      // that hides the one thing the link was about reads as a broken link.
      if (anchorNamesWallet(anchor, wallet)) return true;
      if (filter === "all") return true;
      const active = wallet.active !== false;
      return filter === "active" ? active : !active;
    });
    return groupByRole(
      visible,
      WALLET_ROLE_ORDER,
      // Ordered on the verdict the cards are coloured by, so the worst wallet
      // is at the top of its group rather than the one with the lowest ratio
      // to a number somebody fixed two years ago.
      (wallet) =>
        walletVerdictSeverity(wallet, planIndex, plansReady) ??
        walletSeverity(wallet)
    );
  }, [data, filter, planIndex, plansReady, anchor]);

  /**
   * The detail each shown card has read, if it has read one.
   *
   * The cards' own cache entries, watched and never fetched from here, so the
   * board sees the same flow a card colours its tokens from (a card keeps
   * using its flow after it is collapsed). Used to tell which tokens take
   * their colour from the live status alone.
   */
  const shownWallets = useMemo(
    () => groups.flatMap((group) => group.wallets),
    [groups]
  );
  const cardFlows = useQueries({
    queries: shownWallets.map((wallet) => ({
      queryKey: ["wallet-flow", wallet.name],
      queryFn: () => getWalletFlow(wallet.name, 7),
      enabled: false,
      staleTime: 5 * 60 * 1000,
    })),
  });

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-md border border-red-200 bg-red-50 p-4">
        <p className="text-red-800">Failed to load wallet status. Try again.</p>
      </div>
    );
  }

  if (!data || data.wallets.length === 0) {
    return <Notice>No wallets configured.</Notice>;
  }

  const shown = shownWallets;
  const severities = shown.map(
    (wallet) =>
      walletVerdictSeverity(wallet, planIndex, plansReady) ??
      walletSeverity(wallet)
  );
  const criticalCount = severities.filter((s) => s === 0).length;
  const lowCount = severities.filter((s) => s === 1).length;
  // A token is coloured from the live status only when neither a plan row
  // nor its card's flow gives it a verdict, in the order `assetVerdict`
  // reads them: the plans are still loading or failed, or it is on an
  // inactive wallet the plans skip, and its card has not read a verdict.
  const flowByWallet = new Map(
    shownWallets.map((wallet, index) => [wallet.name, cardFlows[index]?.data])
  );
  const statusColoured = shown.some((wallet) => {
    const flow = flowByWallet.get(wallet.name);
    return wallet.chains.some((chain) =>
      monitoredAssets(chain).some(
        (reading) =>
          !planIndex.has(planKey(wallet.name, chain.chainId, reading.asset)) &&
          flow?.assets.find(
            (asset) =>
              asset.chainId === chain.chainId && asset.asset === reading.asset
          )?.verdict == null
      )
    );
  });

  return (
    // Lands on its own anchors (opening the card, pinging the row), so the
    // page-wide section scroller leaves everything in here alone.
    <div data-anchor-self className="space-y-5">
      {/* The backend falls back to the starting settings rather than failing
          the page, and says so. Without this, a 3-day floor an admin just set
          to 5 reads as the edit not having saved. Worded for the response
          that fell back: the plans carry every verdict, floor and refill
          amount, while the status only colours a token that neither a plan
          row nor its card's flow gives a verdict (against a fixed threshold's
          critical share), so its notice shows only when such a token is on
          screen. A card that has read its own detail says so in its header,
          opened or not. */}
      {plans?.settingsUnavailable ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          The Treasury settings could not be read just now, so the colours,
          floors and refill amounts below use their starting values rather
          than the saved ones. The saved settings apply again on the next
          refresh once they can be read.
        </div>
      ) : data.settingsUnavailable && statusColoured ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          The Treasury settings could not be read for the live balances just
          now, so a token below with no cover plan, and no verdict from its
          opened card, is coloured against the starting critical share of its
          threshold rather than the saved one.
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-gray-500">
          Balances as of {new Date(data.lastUpdated).toLocaleString()}
        </p>
        {/* Counted from the same verdicts the cards are coloured by. They used
            to be counted from the configured thresholds alone, so the header
            could read "3 below configured floor" over three cards that had
            each turned green when somebody opened them. */}
        {!plansReady && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
            <Loader2 className="h-3 w-3 animate-spin" />
            Working out how long each wallet has left
          </span>
        )}
        {plansReady && criticalCount > 0 && (
          <span
            className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-bold text-white"
            title={
              settings
                ? `At or under ${settings.criticalDays} days of cover (Critical at), or holding funds that should have moved on. The only level that reaches Slack.`
                : "At or under the critical days of cover set on this page, or holding funds that should have moved on. The only level that reaches Slack."
            }
          >
            {criticalCount} critical
          </span>
        )}
        {plansReady && lowCount > 0 && (
          <span
            className="rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-800"
            title={
              settings
                ? `At or under ${settings.lowDays} days of cover (Low at). Worth funding soon; never sent to Slack.`
                : "At or under the low days of cover set on this page. Worth funding soon; never sent to Slack."
            }
          >
            {lowCount} low
          </span>
        )}
        <span className="ml-auto text-xs text-gray-500">
          Click any token row to see who funded it, who it has blocked, and
          what it still owes.
        </span>
      </div>

      {plansFailed && (
        <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
          Days of cover could not be read, so every wallet below is judged
          against its fixed configured threshold. Those drift as usage changes:
          a wallet can read healthy with a day left, or critical with a
          fortnight.
        </div>
      )}

      {plans && plans.gaps.length > 0 && <GapsNotice plans={plans} />}

      {shown.length === 0 && <Notice>No {filter} wallets to display.</Notice>}

      {groups.map((group) => (
        <section key={group.role} className="space-y-2">
          <div className="flex items-baseline gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-700">
              {group.role}
            </h2>
            <span className="text-xs text-gray-400">
              {group.wallets.length} wallet
              {group.wallets.length === 1 ? "" : "s"}
            </span>
          </div>
          <div className="space-y-2">
            {group.wallets.map((wallet) => (
              <WalletCard
                key={wallet.name}
                wallet={wallet}
                plans={planIndex}
                plansReady={plansReady}
                anchor={anchor}
                pinging={pinging}
                onOpenAsset={(chain, asset) => {
                  setTarget({
                    wallet,
                    chainId: chain.chainId,
                    chainName: chain.chainName,
                    asset,
                  });
                }}
              />
            ))}
          </div>
        </section>
      ))}

      {target && (
        <WalletAssetModal
          wallet={target.wallet}
          target={{
            chainId: target.chainId,
            chainName: target.chainName,
            asset: target.asset,
          }}
          flow={flowForTarget}
          onClose={() => setTarget(null)}
        />
      )}
    </div>
  );
}

function WalletCard({
  wallet,
  plans,
  plansReady,
  anchor,
  pinging,
  onOpenAsset,
}: {
  wallet: WalletInfo;
  plans: Map<string, WalletAssetPlan>;
  plansReady: boolean;
  /** The row a Slack link asked for, if this page was opened by one. */
  anchor?: string;
  pinging: boolean;
  onOpenAsset: (chain: ChainBalance, asset: WalletAsset) => void;
}) {
  /**
   * Null until somebody clicks, then their choice.
   *
   * Derived rather than set from an effect so a card opened by a Slack link is
   * open on its first render — there is no frame where the row the link names
   * does not exist, which is the frame the scroll below would otherwise miss.
   * Once the reader expands or collapses it themselves, that wins.
   */
  const [expandedOverride, setExpandedOverride] = useState<boolean | null>(
    null
  );
  const cardRef = useRef<HTMLDivElement>(null);

  /**
   * Whether this card holds the row a Slack link asked for.
   *
   * Matched on the wallet slug inside the anchor rather than by looking the id
   * up in the DOM: the row does not exist until the card is expanded, so
   * waiting to find it would mean waiting for something this decides.
   */
  const anchoredHere = useMemo(
    () => anchorNamesWallet(anchor, wallet),
    [anchor, wallet]
  );

  const expanded = expandedOverride ?? anchoredHere;

  useEffect(() => {
    if (!anchoredHere) return;
    // After the row has painted inside the open card, so the scroll lands on
    // the token rather than on the card's header.
    const timer = window.setTimeout(() => {
      const row = anchor ? document.getElementById(anchor) : null;
      (row ?? cardRef.current)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [anchoredHere, anchor]);

  // Fetched only once the card is opened. The flow call reads a wallet's
  // transfer history across every chain it runs on; doing that eagerly for
  // fourteen wallets on every page load would cost far more than it tells
  // anyone whose wallets are all healthy. The verdicts do not wait on it —
  // they come from the board-wide `plans` call — so opening a card adds the
  // cost, the activity and the transfers, and never changes a colour.
  const { data: flow, isLoading: flowLoading } = useQuery({
    queryKey: ["wallet-flow", wallet.name],
    queryFn: () => getWalletFlow(wallet.name, 7),
    enabled: expanded,
    staleTime: 5 * 60 * 1000,
  });

  const flowByKey = useMemo(() => {
    const map = new Map<string, WalletAssetFlow>();
    (flow?.assets ?? []).forEach((asset) =>
      map.set(`${asset.chainId}:${asset.asset}`, asset)
    );
    return map;
  }, [flow]);

  /** This wallet's plan rows, by chain and asset. */
  const planFor = useMemo(
    () => (chainId: number, asset: WalletAsset) =>
      plans.get(planKey(wallet.name, chainId, asset)),
    [plans, wallet.name]
  );

  /**
   * Whether any asset is inside its measured floor.
   *
   * Separate from the configured statuses, which are fixed amounts that drift
   * out of meaning as usage grows: a wallet can be "OK" against one and still
   * be a few hours from empty.
   */
  const belowFloor = useMemo(
    () =>
      wallet.chains.some((chain) =>
        monitoredAssets(chain).some(
          (reading) =>
            assetRefillPlan(
              planFor(chain.chainId, reading.asset),
              flowByKey.get(`${chain.chainId}:${reading.asset}`)
            )?.belowFloor
        )
      ),
    [wallet.chains, planFor, flowByKey]
  );

  /**
   * Whether any asset has queued refunds its balance cannot pay.
   *
   * Read from the flow when there is no plan, so the warning still shows when
   * the board-wide plans call has failed and the card's own flow says
   * refunds are waiting — a live status can read OK while they are.
   */
  const queueShort = useMemo(
    () =>
      wallet.chains.some((chain) =>
        monitoredAssets(chain).some(
          (reading) =>
            (assetOwedNow(
              planFor(chain.chainId, reading.asset),
              flowByKey.get(`${chain.chainId}:${reading.asset}`)
            )?.clearAmount ?? 0) > 0
        )
      ),
    [wallet.chains, planFor, flowByKey]
  );

  /**
   * Every monitored asset across every chain, worst first then hottest.
   *
   * The verdict it sorts on arrives with the board, so the order is already
   * right when a card opens; the flow call only breaks ties between equally
   * healthy assets. That is what stops the list reflowing from "correct" to
   * "differently correct" under the reader's cursor.
   */
  const rows = useMemo(() => {
    const all = wallet.chains.flatMap((chain) =>
      monitoredAssets(chain).map((reading) => {
        const assetFlow = flowByKey.get(`${chain.chainId}:${reading.asset}`);
        const assetPlan = planFor(chain.chainId, reading.asset);
        return {
          chain,
          reading,
          flow: assetFlow,
          plan: assetPlan,
          verdict: assetVerdict(reading.status, assetPlan, assetFlow),
          refill: assetRefillPlan(assetPlan, assetFlow),
          runwayDays: assetRunwayDays(assetPlan, assetFlow),
        };
      })
    );

    return all
      .map((row, index) => ({ row, index }))
      .sort((a, b) => {
        const severityDiff =
          severityOf([a.row.verdict]) - severityOf([b.row.verdict]);
        if (severityDiff !== 0) return severityDiff;
        // From the plan, not the flow: the chips on a collapsed card are the
        // first four of these, so a tiebreak that only exists once a card is
        // open would rearrange them the moment somebody clicked.
        const scoreDiff =
          (b.row.plan?.activityScore ?? b.row.flow?.activityScore ?? 0) -
          (a.row.plan?.activityScore ?? a.row.flow?.activityScore ?? 0);
        if (scoreDiff !== 0) return scoreDiff;
        return a.index - b.index;
      })
      .map(({ row }) => row);
  }, [wallet.chains, flowByKey, planFor]);

  /**
   * The card's verdict, or `undefined` while the verdicts are still loading.
   *
   * It used to start from the configured threshold and be restated once a
   * flow call landed, which is why a card could read CRITICAL, then LOW, then
   * OK without anything on chain having moved — the balance stayed put and
   * the floor underneath it changed. Rendering "assessing" until there is an
   * answer is one transition from unknown to known, rather than two from
   * confidently wrong to confidently different.
   *
   * Taken from the rows rather than recomputed, so the badge cannot disagree
   * with the table under it. The two would only diverge where there is no
   * plan for this wallet and an opened card has a flow row instead — rare,
   * but a card headed CRITICAL over rows all reading OK is worse than either
   * alone, which is the shape of the bug this whole change is about.
   */
  const severity = useMemo(
    () => (plansReady ? severityOf(rows.map((row) => row.verdict)) : undefined),
    [rows, plansReady]
  );

  /** The cause attached to the worst row, which is the one being explained. */
  const worstCause = rows.find((row) => row.plan?.cause)?.plan?.cause;

  /**
   * A healthy asset heading for its floor inside the heads-up window, which
   * the backend applies when it marks the row's urgency `info`.
   *
   * Only shown when nothing is already wrong: on a card that is red, a note
   * about next Tuesday is noise competing with today's problem.
   */
  const headsUp = useMemo(() => {
    if (severity !== 2) return undefined;
    const row = rows.find(
      (candidate) =>
        candidate.plan?.urgency === "info" && candidate.plan.forecast
    );
    return row?.plan?.forecast
      ? { symbol: row.reading.label, forecast: row.plan.forecast }
      : undefined;
  }, [rows, severity]);

  const pendingRefill = useMemo(
    () => rows.find((row) => row.plan?.acknowledgedAt)?.plan,
    [rows]
  );

  const tone =
    severity === 0
      ? "border-red-300 bg-red-50"
      : severity === 1
      ? "border-yellow-200 bg-yellow-50"
      : "border-gray-200 bg-white";

  return (
    <div
      ref={cardRef}
      id={walletAnchorId(wallet.name)}
      className={`overflow-hidden rounded-lg border ${tone} scroll-mt-20`}
    >
      {/* A div rather than a button: the header carries its own copy-address
          button, and a button inside a button is invalid HTML that React
          reports as a hydration error. role + tabIndex + key handling keep it
          reachable from the keyboard. */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        onClick={() => setExpandedOverride(!expanded)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setExpandedOverride(!expanded);
          }
        }}
        className="flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left hover:bg-black/[0.02]"
      >
        <SeverityIcon severity={severity} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-medium text-gray-900">{wallet.name}</h3>
            {wallet.active === false && (
              <span className="rounded bg-gray-200 px-1.5 py-0.5 text-[11px] text-gray-700">
                Inactive
              </span>
            )}
            {severity === 0 && (
              <span className="rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-bold text-white">
                CRITICAL
              </span>
            )}
            {severity === 1 && (
              <span className="rounded bg-yellow-200 px-1.5 py-0.5 text-[11px] font-medium text-yellow-900">
                LOW
              </span>
            )}
            {severity === undefined && (
              <span
                className="inline-flex items-center gap-1 rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-500"
                title="Working out what this wallet costs per day, which is what its floor is set from."
              >
                <Loader2 className="h-2.5 w-2.5 animate-spin" />
                assessing cover
              </span>
            )}
            {wallet.hasFailureSources === false && (
              <span
                className="rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-500"
                title="No failure signal is mapped to this wallet, so we cannot say whether it has blocked anyone."
              >
                no failure signal
              </span>
            )}
          </div>

          <p className="mt-0.5 text-sm text-gray-600">
            {wallet.funds ?? wallet.description}
          </p>

          {/* Shown only when it matters. On a healthy wallet this is noise; on
              an empty one it is the line that decides whether to act now, so
              it waits for a verdict rather than guessing from a threshold. */}
          {severity != null && severity < 2 && wallet.impactWhenEmpty && (
            <p
              className={`mt-1 text-sm ${
                severity === 0 ? "text-red-800" : "text-yellow-900"
              }`}
            >
              <strong>Breaks:</strong> {wallet.impactWhenEmpty}
            </p>
          )}

          {wallet.active === false && wallet.inactiveReason && (
            <p className="mt-1 text-xs text-gray-500">{wallet.inactiveReason}</p>
          )}

          {/* Why it fell, where the transfer history evidenced it — and only
              then. A cause nobody could determine shows nothing at all rather
              than "unknown", which reads as a field we failed to fill. */}
          {worstCause && (
            <p className="mt-1 text-xs text-gray-600">{worstCause.summary}</p>
          )}

          {/* The forecast lives here and never in Slack: it is for planning in
              working hours, not for waking somebody at 3am on a rate that may
              have changed by morning. */}
          {headsUp && (
            <p className="mt-1 text-xs text-amber-800">
              On the current rate, {headsUp.symbol} reaches its floor in{" "}
              {formatRunway(headsUp.forecast.daysToFloor)}
              {headsUp.forecast.confidence === "medium" && " (early estimate)"}.
            </p>
          )}

          {/* Somebody said they sent money. Shown separately from the balance
              on purpose: the wallet is not funded until the balance says so. */}
          {pendingRefill && (
            <p className="mt-1 text-xs text-indigo-800">
              {pendingRefill.acknowledgedBy ?? "Someone"} marked{" "}
              {pendingRefill.symbol} as paid{" "}
              {formatAge(pendingRefill.acknowledgedAt)} — not yet on chain.
            </p>
          )}

          {/* The board's notice covers the plans. A row reads this card's
              own detail only when it has no plan row, so the notice shows
              only when such a row exists. In the header rather than the
              opened section: a collapsed card keeps colouring its chips from
              the detail it read. */}
          {flow?.settingsUnavailable &&
            rows.some((row) => !row.plan && row.flow) && (
              <p className="mt-1 text-xs text-amber-700">
                The Treasury settings could not be read for this wallet just
                now, so the colours, floors and refill amounts of its tokens
                without a cover plan use their starting values rather than the
                saved ones.
              </p>
            )}

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <AddressChip address={wallet.address} />
            {rows
              .slice(0, 4)
              .map(({ chain, reading, verdict, refill, runwayDays, plan }) => (
                <AssetChip
                  key={`${chain.chainId}:${reading.asset}`}
                  label={reading.label}
                  chainName={chain.chainName}
                  balance={reading.balance}
                  threshold={reading.threshold}
                  plan={refill}
                  verdict={verdict}
                  runwayDays={runwayDays}
                  daysToFloor={plan?.forecast?.daysToFloor}
                />
              ))}
            {rows.length > 4 && (
              <span className="text-xs text-gray-400">
                +{rows.length - 4} more
              </span>
            )}
          </div>
        </div>
        <span className="mt-1 text-gray-400">
          {expanded ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronRight className="h-4 w-4" />
          )}
        </span>
      </div>

      {expanded && (
        <div className="border-t border-gray-200 bg-white">
          {flowLoading && (
            <p className="px-4 py-2 text-xs text-gray-500">
              Working out what this wallet actually consumes…
            </p>
          )}
          {flow?.degraded && (
            <p className="px-4 py-2 text-xs text-amber-700">
              Transfer history is unavailable right now, so burn rate and the
              hot-asset ordering are missing. Balances below are live.
            </p>
          )}
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-2">Token / chain</th>
                <th className="px-4 py-2">Balance vs floor</th>
                {/* "Cost", not "burn": what leaves and does not come back.
                    Money passing through to users is reported separately. */}
                <th className="px-4 py-2">Cost / day</th>
                <th className="px-4 py-2">Runway</th>
                <th className="px-4 py-2">Activity</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map(
                (
                  {
                    chain,
                    reading,
                    flow: assetFlow,
                    plan,
                    verdict,
                    refill,
                    runwayDays,
                  },
                  index
                ) => (
                <tr
                  key={`${chain.chainId}:${reading.asset}`}
                  id={assetAnchorId(
                    wallet.name,
                    chain.chainId,
                    reading.asset
                  )}
                  onClick={() => onOpenAsset(chain, reading.asset)}
                  className={`cursor-pointer scroll-mt-24 hover:bg-indigo-50/50 ${
                    anchor ===
                    assetAnchorId(wallet.name, chain.chainId, reading.asset)
                      ? pinging
                        ? "treasury-ping"
                        : "treasury-anchored"
                      : ""
                  }`}
                >
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-1.5 font-medium text-gray-900">
                      {/* The hottest asset is the one an operator keeps having
                          to fund; flagging it is the whole point of the sort. */}
                      {index === 0 &&
                        (assetFlow?.outflowCount ?? 0) > 0 && (
                          <Flame className="h-3.5 w-3.5 text-orange-500" />
                        )}
                      {reading.label}
                    </div>
                    <div className="text-xs text-gray-500">
                      {chain.chainName}
                    </div>
                  </td>
                  <td className="px-4 py-2">
                    <StatusText status={verdict} reason={plan?.verdictReason} />
                    <div className="text-xs text-gray-500">
                      {formatAmount(reading.balance)} /{" "}
                      {formatAmount(refill?.floorAmount ?? reading.threshold)}
                      {plan && <ThresholdEditor plan={plan} />}
                      {plan?.thresholdSource === "override" && (
                        <span
                          className="ml-1 text-indigo-500"
                          title={`Threshold set by ${plan.thresholdUpdatedBy ?? "an admin"}, not the configured default.`}
                        >
                          ·edited
                        </span>
                      )}
                      {refill && (
                        /* "{n}-day floor", not "({n}d)". The short form sat
                           beside a balance in a row whose other column reads
                           "~23h left" and was taken for days remaining — which
                           made a wallet with under a day of cover look like it
                           had three, and its CRITICAL badge look wrong. The
                           number qualifies the floor, never the runway. */
                        <FloorNote
                          refill={refill}
                          threshold={
                            plan?.threshold ??
                            assetFlow?.threshold ??
                            reading.threshold
                          }
                          overridden={plan?.thresholdSource === "override"}
                          costPerDay={
                            plan?.realCostPerDay ?? assetFlow?.realCostPerDay
                          }
                        />
                      )}
                      {plan?.isResidue && (
                        <span
                          className="ml-1 text-gray-400"
                          title="A router that should settle empty. The figure on the right is the remainder we tolerate, not a floor to stay above."
                        >
                          (ceiling)
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-2">
                    <CostCell plan={plan} flow={assetFlow} />
                  </td>
                  <td className="px-4 py-2">
                    <RunwayCell
                      plan={plan}
                      flow={assetFlow}
                      runwayDays={runwayDays}
                      verdict={verdict}
                    />
                  </td>
                  <td className="px-4 py-2 text-xs text-gray-600">
                    {assetFlow
                      ? `${assetFlow.outflowCount} out · ${assetFlow.inflowCount} in`
                      : "—"}
                  </td>
                  <td className="px-4 py-2 text-right text-xs text-indigo-600">
                    Details →
                  </td>
                </tr>
                )
              )}
            </tbody>
          </table>

          {/* Also shown when nothing has tripped its configured threshold but
              an asset is inside its measured floor — the Connect Wallet FUSE
              case, comfortably above a stale 1,000 and under a day of cover —
              or has refunds queued that it cannot pay. Not unconditional: on a
              healthy wallet it would nag to top every asset up to ten days. */}
          {((severity != null && severity < 2) || belowFloor || queueShort) && (
            <TopUpInstruction
              wallet={wallet}
              flowByAsset={flowByKey}
              planFor={planFor}
            />
          )}
        </div>
      )}
    </div>
  );
}

/**
 * What to do about it, and where — a top-up for most wallets, and the opposite
 * for a router.
 *
 * The amount is what brings the wallet back to its target cover rather than
 * what clears its floor. Sending the floor is what produced the daily refill
 * treadmill: Connect Wallet's FUSE floor was 1,000 against a cost of ~990 a
 * day, so every top-up bought a single day and someone had to come back the
 * next morning. Where no cost has been measured yet, it falls back to the
 * configured threshold and says so.
 *
 * A residue wallet is excluded from all of that and told apart explicitly. It
 * is a router that should settle empty, so its threshold is a ceiling on
 * tolerated dust — and reading it as a floor had this panel instructing an
 * operator to send 200 USDC to the Card Deposit Manager, which is the one
 * action its own config says must never be taken. A balance there is a user's
 * card deposit that never reached their card.
 *
 * Payouts already queued behind a balance — card refunds waiting on a top-up —
 * get a line of their own, above the cover figure. It is the smallest send
 * that gets somebody paid, and folding it into "N days of cover" hid the one
 * number an operator needs first.
 */
/** One amount to send on a chain, and what it buys. */
interface TopUpNeed {
  /** A minimum (a floor, a queue) or the larger cover target. */
  kind: "minimum" | "cover";
  text: string;
  detail: string;
}

function TopUpInstruction({
  wallet,
  flowByAsset,
  planFor,
}: {
  wallet: WalletInfo;
  flowByAsset: Map<string, WalletAssetFlow>;
  planFor: (chainId: number, asset: WalletAsset) => WalletAssetPlan | undefined;
}) {
  const stuck: Array<{ chainName: string; text: string }> = [];
  const queued: Array<{
    chainId: number;
    chainName: string;
    text: string;
    count: number;
    owed: string;
    oldestAt?: string;
  }> = [];

  const shortfalls = wallet.chains
    .map((chain) => ({
      chain,
      needs: monitoredAssets(chain).flatMap((reading): TopUpNeed[] => {
          const assetPlan = planFor(chain.chainId, reading.asset);
          const flow = flowByAsset.get(`${chain.chainId}:${reading.asset}`);
          const refill = assetRefillPlan(assetPlan, flow);
          const owedNow = assetOwedNow(assetPlan, flow);

          if (assetPlan?.isResidue) {
            if (assetPlan.verdict === "CRITICAL") {
              stuck.push({
                chainName: chain.chainName,
                text: `${formatAmount(reading.balance)} ${reading.label}`,
              });
            }
            return [];
          }

          if (owedNow && owedNow.count > 0 && owedNow.clearAmount > 0) {
            queued.push({
              chainId: chain.chainId,
              chainName: chain.chainName,
              text: `${formatAtLeast(owedNow.clearAmount)} ${reading.label}`,
              count: owedNow.count,
              owed: `${formatAmount(owedNow.amount)} ${reading.label}`,
              ...(owedNow.oldestAt ? { oldestAt: owedNow.oldestAt } : {}),
            });
          }

          if (refill?.refillAmount && refill.refillAmount > 0) {
            const cover: TopUpNeed = {
              kind: "cover",
              // Rounded up: sending the figure shown must reach the target.
              text: `${formatAtLeast(refill.refillAmount)} ${reading.label}`,
              detail:
                refill.owedAmount && refill.owedAmount > 0
                  ? `pays the queued refunds and brings it to ${refill.targetDays} days of cover`
                  : `brings it to ${refill.targetDays} days of cover`,
            };
            // The least that clears the floor, beside the cover target: one
            // "24,974 for ten days" read as the minimum when 4,768 was enough
            // to stop it being urgent. Net of queued payouts, as the floor is,
            // and against the balance the plan was worked out from: the live
            // status can have moved on, refunds paid, while the plan's owed
            // amount has not.
            const planned = assetReading(assetPlan, flow)?.balance;
            const toFloor =
              refill.floorAmount -
              (Number(planned ?? reading.balance) - (refill.owedAmount ?? 0));
            return Number.isFinite(toFloor) &&
              toFloor > 0 &&
              toFloor < refill.refillAmount
              ? [
                  {
                    kind: "minimum",
                    text: `${formatAtLeast(toFloor)} ${reading.label}`,
                    detail:
                      refill.floorBasis === "minimum"
                        ? "reaches the minimum set on this asset"
                        : `reaches the ${refill.floorDays}-day floor`,
                  },
                  cover,
                ]
              : [cover];
          }
          if (owedNow && owedNow.clearAmount > 0) {
            // No cost measured yet, but the queue is a figure in its own right.
            return [
              {
                kind: "minimum",
                text: `${formatAtLeast(owedNow.clearAmount)} ${reading.label}`,
                detail: "pays the queued refunds — no cost measured yet for cover",
              },
            ];
          }
          // No measured cost to plan from, so fall back to the fixed floor.
          const verdict = assetVerdict(reading.status, assetPlan, flow);
          if (verdict === "LOW" || verdict === "CRITICAL") {
            return [
              {
                kind: "minimum",
                text: `${formatAmount(reading.threshold)} ${reading.label}`,
                detail: "its configured floor — no cost measured yet",
              },
            ];
          }
          return [];
        }),
    }))
    .filter((row) => row.needs.length > 0);

  if (shortfalls.length === 0 && stuck.length === 0 && queued.length === 0) {
    return null;
  }

  return (
    <div className="border-t border-gray-200 px-4 py-3">
      {stuck.map(({ chainName, text }) => (
        <p key={chainName} className="text-sm text-red-900">
          <strong>Do not top this up.</strong> It is holding {text} on{" "}
          {chainName} — a deposit that was swept in and never routed on.
          Investigate where it stopped.
        </p>
      ))}
      {queued.map((row) => (
        <p
          key={`queued-${row.chainId}-${row.text}`}
          className="mb-1 text-sm text-red-900"
        >
          <strong>
            {row.count} queued {row.count === 1 ? "refund" : "refunds"} (
            {row.owed}) cannot be paid.
          </strong>{" "}
          Send at least <strong>{row.text}</strong> on {row.chainName} to clear{" "}
          {row.count === 1 ? "it" : "them"}
          {row.oldestAt ? (
            <span className="text-xs text-red-800">
              {" "}
              — oldest waiting {formatAge(row.oldestAt)}
            </span>
          ) : null}
          . The Refund queue tab lists them.
        </p>
      ))}
      {shortfalls.flatMap(({ chain, needs }) =>
        // One line per kind, minimums first. "To reach", not "send at least",
        // for a cover target: reading a target as a minimum is how 18K looked
        // like a requirement. A configured floor or a queue really is one, and
        // a chain with both must not label the target as a minimum too.
        (["minimum", "cover"] as const).map((kind) => {
          const group = needs.filter((need) => need.kind === kind);
          if (group.length === 0) return null;
          return (
            <p key={`${chain.chainId}-${kind}`} className="text-sm text-gray-800">
              {kind === "cover" ? "To reach target cover, send" : "Send at least"}{" "}
              {group.map((need, index) => (
                <span key={need.text}>
                  {index > 0 && " and "}
                  <strong>{need.text}</strong>
                  <span className="ml-1 text-xs text-gray-500">
                    ({need.detail})
                  </span>
                </span>
              ))}{" "}
              on {chain.chainName} to{" "}
              <code className="rounded bg-gray-100 px-1 py-0.5 font-mono text-xs">
                {wallet.address}
              </code>
            </p>
          );
        })
      )}
      {shortfalls.length > 0 && wallet.topUpHint && (
        <p className="mt-2 text-xs text-indigo-900">{wallet.topUpHint}</p>
      )}
    </div>
  );
}

/**
 * What this asset costs us per day, with turnover kept out of it.
 *
 * The distinction is the point: a bridging wallet can move 16,000 USDC through
 * itself in a week and cost us 27 of it. Showing the 16,000 as burn is what
 * made every float wallet on this page look like it was on fire.
 */
function CostCell({
  plan,
  flow,
}: {
  plan?: WalletAssetPlan;
  flow?: WalletAssetFlow;
}) {
  // The cost comes from the same read as the runway and the floor shown one
  // column to the left, which is that cost times the floor days — quoting a
  // flow-measured cost beside a plan-derived floor makes the arithmetic on
  // screen not add up.
  const { measured, estimate, isFloat } = assetCostPerDay(plan, flow);

  if (measured == null && !flow) {
    return <span className="text-gray-400">—</span>;
  }

  const cost =
    measured != null
      ? formatAmount(measured)
      : estimate != null
      ? `~${formatAmount(estimate)}`
      : "—";

  return (
    <div>
      <div
        className="text-gray-700"
        title={
          measured != null
            ? "Measured from balance history net of top-ups, so gas burned as fees is included and money passing through to users is not."
            : isFloat
            ? "No cost measured yet. Gross outflow is not shown here because on this asset it is a user's money leaving, not ours."
            : estimate != null
            ? "Estimated from transfers out only — gas spent as fees is not counted, so this is optimistic."
            : "No cost measured yet."
        }
      >
        {cost}
      </div>
      {/* Turnover is the one figure only the transfer history can give, so it
          appears when a card is opened and is additive — it never restates
          anything already on screen. */}
      {flow && flow.turnoverPerDay > 0 && (
        <div
          className="text-[11px] text-gray-400"
          title={`${flow.turnoverCount} transfers of users' money passing through in the window. Not a cost to us.`}
        >
          +{formatAmount(flow.turnoverPerDay)}/d through
        </div>
      )}
    </div>
  );
}

/**
 * What the "(… floor)" note beside a balance says set the floor.
 *
 * The threshold pencil sits on the same line, so the note has to say whether
 * that number is the floor, under it, or not in use — otherwise an edit that
 * changes nothing on screen reads as an edit that did not save.
 */
function FloorNote({
  refill,
  threshold,
  overridden,
  costPerDay,
}: {
  refill: WalletRefillPlan;
  threshold: string;
  overridden: boolean;
  costPerDay?: number;
}) {
  const daysFloor =
    costPerDay != null ? formatAmount(costPerDay * refill.floorDays) : null;
  const title =
    refill.floorBasis === "minimum"
      ? `The floor is the ${formatAmount(refill.floorAmount)} minimum set on this asset.${
          daysFloor
            ? ` ${refill.floorDays} days at the measured cost would only be ${daysFloor}.`
            : ""
        } Time left is in the Runway column.`
      : overridden
      ? `The floor is ${refill.floorDays} days at the measured cost, which is above the ${formatAmount(threshold)} minimum set here. Time left is in the Runway column.`
      : `The floor is ${refill.floorDays} days at the measured cost. The configured ${formatAmount(threshold)} only applies until a cost is measured. Set a threshold here to hold a minimum. Time left is in the Runway column.`;

  /* "{n}-day floor", not "({n}d)". The short form sat beside a balance in a
     row whose other column reads "~23h left" and was taken for days remaining
     — which made a wallet with under a day of cover look like it had three,
     and its CRITICAL badge look wrong. The number qualifies the floor, never
     the runway. */
  return (
    <span className="ml-1 text-gray-400" title={title}>
      {refill.floorBasis === "minimum"
        ? "(minimum floor)"
        : `(${refill.floorDays}-day floor)`}
    </span>
  );
}

/**
 * Which wallets are judged on configured thresholds because their transfer
 * history is missing, and which only on one chain whose history is still
 * being read in or could not be updated.
 *
 * Named once each: a chain gap is reported per chain, and a wallet listed
 * twice read as two problems. The backend's reasons are on hover, since they
 * carry indexer errors nobody needs to read unless they are looking into it.
 */
function GapsNotice({ plans }: { plans: WalletPlansResponse }) {
  const { whole, partial, title } = groupPlanGaps(plans);

  return (
    <div
      className="space-y-1 rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900"
      title={title}
    >
      {whole.length > 0 && (
        <p>
          No transfer history for {whole.join(", ")}, so{" "}
          {whole.length === 1 ? "it is" : "they are"} judged against configured
          thresholds rather than days of cover.
        </p>
      )}
      {partial.length > 0 && (
        <p>
          Top-ups not yet fully on record for{" "}
          {partial
            .map(({ walletName, chains }) => `${walletName} on ${listJoin(chains)}`)
            .join("; ")}
          , so no cost is measured there — a missed top-up would read as
          spend. Those assets are judged against configured thresholds until
          the history is read in.
        </p>
      )}
    </div>
  );
}

/**
 * Whether an asset reaches its floor within the heads-up window — the test
 * the backend's `info` urgency applies (`daysToFloor <= headsUpDays`). False
 * with no measured forecast or no settings yet: neutral, not a guess.
 */
function withinHeadsUp(
  daysToFloor: number | undefined,
  headsUpDays: number | undefined
): boolean {
  return (
    daysToFloor != null && headsUpDays != null && daysToFloor <= headsUpDays
  );
}

function RunwayCell({
  plan,
  flow,
  runwayDays,
  verdict,
}: {
  plan?: WalletAssetPlan;
  flow?: WalletAssetFlow;
  runwayDays?: number;
  verdict: BalanceStatus;
}) {
  const headsUpDays = useTreasurySettings()?.headsUpDays;
  // Same read as the chip above it, which already quotes days of cover on
  // anything inside the heads-up window. Two different runways for one asset
  // on one screen is the contradiction this page exists to remove.
  const reading = assetReading(plan, flow);
  const snapshotCount = reading?.snapshotCount;
  const basis = reading?.runwayBasis;

  if (runwayDays == null) {
    if (snapshotCount == null) return <span className="text-gray-400">—</span>;
    // A blank runway because the top-ups could not all be read is not "not
    // draining": the cost was withheld, not found to be zero. Saying the
    // latter beside an empty wallet is the reading this guards against.
    const historyNote = assetHistoryNote(plan, flow);
    if (historyNote && snapshotCount >= 2) {
      return (
        <span className="text-xs text-amber-700" title={historyNote}>
          history incomplete
        </span>
      );
    }
    return (
      <span
        className="text-xs text-gray-400"
        title={
          snapshotCount < 2
            ? "Balance history is still building. Until it spans a few hours, a burn rate would be noise."
            : "Nothing observed leaving this balance in the window."
        }
      >
        {snapshotCount < 2 ? "warming up" : "not draining"}
      </span>
    );
  }

  // Amber once the asset reaches its floor within the heads-up window (a
  // Treasury setting) — the same days-to-floor and the same comparison the
  // backend's heads-up note uses, so the note and the colour cannot disagree.
  // Red is kept for a CRITICAL verdict only: red runway beside a status that
  // says OK or LOW read as the page contradicting itself. Neutral with no
  // measured forecast, and until the settings load, rather than a guess.
  const daysToFloor = plan?.forecast?.daysToFloor;
  const tone =
    verdict === "CRITICAL"
      ? "font-medium text-red-700"
      : withinHeadsUp(daysToFloor, headsUpDays)
      ? "font-medium text-amber-700"
      : "text-gray-700";
  return (
    <span
      className={tone}
      title={
        basis === "measured"
          ? "Measured from balance history, gas fees included."
          : "Estimated from transfers out only — gas spent as fees is not counted, so this is optimistic."
      }
    >
      {formatRunway(runwayDays)}
      {basis === "outflow" && (
        <span className="ml-1 text-[11px] text-gray-400">est.</span>
      )}
    </span>
  );
}

/**
 * One asset's balance against its floor, at a glance.
 *
 * Shows the measured floor once there is one, so the chip and the table below
 * it cannot quote two different floors for the same asset — and so a chip does
 * not read as healthy against a fixed threshold the asset has outgrown.
 */
function AssetChip({
  label,
  chainName,
  balance,
  threshold,
  plan,
  verdict,
  runwayDays,
  daysToFloor,
}: {
  label: string;
  chainName: string;
  balance: string;
  threshold: string;
  plan?: WalletRefillPlan;
  verdict: BalanceStatus;
  runwayDays?: number;
  /** Days until it reaches its floor, from the backend's forecast. */
  daysToFloor?: number;
}) {
  const headsUpDays = useTreasurySettings()?.headsUpDays;
  const tone =
    verdict === "CRITICAL"
      ? "bg-red-100 text-red-900 border-red-200"
      : verdict === "LOW"
      ? "bg-yellow-100 text-yellow-900 border-yellow-200"
      : "bg-gray-100 text-gray-700 border-gray-200";

  const floor = plan ? plan.floorAmount : threshold;

  return (
    <span
      className={`rounded border px-1.5 py-0.5 text-[11px] ${tone}`}
      title={
        plan
          ? plan.floorBasis === "minimum"
            ? `${label} on ${chainName}: ${balance} held against a floor of ${formatAmount(floor)}, the minimum set on this asset.`
            : `${label} on ${chainName}: ${balance} held against a floor of ${formatAmount(floor)}, which is ${plan.floorDays} days at the measured cost. Configured threshold is ${formatAmount(threshold)}.`
          : `${label} on ${chainName}: ${balance} held against a floor of ${threshold}`
      }
    >
      {label} {formatAmount(balance)}
      <span className="opacity-60"> / {formatAmount(floor)}</span>
      {runwayDays != null && withinHeadsUp(daysToFloor, headsUpDays) && (
        /* "left", so a duration next to two amounts cannot be read as a third. */
        <span className="ml-1 font-medium">
          · {formatRunway(runwayDays)} left
        </span>
      )}
    </span>
  );
}

function AddressChip({ address }: { address: string }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded border border-gray-200 bg-white px-1.5 py-0.5"
      onClick={(event) => event.stopPropagation()}
    >
      <code className="font-mono text-[11px] text-gray-700">
        {truncateAddress(address)}
      </code>
      <button
        onClick={async (event) => {
          event.stopPropagation();
          try {
            await navigator.clipboard.writeText(address);
            toast.success("Address copied");
          } catch {
            toast.error("Could not copy");
          }
        }}
        className="text-gray-400 hover:text-gray-700"
        aria-label="Copy wallet address"
      >
        <Copy className="h-3 w-3" />
      </button>
    </span>
  );
}

/** Undefined severity is the honest state while the verdicts are loading. */
function SeverityIcon({ severity }: { severity?: 0 | 1 | 2 }) {
  if (severity === undefined)
    return <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-gray-300" />;
  if (severity === 0)
    return <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />;
  if (severity === 1)
    return <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-yellow-600" />;
  return <CheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />;
}

function StatusText({
  status,
  reason,
}: {
  status: BalanceStatus;
  reason?: string;
}) {
  const tone =
    status === "CRITICAL"
      ? "text-red-700 font-semibold"
      : status === "LOW"
      ? "text-yellow-700 font-medium"
      : "text-green-700";
  return (
    <span className={`text-xs ${tone}`} title={reason}>
      {status}
    </span>
  );
}

const Notice = ({ children }: { children: React.ReactNode }) => (
  <div className="rounded-md border border-gray-200 bg-gray-50 p-8 text-center">
    <p className="text-gray-600">{children}</p>
  </div>
);

/** Re-exported so the page header can count without duplicating the logic. */
export { chainStatuses, walletStatuses };
