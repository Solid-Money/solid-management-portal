"use client";

import { Loader2 } from "lucide-react";

import { AddressPoisoningConfigEditor } from "@/components/config/address-poisoning-config";
import { useAddressPoisoningConfig } from "@/hooks/use-address-poisoning";

/**
 * Config → Address poisoning: what the activity indexers drop as planted
 * transfers, what the scheduled sweep hides, and what the app's Send screen
 * does to keep a lookalike address from being copied (T-560).
 */
export default function AddressPoisoningPage() {
  const { data, isLoading, error } = useAddressPoisoningConfig();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">
          Address poisoning
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Scammers plant fake transfers to and from addresses that look like
          the ones a customer pays — same first and last characters — so the
          next send is copied from the history. These settings decide which of
          those transfers are kept out of Activity and Recent, and what the app
          warns about before a send.
        </p>
      </div>

      {error ? (
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Could not load the address-poisoning settings.
        </div>
      ) : null}

      {isLoading ? (
        <div className="flex h-48 items-center justify-center rounded-lg border border-gray-200 bg-white">
          <Loader2 className="h-5 w-5 animate-spin text-gray-400" aria-hidden />
        </div>
      ) : null}

      {data ? <AddressPoisoningConfigEditor config={data} /> : null}
    </div>
  );
}
