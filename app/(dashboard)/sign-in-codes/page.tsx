"use client";

import { Loader2 } from "lucide-react";

import { TurnkeyOtpConfigEditor } from "@/components/config/turnkey-otp-config";
import { useTurnkeyOtpConfig } from "@/hooks/use-turnkey-otp";

/**
 * Config → Sign-in codes: the email codes Turnkey sends for signup, passkey
 * recovery and email changes — how long they last, the recovery session they
 * open, the email they arrive in, and whether codes from app builds that
 * cannot encrypt them are still accepted.
 */
export default function SignInCodesPage() {
  const { data, isLoading, error } = useTurnkeyOtpConfig();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Sign-in codes</h1>
        <p className="mt-1 text-sm text-gray-500">
          The email codes Turnkey sends for signup, passkey recovery and email
          changes. Current app builds encrypt the code on the device; older
          builds send it as typed, and are only served while &ldquo;Accept
          codes from older app builds&rdquo; is on. Every change is previewed
          before it is saved.
        </p>
      </div>

      {error ? (
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Could not load the sign-in code settings.
        </div>
      ) : null}

      {isLoading ? (
        <div className="flex h-48 items-center justify-center rounded-lg border border-gray-200 bg-white">
          <Loader2 className="h-5 w-5 animate-spin text-gray-400" aria-hidden />
        </div>
      ) : null}

      {data ? <TurnkeyOtpConfigEditor config={data} /> : null}
    </div>
  );
}
