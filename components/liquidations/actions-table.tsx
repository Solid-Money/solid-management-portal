"use client";

import { ExternalLink } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ACTION_STATUS_LABEL,
  ACTION_STATUS_VARIANT,
  OLD_PROPOSAL_MS,
  formatHealth,
  tokenAmount,
  usd,
} from "@/lib/liquidations";
import { chainName } from "@/lib/withdraw-queues";
import { formatDateTime, formatUsd, getExplorerTxUrl } from "@/lib/utils";
import type { LiquidationActionView } from "@/types/liquidations";

/**
 * Liquidation proposals: the ones waiting in a Safe (signatures, staleness,
 * age) and what became of the rest (what the core actually repaid and
 * seized, or why it never ran).
 */
export default function ActionsTable({
  actions,
  coreLabel,
  showLoan = true,
  now,
}: {
  actions: LiquidationActionView[];
  coreLabel: (key: string) => string;
  /** Off inside one loan's own panel. */
  showLoan?: boolean;
  /** Unix seconds, from the page's ticking clock. */
  now: number;
}) {
  return (
    <div className="overflow-x-auto rounded-md border bg-white">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Proposed</TableHead>
            {showLoan ? <TableHead>Loan</TableHead> : null}
            <TableHead>Safe nonce</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Plan</TableHead>
            <TableHead>Outcome</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {actions.map((action) => {
            const waiting = action.status === "proposed";
            const old =
              waiting &&
              now * 1000 - Date.parse(action.createdAt) > OLD_PROPOSAL_MS;
            const repaid = action.executed.reduce(
              (sum, e) => sum + usd(e.repaidUsd),
              0,
            );
            return (
              <TableRow key={action.actionId}>
                <TableCell className="text-xs">
                  <div>{formatDateTime(action.createdAt)}</div>
                  <div className="text-gray-500">{action.adminEmail}</div>
                </TableCell>
                {showLoan ? (
                  <TableCell className="text-xs">
                    <div className="font-mono">
                      {action.safe.slice(0, 6)}…{action.safe.slice(-4)}
                    </div>
                    <div className="text-gray-500">
                      {coreLabel(action.coreKey)}
                    </div>
                  </TableCell>
                ) : null}
                <TableCell className="text-sm">
                  {action.nonce}
                  <span className="ml-1 text-xs text-gray-400">
                    {chainName(action.chainId)}
                  </span>
                </TableCell>
                <TableCell className="space-y-1">
                  <Badge variant={ACTION_STATUS_VARIANT[action.status]}>
                    {ACTION_STATUS_LABEL[action.status]}
                  </Badge>
                  {waiting && action.confirmationsRequired !== null ? (
                    <div className="text-xs text-gray-600">
                      {action.confirmations ?? 0} of{" "}
                      {action.confirmationsRequired} signatures
                    </div>
                  ) : null}
                  {action.stale ? (
                    <div>
                      <Badge variant="danger">Stale</Badge>
                    </div>
                  ) : null}
                  {old ? (
                    <div className="text-xs text-amber-800">
                      Waiting over an hour: sign it, or replace it
                    </div>
                  ) : null}
                </TableCell>
                <TableCell className="text-xs text-gray-700">
                  Repay {formatUsd(usd(action.plan.totalRepayUsd))} from{" "}
                  {action.plan.calls.map((c) => c.symbol).join(", ")}; health{" "}
                  {formatHealth(action.healthWad)} →{" "}
                  {formatHealth(action.plan.healthAfterWad)}
                  {action.reason ? (
                    <div className="text-gray-500">
                      Asset chosen: {action.reason}
                    </div>
                  ) : null}
                </TableCell>
                <TableCell className="text-xs text-gray-700">
                  {action.status === "executed" ? (
                    <>
                      {action.executed.length === 0 ? (
                        <div>Repayment unavailable: no core event read</div>
                      ) : (
                        <>
                          <div>Repaid {formatUsd(repaid)}</div>
                          {action.executed.map((event, i) => (
                            <div key={i} className="text-gray-500">
                              Seized{" "}
                              {event.decimals != null
                                ? `${tokenAmount(event.seized, event.decimals)} ${event.symbol}`
                                : `${event.seized} units of ${event.symbol}`}{" "}
                              for {formatUsd(usd(event.repaidUsd))}
                            </div>
                          ))}
                        </>
                      )}
                      {action.executedTxHash ? (
                        <a
                          href={getExplorerTxUrl(
                            action.executedTxHash,
                            action.chainId,
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-indigo-600 hover:underline"
                        >
                          {action.executedAt
                            ? formatDateTime(action.executedAt)
                            : "Transaction"}
                        </a>
                      ) : null}
                    </>
                  ) : waiting ? (
                    <>
                      {action.stale ? (
                        <div className="text-red-700">
                          Would now revert: {action.stale}. Propose this loan
                          again to replace it at its nonce, or reject it in the
                          Safe if no new proposal is wanted.
                        </div>
                      ) : null}
                      {action.proposalUrl ? (
                        <a
                          href={action.proposalUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                        >
                          Open in Safe <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span>Find it in the Safe queue</span>
                      )}
                    </>
                  ) : (
                    <span>{action.note ?? "—"}</span>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
