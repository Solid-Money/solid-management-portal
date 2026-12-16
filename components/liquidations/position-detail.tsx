"use client";

import { useMutation } from "@tanstack/react-query";
import { ExternalLink, Loader2, RefreshCw } from "lucide-react";
import Link from "next/link";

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
import { formatDateTime, formatUsd, getExplorerAddressUrl, getExplorerTxUrl } from "@/lib/utils";
import type { LiquidationPositionView } from "@/types/liquidations";

/**
 * One loan in full: each locked asset in the order a liquidation would take
 * it, the plan the solver priced, and why the core would refuse one now.
 */
export default function PositionDetail({
  position: stored,
  now,
}: {
  position: LiquidationPositionView;
  now: number;
}) {
  const live = useMutation({
    mutationFn: () => getLiquidationPosition(stored.coreKey, stored.safe),
  });
  const position = live.data ?? stored;
  const plan = position.plan;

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
          {live.data ? "Read live" : "Read"} {formatDateTime(position.readAt)}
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
        {live.data && live.data.state !== stored.state ? (
          <Badge variant={STATE_VARIANT[live.data.state]}>
            Now {STATE_LABEL[live.data.state]}
          </Badge>
        ) : null}
        {live.error ? (
          <span className="text-red-700">
            Live read failed
            {live.error instanceof Error ? `: ${live.error.message}` : ""}
          </span>
        ) : null}
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm md:grid-cols-4">
        <Fact label="Debt" value={formatUsd(usd(position.debtUsd))} />
        <Fact
          label="Locked value"
          value={formatUsd(usd(position.lockedValueUsd))}
        />
        <Fact label="Cover (value × threshold)" value={formatUsd(usd(position.capacityUsd))} />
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
              ? `Ends in ${formatCountdown(position.graceEndsAt - now)}`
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
                href={getExplorerTxUrl(position.lastPoke.txHash, position.chainId)}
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
          earlier dip. Until it is cleared, a new dip would allow a sale with
          no wait. The keeper clears it.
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
                <TableHead className="text-right">(1 + bonus) × threshold</TableHead>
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
                      formatUsd(usd(token.priceUsd), usd(token.priceUsd) < 10 ? 4 : 2)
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
            Read-only for now. Repays {formatUsd(usd(plan.totalRepayUsd))} with{" "}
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
                    (t) => t.address === call.collateralToken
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
