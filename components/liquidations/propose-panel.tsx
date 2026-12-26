"use client";

import { Gavel, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  formatHealth,
  proposalBlockers,
  signedProposals,
  usd,
} from "@/lib/liquidations";
import { formatUsd } from "@/lib/utils";
import type {
  LiquidationActionView,
  LiquidationCoreView,
  LiquidationPositionView,
  LiquidationSafeView,
} from "@/types/liquidations";

/**
 * The launcher for this loan's liquidation proposal: what it would do and
 * what stops it now. The confirmation and its request live on the page
 * (`ProposeDialog`), so a refresh that moves this loan out of the table
 * cannot lose a request already sent.
 */
export default function ProposePanel({
  position,
  core,
  safe,
  waiting,
  canAct,
  proposalsEnabled,
  proposalsDisabledReason,
  busy,
  onPropose,
}: {
  position: LiquidationPositionView;
  core: LiquidationCoreView | undefined;
  safe: LiquidationSafeView | undefined;
  /** Proposals for this loan still waiting in the Safe. */
  waiting: LiquidationActionView[];
  canAct: boolean;
  proposalsEnabled: boolean;
  proposalsDisabledReason: string | null;
  /** A proposal is open or being sent on the page. */
  busy: boolean;
  onPropose: (position: LiquidationPositionView) => void;
}) {
  const plan = position.plan;
  if (position.state !== "liquidatable" || !plan) return null;

  const blockers = proposalBlockers({
    position,
    core,
    safe,
    waiting,
    canAct,
    proposalsEnabled,
    proposalsDisabledReason,
  });
  const signedWaiting = signedProposals(waiting);

  return (
    <div className="space-y-2 rounded-md border border-indigo-200 bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm text-gray-700">
          <span className="font-semibold text-gray-900">
            Liquidate this loan
          </span>{" "}
          · repay {formatUsd(usd(plan.totalRepayUsd))}, health{" "}
          {formatHealth(position.healthWad)} →{" "}
          {formatHealth(plan.healthAfterWad)} expected
        </div>
        <Button
          disabled={blockers.length > 0 || busy}
          onClick={() => onPropose(position)}
        >
          {busy ? <Loader2 className="animate-spin" /> : <Gavel />}
          Propose to Safe
        </Button>
      </div>
      {blockers.length > 0 ? (
        <ul className="list-disc space-y-0.5 pl-5 text-xs text-red-700">
          {blockers.map((blocker) => (
            <li key={blocker}>{blocker}</li>
          ))}
        </ul>
      ) : null}
      {waiting.length > signedWaiting.length ? (
        <p className="text-xs text-amber-800">
          An unsigned proposal for this loan waits at Safe nonce{" "}
          {waiting.map((a) => a.nonce).join(", ")}. A new proposal takes that
          nonce, so only one of them can ever execute.
        </p>
      ) : null}
    </div>
  );
}
