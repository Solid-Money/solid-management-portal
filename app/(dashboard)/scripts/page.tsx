"use client";

import { useState } from "react";
import api from "@/lib/api";
import { isAxiosError } from "axios";
import { Play, CheckCircle } from "lucide-react";
import { toast } from "sonner";
import { AtoActivityCleanup } from "@/components/scripts/ato-activity-cleanup";
import { HiddenActivityRestore } from "@/components/scripts/hidden-activity-restore";
import { PoisonedActivityCleanup } from "@/components/scripts/poisoned-activity-cleanup";
import { DepositActivityRepair } from "@/components/scripts/deposit-activity-repair";
import { NudgeMigrations } from "@/components/scripts/nudge-migrations";

interface CohortSnapshotRow {
  date: string;
  cohortId: string;
  cohortName: string;
  count: number;
  usersWithEmail: number;
}

interface CohortSnapshotResult {
  snapshots?: CohortSnapshotRow[];
}

export default function ScriptsPage() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CohortSnapshotResult | null>(null);

  const handleTriggerCohort = async () => {
    try {
      setLoading(true);
      setResult(null);

      const response = await api.post<CohortSnapshotResult>(
        "/admin/v1/cohort-snapshots/trigger",
        {},
      );

      toast.success("Cohort snapshot calculation triggered successfully");
      setResult(response.data);
    } catch (error: unknown) {
      console.error("Failed to trigger snapshot:", error);
      const message = isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message
        : undefined;
      toast.error(message || "Failed to trigger snapshot");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Admin Scripts</h1>
          <p className="text-sm text-gray-500 mt-1">
            Execute maintenance scripts and manual triggers.
          </p>
        </div>
      </div>

      <section
        id="nudge-migrations"
        aria-labelledby="nudge-migrations-heading"
        className="rounded-lg bg-white p-6 shadow space-y-5"
      >
        <div>
          <h2
            id="nudge-migrations-heading"
            className="text-lg font-medium text-gray-900"
          >
            Automated nudges migrations
          </h2>
          <p className="mt-2 max-w-3xl text-sm text-gray-600">
            Moves the automated pushes and emails from code into the database,
            where Growth → Automated nudges edits them, and then applies the
            24 Nov nudge map. Run a dry run first: it lists every nudge it would
            create or change, field by field. Apply does exactly what the dry
            run showed, or refuses if anything moved since.
          </p>
        </div>
        <NudgeMigrations />
      </section>

      <section
        id="hidden-activity-restore"
        aria-labelledby="hidden-activity-restore-heading"
        className="rounded-lg bg-white p-6 shadow space-y-5"
      >
        <div>
          <h2
            id="hidden-activity-restore-heading"
            className="text-lg font-medium text-gray-900"
          >
            Restore activity hidden as spam by mistake
          </h2>
          <p className="mt-2 max-w-3xl text-sm text-gray-600">
            Sends and Earn withdrawals of soFUSE, soETH, USDT on Fuse and soUSD
            on Base were hidden from customers’ Activity moments after they
            were made, although they went through on chain. Preview the rows
            that qualify, then put them back. Spam tokens, card settlement
            sweeps and deposit legs stay hidden. To fix one customer, use
            “Restore hidden activity” on their user page.
          </p>
        </div>
        <HiddenActivityRestore />
      </section>

      <section
        id="poisoned-activity-cleanup"
        aria-labelledby="poisoned-activity-cleanup-heading"
        className="rounded-lg bg-white p-6 shadow space-y-5"
      >
        <div>
          <h2
            id="poisoned-activity-cleanup-heading"
            className="text-lg font-medium text-gray-900"
          >
            Poisoned activity
          </h2>
          <p className="mt-2 max-w-3xl text-sm text-gray-600">
            Scammers plant transfers that make a lookalike of someone a
            customer pays appear in their Activity, so the next send is copied
            from it. New ones are no longer recorded; this hides the ones
            already there, on the rules in{" "}
            <a href="/address-poisoning" className="text-indigo-700 underline">
              Config → Address poisoning
            </a>
            , or puts back rows those rules no longer flag. To fix one
            customer, use “Poisoned activity” on their user page.
          </p>
        </div>
        <PoisonedActivityCleanup />
      </section>

      <section
        id="deposit-activity-repair"
        aria-labelledby="deposit-activity-repair-heading"
        className="rounded-lg bg-white p-6 shadow space-y-5"
      >
        <div>
          <h2
            id="deposit-activity-repair-heading"
            className="text-lg font-medium text-gray-900"
          >
            Repair deposit activity
          </h2>
          <p className="mt-2 max-w-3xl text-sm text-gray-600">
            Fixes deposit rows written before the app showed each deposit once:
            savings deposits stuck on “Confirming amount…” get their savings
            transaction and the soUSD (or other share) actually received; swap
            outputs on Fuse titled “Deposit soUSD to Savings” become plain
            receives; and share mints shown as a second deposit beside a direct
            deposit are folded into it. Preview, review, then repair. Safe to run
            again: rows already repaired are left alone.
          </p>
        </div>
        <DepositActivityRepair />
      </section>

      <AtoActivityCleanup />

      <div
        id="cohort-snapshot-script"
        className="bg-white shadow sm:rounded-lg p-6 max-w-2xl"
      >
        <h3 className="text-lg font-medium leading-6 text-gray-900 mb-4">
          Cohort Snapshots
        </h3>

        <div className="space-y-4">
          <div className="bg-gray-50 p-4 rounded-md mb-4">
            <h4 className="text-sm font-medium text-gray-900 mb-2">
              Description
            </h4>
            <p className="text-sm text-gray-600">
              This script analyzes all users in the system and categorizes them
              into cohorts based on their activity (deposits, card orders,
              payments, savings). It then saves a snapshot of these counts for
              the current day, which is used to populate the Metabase cohort
              charts.
            </p>
            <p className="text-sm text-gray-600 mt-2">
              Running this manually allows you to update the data for today if
              there have been recent user activities.
            </p>
          </div>

          <button
            onClick={handleTriggerCohort}
            disabled={loading}
            className={`inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 ${
              loading ? "opacity-50 cursor-not-allowed" : ""
            }`}
          >
            {loading ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                Processing...
              </>
            ) : (
              <>
                <Play className="h-4 w-4 mr-2" />
                Trigger Calculation
              </>
            )}
          </button>
        </div>
      </div>

      {result && (
        <div className="bg-white shadow sm:rounded-lg overflow-hidden">
          <div className="px-4 py-5 sm:px-6 border-b border-gray-200 bg-gray-50">
            <h3 className="text-lg leading-6 font-medium text-gray-900 flex items-center">
              <CheckCircle className="h-5 w-5 text-green-500 mr-2" />
              Calculation Results
            </h3>
          </div>
          <div className="px-4 py-5 sm:p-6">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {result.snapshots?.map((snapshot) => (
                <div
                  key={`${snapshot.date}-${snapshot.cohortId}`}
                  className="bg-gray-50 overflow-hidden rounded-lg border border-gray-200"
                >
                  <div className="px-4 py-4 sm:p-6">
                    <dt className="text-sm font-medium text-gray-500 truncate">
                      {snapshot.cohortName}
                    </dt>
                    <dd className="mt-1 text-3xl font-semibold text-gray-900">
                      {snapshot.count}
                    </dd>
                    <p className="mt-1 text-sm text-gray-500">
                      {snapshot.usersWithEmail} users with email
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-6">
              <h4 className="text-sm font-medium text-gray-900 mb-2">
                Raw Response
              </h4>
              <pre className="bg-gray-800 text-gray-100 p-4 rounded-md overflow-auto text-xs max-h-60">
                {JSON.stringify(result, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
