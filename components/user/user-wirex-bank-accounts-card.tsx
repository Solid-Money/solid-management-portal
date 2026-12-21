"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { getWirexBankAccounts, refreshWirexBankAccounts } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import {
  accountStatusNote,
  accountStatusVariant,
  railLabel,
  refreshSummary,
  sortAccounts,
  watchReasonLabel,
  watchStateLabel,
  watchStateNote,
} from "@/lib/wirex-bank-accounts";
import {
  WirexBankAccountAdminView,
  WirexBankAccountWatchAdminView,
  WirexBankAccountsAdminState,
} from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";

interface UserWirexBankAccountsCardProps {
  userId: string;
}

const queryKey = (userId: string) => ["user-wirex-bank-accounts", userId];

function when(value?: string): string {
  return value ? formatDateTime(value) : "—";
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase text-gray-500">{label}</dt>
      <dd className="mt-1 text-sm text-gray-900">{children}</dd>
    </div>
  );
}

function AccountRow({ account }: { account: WirexBankAccountAdminView }) {
  const note = accountStatusNote(account);
  return (
    <div className="space-y-3 rounded-md border border-gray-200 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-gray-900">
          {railLabel(account.accountType, account.currency)}
        </span>
        <Badge variant={accountStatusVariant(account.status)}>
          {account.status}
        </Badge>
        {account.last4 && (
          <span className="font-mono text-xs text-gray-500">
            •••• {account.last4}
          </span>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Can receive">{account.canReceive ? "Yes" : "No"}</Field>
        <Field label="Status since">
          {when(account.statusChangedAt)}
          {account.previousStatus && (
            <span className="block text-xs text-gray-500">
              was {account.previousStatus}
            </span>
          )}
        </Field>
        <Field label="Last read from Wirex">{when(account.statusCheckedAt)}</Field>
        <Field label="Wirex account id">
          <span className="flex items-center gap-1">
            <span className="truncate font-mono text-xs" title={account.wirexAccountId}>
              {account.wirexAccountId}
            </span>
            <CopyButton value={account.wirexAccountId} label="Wirex account id" />
          </span>
        </Field>
      </dl>
      {note && (
        <p className="rounded-md bg-gray-50 p-2 text-xs text-gray-700">{note}</p>
      )}
    </div>
  );
}

function WatchRow({ watch }: { watch: WirexBankAccountWatchAdminView }) {
  const state = watchStateLabel(watch.state);
  const note = watchStateNote(watch);
  return (
    <div className="space-y-2 rounded-md border border-dashed border-gray-200 p-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium text-gray-900">
          {railLabel(watch.accountType)}
        </span>
        <Badge variant={state.variant}>{state.label}</Badge>
        <span className="text-xs text-gray-500">
          {watchReasonLabel(watch.reason)}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Started">{when(watch.startedAt)}</Field>
        {state.open ? (
          <>
            <Field label="Next read">{when(watch.nextCheckAt)}</Field>
            <Field label="Gives up">{when(watch.deadline)}</Field>
          </>
        ) : (
          <Field label="Finished">{when(watch.finishedAt)}</Field>
        )}
        <Field label="Reads">
          {watch.attempts}
          {watch.lastCheckedAt && (
            <span className="block text-xs text-gray-500">
              last {when(watch.lastCheckedAt)}
            </span>
          )}
        </Field>
      </dl>
      {(watch.lastAccountStatus || watch.lastCapabilityStatus) && (
        <p className="text-xs text-gray-500">
          Wirex last said:{" "}
          {[
            watch.lastAccountStatus && `account ${watch.lastAccountStatus}`,
            watch.lastCapabilityStatus &&
              `capability ${watch.lastCapabilityStatus}`,
          ]
            .filter(Boolean)
            .join(", ")}
        </p>
      )}
      {watch.lastError && (
        <p className="break-words font-mono text-xs text-red-700">
          {watch.lastError}
        </p>
      )}
      {note && (
        <p className="rounded-md bg-gray-50 p-2 text-xs text-gray-700">{note}</p>
      )}
    </div>
  );
}

/**
 * The user's Wirex bank accounts (the EUR IBAN, and USD where offered).
 *
 * Wirex retired its bank-account webhook, so what we know is what we last
 * read from Wirex's account list: after KYC approval, after the user asks for
 * an account, once a day, and whenever the app's bank screen opens. A Failed,
 * Blocked or Closed account reaches us only that way, which is why "Check with
 * Wirex now" is here: it reads the list again and records whatever changed.
 * It never re-opens an account.
 */
export default function UserWirexBankAccountsCard({
  userId,
}: UserWirexBankAccountsCardProps) {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<WirexBankAccountsAdminState>({
    queryKey: queryKey(userId),
    queryFn: async () => (await getWirexBankAccounts(userId)).data.data,
  });

  const refresh = useMutation({
    mutationFn: async () => (await refreshWirexBankAccounts(userId)).data.data,
    onSuccess: async (result) => {
      const summary = refreshSummary(result);
      if (summary.tone === "success") toast.success(summary.message);
      else toast.warning(summary.message);
      // A load still in flight (the first one, or a refetch on focus) started
      // before this read and would land older data over it.
      await queryClient.cancelQueries({ queryKey: queryKey(userId) });
      queryClient.setQueryData(queryKey(userId), result.state);
    },
  });

  const accounts = data ? sortAccounts(data.accounts) : [];
  const watches = data?.watches ?? [];

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2">
          <Building2 className="h-4 w-4 text-gray-500" />
          Wirex bank accounts
        </CardTitle>
        <Button
          size="sm"
          variant="outline"
          onClick={() => refresh.mutate()}
          disabled={refresh.isPending}
          title="Read this user's accounts from Wirex now. Changes nothing at Wirex."
          className="cursor-pointer"
        >
          {refresh.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          Check with Wirex now
        </Button>
      </CardHeader>

      <CardContent>
        {isLoading && (
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading Wirex bank accounts…
          </div>
        )}

        {!isLoading && !data && (
          <p className="text-sm text-gray-500">
            Could not load Wirex bank accounts.
          </p>
        )}

        {data && accounts.length === 0 && watches.length === 0 && (
          <p className="text-sm text-gray-500">
            No Wirex bank account on record.
          </p>
        )}

        {data && (accounts.length > 0 || watches.length > 0) && (
          <div className="space-y-3">
            {accounts.map((account) => (
              <AccountRow
                key={`${account.accountType}-${account.wirexAccountId}`}
                account={account}
              />
            ))}
            {watches.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium uppercase text-gray-500">
                  Watching Wirex
                </p>
                {watches.map((watch) => (
                  <WatchRow key={watch.accountType} watch={watch} />
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
