"use client";

import { Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { VisitBreakdown } from "@/components/investor-room/visit-breakdown";
import { useInvestorRoomVersions, useInvestorSession } from "@/hooks/use-investor-room";
import { formatSeconds } from "@/lib/investor-room";
import { formatDateTime } from "@/lib/utils";
import type { InvestorRoomSession } from "@/types/investor-room";

/** "Live now", "Closed the page", "Left the page" (out of view too long), "Went quiet". */
export function visitState(session: Pick<InvestorRoomSession, "live" | "endReason" | "endedAt">) {
  if (session.live) return { label: "Live now", variant: "info" as const };
  if (session.endReason === "closed") return { label: "Closed the page", variant: "muted" as const };
  if (session.endReason === "hidden") return { label: "Left the page", variant: "muted" as const };
  if (session.endReason === "idle") return { label: "Went quiet", variant: "muted" as const };
  return { label: "Open", variant: "muted" as const };
}

/** "sent: slack, 2 emails" → a short badge; the full outcome is in its title. */
export function NoticeBadge({ label, outcome }: { label: string; outcome: string | null | undefined }) {
  if (!outcome) return <span className="text-muted-foreground text-xs">{label}: —</span>;
  const variant = outcome.startsWith("sent")
    ? outcome.includes("failed")
      ? "warning"
      : "success"
    : outcome.startsWith("failed")
      ? "danger"
      : "muted";
  return (
    <Badge variant={variant} title={outcome}>
      {label}: {outcome.split(":")[0]}
    </Badge>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd className="text-sm font-medium text-gray-900">{children}</dd>
    </div>
  );
}

/**
 * One visit: when, how long (and how it was measured), from what, what the
 * team was told, the time per slide and section, and the page's events as
 * they arrived — the way to check a new upload's events are understood.
 */
export function SessionDetail({ sessionId }: { sessionId: string }) {
  const { data: session, isLoading, error } = useInvestorSession(sessionId);
  const { data: versions } = useInvestorRoomVersions();
  if (isLoading)
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
      </div>
    );
  if (error || !session) return <p className="text-sm text-red-600">Failed to load this visit.</p>;
  const state = visitState(session);
  // The deck this visit saw, not the one live now; unknown: only what was recorded.
  const slideCount = versions?.find((version) => version.number === session.versionNumber)?.slideCount ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={state.variant}>{state.label}</Badge>
        {session.preview && <Badge variant="warning">Preview by {session.previewBy}</Badge>}
        {session.automated && <Badge variant="warning">Automated browser</Badge>}
        {session.internal && <Badge variant="muted">Internal: not counted, nobody told</Badge>}
        <NoticeBadge label="Open notice" outcome={session.openNotice?.outcome} />
        <NoticeBadge label="Summary" outcome={session.summaryNotice?.outcome} />
      </div>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Fact label="Email">
          <span className="break-all">{session.email ?? "—"}</span>
        </Fact>
        <Fact label="IP address">
          <span className="font-mono text-xs">{session.ip ?? "—"}</span>
        </Fact>
        <Fact label="Opened">
          {session.openedAt ? formatDateTime(session.openedAt) : "Page never ran"}
        </Fact>
        <Fact label="Time on the page">{formatSeconds(session.durationSeconds)}</Fact>
        <Fact label="Device">{session.device ?? "—"}</Fact>
        <Fact label="Country">{session.country ?? "—"}</Fact>
        <Fact label="Reported by the page">
          {session.reportedSeconds !== null ? formatSeconds(session.reportedSeconds) : "—"}
        </Fact>
        <Fact label="Tab in front">{formatSeconds(session.visibleSeconds)}</Fact>
        <Fact label="Ended">{session.endedAt ? formatDateTime(session.endedAt) : "—"}</Fact>
        <Fact label="Version">{session.versionNumber ? `v${session.versionNumber}` : "—"}</Fact>
      </dl>
      <VisitBreakdown
        slideSeconds={session.slideSeconds}
        sectionSeconds={session.sectionSeconds}
        slideCount={slideCount}
      />
      <div>
        <h3 className="text-sm font-semibold text-gray-900">
          Events from the page ({session.events.length})
        </h3>
        {session.events.length === 0 ? (
          <p className="text-muted-foreground mt-1 text-sm">
            None received. The heartbeat still measured the visit; if this keeps happening, check that
            the page posts to the room (Content tab).
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Event</TableHead>
                <TableHead>Slide</TableHead>
                <TableHead>Section</TableHead>
                <TableHead>Seconds</TableHead>
                <TableHead>As sent</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {session.events.map((event, index) => (
                <TableRow key={`${event.at}-${index}`}>
                  <TableCell className="text-xs whitespace-nowrap text-gray-500">
                    {formatDateTime(event.at, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                  </TableCell>
                  <TableCell className="text-sm">{event.type}</TableCell>
                  <TableCell className="text-sm">{event.slide ?? "—"}</TableCell>
                  <TableCell className="text-sm">{event.section ?? "—"}</TableCell>
                  <TableCell className="text-sm tabular-nums">
                    {event.seconds !== null ? event.seconds : "—"}
                  </TableCell>
                  <TableCell className="max-w-xs truncate font-mono text-xs text-gray-500" title={event.raw ?? ""}>
                    {event.raw ?? "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  );
}
