"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  Loader2,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import UserLink from "@/components/user-link";
import { PrivacyActionDialog } from "@/components/privacy-requests/privacy-action-dialog";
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
import {
  approvePrivacyErasure,
  cancelPrivacyRequest,
  completePrivacyRequest,
  describeApiError,
  downloadPrivacyExport,
  extendPrivacyRequest,
  getPrivacyRequest,
  holdPrivacyRequest,
  previewPrivacyErasure,
  previewPrivacyExport,
  releasePrivacyHold,
  requestPrivacyErasure,
  retryPrivacyErasure,
  withdrawPrivacyErasure,
} from "@/lib/api";
import {
  PRIVACY_GROUP_LABELS,
  PRIVACY_GROUP_ORDER,
  PRIVACY_OUTCOME_LABELS,
  PRIVACY_SOURCE_LABELS,
  PRIVACY_STATUS_LABELS,
  PRIVACY_TYPE_LABELS,
  canRetryErasure,
  checksReleasedBefore,
  describeDue,
  dueTone,
  isErasureRunning,
  isOpenRequest,
  outcomeTone,
  privacyExportFileName,
  statusTone,
} from "@/lib/privacy-requests";
import { formatDateTime } from "@/lib/utils";
import type {
  PrivacyErasurePreview,
  PrivacyExportPreview,
  PrivacyRequestView,
  PrivacyRequestsOverview,
} from "@/types/privacy-requests";

const DAY_MS = 86_400_000;

type ActionKind =
  | "hold"
  | "release"
  | "extend"
  | "cancel"
  | "complete"
  | "request"
  | "approve"
  | "withdraw"
  | "retry"
  | "download";

function sameEmail(a?: string | null, b?: string | null): boolean {
  return Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-gray-500 uppercase">{label}</dt>
      <dd className="mt-0.5 text-sm text-gray-900">{value}</dd>
    </div>
  );
}

/** A UTC calendar day, as `<input type="date">` spells it. */
function dayOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The chosen day at the original deadline's time of day, so the last day allowed is allowed. */
function extendToIso(day: string, dueAt: string): string {
  const due = new Date(dueAt);
  const [y, m, d] = day.split("-").map(Number);
  return new Date(
    Date.UTC(
      y,
      m - 1,
      d,
      due.getUTCHours(),
      due.getUTCMinutes(),
      due.getUTCSeconds(),
    ),
  ).toISOString();
}

