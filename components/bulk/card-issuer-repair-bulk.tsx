"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { describeApiError } from "@/lib/api";
import { applyIssuerRepair, previewIssuerRepair } from "@/lib/card-issuer-api";
import {
  ISSUER_REPAIR_CODES,
  ISSUER_REPAIR_OUTCOMES,
  ISSUER_REPAIR_OUTCOME_LABEL,
  ISSUER_REPAIR_OUTCOME_VARIANT,
} from "@/lib/card-issuer";
import { userSectionHref } from "@/lib/search-index";
import type {
  IssuerRepairPreview,
  IssuerRepairResult,
} from "@/types/card-issuer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 200;

function RepairSummary({ preview }: { preview: IssuerRepairPreview }) {
  return (
    <div className="flex flex-wrap gap-2 text-xs">
      {ISSUER_REPAIR_OUTCOMES.filter((outcome) => preview.counts[outcome] > 0).map(
        (outcome) => (
          <Badge key={outcome} variant={ISSUER_REPAIR_OUTCOME_VARIANT[outcome]}>
            {preview.counts[outcome]} · {ISSUER_REPAIR_OUTCOME_LABEL[outcome]}
          </Badge>
        ),
      )}
    </div>
  );
}

/**
 * Config → Bulk → Mislabelled card failures.
 *
 * Card activations that failed with "not available in your country" were, in
 * part, accounts Wirex had closed: a closed account reports its card
 * capability as not available, and that was read as a country refusal. This
 * re-reads each such application from Wirex and shows what it really is —
 * closed, restricted, issuable again, or genuinely refused — then rewrites
 * the record for the rows that need it. Preview first; the apply is refused
 * if anything moved since, and each row lands on that user's audit trail.
 */
