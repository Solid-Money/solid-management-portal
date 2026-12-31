"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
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
  forecastOf,
  forecastWording,
  ForecastWording,
  formatAmount,
  formatDateTime,
  getAutoRefillOverview,
  groupByRole,
  hoursText,
  lowGas,
  monitoredAssets,
  percentOf,
  plainDecimal,
  savedFullApplies,
  setAutoRefillAsset,
  severityOf,
  truncateAddress,
  walletSeverity,
} from "@/lib/wallets";
import {
  AutoRefillOverview,
  ChainBalance,
  WALLET_ROLE_ORDER,
  WalletFilter,
  WalletForecastEstimate,
  WalletForecastReading,
  WalletFuseCardCashback,
  WalletFuseCardCashbackDay,
  WalletInfo,
  WalletStatusResponse,
} from "@/types";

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
              />
            ))}
          </div>
        </section>
      ))}

      <WaitingPayoutsDialog
        wallet={payoutsFor}
        onClose={() => setPayoutsFor(null)}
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
}: {
  wallet: WalletInfo;
  /** The row a Slack link asked for, if the page was opened by one. */
  anchor?: string;
  pinging: boolean;
  switches: Map<string, AutoRefillOverview["assets"][number]>;
  switchState: SwitchState;
  onShowPayouts: () => void;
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
                const forecast = forecastOf(chain, reading.asset);
                const dailyBuy =
                  reading.asset === "FUSE" ? chain.fuseCardCashback : undefined;
                return (
                  <Fragment key={`${chain.chainId}:${reading.asset}`}>
                    <TableRow
                      id={id}
                      className={`scroll-mt-24 ${forecast || dailyBuy ? "border-b-0" : ""} ${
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
                        {/* With an estimate, the full amount comes from what
                            it needs (and, for some, the saved one as a floor);
                            an admin sets the saved one. */}
                        <ThresholdEditor
                          walletName={wallet.name}
                          chainId={chain.chainId}
                          asset={reading.asset}
                          symbol={reading.label}
                          full={
                            forecast?.available
                              ? plainDecimal(forecast.savedFull)
                              : reading.threshold
                          }
                          override={chain.overrides?.[reading.asset]}
                        />
                      </TableCell>
                      <TableCell>
                        <PercentBadge status={reading.status} percent={percent} />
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
                    {forecast && (
                      <TableRow className="hover:bg-transparent">
                        <TableCell
                          colSpan={5}
                          className="pt-0 pl-4 whitespace-normal"
                        >
                          <ForecastLine
                            forecast={forecast}
                            symbol={reading.label}
                            chain={chain}
                          />
                        </TableCell>
                      </TableRow>
                    )}
                    {dailyBuy && (
                      <TableRow className="hover:bg-transparent">
                        <TableCell
                          colSpan={5}
                          className="pt-0 pl-4 whitespace-normal"
                        >
                          <FuseDailyBuyLine
                            reading={dailyBuy}
                            symbol={reading.label}
                          />
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>

          {(wallet.topUpHint || wallet.hasFailureSources) && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2">
              <p className="text-xs text-gray-600">{wallet.topUpHint}</p>
              {wallet.hasFailureSources && (
                <Button variant="outline" size="xs" onClick={onShowPayouts}>
                  Waiting payouts
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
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

/**
 * A payout token's one number: what to send so it lasts the next hours, or
 * that it already does, and whether the chain's gas is low too. The working
 * is one click away.
 */
function ForecastLine({
  forecast,
  symbol,
  chain,
}: {
  forecast: WalletForecastReading;
  symbol: string;
  chain: ChainBalance;
}) {
  const [open, setOpen] = useState(false);
  const gas = lowGas(chain);

  if (!forecast.available) {
    return (
      <div className="text-xs">
        <p className="text-gray-500" title={forecast.reason}>
          Estimate unavailable. Judged by its full amount until it can be
          worked out.
        </p>
        {gas && <GasFlag gas={gas} />}
      </div>
    );
  }

  const hours = hoursText(forecast.hours);
  const wording = forecastWording(forecast);
  const shortNow = Number(forecast.balance) < Number(forecast.readyNow);
  return (
    <div className="text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {Number(forecast.send) > 0 ? (
          <span className="font-medium text-gray-900">
            Send {formatAmount(forecast.send)} {symbol} to cover the next{" "}
            {hours}
            {shortNow && (
              <span className="font-normal text-red-700">
                {" "}
                · {wording.shortNow}
              </span>
            )}
          </span>
        ) : (
          <span className="text-gray-700">Enough for the next {hours}</span>
        )}
        <button
          type="button"
          className="text-xs text-indigo-600 hover:underline"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          How is this worked out?
        </button>
      </div>
      {gas && <GasFlag gas={gas} />}
      {open && (
        <ForecastWorking
          forecast={forecast}
          wording={wording}
          symbol={symbol}
        />
      )}
    </div>
  );
}

/**
 * The daily FUSE buy: card cashback credited in FUSE yesterday (UTC), and
 * what to buy on the exchange once claims buy their Aero share.
 */
function FuseDailyBuyLine({
  reading,
  symbol,
}: {
  reading: WalletFuseCardCashback;
  symbol: string;
}) {
  const [open, setOpen] = useState(false);
  if (!reading.available) {
    return (
      <p className="text-xs text-gray-500" title={reading.reason}>
        Card cashback in {symbol} yesterday could not be read just now.
      </p>
    );
  }
  const { yesterday, today } = reading;
  const where = yesterday.exchangePair
    ? `on MEXC (${yesterday.exchangePair})`
    : "elsewhere";
  return (
    <div className="text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-gray-700">
          Card cashback in {symbol} yesterday:{" "}
          <span className="font-medium text-gray-900">
            {formatAmount(yesterday.fuse)} {symbol}
          </span>{" "}
          (${formatAmount(yesterday.usd)})
        </span>
        {yesterday.aeroSharePercent < 100 && Number(yesterday.buyFuse) > 0 && (
          <span
            className="inline-flex items-center gap-1 font-medium text-gray-900"
            title={
              yesterday.aeroSkipsPaidFromBalance
                ? "Assumes every Aero buy runs. See Details."
                : undefined
            }
          >
            Buy {formatAmount(yesterday.buyFuse)} {symbol} {where}
            <CopyButton
              value={plainDecimal(yesterday.buyFuse)}
              label={`${symbol} to buy`}
            />
          </span>
        )}
        <button
          type="button"
          className="text-xs text-indigo-600 hover:underline"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "Hide" : "Details"}
        </button>
      </div>
      {open && (
        <ul className="mt-1 space-y-0.5 text-xs text-gray-600">
          <FuseDailyBuyDetail day={yesterday} symbol={symbol} />
          <FuseDailyBuyDetail day={today} symbol={symbol} />
          <li>
            {yesterday.aeroSharePercent >= 100
              ? `Claims buy all of it on Aero with USDC: none to buy ${where}.`
              : yesterday.aeroSharePercent > 0
                ? `Claims buy ${yesterday.aeroSharePercent}% of it on Aero with USDC (Aero buy share in Config, Cashback asset); the rest is paid from this wallet's ${symbol}.`
                : `Claims pay all of it from this wallet's ${symbol}. Set an Aero buy share in Config, Cashback asset to buy part of it on Aero instead.`}{" "}
            {yesterday.aeroSkipsPaidFromBalance &&
              `The amount to buy assumes every Aero buy runs: a claim whose buy is skipped (the pool too far from the market price, too little USDC) is paid from this wallet's ${symbol} instead, so it may need up to ${formatAmount(yesterday.fuse)} ${symbol}. `}
            Days are UTC.
          </li>
        </ul>
      )}
    </div>
  );
}