function saveJson(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * One privacy request: what it is, its deadline, and everything that can be
 * done to it. An erasure is previewed (checks, then every place the
 * customer's data sits and what happens to it), asked for, approved by a
 * second operator when Settings require it, and run. A copy is previewed and
 * downloaded as JSON.
 */
export function PrivacyRequestDetail({
  requestId,
  overview,
  onChanged,
}: {
  requestId: string;
  overview: PrivacyRequestsOverview;
  onChanged: () => void;
}) {
  const { user } = useAuth();
  const me = user?.email ?? null;
  const request = useQuery({
    queryKey: ["privacy-request", requestId],
    queryFn: async () => (await getPrivacyRequest(requestId)).data.data,
    // A running erasure takes seconds to a minute; follow it.
    refetchInterval: (query) =>
      query.state.data && isErasureRunning(query.state.data) ? 5_000 : false,
  });

  // A run followed here finishes on its own: when it does, the list and its
  // counts need the new status too.
  const status = request.data?.status;
  const lastStatus = useRef(status);
  useEffect(() => {
    if (
      lastStatus.current === "in_progress" &&
      status &&
      status !== "in_progress"
    ) {
      onChanged();
    }
    lastStatus.current = status;
  }, [status, onChanged]);

  if (request.isPending) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
      </div>
    );
  }
  if (request.isError || !request.data) {
    return (
      <div className="space-y-2 py-6 text-sm text-gray-600">
        <p>
          This request could not be loaded: {describeApiError(request.error)}
        </p>
        <Button variant="outline" size="sm" onClick={() => request.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  return (
    <RequestBody
      // A different request starts the previews afresh.
      key={request.data.id}
      record={request.data}
      overview={overview}
      me={me}
      onChanged={() => {
        void request.refetch();
        onChanged();
      }}
    />
  );
}

function RequestBody({
  record,
  overview,
  me,
  onChanged,
}: {
  record: PrivacyRequestView;
  overview: PrivacyRequestsOverview;
  me: string | null;
  onChanged: () => void;
}) {
  const operator = overview.youAreOperator;
  const open = isOpenRequest(record);
  const running = isErasureRunning(record);
  const [action, setAction] = useState<ActionKind | null>(null);
  const [erasure, setErasure] = useState<PrivacyErasurePreview | null>(null);
  const [releaseChecks, setReleaseChecks] = useState<string[]>([]);
  const [copy, setCopy] = useState<PrivacyExportPreview | null>(null);
  const latestDay = dayOf(
    new Date(record.dueAt).getTime() +
      overview.config.maxExtensionDays * DAY_MS,
  );
  const earliestDay = dayOf(new Date(record.dueAt).getTime() + DAY_MS);
  const [extendDay, setExtendDay] = useState(latestDay);

  const done = (message: string) => {
    toast.success(message);
    setAction(null);
    onChanged();
  };

  // Release boxes can change while a preview is on its way: only the answer
  // to the latest one is shown, so Request and Approve never use a plan for
  // a selection the operator has since changed.
  const previewSeq = useRef(0);
  const previewErasure = useMutation({
    mutationFn: async ({ release }: { release: string[]; seq: number }) =>
      (await previewPrivacyErasure(record.id, release)).data.data,
    onSuccess: (result, { seq }) => {
      if (seq === previewSeq.current) setErasure(result);
    },
    onError: (_error, { seq }) => {
      if (seq === previewSeq.current) setErasure(null);
    },
  });
  const runErasurePreview = (release: string[]) => {
    previewSeq.current += 1;
    previewErasure.mutate({ release, seq: previewSeq.current });
  };

  const previewCopy = useMutation({
    mutationFn: async () => (await previewPrivacyExport(record.id)).data.data,
    onSuccess: (result) => setCopy(result),
  });

  const act = useMutation({
    mutationFn: async ({ kind, text }: { kind: ActionKind; text: string }) => {
      switch (kind) {
        case "hold":
          return holdPrivacyRequest(record.id, text);
        case "release":
          return releasePrivacyHold(record.id, text);
        case "extend":
          return extendPrivacyRequest(record.id, {
            extendTo: extendToIso(extendDay, record.dueAt),
            reason: text,
          });
        case "cancel":
          return cancelPrivacyRequest(record.id, text);
        case "complete":
          return completePrivacyRequest(record.id, text);
        case "request":
          if (!erasure) throw new Error("Preview first");
          return requestPrivacyErasure(record.id, {
            planFingerprint: erasure.planFingerprint,
            reason: text || undefined,
            releaseChecks,
            releaseReason: releaseChecks.length > 0 ? text : undefined,
          });
        case "approve":
          if (!erasure) throw new Error("Preview first");
          return approvePrivacyErasure(record.id, erasure.planFingerprint);
        case "withdraw":
          return withdrawPrivacyErasure(record.id, text);
        case "retry":
          return retryPrivacyErasure(record.id);
        case "download": {
          const response = await downloadPrivacyExport(record.id);
          const data = response.data.data;
          saveJson(privacyExportFileName(record.id, data.generatedAt), data);
          return response;
        }
      }
    },
    onSuccess: (_result, { kind }) => {
      const messages: Record<ActionKind, string> = {
        hold: "Request put on hold",
        release: "Hold released",
        extend: "Deadline extended",
        cancel: "Request cancelled",
        complete: "Request closed",
        request: overview.config.requireSecondApproval
          ? "Erasure asked for: a second operator approves it next"
          : "Erasure run",
        approve: "Erasure approved and run",
        withdraw: "Erasure ask withdrawn",
        retry: "Unfinished steps run again",
        download: "Copy downloaded",
      };
      if (kind === "request" || kind === "approve" || kind === "retry") {
        setErasure(null);
        setReleaseChecks([]);
      }
      done(messages[kind]);
    },
  });

  const toggleRelease = (checkId: string, checked: boolean) => {
    const next = checked
      ? [...releaseChecks, checkId]
      : releaseChecks.filter((id) => id !== checkId);
    setReleaseChecks(next);
    // What may run depends on what is released: preview again with it.
    runErasurePreview(next);
  };

  const approval = record.approval;
  const waiting = record.status === "awaiting_approval";
  const ownAsk = waiting && sameEmail(approval?.requestedBy, me);
  const planMoved =
    waiting && erasure && approval
      ? erasure.planFingerprint !== approval.planFingerprint
      : false;
  const retryable = canRetryErasure(record);
  // As the server judged in the preview: an old release may no longer count.
  const alreadyReleased = erasure
    ? checksReleasedBefore(erasure, releaseChecks)
    : new Set<string>();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="info">{PRIVACY_TYPE_LABELS[record.type]}</Badge>
        <Badge variant={statusTone(record.status)}>
          {PRIVACY_STATUS_LABELS[record.status]}
        </Badge>
        <Badge variant={dueTone(record)}>{describeDue(record)}</Badge>
        {record.hold && <Badge variant="danger">On hold</Badge>}
      </div>

      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Fact
          label="Customer"
          value={<UserLink userId={record.userId} username={record.username} />}
        />
        <Fact label="Received" value={formatDateTime(record.receivedAt)} />
        <Fact
          label="Deadline"
          value={
            <>
              {formatDateTime(record.effectiveDueAt)}
              {record.extendedTo && (
                <span className="block text-xs text-gray-500">
                  extended from {formatDateTime(record.dueAt)}
                  {record.extensionReason ? `: ${record.extensionReason}` : ""}
                </span>
              )}
            </>
          }
        />
        <Fact label="Came in by" value={PRIVACY_SOURCE_LABELS[record.source]} />
        <Fact
          label="Recorded by"
          value={
            record.createdBy === "app"
              ? "The customer, in the app"
              : record.createdBy
          }
        />
        {record.conversationId && (
          <Fact
            label="Conversation"
            value={
              <Link
                href={`/support?c=${encodeURIComponent(record.conversationId)}`}
                className="text-indigo-600 hover:underline"
              >
                Open chat
              </Link>
            }
          />
        )}
        {record.taskRef && <Fact label="Task" value={record.taskRef} />}
      </dl>

      {record.note && (
        <p className="rounded-md bg-gray-50 p-3 text-sm whitespace-pre-wrap text-gray-700">
          {record.note}
        </p>
      )}

      {record.hold && (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          On hold since {formatDateTime(record.hold.at)} by {record.hold.by}:{" "}
          {record.hold.reason}
        </div>
      )}

      {(record.releases?.length ?? 0) > 0 && (
        <div className="space-y-1 text-sm">
          <h4 className="text-xs font-medium text-gray-500 uppercase">
            Checks gone past
          </h4>
          {record.releases!.map((release) => (
            <p key={release.at} className="text-gray-700">
              {release.checkIds.join(", ")} by {release.by},{" "}
              {formatDateTime(release.at)}: {release.reason}
            </p>
          ))}
        </div>
      )}

      {record.status === "completed" && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          Completed {formatDateTime(record.completedAt ?? record.updatedAt)}
          {record.completedBy ? ` by ${record.completedBy}` : ""}
          {record.completionNote ? `: ${record.completionNote}` : "."}
        </div>
      )}
      {record.status === "cancelled" && (
        <div className="rounded-md border bg-gray-50 p-3 text-sm text-gray-700">
          Cancelled {formatDateTime(record.cancelledAt ?? record.updatedAt)}
          {record.cancelledBy ? ` by ${record.cancelledBy}` : ""}
          {record.cancelReason ? `: ${record.cancelReason}` : "."}
        </div>
      )}

      {record.type === "erasure" && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-gray-900">Erasure</h3>
            {(open || retryable) && !running && (
              <Button
                variant="outline"
                size="sm"
                disabled={previewErasure.isPending}
                onClick={() => runErasurePreview(releaseChecks)}
              >
                {previewErasure.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
                {erasure ? "Preview again" : "Preview erasure"}
              </Button>
            )}
          </div>

          {running && (
            <div className="flex items-center gap-2 rounded-md border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-900">
              <Loader2 className="h-4 w-4 animate-spin" />
              The erasure is running. This page follows it.
            </div>
          )}

          {waiting && approval && (
            <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <p>
                Asked for by {approval.requestedBy},{" "}
                {formatDateTime(approval.requestedAt)}
                {approval.reason ? `: ${approval.reason}` : "."} A second
                operator previews it and approves the same plan.
              </p>
              {planMoved && (
                <p className="font-medium">
                  What would be erased has changed since it was asked for.
                  Withdraw it and ask again.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {operator && !ownAsk && (
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={
                      !erasure ||
                      planMoved ||
                      !erasure.canRun ||
                      previewErasure.isPending
                    }
                    onClick={() => setAction("approve")}
                  >
                    Approve and erase
                  </Button>
                )}
                {operator && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setAction("withdraw")}
                  >
                    Withdraw
                  </Button>
                )}
              </div>
              {operator && !ownAsk && !erasure && (
                <p className="text-xs">Preview the erasure to approve it.</p>
              )}
              {ownAsk && (
                <p className="text-xs">
                  You asked for this one, so another operator approves it.
                </p>
              )}
            </div>
          )}

          {erasure && (
            <ErasurePreview
              preview={erasure}
              releaseChecks={releaseChecks}
              alreadyReleased={alreadyReleased}
              canRelease={operator && record.status === "open"}
              onToggleRelease={toggleRelease}
            />
          )}

          {erasure && record.status === "open" && !retryable && (
            <div className="flex justify-end">
              <Button
                variant="destructive"
                disabled={!erasure.canRun || previewErasure.isPending}
                onClick={() => setAction("request")}
              >
                {erasure.requireSecondApproval
                  ? "Ask for this erasure"
                  : "Erase now"}
              </Button>
            </div>
          )}

          {retryable && operator && (
            <div className="flex items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <span>
                {record.runStale
                  ? "The last run stopped before it finished."
                  : "The last run did not finish every step."}{" "}
                Running again repeats only what did not finish.
              </span>
              <Button size="sm" onClick={() => setAction("retry")}>
                <RefreshCw className="h-4 w-4" />
                Run again
              </Button>
            </div>
          )}

          {(record.steps?.length ?? 0) > 0 && <StepsTable record={record} />}
        </section>
      )}

      {record.type === "access" && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-gray-900">
              Copy of the customer&apos;s data
            </h3>
            <Button
              variant="outline"
              size="sm"
              disabled={previewCopy.isPending}
              onClick={() => previewCopy.mutate()}
            >
              {previewCopy.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
              {copy ? "Preview again" : "Preview copy"}
            </Button>
          </div>
          {copy && (
            <div className="space-y-3">
              <div className="rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Section</TableHead>
                      <TableHead className="text-right">Records</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {copy.sections.map((section) => (
                      <TableRow key={section.id}>
                        <TableCell className="whitespace-normal">
                          {section.label}
                          {section.note && (
                            <span className="block text-xs text-gray-500">
                              {section.note}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {section.count}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-gray-600">
                  {copy.totalRecords} records in {copy.sections.length}{" "}
                  sections. Secrets and other people&apos;s data are left out.
                </span>
                <Button
                  disabled={!copy.canDownload}
                  onClick={() => setAction("download")}
                >
                  <Download className="h-4 w-4" />
                  Download copy
                </Button>
              </div>
              {copy.refusal && (
                <p className="text-sm text-red-700">{copy.refusal}</p>
              )}
            </div>
          )}
          {(record.exports?.length ?? 0) > 0 && (
            <div className="space-y-1 text-sm">
              <h4 className="text-xs font-medium text-gray-500 uppercase">
                Copies downloaded
              </h4>
              {record.exports!.map((item) => (
                <p key={item.at} className="text-gray-700">
                  {formatDateTime(item.at)} by {item.by}: {item.records} records
                  in {item.sections} sections
                </p>
              ))}
            </div>
          )}
        </section>
      )}

      {open && !running && (
        <section className="flex flex-wrap gap-2 border-t pt-4">
          {record.hold ? (
            operator && (
              <Button variant="outline" onClick={() => setAction("release")}>
                Release hold
              </Button>
            )
          ) : (
            <Button variant="outline" onClick={() => setAction("hold")}>
              Put on hold
            </Button>
          )}
          <Button
            variant="outline"
            disabled={earliestDay > latestDay}
            onClick={() => setAction("extend")}
          >
            Extend deadline
          </Button>
          {record.status === "open" &&
            (record.type === "access" ||
              (operator && (record.steps?.length ?? 0) > 0)) && (
              <Button variant="outline" onClick={() => setAction("complete")}>
                Mark answered
              </Button>
            )}
          {record.status === "open" && (
            <Button
              variant="outline"
              className="text-red-700"
              onClick={() => setAction("cancel")}
            >
              Cancel request
            </Button>
          )}
        </section>
      )}

      <PrivacyActionDialog
        open={action === "hold"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Put this request on hold?"
        description="An erasure cannot run while the request is on hold. Only an operator can release it."
        reasonLabel="Why"
        reasonPlaceholder="e.g. Compliance review in T-489"
        confirmLabel="Put on hold"
        pending={act.isPending}
        onConfirm={(text) => act.mutate({ kind: "hold", text })}
      />
      <PrivacyActionDialog
        open={action === "release"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Release the hold?"
        reasonLabel="Why it can go ahead"
        confirmLabel="Release hold"
        pending={act.isPending}
        onConfirm={(text) => act.mutate({ kind: "release", text })}
      />
      <PrivacyActionDialog
        open={action === "extend"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Extend the deadline?"
        description={`GDPR allows an extension for complex or many requests, and the customer must be told why within the first month. At most ${overview.config.maxExtensionDays} days past the original deadline.`}
        reasonLabel="Why (tell the customer this too)"
        confirmLabel="Extend"
        confirmDisabled={
          !extendDay || extendDay < earliestDay || extendDay > latestDay
        }
        pending={act.isPending}
        onConfirm={(text) => act.mutate({ kind: "extend", text })}
      >
        <div className="space-y-1.5">
          <Label htmlFor="privacy-extend-to">New deadline</Label>
          <Input
            id="privacy-extend-to"
            type="date"
            min={earliestDay}
            max={latestDay}
            value={extendDay}
            onChange={(event) => setExtendDay(event.target.value)}
            className="max-w-xs"
          />
        </div>
      </PrivacyActionDialog>
      <PrivacyActionDialog
        open={action === "cancel"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Cancel this request?"
        description="Use this when the customer withdrew it or it was recorded by mistake. Nothing is erased."
        reasonLabel="Why"
        confirmLabel="Cancel request"
        destructive
        pending={act.isPending}
        onConfirm={(text) => act.mutate({ kind: "cancel", text })}
      />
      <PrivacyActionDialog
        open={action === "complete"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Mark this request answered?"
        description={
          record.type === "access"
            ? "Once the copy has reached the customer."
            : "Once the steps left to do by hand are done."
        }
        reasonLabel="How it was answered"
        reasonPlaceholder={
          record.type === "access"
            ? "e.g. Copy sent by email on 2 Jan"
            : "e.g. Turnkey confirmed the email was removed"
        }
        confirmLabel="Mark answered"
        pending={act.isPending}
        onConfirm={(text) => act.mutate({ kind: "complete", text })}
      />
      <PrivacyActionDialog
        open={action === "request"}
        onOpenChange={(o) => !o && setAction(null)}
        title={
          erasure?.requireSecondApproval
            ? "Ask for this erasure?"
            : "Erase this customer's data now?"
        }
        description={
          erasure?.requireSecondApproval
            ? "A second operator previews the same plan and approves it before anything is erased."
            : "The account is closed and everything marked Erase is removed. This cannot be undone."
        }
        reasonLabel={
          releaseChecks.length > 0
            ? "Why the failed checks can be gone past"
            : "Note"
        }
        reasonRequired={releaseChecks.length > 0}
        confirmLabel={
          erasure?.requireSecondApproval ? "Ask for erasure" : "Erase now"
        }
        destructive
        pending={act.isPending}
        onConfirm={(text) => act.mutate({ kind: "request", text })}
      >
        {releaseChecks.length > 0 && (
          <p className="text-sm text-amber-800">
            Going past: {releaseChecks.join(", ")}
          </p>
        )}
      </PrivacyActionDialog>
      <PrivacyActionDialog
        open={action === "approve"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Approve and erase now?"
        description="The account is closed and everything marked Erase in the preview is removed. This cannot be undone."
        confirmLabel="Approve and erase"
        destructive
        pending={act.isPending}
        onConfirm={(text) => act.mutate({ kind: "approve", text })}
      />
      <PrivacyActionDialog
        open={action === "withdraw"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Withdraw the erasure ask?"
        description="The request goes back to open. Nothing is erased."
        reasonLabel="Why"
        confirmLabel="Withdraw"
        pending={act.isPending}
        onConfirm={(text) => act.mutate({ kind: "withdraw", text })}
      />
      <PrivacyActionDialog
        open={action === "retry"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Run the unfinished steps again?"
        description="Steps that finished are not repeated."
        confirmLabel="Run again"
        pending={act.isPending}
        onConfirm={(text) => act.mutate({ kind: "retry", text })}
      />
      <PrivacyActionDialog
        open={action === "download"}
        onOpenChange={(o) => !o && setAction(null)}
        title="Download the copy?"
        description="A JSON file with this customer's personal data. The download is recorded on the request and in the audit log. Send it only to the customer, through the channel they asked from."
        confirmLabel="Download"
        pending={act.isPending}
        onConfirm={(text) => act.mutate({ kind: "download", text })}
      />
    </div>
  );
}

function ErasurePreview({
  preview,
  releaseChecks,
  alreadyReleased,
  canRelease,
  onToggleRelease,
}: {
  preview: PrivacyErasurePreview;
  releaseChecks: string[];
  alreadyReleased: Set<string>;
  canRelease: boolean;
  onToggleRelease: (checkId: string, checked: boolean) => void;
}) {
  const groups = PRIVACY_GROUP_ORDER.map((group) => ({
    group,
    rows: preview.locations.filter((location) => location.group === group),
  })).filter((g) => g.rows.length > 0);
  const toErase = preview.locations.filter((l) => l.action === "erase");
  const erasedCount = toErase.reduce((sum, l) => sum + (l.count ?? 0), 0);

  return (
    <div className="space-y-4">
      {(preview.accountClosed || preview.alreadyErased) && (
        <p className="text-sm text-gray-600">
          {preview.alreadyErased
            ? "This account's data was already erased once; running again removes anything added since."
            : "The account is already closed; its data is still there."}
        </p>
      )}

      <div className="space-y-2">
        <h4 className="text-xs font-medium text-gray-500 uppercase">Checks</h4>
        <ul className="divide-y rounded-md border text-sm">
          {preview.checks.map((check) => {
            const released =
              alreadyReleased.has(check.id) || releaseChecks.includes(check.id);
            return (
              <li key={check.id} className="flex gap-3 px-3 py-2">
                {check.ok ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <XCircle
                    className={`mt-0.5 h-4 w-4 shrink-0 ${released ? "text-amber-500" : "text-red-600"}`}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-gray-900">{check.title}</div>
                  <div className="text-gray-600">{check.detail}</div>
                </div>
                {!check.ok && check.releasable && (
                  <label className="flex shrink-0 items-center gap-2 text-xs text-gray-700">
                    <Checkbox
                      checked={released}
                      disabled={!canRelease || alreadyReleased.has(check.id)}
                      onCheckedChange={(value) =>
                        onToggleRelease(check.id, value === true)
                      }
                    />
                    {alreadyReleased.has(check.id) ? "Gone past" : "Go past"}
                  </label>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="space-y-2">
        <h4 className="text-xs font-medium text-gray-500 uppercase">
          What happens to each place their data is
        </h4>
        <p className="text-sm text-gray-600">
          {toErase.length} places erased ({erasedCount} records found), the rest
          kept with the reason shown.
        </p>
        <div className="max-h-[28rem] overflow-y-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead className="w-20">Action</TableHead>
                <TableHead className="w-20 text-right">Found</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {groups.map(({ group, rows }) => (
                <GroupedPlanRows
                  key={group}
                  label={PRIVACY_GROUP_LABELS[group]}
                  rows={rows}
                />
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      {preview.refusal && (
        <div className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          {preview.refusal}
        </div>
      )}
    </div>
  );
}

function GroupedPlanRows({
  label,
  rows,
}: {
  label: string;
  rows: PrivacyErasurePreview["locations"];
}) {
  return (
    <>
      <TableRow className="bg-gray-50 hover:bg-gray-50">
        <TableCell
          colSpan={3}
          className="py-1.5 text-xs font-semibold tracking-wide text-gray-500 uppercase"
        >
          {label}
        </TableCell>
      </TableRow>
      {rows.map((row) => (
        <TableRow key={row.id}>
          <TableCell className="whitespace-normal">
            <div className="font-medium">{row.label}</div>
            {row.note && (
              <div className="text-xs text-gray-500">{row.note}</div>
            )}
            {row.manualStep && (
              <div className="text-xs text-amber-700">
                By hand: {row.manualStep}
              </div>
            )}
            {row.notConfigured && (
              <div className="text-xs text-red-700">No key on this server.</div>
            )}
          </TableCell>
          <TableCell>
            <Badge variant={row.action === "erase" ? "danger" : "muted"}>
              {row.action === "erase" ? "Erase" : "Keep"}
            </Badge>
          </TableCell>
          <TableCell className="text-right tabular-nums">
            {row.count === null ? "—" : row.count}
          </TableCell>
        </TableRow>
      ))}
    </>
  );
}

function StepsTable({ record }: { record: PrivacyRequestView }) {
  return (
    <div className="space-y-2">
      <h4 className="text-xs font-medium text-gray-500 uppercase">
        What the last run did
      </h4>
      <div className="max-h-[24rem] overflow-y-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data</TableHead>
              <TableHead>Outcome</TableHead>
              <TableHead className="text-right">Count</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {record.steps!.map((step) => (
              <TableRow key={`${step.locationId}-${step.at}`}>
                <TableCell className="whitespace-normal">
                  <div className="font-medium">{step.label}</div>
                  {step.detail && (
                    <div className="text-xs text-gray-500">{step.detail}</div>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={outcomeTone(step.outcome)}>
                    {PRIVACY_OUTCOME_LABELS[step.outcome]}
                  </Badge>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {step.count ?? "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
