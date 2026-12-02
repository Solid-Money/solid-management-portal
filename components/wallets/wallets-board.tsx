"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import ThresholdEditor from "@/components/wallets/threshold-editor";
import WaitingPayoutsDialog from "@/components/wallets/waiting-payouts-dialog";
import {
  usePayoutQueue,
  WaitingUsersDialog,
} from "@/components/wallets/payout-queue";
import { useAnchorPing } from "@/components/wallets/use-anchor-ping";
import {
  anchorNamesWallet,
  assetAnchorId,
  walletAnchorId,
} from "@/lib/treasury-anchors";
import {
  autoRefillKey,
  BalanceStatus,
  ChainAssetReading,
  formatAmount,
  formatDateTime,
  getAutoRefillOverview,
  groupByRole,
  monitoredAssets,
  percentOf,
  setAutoRefillAsset,
  severityOf,
  truncateAddress,
  waitingCount,
  waitingOn,
  walletSeverity,
} from "@/lib/wallets";
import {
  AutoRefillOverview,
  ChainBalance,
  WALLET_ROLE_ORDER,
  WalletFilter,
  WalletInfo,
  WalletPayoutQueueItem,
  WalletStatusResponse,
} from "@/types";

/** The token whose waiting users are open in the dialog. */
interface WaitingTarget {
  wallet: WalletInfo;
  chain: ChainBalance;
  reading: ChainAssetReading;
}

/** One token on one chain, as a card lists it. */
interface TokenRow {
  chain: ChainBalance;
  reading: ChainAssetReading;
  percent: number;
}

export default function WalletsBoard({
  data,
  filter,
}: {
  data: WalletStatusResponse;
  filter: WalletFilter;
}) {
  const { anchor, pinging } = useAnchorPing();
  const [payoutsFor, setPayoutsFor] = useState<WalletInfo | null>(null);
  const [waitingFor, setWaitingFor] = useState<WaitingTarget | null>(null);
  // Shared with the Queue tab: one read of who is waiting on which token.
  const { data: queue, isError: queueFailed } = usePayoutQueue();
  const queueItems = useMemo(() => queue?.items, [queue]);

  // Read here for the per-token switches; the Auto-refill dialog shares it.
  const { data: overview, isError: overviewFailed } =
    useQuery<AutoRefillOverview>({
      queryKey: ["auto-refill", "overview"],
      queryFn: getAutoRefillOverview,
      staleTime: 60 * 1000,
    });
  // "Manual" is only true once the overview has said so.
  const switchState: SwitchState = overview
    ? "ready"
    : overviewFailed
      ? "failed"
      : "loading";
  const switches = useMemo(
    () => new Map((overview?.assets ?? []).map((asset) => [asset.key, asset])),
    [overview]
  );

  const groups = useMemo(() => {
    const visible = data.wallets.filter((wallet) => {
      // A wallet a Slack link names is shown whatever the filter.
      if (anchorNamesWallet(anchor, wallet)) return true;
      if (filter === "all") return true;
      const active = wallet.active !== false;
      return filter === "active" ? active : !active;
    });
    return groupByRole(visible, WALLET_ROLE_ORDER);
  }, [data, filter, anchor]);

  const shown = groups.flatMap((group) => group.wallets);
  const tokens = shown
    .filter((wallet) => wallet.active !== false)
    .flatMap((wallet) =>
      wallet.chains.flatMap((chain) =>
        monitoredAssets(chain).map((reading) => reading.status)
      )
    );
  const redCount = tokens.filter((status) => status === "CRITICAL").length;
  const yellowCount = tokens.filter((status) => status === "LOW").length;
  const bands = data.bands;

  return (
    // Lands on its own anchors, so the page-wide section scroller leaves it be.
    <div data-anchor-self className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-sm text-gray-500">
        <span>Balances as of {formatDateTime(data.lastUpdated)}</span>
        {redCount > 0 && (
          <Badge variant="destructive">{redCount} red</Badge>
        )}
        {yellowCount > 0 && (
          <Badge variant="warning">{yellowCount} yellow</Badge>
        )}
        {bands && (
          <span className="ml-auto text-xs">
            Red at {bands.redPercent}% left (Slack alert) · yellow at{" "}
            {bands.yellowPercent}%
          </span>
        )}
      </div>

      {shown.length === 0 && (
        <p className="text-muted-foreground rounded-md border p-8 text-center">
          No {filter} wallets to show.
        </p>
      )}

      {groups.map((group) => (
        <section key={group.role} className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-700">
            {group.role}
          </h2>
          <div className="space-y-2">
            {group.wallets.map((wallet) => (
              <WalletCard
                key={wallet.name}
                wallet={wallet}
                anchor={anchor}
                pinging={pinging}
                switches={switches}
                switchState={switchState}
                onShowPayouts={() => setPayoutsFor(wallet)}
                queueItems={queueItems}
                queueFailed={queueFailed}
                onShowWaiting={(chain, reading) =>
                  setWaitingFor({ wallet, chain, reading })
                }
              />
            ))}
          </div>
        </section>
      ))}

      <WaitingPayoutsDialog
        wallet={payoutsFor}
        onClose={() => setPayoutsFor(null)}
      />
      <WaitingUsersDialog
        target={
          waitingFor && {
            walletName: waitingFor.wallet.name,
            tokenLabel: `${waitingFor.reading.label} on ${waitingFor.chain.chainName}`,
          }
        }
        items={
          waitingFor
            ? waitingOn(
                queueItems ?? [],
                waitingFor.wallet.name,
                waitingFor.chain.chainId,
                waitingFor.reading.asset
              )
            : []
        }
        wallets={data.wallets}
        onClose={() => setWaitingFor(null)}
      />
    </div>
  );
}