export default function CardIssuerRepairBulk() {
  const [codes, setCodes] = useState<string[]>(() =>
    ISSUER_REPAIR_CODES.filter((entry) => entry.defaultOn).map((entry) => entry.code),
  );
  const [limitText, setLimitText] = useState(String(DEFAULT_LIMIT));
  const [preview, setPreview] = useState<IssuerRepairPreview | null>(null);
  const [typedCount, setTypedCount] = useState("");
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<IssuerRepairResult | null>(null);

  const limit = Number(limitText);
  const limitValid = Number.isInteger(limit) && limit >= 1 && limit <= MAX_LIMIT;

  const resetPreview = () => {
    setPreview(null);
    setTypedCount("");
    setResult(null);
  };

  const previewMutation = useMutation({
    mutationFn: () => previewIssuerRepair({ codes, limit }),
    onSuccess: (data) => {
      setPreview(data);
      setTypedCount("");
      setResult(null);
    },
  });

  const applyMutation = useMutation({
    mutationFn: () => {
      if (!preview) throw new Error("Preview first.");
      return applyIssuerRepair({
        codes: preview.codes,
        limit: preview.limit,
        previewToken: preview.previewToken,
        expectedCount: preview.changeCount,
        reason: reason.trim(),
      });
    },
    onSuccess: (data) => {
      toast.success(
        `${data.applied} record${data.applied === 1 ? "" : "s"} corrected${
          data.failed.length ? `, ${data.failed.length} failed` : ""
        }`,
      );
      setResult(data);
      setPreview(data.preview);
      setTypedCount("");
      setReason("");
    },
    onError: () => {
      // Stale: the rows moved since the preview. Make the admin look again.
      resetPreview();
    },
  });

  const canApply =
    !!preview &&
    preview.canApply &&
    preview.changeCount > 0 &&
    typedCount.trim() === String(preview.changeCount) &&
    reason.trim().length >= 3 &&
    !applyMutation.isPending &&
    !previewMutation.isPending;

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Recorded failures to re-check</Label>
        <div className="flex flex-wrap gap-4">
          {ISSUER_REPAIR_CODES.map((entry) => {
            const id = `issuer-repair-${entry.code}`;
            return (
              <label key={entry.code} htmlFor={id} className="flex items-center gap-2 text-sm">
                <Checkbox
                  id={id}
                  checked={codes.includes(entry.code)}
                  onCheckedChange={(checked) => {
                    resetPreview();
                    setCodes((current) =>
                      checked
                        ? [...current, entry.code]
                        : current.filter((code) => code !== entry.code),
                    );
                  }}
                />
                {entry.label}
              </label>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label htmlFor="issuer-repair-limit">Rows per run</Label>
          <Input
            id="issuer-repair-limit"
            inputMode="numeric"
            value={limitText}
            onChange={(event) => {
              resetPreview();
              setLimitText(event.target.value);
            }}
            className="w-28"
          />
        </div>
        <Button
          onClick={() => previewMutation.mutate()}
          disabled={codes.length === 0 || !limitValid || previewMutation.isPending}
          className="cursor-pointer"
        >
          {previewMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Preview
        </Button>
        <p className="text-xs text-gray-500">
          Reads each application from Wirex (a few at a time), so a full run of{" "}
          {MAX_LIMIT} takes a minute. Nothing is written by a preview.
        </p>
      </div>
      {!limitValid && (
        <p className="text-xs text-red-700">Between 1 and {MAX_LIMIT}.</p>
      )}

      {previewMutation.isError && (
        <p className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
          The preview could not be read: {describeApiError(previewMutation.error)}
        </p>
      )}

      {result && (
        <div className="space-y-1 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4" />
            {result.applied} corrected
            {result.failed.length ? `, ${result.failed.length} failed` : ""}
          </div>
          {result.failed.map((failure) => (
            <div key={failure.userId} className="text-red-800">
              <Link
                href={userSectionHref(failure.userId, "card", "user-card")}
                className="underline"
              >
                {failure.userId}
              </Link>
              : {failure.error}
            </div>
          ))}
          <div>The list below is read again after the run.</div>
        </div>
      )}

      {preview && (
        <div className="space-y-3">
          <p className="text-sm text-gray-700">
            {preview.total} recorded failure{preview.total === 1 ? "" : "s"} match;
            {" "}read {preview.scanned}. {preview.changeCount} would change.
            {preview.hasMore &&
              " More remain after these — run again once these are applied."}
          </p>
          <RepairSummary preview={preview} />

          {preview.rows.length > 0 && (
            <div className="max-h-96 overflow-auto rounded-md border border-gray-200">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Wirex</TableHead>
                    <TableHead>Outcome</TableHead>
                    <TableHead>Now</TableHead>
                    <TableHead>After</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.rows.map((row) => (
                    <TableRow key={row.cardCustomerId}>
                      <TableCell className="text-xs">
                        <Link
                          href={userSectionHref(row.userId, "card", "user-card")}
                          className="text-blue-600 hover:underline"
                        >
                          {row.userId.slice(-8)}
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs">
                        {row.accountStatus ?? "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={ISSUER_REPAIR_OUTCOME_VARIANT[row.outcome]}>
                          {row.outcome}
                        </Badge>
                        {row.error && (
                          <div className="mt-1 text-xs text-gray-500">{row.error}</div>
                        )}
                      </TableCell>
                      <TableCell className="max-w-48 text-xs text-gray-500">
                        {row.before.code ?? "—"}
                        {row.before.reason ? `: ${row.before.reason}` : ""}
                      </TableCell>
                      <TableCell className="max-w-48 text-xs">
                        {row.after.code ?? "cleared"}
                        {row.after.reason ? `: ${row.after.reason}` : ""}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {preview.canApply && preview.changeCount > 0 ? (
            <div className="space-y-3 rounded-md border border-gray-200 p-3">
              <div className="space-y-1">
                <Label htmlFor="issuer-repair-count">
                  Type {preview.changeCount} to confirm how many records change
                </Label>
                <Input
                  id="issuer-repair-count"
                  inputMode="numeric"
                  value={typedCount}
                  onChange={(event) => setTypedCount(event.target.value)}
                  className="w-28"
                  disabled={applyMutation.isPending}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="issuer-repair-reason">Reason</Label>
                <Textarea
                  id="issuer-repair-reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  maxLength={500}
                  placeholder="e.g. Closed Wirex accounts were shown as unsupported countries"
                  disabled={applyMutation.isPending}
                />
                <p className="text-xs text-gray-500">
                  Required. Recorded on each changed user&apos;s audit trail with
                  your name.
                </p>
              </div>
              <div className="flex justify-end">
                <Button
                  onClick={() => applyMutation.mutate()}
                  disabled={!canApply}
                  className="cursor-pointer"
                >
                  {applyMutation.isPending && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Apply {preview.changeCount} change
                  {preview.changeCount === 1 ? "" : "s"}
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-gray-500">Nothing to apply.</p>
          )}
        </div>
      )}
    </div>
  );
}
