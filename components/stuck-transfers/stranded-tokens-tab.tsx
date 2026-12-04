"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Eye, Loader2, Search } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyableValue } from "@/components/ui/copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  STRANDED_CHAINS,
  dismissStrandedToken,
  getStrandedTokens,
  isAddress,
  previewStrandedRecovery,
  scanUserDepositAddresses,
} from "@/lib/stuck-transfers";
import { formatDateTime, getExplorerTxUrl } from "@/lib/utils";
import type {
  PayoutView,
  StrandedScanResult,
  StrandedTokenRow,
  StrandedTokenStatus,
} from "@/types/stuck-transfers";

/**
 * Tokens sitting at a user's deposit address that the deposit flow does not
 * forward (an unsupported token, or one sent on a chain we don't watch).
 * New ones are listed automatically when they arrive; Scan reads one user's
 * addresses on every chain; the manual form covers anything else. Recovery
 * moves the token to the address owner's Safe on the same chain.
 */
export default function StrandedTokensTab({
  canOperate,
  onPreview,
}: {
  canOperate: boolean;
  onPreview: (payout: PayoutView) => void;
}) {
  const [status, setStatus] = useState<StrandedTokenStatus>("open");
  const [includeSpam, setIncludeSpam] = useState(false);
  // Each opening of the dismiss dialog is its own session, even for the same
  // token, so a request from an earlier session never closes a later one.
  const [dismissing, setDismissing] = useState<{
    token: StrandedTokenRow;
    session: number;
  } | null>(null);
  const dismissSessions = useRef(0);

  const { data, isLoading, error } = useQuery({
    queryKey: ["stuck-transfers", "stranded", status, includeSpam],
    queryFn: () => getStrandedTokens({ status, includeSpam }),
  });

  const preview = useMutation({
    mutationFn: previewStrandedRecovery,
    onSuccess: onPreview,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <Label htmlFor="stranded-status" className="mb-1 block text-xs text-gray-500">
            Status
          </Label>
          <Select value={status} onValueChange={(value) => setStatus(value as StrandedTokenStatus)}>
            <SelectTrigger id="stranded-status" className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="open">Open</SelectItem>
              <SelectItem value="recovered">Recovered</SelectItem>
              <SelectItem value="dismissed">Dismissed</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <Switch checked={includeSpam} onCheckedChange={setIncludeSpam} />
          Show suspected spam
        </label>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-gray-500">
          <Loader2 className="size-4 animate-spin" /> Loading…
        </div>
      ) : error || !data ? (
        <p className="text-sm text-red-600">Could not load deposit-address tokens.</p>
      ) : data.tokens.length === 0 ? (
        <p className="rounded-md border bg-white py-8 text-center text-sm text-gray-500">
          Nothing {status} here.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-md border bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead>Token</TableHead>
                <TableHead>Deposit address</TableHead>
                <TableHead>Last seen</TableHead>
                <TableHead>Outcome</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.tokens.map((token) => (
                <TableRow key={token.id}>
                  <TableCell className="align-top">
                    <a href={`/users/${token.userId}`} className="text-indigo-600 hover:underline">
                      {token.username ? `@${token.username}` : token.userId}
                    </a>
                  </TableCell>
                  <TableCell className="align-top">
                    <span className="font-medium">{token.lastAmount ?? "?"} {token.tokenSymbol ?? "?"}</span>
                    <span className="ml-1 text-xs text-gray-500">on {token.network}</span>
                    {token.suspectedSpam && (
                      <Badge className="ml-2" variant="muted">
                        suspected spam
                      </Badge>
                    )}
                    <div className="text-xs">
                      <CopyableValue value={token.tokenAddress} truncate />
                    </div>
                  </TableCell>
                  <TableCell className="align-top">
                    <CopyableValue value={token.address} truncate />
                  </TableCell>
                  <TableCell className="align-top text-sm whitespace-nowrap">
                    {formatDateTime(token.lastSeenAt)}
                    <div className="text-xs text-gray-500">
                      {token.source === "admin_scan" ? "found by scan" : `${token.transferCount} transfer(s)`}
                    </div>
                    {token.lastTxHash && (
                      <a
                        className="text-xs text-indigo-600 hover:underline"
                        href={getExplorerTxUrl(token.lastTxHash, token.chainId)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        incoming tx
                      </a>
                    )}
                  </TableCell>
                  <TableCell className="align-top text-sm">
                    {token.status === "recovered" && (
                      <div>
                        <Badge variant="success">Recovered</Badge>
                        <div className="text-xs text-gray-500">
                          {token.recoveredAmount} by {token.recoveredBy}
                        </div>
                        {token.recoveredTxHash && (
                          <CopyableValue
                            value={token.recoveredTxHash}
                            truncate
                            href={getExplorerTxUrl(token.recoveredTxHash, token.chainId)}
                          />
                        )}
                      </div>
                    )}
                    {token.status === "dismissed" && (
                      <div>
                        <Badge variant="muted">Dismissed</Badge>
                        <div className="text-xs text-gray-500">
                          {token.dismissedBy}: {token.dismissedReason}
                        </div>
                      </div>
                    )}
                    {token.status === "open" && <span className="text-gray-400">—</span>}
                  </TableCell>
                  <TableCell className="align-top text-right">
                    {token.status === "open" && (
                      <div className="flex flex-col items-end gap-1">
                        <Button
                          size="sm"
                          disabled={!canOperate || preview.isPending}
                          onClick={() =>
                            preview.mutate({
                              chainId: token.chainId,
                              tokenAddress: token.tokenAddress,
                              address: token.address,
                            })
                          }
                        >
                          <Eye className="size-4" /> Preview recovery
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!canOperate}
                          onClick={() =>
                            setDismissing({ token, session: ++dismissSessions.current })
                          }
                        >
                          <Ban className="size-4" /> Dismiss
                        </Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <ScanUser
          canOperate={canOperate}
          onPreview={(input) => preview.mutate(input)}
          previewing={preview.isPending}
        />
        <ManualRecovery
          canOperate={canOperate}
          onPreview={(input) => preview.mutate(input)}
          previewing={preview.isPending}
        />
      </div>

      {/* Keyed by the session, so each dismissal starts with an empty reason. */}
      <DismissDialog
        key={dismissing?.session ?? 0}
        token={dismissing?.token ?? null}
        session={dismissing?.session ?? 0}
        onClose={() => setDismissing(null)}
        onDismissed={(session) =>
          setDismissing((current) => (current?.session === session ? null : current))
        }
      />
    </div>
  );
}

type PreviewInput = { chainId: number; tokenAddress: string; address: string };

/** Read one user's deposit addresses on every supported chain. */
function ScanUser({
  canOperate,
  onPreview,
  previewing,
}: {
  canOperate: boolean;
  onPreview: (input: PreviewInput) => void;
  previewing: boolean;
}) {
  const queryClient = useQueryClient();
  const [userId, setUserId] = useState("");
  const [result, setResult] = useState<StrandedScanResult | null>(null);
  const scan = useMutation({
    // The id scanned travels with the request; the result names that user
    // even if the field has changed since.
    mutationFn: (id: string) => scanUserDepositAddresses(id),
    onSuccess: (next) => {
      setResult(next);
      void queryClient.invalidateQueries({ queryKey: ["stuck-transfers", "stranded"] });
    },
  });
  const validId = /^[a-f0-9]{24}$/i.test(userId.trim());

  return (
    <section className="rounded-md border bg-white p-4">
      <h3 className="text-sm font-semibold text-gray-900">Scan a user&apos;s deposit addresses</h3>
      <p className="mt-1 text-xs text-gray-500">
        Reads every deposit address the user has on Fuse, Ethereum, Base,
        Arbitrum, Optimism, Polygon and BNB Chain, and lists anything there.
        Non-spam balances are added to the list above.
      </p>
      <div className="mt-3 flex gap-2">
        <Input
          aria-label="User id"
          className="font-mono"
          placeholder="User id (24 hex characters)"
          value={userId}
          onChange={(event) => setUserId(event.target.value)}
        />
        <Button
          disabled={!canOperate || !validId || scan.isPending}
          title={canOperate ? undefined : "A scan records what it finds: only Stuck transfers operators can run it."}
          onClick={() => scan.mutate(userId.trim())}
        >
          {scan.isPending ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
          Scan
        </Button>
      </div>
      {result && (
        <div className="mt-4 space-y-3 text-sm">
          <p className="text-xs text-gray-500">
            Results for{" "}
            {result.username ? `@${result.username} ` : ""}
            <span className="font-mono">{result.userId}</span>
          </p>
          {result.addresses.length === 0 && (
            <p className="text-gray-500">This user has no deposit addresses.</p>
          )}
          {result.addresses.map((entry) => (
            <div key={entry.address} className="rounded border p-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                <CopyableValue value={entry.address} truncate />
                {entry.destinationType && <span>{entry.destinationType}</span>}
              </div>
              {entry.balances.length === 0 ? (
                <p className="mt-1 text-xs text-gray-500">Nothing sitting there.</p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {entry.balances.map((balance) => (
                    <li
                      key={`${balance.chainId}:${balance.tokenAddress}`}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span>
                        {balance.amountFormatted} {balance.tokenSymbol ?? "?"}{" "}
                        <span className="text-gray-500">on {balance.network}</span>
                        {balance.suspectedSpam && (
                          <Badge className="ml-2" variant="muted">
                            suspected spam
                          </Badge>
                        )}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!canOperate || previewing}
                        onClick={() =>
                          onPreview({
                            chainId: balance.chainId,
                            tokenAddress: balance.tokenAddress,
                            address: entry.address,
                          })
                        }
                      >
                        Preview recovery
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              {entry.unreadable.length > 0 && (
                <p className="mt-1 text-xs text-amber-700">
                  Could not read: {entry.unreadable.map((u) => `${u.network} (${u.error})`).join(", ")}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** Any token at any deposit address, for what the list and the scan did not find. */
function ManualRecovery({
  canOperate,
  onPreview,
  previewing,
}: {
  canOperate: boolean;
  onPreview: (input: PreviewInput) => void;
  previewing: boolean;
}) {
  const [chainId, setChainId] = useState<number>(122);
  const [tokenAddress, setTokenAddress] = useState("");
  const [address, setAddress] = useState("");
  const valid = isAddress(tokenAddress) && isAddress(address);

  return (
    <section className="rounded-md border bg-white p-4">
      <h3 className="text-sm font-semibold text-gray-900">Recover a token by hand</h3>
      <p className="mt-1 text-xs text-gray-500">
        The deposit address must be one of ours; the token goes to its
        owner&apos;s Safe on the same chain. The preview reads the balance and
        the gas sponsorship before anything is sent.
      </p>
      <div className="mt-3 grid gap-2">
        <Select value={String(chainId)} onValueChange={(value) => setChainId(Number(value))}>
          <SelectTrigger aria-label="Recovery chain">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STRANDED_CHAINS.map((chain) => (
              <SelectItem key={chain.id} value={String(chain.id)}>
                {chain.name} ({chain.id})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          aria-label="Token contract"
          className="font-mono"
          placeholder="Token contract 0x…"
          value={tokenAddress}
          onChange={(event) => setTokenAddress(event.target.value)}
        />
        <Input
          aria-label="Deposit address"
          className="font-mono"
          placeholder="Deposit address 0x…"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
        />
        <Button
          disabled={!canOperate || !valid || previewing}
          onClick={() => onPreview({ chainId, tokenAddress, address })}
        >
          {previewing ? <Loader2 className="size-4 animate-spin" /> : <Eye className="size-4" />}
          Preview recovery
        </Button>
      </div>
    </section>
  );
}

function DismissDialog({
  token,
  session,
  onClose,
  onDismissed,
}: {
  token: StrandedTokenRow | null;
  session: number;
  onClose: () => void;
  /** Closes the dialog only if it is still the session the dismissal was confirmed in. */
  onDismissed: (session: number) => void;
}) {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const dismiss = useMutation({
    // The confirmed token, reason and dialog session travel with the request,
    // so one that runs late (paused offline, say) still dismisses exactly what
    // was confirmed and closes only the dialog it came from.
    mutationFn: (input: { id: string; reason: string; session: number }) =>
      dismissStrandedToken(input.id, input.reason),
    onSuccess: (_row, input) => {
      toast.success("Dismissed");
      void queryClient.invalidateQueries({ queryKey: ["stuck-transfers", "stranded"] });
      onDismissed(input.session);
    },
  });
  if (!token) return null;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Dismiss {token.tokenSymbol ?? "this token"}?</DialogTitle>
          <DialogDescription>
            For spam, dust, or a balance recovered some other way. It leaves the
            open list; a new transfer of the same token reopens it.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          aria-label="Reason for dismissing"
          rows={3}
          maxLength={500}
          placeholder="Why (required)"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={!reason.trim() || dismiss.isPending}
            onClick={() => dismiss.mutate({ id: token.id, reason, session })}
          >
            {dismiss.isPending && <Loader2 className="size-4 animate-spin" />}
            Dismiss
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