function WalletCard({
  wallet,
  anchor,
  pinging,
  switches,
  switchState,
  onShowPayouts,
  queueItems,
  queueFailed,
  onShowWaiting,
}: {
  wallet: WalletInfo;
  /** The row a Slack link asked for, if the page was opened by one. */
  anchor?: string;
  pinging: boolean;
  switches: Map<string, AutoRefillOverview["assets"][number]>;
  switchState: SwitchState;
  onShowPayouts: () => void;
  /** Payouts waiting on a top-up, everywhere; undefined until read. */
  queueItems?: WalletPayoutQueueItem[];
  queueFailed: boolean;
  onShowWaiting: (chain: ChainBalance, reading: ChainAssetReading) => void;
}) {
  // Null until somebody clicks. A card a Slack link names starts open, so the
  // row exists on the first render and the scroll below can land on it.
  const [expandedOverride, setExpandedOverride] = useState<boolean | null>(
    null
  );
  const cardRef = useRef<HTMLDivElement>(null);
  const anchoredHere = anchorNamesWallet(anchor, wallet);
  const expanded = expandedOverride ?? anchoredHere;

  useEffect(() => {
    if (!anchoredHere) return;
    const timer = window.setTimeout(() => {
      const row = anchor ? document.getElementById(anchor) : null;
      (row ?? cardRef.current)?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [anchoredHere, anchor]);

  // Emptiest first, so the chips on a collapsed card are the ones that matter.
  const rows: TokenRow[] = useMemo(
    () =>
      wallet.chains
        .flatMap((chain) =>
          monitoredAssets(chain).map((reading) => ({
            chain,
            reading,
            percent: percentOf(chain, reading),
          }))
        )
        .map((row, index) => ({ row, index }))
        .sort(
          (a, b) =>
            severityOf([a.row.reading.status]) -
              severityOf([b.row.reading.status]) ||
            a.row.percent - b.row.percent ||
            a.index - b.index
        )
        .map(({ row }) => row),
    [wallet.chains]
  );

  const waitingHere = useMemo(
    () => (queueItems ?? []).filter((item) => item.walletName === wallet.name),
    [queueItems, wallet.name]
  );

  const severity = walletSeverity(wallet);
  const inactive = wallet.active === false;
  const tone = inactive
    ? "border-gray-200 bg-gray-50"
    : severity === 0
      ? "border-red-300 bg-red-50"
      : severity === 1
        ? "border-yellow-200 bg-yellow-50"
        : "border-gray-200 bg-white";

  const toggle = () => setExpandedOverride(!expanded);

  return (
    <div
      ref={cardRef}
      id={walletAnchorId(wallet.name)}
      className={`scroll-mt-20 overflow-hidden rounded-lg border ${tone}`}
    >
      {/* A div, not a button: the header holds its own copy button. */}
      <div
        role="button"
        tabIndex={0}
        aria-expanded={expanded}
        onClick={toggle}
        onKeyDown={(event) => {
          // Only the header's own keys: Enter on the copy button inside it
          // copies, and must not also open or close the card.
          if (event.target !== event.currentTarget) return;
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            toggle();
          }
        }}
        className="flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left hover:bg-black/[0.02]"
      >
        <SeverityIcon severity={inactive ? 2 : severity} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-medium text-gray-900">{wallet.name}</h3>
            {inactive && <Badge variant="muted">Inactive</Badge>}
            {!inactive && severity === 0 && (
              <Badge variant="destructive">Red</Badge>
            )}
            {!inactive && severity === 1 && (
              <Badge variant="warning">Yellow</Badge>
            )}
            {waitingHere.length > 0 && (
              <Badge
                variant="danger"
                title={`${waitingHere.length} payout${waitingHere.length === 1 ? "" : "s"} waiting for this wallet to be topped up`}
              >
                {waitingCount(waitingHere)} waiting
              </Badge>
            )}
          </div>
          {(wallet.funds ?? wallet.description) && (
            <p className="mt-0.5 text-sm text-gray-600">
              {wallet.funds ?? wallet.description}
            </p>
          )}
          {inactive && wallet.inactiveReason && (
            <p className="mt-1 text-xs text-gray-500">{wallet.inactiveReason}</p>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span
              className="inline-flex items-center gap-1 rounded border border-gray-200 bg-white px-1.5 py-0.5"
              onClick={(event) => event.stopPropagation()}
            >
              <code className="font-mono text-[11px] text-gray-700">
                {truncateAddress(wallet.address)}
              </code>
              <CopyButton value={wallet.address} label="Address" />
            </span>
            {rows.slice(0, 4).map((row) => (
              <TokenChip key={`${row.chain.chainId}:${row.reading.asset}`} row={row} />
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
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Token</TableHead>
                <TableHead>Balance</TableHead>
                <TableHead>Full amount</TableHead>
                <TableHead>Left</TableHead>
                <TableHead>Waiting</TableHead>
                <TableHead className="pr-4 text-right">Auto-refill</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ chain, reading, percent }) => {
                const id = assetAnchorId(
                  wallet.name,
                  chain.chainId,
                  reading.asset
                );
                return (
                  <TableRow
                    key={`${chain.chainId}:${reading.asset}`}
                    id={id}
                    className={`scroll-mt-24 ${
                      anchor === id
                        ? pinging
                          ? "treasury-ping"
                          : "treasury-anchored"
                        : ""
                    }`}
                  >
                    <TableCell className="pl-4">
                      <div className="font-medium text-gray-900">
                        {reading.label}
                      </div>
                      <div className="text-xs text-gray-500">
                        {chain.chainName}
                      </div>
                    </TableCell>
                    <TableCell>{formatAmount(reading.balance)}</TableCell>
                    <TableCell>
                      <ThresholdEditor
                        walletName={wallet.name}
                        chainId={chain.chainId}
                        asset={reading.asset}
                        symbol={reading.label}
                        full={reading.threshold}
                        override={chain.overrides?.[reading.asset]}
                      />
                    </TableCell>
                    <TableCell>
                      <PercentBadge status={reading.status} percent={percent} />
                    </TableCell>
                    <TableCell>
                      <WaitingCell
                        items={
                          queueItems &&
                          waitingOn(
                            waitingHere,
                            wallet.name,
                            chain.chainId,
                            reading.asset
                          )
                        }
                        failed={queueFailed}
                        onShow={() => onShowWaiting(chain, reading)}
                      />
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      <AutoRefillSwitch
                        option={switches.get(
                          autoRefillKey(wallet.name, chain.chainId, reading.asset)
                        )}
                        state={switchState}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>

          {(wallet.topUpHint || wallet.hasFailureSources) && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2">
              <p className="text-xs text-gray-600">{wallet.topUpHint}</p>
              {wallet.hasFailureSources && (
                <Button variant="outline" size="xs" onClick={onShowPayouts}>
                  Recent failures
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** How many payouts wait on a token, opening who they are. */
function WaitingCell({
  items,
  failed,
  onShow,
}: {
  /** Undefined until the queue is read. */
  items?: WalletPayoutQueueItem[];
  failed: boolean;
  onShow: () => void;
}) {
  if (!items) {
    return (
      <span
        className="text-xs text-gray-400"
        title={failed ? "Couldn't load the payout queue" : "Loading"}
      >
        —
      </span>
    );
  }
  if (items.length === 0) {
    return <span className="text-xs text-gray-400">None</span>;
  }
  return (
    <Button
      variant="link"
      size="xs"
      className="h-auto px-0 text-red-700"
      onClick={onShow}
      title={`${items.length} payout${items.length === 1 ? "" : "s"} waiting on this token`}
    >
      {waitingCount(items)}
    </Button>
  );
}

/** A token's own switch, or why it is refilled by hand. */
/** Whether the auto-refill overview, which says what each token can do, has loaded. */
type SwitchState = "loading" | "failed" | "ready";

function AutoRefillSwitch({
  option,
  state,
}: {
  option?: AutoRefillOverview["assets"][number];
  state: SwitchState;
}) {
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (enabled: boolean) =>
      setAutoRefillAsset(option?.walletName ?? "", {
        chainId: option?.chainId ?? 0,
        asset: option?.asset ?? "gas",
        enabled,
      }),
    onSuccess: (_, enabled) => {
      void queryClient.invalidateQueries({ queryKey: ["auto-refill"] });
      void queryClient.invalidateQueries({ queryKey: ["wallet-audit"] });
      toast.success(
        `Auto-refill ${enabled ? "on" : "off"} for ${option?.symbol} on ${option?.chainName}`
      );
    },
    // Failures are toasted by the API client with the backend's reason.
  });

  if (!option && state !== "ready") {
    return (
      <span
        className="text-xs text-gray-400"
        title={
          state === "failed"
            ? "Could not load which tokens auto-refill can reach"
            : "Loading"
        }
      >
        —
      </span>
    );
  }

  if (!option) {
    return (
      <span
        className="text-xs text-gray-400"
        title="Auto-refill can't reach this token, so it is refilled by hand."
      >
        Manual
      </span>
    );
  }

  return (
    <Switch
      checked={save.isPending ? save.variables : option.enabled}
      disabled={save.isPending}
      onCheckedChange={(enabled) => save.mutate(enabled)}
      aria-label={`Auto-refill ${option.symbol} on ${option.chainName}`}
    />
  );
}

function TokenChip({ row }: { row: TokenRow }) {
  const { chain, reading, percent } = row;
  const tone =
    reading.status === "CRITICAL"
      ? "bg-red-100 text-red-900 border-red-200"
      : reading.status === "LOW"
        ? "bg-yellow-100 text-yellow-900 border-yellow-200"
        : "bg-gray-100 text-gray-700 border-gray-200";
  return (
    <span
      className={`rounded border px-1.5 py-0.5 text-[11px] ${tone}`}
      title={`${formatAmount(reading.balance)} of ${formatAmount(reading.threshold)} ${reading.label} on ${chain.chainName}`}
    >
      {reading.label} · {chain.chainName}{" "}
      <span className="font-medium">{percent}%</span>
    </span>
  );
}

function PercentBadge({
  status,
  percent,
}: {
  status: BalanceStatus;
  percent: number;
}) {
  const variant =
    status === "CRITICAL" ? "danger" : status === "LOW" ? "warning" : "success";
  return <Badge variant={variant}>{percent}%</Badge>;
}

function SeverityIcon({ severity }: { severity: 0 | 1 | 2 }) {
  if (severity === 0)
    return <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />;
  if (severity === 1)
    return <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-yellow-600" />;
  return <CheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-green-600" />;
}
