"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import api from "@/lib/api";
import { getExplorerAddressUrl } from "@/lib/utils";
import { payoutTokenCovered, payoutWalletWarnings } from "@/lib/wallet-topups";
import { WalletTopupPayoutWallet } from "@/types";
import { Badge } from "@/components/ui/badge";
import { CopyButton } from "@/components/ui/copy-button";

const formatDate = (dateString?: string | null) => {
  if (!dateString) return "—";
  return new Date(dateString).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

/**
 * The wallet top-up payout wallet on Base: what it holds against the payouts
 * still waiting on it, per token, and ETH for gas. A payout the wallet cannot
 * cover waits and retries every minute, so this says how much to send to clear
 * them. Read-only: funding it is a transfer from the treasury, done elsewhere.
 */
export default function WalletTopupsPayoutWallet() {
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ["wallet-topups", "payout-wallet"],
    queryFn: async () => {
      // Polled every minute: a failure shows in the card, not as a global
      // toast per poll (before the backend endpoint is deployed, say).
      const response = await api.get<WalletTopupPayoutWallet>(
        "/admin/v1/wallet-topups/payout-wallet",
        { quietErrors: true }
      );
      return response.data;
    },
    refetchInterval: 60_000,
  });

  const warnings = data ? payoutWalletWarnings(data) : [];

  return (
    <div className="bg-white shadow rounded-lg mb-6">
      <div className="p-4 border-b border-gray-200 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-gray-900">
            Payout wallet
          </h2>
          <p className="text-xs text-gray-500">
            Pays out completed top-ups in USDC or EURC on Base. A payout it
            cannot cover waits until it is topped up.
          </p>
        </div>
        <button
          onClick={() => void refetch()}
          disabled={isFetching}
          className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-800 disabled:opacity-50 cursor-pointer"
          title="Read the balances again"
        >
          <RefreshCw className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {isLoading ? (
        <div className="p-6 flex justify-center">
          <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
        </div>
      ) : !data ? (
        <div className="p-4 text-sm text-red-600">
          Could not load the payout wallet.
        </div>
      ) : (
        <div className="p-4 space-y-4">
          {/* A failed refresh keeps the last reading on screen, marked as such. */}
          {error && (
            <div className="text-sm text-red-600">
              Could not refresh the payout wallet. Showing the reading from{" "}
              {formatDate(data.readAt)}.
            </div>
          )}
          {data.address ? (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-gray-500">Address</span>
              <span className="font-mono text-xs break-all">{data.address}</span>
              <CopyButton value={data.address} />
              <a
                href={getExplorerAddressUrl(data.address, data.chainId)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-indigo-600 hover:text-indigo-800"
                title="Open on the explorer"
              >
                <ExternalLink className="h-3 w-3" />
              </a>
              {!data.payoutsEnabled && <Badge variant="warning">Payouts off</Badge>}
              {/* Shown with the address, warnings or not: admins send to it either way. */}
              <div className="basis-full text-xs text-gray-500">
                Copy the address from here, not from the wallet&apos;s history:
                it receives look-alike spam transfers.
              </div>
            </div>
          ) : null}

          {warnings.length > 0 && (
            <div className="rounded-md bg-amber-50 border border-amber-200 p-3 space-y-1">
              {warnings.map((warning) => (
                <div
                  key={warning}
                  className="flex items-start gap-2 text-sm text-amber-800"
                >
                  <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" />
                  <span>{warning}</span>
                </div>
              ))}
            </div>
          )}

          {data.readError && (
            <div className="text-sm text-red-600">{data.readError}</div>
          )}

          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-gray-500">
                  <th className="py-2 pr-4 font-medium">Token</th>
                  <th className="py-2 pr-4 font-medium">Balance</th>
                  <th className="py-2 pr-4 font-medium">Waiting to be paid</th>
                  <th className="py-2 pr-4 font-medium">Largest</th>
                  <th className="py-2 pr-4 font-medium">Waiting since</th>
                  <th className="py-2 pr-4 font-medium">To send</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.tokens.map((token) => {
                  const covered = payoutTokenCovered(token);
                  return (
                    <tr key={token.token}>
                      <td className="py-2 pr-4 font-medium">{token.token}</td>
                      <td className="py-2 pr-4 font-mono">
                        {token.balance ?? "—"}
                      </td>
                      <td className="py-2 pr-4">
                        <span className="font-mono">{token.owed}</span>
                        <span className="text-xs text-gray-500">
                          {" "}
                          ({token.owedCount}
                          {token.inFlightCount > 0
                            ? `, ${token.inFlightCount} sending`
                            : ""}
                          )
                        </span>
                        {token.lastError && (
                          <div
                            className="text-xs text-gray-500 max-w-xs truncate"
                            title={token.lastError}
                          >
                            {token.lastError}
                          </div>
                        )}
                      </td>
                      <td className="py-2 pr-4 font-mono">
                        {token.largestOwed ?? "—"}
                      </td>
                      <td className="py-2 pr-4 text-gray-600">
                        {formatDate(token.oldestOwedSince)}
                      </td>
                      <td className="py-2 pr-4">
                        {covered === null ? (
                          <span className="text-gray-400">—</span>
                        ) : covered ? (
                          <Badge variant="success">Covered</Badge>
                        ) : (
                          <Badge variant="danger">
                            {token.shortfall} {token.token}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
                <tr>
                  <td className="py-2 pr-4 font-medium">ETH (gas)</td>
                  <td className="py-2 pr-4 font-mono">{data.eth ?? "—"}</td>
                  <td className="py-2 pr-4 text-xs text-gray-500" colSpan={4}>
                    A payout needs at least {data.minEthForGas} ETH.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="text-xs text-gray-400">
            Read {formatDate(data.readAt)}. Updates every minute.
          </div>
        </div>
      )}
    </div>
  );
}
