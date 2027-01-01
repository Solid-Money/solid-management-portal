"use client";

import { Suspense, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, RefreshCw, ShieldCheck } from "lucide-react";
import UserLink from "@/components/user-link";
import { PrivacyRequestDetail } from "@/components/privacy-requests/privacy-request-detail";
import { PrivacySettingsCard } from "@/components/privacy-requests/privacy-settings-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { describeApiError, getPrivacyRequests } from "@/lib/api";
import {
  PRIVACY_SOURCE_LABELS,
  PRIVACY_STATUS_LABELS,
  PRIVACY_TYPE_LABELS,
  describeDue,
  dueTone,
  isOpenRequest,
  statusTone,
} from "@/lib/privacy-requests";
import { formatDateTime } from "@/lib/utils";
import type { PrivacyRequestsOverview } from "@/types/privacy-requests";

const OVERVIEW_KEY = ["privacy-requests"] as const;

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone?: "warning" | "danger";
}) {
  const color =
    tone === "danger" && value > 0
      ? "text-red-700"
      : tone === "warning" && value > 0
        ? "text-amber-700"
        : "text-gray-900";
  return (
    <div className="rounded-lg border bg-white p-4">
      <div className="text-xs font-medium text-gray-500 uppercase">{label}</div>
      <div className={`mt-1 text-2xl font-semibold ${color}`}>{value}</div>
    </div>
  );
}

/**
 * Support → Privacy requests: customers' GDPR requests to erase their data
 * or to get a copy, each with its deadline. Requests come from the app or are
 * recorded from the user's Support tab; they are answered here.
 */
function PrivacyRequestsPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selected = params.get("request");
  const queryClient = useQueryClient();
  const [view, setView] = useState<"open" | "closed">("open");

  const overview = useQuery({
    queryKey: OVERVIEW_KEY,
    queryFn: async () => (await getPrivacyRequests()).data.data,
  });

  const select = (id: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (id) next.set("request", id);
    else next.delete("request");
    const query = next.toString();
    router.replace(`${pathname}${query ? `?${query}` : ""}`, { scroll: false });
  };

  const refresh = () =>
    void queryClient.invalidateQueries({ queryKey: OVERVIEW_KEY });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-gray-900">
          <ShieldCheck className="h-5 w-5 text-gray-400" />
          Privacy requests
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-gray-500">
          Customers&apos; requests to erase their personal data or to get a copy
          of it. Each must be answered within the deadline (one month under
          GDPR). An erasure is previewed, checked for money, cards and
          compliance holds, and approved by a second operator before it runs;
          records the law makes us keep are kept and shown with the reason.
          Record a request that came by chat or email from the user&apos;s
          Support tab.
        </p>
      </div>

      {overview.isPending ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        </div>
      ) : overview.isError || !overview.data ? (
        <Card>
          <CardContent className="space-y-2 py-6 text-sm text-gray-600">
            <p>
              Privacy requests could not be loaded:{" "}
              {describeApiError(overview.error)}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => overview.refetch()}
            >
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Loaded
          overview={overview.data}
          view={view}
          onView={setView}
          onSelect={select}
          refreshing={overview.isFetching}
          onRefresh={refresh}
          onSaved={(next) => queryClient.setQueryData(OVERVIEW_KEY, next)}
        />
      )}

      <Sheet
        open={Boolean(selected)}
        onOpenChange={(open) => !open && select(null)}
      >
        <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
          <SheetHeader>
            <SheetTitle>Privacy request</SheetTitle>
            <SheetDescription>
              Everything done here is written to the request and the audit log
              under your name.
            </SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            {selected && overview.data && (
              <PrivacyRequestDetail
                requestId={selected}
                overview={overview.data}
                onChanged={refresh}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Loaded({
  overview,
  view,
  onView,
  onSelect,
  refreshing,
  onRefresh,
  onSaved,
}: {
  overview: PrivacyRequestsOverview;
  view: "open" | "closed";
  onView: (view: "open" | "closed") => void;
  onSelect: (id: string) => void;
  refreshing: boolean;
  onRefresh: () => void;
  onSaved: (overview: PrivacyRequestsOverview) => void;
}) {
  const rows = overview.requests.filter((request) =>
    view === "open" ? isOpenRequest(request) : !isOpenRequest(request),
  );

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Open" value={overview.counts.open} />
        <Stat label="Due soon" value={overview.counts.dueSoon} tone="warning" />
        <Stat label="Overdue" value={overview.counts.overdue} tone="danger" />
        <div className="rounded-lg border bg-white p-4">
          <div className="text-xs font-medium text-gray-500 uppercase">You</div>
          <div className="mt-2">
            {overview.youAreOperator ? (
              <Badge variant="success">Operator</Badge>
            ) : (
              <Badge variant="muted">Not an operator</Badge>
            )}
          </div>
        </div>
      </div>

      <Card id="privacy-request-list">
        <CardHeader>
          <CardTitle>Requests</CardTitle>
          <CardDescription>
            Open requests, and those closed in the last 90 days. Earliest
            deadline first.
          </CardDescription>
          <CardAction className="flex items-center gap-2">
            <Tabs
              value={view}
              onValueChange={(v) => onView(v as "open" | "closed")}
            >
              <TabsList>
                <TabsTrigger value="open">Open</TabsTrigger>
                <TabsTrigger value="closed">Closed</TabsTrigger>
              </TabsList>
            </Tabs>
            <Button
              variant="outline"
              size="icon"
              aria-label="Refresh"
              disabled={refreshing}
              onClick={onRefresh}
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              />
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-gray-500">
              {view === "open"
                ? "No open requests."
                : "Nothing closed recently."}
            </p>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Customer</TableHead>
                    <TableHead>Request</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Deadline</TableHead>
                    <TableHead>Received</TableHead>
                    <TableHead>Came in by</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((request) => (
                    <TableRow
                      key={request.id}
                      className="cursor-pointer"
                      onClick={() => onSelect(request.id)}
                    >
                      <TableCell>
                        <UserLink
                          userId={request.userId}
                          username={request.username}
                        />
                      </TableCell>
                      <TableCell>
                        <Button
                          variant="link"
                          className="h-auto p-0"
                          aria-label={`Open ${PRIVACY_TYPE_LABELS[request.type]} request`}
                          onClick={(event) => {
                            event.stopPropagation();
                            onSelect(request.id);
                          }}
                        >
                          {PRIVACY_TYPE_LABELS[request.type]}
                        </Button>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          <Badge variant={statusTone(request.status)}>
                            {PRIVACY_STATUS_LABELS[request.status]}
                          </Badge>
                          {request.hold && (
                            <Badge variant="danger">On hold</Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={dueTone(request)}>
                          {describeDue(request)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {formatDateTime(request.receivedAt)}
                      </TableCell>
                      <TableCell className="text-sm text-gray-600">
                        {PRIVACY_SOURCE_LABELS[request.source]}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <PrivacySettingsCard
        // A new revision (another admin saved) starts the form from it.
        key={overview.revision}
        overview={overview}
        onSaved={onSaved}
      />
    </>
  );
}

export default function PrivacyRequestsRoute() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        </div>
      }
    >
      <PrivacyRequestsPage />
    </Suspense>
  );
}
