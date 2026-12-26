"use client";

import { useMutation } from "@tanstack/react-query";
import { ExternalLink, Loader2, RefreshCw } from "lucide-react";
import Link from "next/link";

import ActionsTable from "@/components/liquidations/actions-table";
import ProposePanel from "@/components/liquidations/propose-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyableValue } from "@/components/ui/copy-button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  STATE_LABEL,
  STATE_VARIANT,
  formatCountdown,
  formatHealth,
  getLiquidationPosition,
  tokenAmount,
  usd,
  wad,
} from "@/lib/liquidations";
import {
  formatDateTime,
  formatUsd,
  getExplorerAddressUrl,
  getExplorerTxUrl,
} from "@/lib/utils";
import type {
  LiquidationActionView,
  LiquidationCoreView,
  LiquidationPositionView,
  LiquidationSafeView,
} from "@/types/liquidations";

/**
 * One loan in full: each locked asset in the order a liquidation would take
 * it, the plan the solver priced, why the core would refuse one now, and,
 * when it is liquidatable, the button that proposes it to the Liquidation
 * Safe. Every proposal ever made for the loan is listed under it.
 */
export default function PositionDetail({
  position: stored,
  now,
  core,
  safe,
  actions,
  canAct,
  proposalsEnabled,
  proposalsDisabledReason,
  coreLabel,
  proposalBusy,
  onPropose,
}: {
  position: LiquidationPositionView;
  now: number;
  core: LiquidationCoreView | undefined;
  /** The Liquidation Safe on this loan's chain. */
  safe: LiquidationSafeView | undefined;
  /** The overview's proposals for this loan. */
  actions: LiquidationActionView[];
  canAct: boolean;
  proposalsEnabled: boolean;
  proposalsDisabledReason: string | null;
  coreLabel: (key: string) => string;
  /** A proposal is open or being sent on the page. */
  proposalBusy: boolean;
  /** Open the page's confirmation for this loan, as read here. */
  onPropose: (position: LiquidationPositionView) => void;
}) {
  const live = useMutation({
    mutationFn: () => getLiquidationPosition(stored.coreKey, stored.safe),
  });
  // A live read is shown only while it is at least as new as the overview's
  // row: the page refreshes every minute, and an older live snapshot must
  // not hide a newer read.
  const liveCurrent =
    live.data && Date.parse(live.data.readAt) >= Date.parse(stored.readAt)
      ? live.data
      : null;
  const position: LiquidationPositionView = liveCurrent ?? stored;
  const plan = position.plan;
  // The live read carries the loan's full history; the overview only its
  // waiting proposals and the most recent others.
  const history = liveCurrent?.history ?? actions;
  const waiting = history.filter((action) => action.status === "proposed");

  return (
    <div className="space-y-4 bg-gray-50 px-4 py-4">
      <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600">
        <CopyableValue
          value={position.safe}
          href={getExplorerAddressUrl(position.safe, position.chainId)}
        />
        <Link
          href={`/users?search=${encodeURIComponent(position.safe)}`}
          className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
        >
          Find the user <ExternalLink className="h-3 w-3" />
        </Link>
        <span>
          {liveCurrent ? "Read live" : "Read"} {formatDateTime(position.readAt)}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={live.isPending}
          onClick={() => live.mutate()}
        >
          {live.isPending ? (
            <Loader2 className="animate-spin" />
          ) : (
            <RefreshCw />
          )}
          Read live
        </Button>
        {liveCurrent && liveCurrent.state !== stored.state ? (
          <Badge variant={STATE_VARIANT[liveCurrent.state]}>
            Now {STATE_LABEL[liveCurrent.state]}
          </Badge>
        ) : null}
        {live.error ? (
          <span className="text-red-700">
            Live read failed
            {live.error instanceof Error ? `: ${live.error.message}` : ""}
          </span>
        ) : null}
      </div>

      <ProposePanel
        position={position}
        core={core}
        safe={safe}
        waiting={waiting}
        canAct={canAct}
        proposalsEnabled={proposalsEnabled}
        proposalsDisabledReason={proposalsDisabledReason}
        busy={proposalBusy}
        onPropose={onPropose}
      />

      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm md:grid-cols-4">
        <Fact label="Debt" value={formatUsd(usd(position.debtUsd))} />
        <Fact
          label="Locked value"
          value={formatUsd(usd(position.lockedValueUsd))}
        />
        <Fact
          label="Cover (value × threshold)"
          value={formatUsd(usd(position.capacityUsd))}
        />
        <Fact label="Health" value={formatHealth(position.healthWad)} />
        <Fact
          label="Grace"
          value={
            position.unhealthySince === 0
              ? "No stamp"
              : `Stamped ${formatDateTime(new Date(position.unhealthySince * 1000).toISOString())}`
          }
          detail={
            position.graceEndsAt
              ? position.graceEndsAt > now
                ? `Ends in ${formatCountdown(position.graceEndsAt - now)}`
                : "Over"
              : undefined
          }
        />
        <Fact
          label="Forced debt"
          value={formatUsd(usd(position.forcedDebtUsd))}
          detail={
            usd(position.forcedDebtUsd) > 0
              ? "No early sale below 0.95"
              : undefined
          }
        />
        <Fact
          label="Prices"
          value={position.fullyPriced ? "All usable" : "Some unusable"}
        />
        <Fact
          label="Keeper"
          value={
            position.lastPoke
              ? `${position.lastPoke.reason === "start" ? "Started" : "Cleared"} the clock`
              : "No poke yet"
          }
          detail={
            position.lastPoke ? (
              <a
                href={getExplorerTxUrl(
                  position.lastPoke.txHash,
                  position.chainId,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="text-indigo-600 hover:underline"
              >
                {formatDateTime(position.lastPoke.at)}
              </a>
            ) : undefined
          }
        />
      </dl>

      {position.blockers.length > 0 ? (
        <ul className="space-y-1 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {position.blockers.map((blocker) => (
            <li key={blocker}>{blocker}</li>
          ))}
        </ul>
      ) : null}
      {position.staleStamp ? (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          This loan is back above 1.0 but still carries a grace stamp from an
          earlier dip. Until it is cleared, a new dip would allow a sale with no
          wait. The keeper clears it.
        </p>
      ) : null}

      <div>
        <h3 className="mb-1 text-sm font-semibold text-gray-900">
          Locked collateral, in seizure order
        </h3>
        <div className="overflow-x-auto rounded-md border bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Asset</TableHead>
                <TableHead className="text-right">Locked</TableHead>
                <TableHead className="text-right">Value</TableHead>
                <TableHead>Price</TableHead>
                <TableHead className="text-right">Threshold</TableHead>
                <TableHead className="text-right">Bonus</TableHead>
                <TableHead className="text-right">
                  (1 + bonus) × threshold
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {position.tokens.map((token) => (
                <TableRow key={token.address}>
                  <TableCell className="font-medium">
                    {token.symbol}
                    {token.steady ? (
                      <span className="ml-1 text-xs text-gray-500">steady</span>
                    ) : null}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    {tokenAmount(token.amount, token.decimals)}
                  </TableCell>
                  <TableCell className="text-right">
                    {formatUsd(usd(token.valueUsd))}
                  </TableCell>
                  <TableCell>
                    {!token.usable ? (
                      <Badge variant="danger">Unusable</Badge>
                    ) : !token.inBand ? (
                      <Badge variant="warning">Above ceiling</Badge>
                    ) : (
                      formatUsd(
                        usd(token.priceUsd),
                        usd(token.priceUsd) < 10 ? 4 : 2,
                      )
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {percent(wad(token.liquidationThresholdWad))}
                  </TableCell>
                  <TableCell className="text-right">
                    {(token.liquidationBonusBps / 100).toFixed(1)}%
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs">
                    {wad(token.seizeOrderKeyWad)?.toFixed(4)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      {plan ? (
        <div>
          <h3 className="mb-1 text-sm font-semibold text-gray-900">
            Liquidation plan, to health {formatHealth(plan.targetHealthWad)}
            {plan.windDown ? (
              <Badge variant="warning" className="ml-2">
                Wind-down
              </Badge>
            ) : null}
          </h3>
          <p className="mb-2 text-xs text-gray-500">
            Repays {formatUsd(usd(plan.totalRepayUsd))} with{" "}
            {formatUsd(usd(plan.floatUsd))} of float; the user pays{" "}
            {formatUsd(usd(plan.totalBonusUsd))} in bonus. Health after:{" "}
            {formatHealth(plan.healthAfterWad)}, debt after{" "}
            {formatUsd(usd(plan.debtAfterUsd))}.
          </p>
          <div className="overflow-x-auto rounded-md border bg-white">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Call</TableHead>
                  <TableHead>Seize</TableHead>
                  <TableHead className="text-right">Repays</TableHead>
                  <TableHead className="text-right">Seized value</TableHead>
                  <TableHead className="text-right">Bonus</TableHead>
                  <TableHead className="text-right">Health after</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {plan.calls.map((call, i) => {
                  const token = position.tokens.find(
                    (t) => t.address === call.collateralToken,
                  );
                  return (
                    <TableRow key={i}>
                      <TableCell>{i + 1}</TableCell>
                      <TableCell>
                        {token
                          ? `${tokenAmount(call.seizedAmount, token.decimals)} ${call.symbol}`
                          : call.symbol}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatUsd(usd(call.repayUsd))}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatUsd(usd(call.seizedValueUsd))}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatUsd(usd(call.bonusUsd))}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatHealth(call.healthAfterWad)}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {plan.shortfall ? (
            <p className="mt-2 text-xs text-amber-800">{plan.shortfall}</p>
          ) : null}
        </div>
      ) : null}

      {history.length > 0 ? (
        <div>
          <h3 className="mb-1 text-sm font-semibold text-gray-900">
            Proposals for this loan
          </h3>
          <ActionsTable
            actions={history}
            coreLabel={coreLabel}
            showLoan={false}
            now={now}
          />
        </div>
      ) : null}
    </div>
  );
}

function Fact({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="font-medium text-gray-900">{value}</dd>
      {detail ? <dd className="text-xs text-gray-500">{detail}</dd> : null}
    </div>
  );
}

const percent = (value: number | null) =>
  value === null ? "—" : `${(value * 100).toFixed(0)}%`;
