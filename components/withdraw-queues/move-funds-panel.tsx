"use client";

import { ArrowLeftRight } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { chainName } from "@/lib/withdraw-queues";
import type { VaultFundsView } from "@/types/withdraw-queues";

import BridgeForm from "./bridge-form";

/**
 * Moves one vault token's idle funds between its chains whenever the admin
 * wants, not only to cover a queue's shortfall. Shown once per token, however
 * many queues pay out of it (soFUSE has one on Fuse and one on Base).
 */
export default function MoveFundsPanel({
  funds,
  canAct,
}: {
  funds: VaultFundsView;
  canAct: boolean;
}) {
  return (
    <section
      id={`move-funds-${funds.tokenId}`}
      className="space-y-4 rounded-lg bg-white p-6 shadow-sm"
    >
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <ArrowLeftRight className="size-5 text-indigo-600" />
          <h2 className="text-lg font-semibold text-gray-900">
            Move funds between chains
          </h2>
          <Badge variant="muted">{funds.vaultTokenSymbol ?? funds.symbol}</Badge>
          {funds.chains.map((chain) => (
            <Badge key={chain.chainId} variant="info">
              {chainName(chain.chainId)}
            </Badge>
          ))}
        </div>
        <p className="mt-1 max-w-3xl text-sm text-gray-500">
          Bridge the vault&apos;s idle {funds.symbol} from one chain to
          another with the strategist key, whether or not a queue is short.
          The strategist also rebalances on its own; a bridge from here waits
          while another for this vault runs or is still landing.
        </p>
      </header>
      <BridgeForm
        funds={funds}
        canAct={canAct}
        idPrefix={`move-funds-${funds.tokenId}`}
      />
    </section>
  );
}