/** One day's card cashback in FUSE, and how much of it is still converting. */
function FuseDailyBuyDetail({
  day,
  symbol,
}: {
  day: WalletFuseCardCashbackDay;
  symbol: string;
}) {
  return (
    <li>
      {day.partial ? `Today so far (${day.day})` : `Yesterday (${day.day})`}:{" "}
      {day.count} {day.count === 1 ? "reward" : "rewards"},{" "}
      {formatAmount(day.fuse)} {symbol} (${formatAmount(day.usd)})
      {Number(day.unpricedUsd) > 0 &&
        `, of which $${formatAmount(day.unpricedUsd)} is still converting and counted at the ${symbol} price now`}
      {day.aeroSharePercent < 100 &&
        `. To buy: ${formatAmount(day.buyFuse)} ${symbol} ($${formatAmount(day.buyUsd)})`}
      .
    </li>
  );
}

/** The chain's gas is yellow or red: nothing is paid out without it. */
function GasFlag({ gas }: { gas: ChainAssetReading }) {
  return (
    <p
      className={`mt-1 text-xs ${
        gas.status === "CRITICAL" ? "text-red-700" : "text-yellow-800"
      }`}
    >
      {gas.label} for gas is low too: {formatAmount(gas.balance)} of{" "}
      {formatAmount(gas.threshold)}. Nothing is paid out without it.
    </p>
  );
}

/** The lines behind the number, and what is left to send. */
function ForecastWorking({
  forecast,
  wording,
  symbol,
}: {
  forecast: WalletForecastEstimate;
  wording: ForecastWording;
  symbol: string;
}) {
  const hours = hoursText(forecast.hours);
  const amount = (value: string) => `${formatAmount(value)} ${symbol}`;

  return (
    <div className="mt-2 max-w-lg rounded-md border bg-gray-50 p-3 text-xs text-gray-700">
      <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
        <dt>{wording.readyNow}</dt>
        <dd className="text-right">{amount(forecast.readyNow)}</dd>
        <dt>{wording.expected}</dt>
        <dd className="text-right">+ {amount(forecast.expected)}</dd>
        {wording.parts.map((part) => (
          <Fragment key={part.key}>
            <dt className="pl-3 text-gray-500">{part.label}</dt>
            <dd className="text-right text-gray-500">{amount(part.amount)}</dd>
          </Fragment>
        ))}
        <dt>Already in the wallet</dt>
        <dd className="text-right">− {amount(forecast.balance)}</dd>
        <dt className="border-t pt-1 font-medium text-gray-900">Send</dt>
        <dd className="border-t pt-1 text-right font-medium text-gray-900">
          {Number(forecast.send) > 0 ? amount(forecast.send) : "Nothing"}
        </dd>
      </dl>
      {savedFullApplies(forecast) && (
        <p className="mt-2 text-gray-500">
          The saved full amount ({amount(forecast.savedFull)}) is more than the
          next {hours} need, so a top-up brings it up to that.
        </p>
      )}
      {forecast.savedFullRole === "fallback" && (
        <p className="mt-2 text-gray-500">
          The saved full amount ({amount(forecast.savedFull)}) is used only
          when this estimate can&apos;t be worked out.
        </p>
      )}
    </div>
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
