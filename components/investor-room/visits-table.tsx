"use client";

import { formatDistanceToNow } from "date-fns";

import { Eye } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NoticeBadge, visitState } from "@/components/investor-room/session-detail";
import { formatSeconds, topSlide } from "@/lib/investor-room";
import type { InvestorRoomSession } from "@/types/investor-room";

/** Visits as rows: who (unless it is one investor's own list), the email and address, when, how long, what was sent. */
export function VisitsTable({
  sessions,
  showInvestor,
  onOpen,
}: {
  sessions: InvestorRoomSession[];
  showInvestor: boolean;
  onOpen: (session: InvestorRoomSession) => void;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {showInvestor && <TableHead>Investor</TableHead>}
          <TableHead>Email</TableHead>
          <TableHead>IP</TableHead>
          <TableHead>Opened</TableHead>
          <TableHead>Time</TableHead>
          <TableHead>Most time</TableHead>
          <TableHead>Device</TableHead>
          <TableHead>State</TableHead>
          <TableHead>Told the team</TableHead>
          <TableHead className="w-12" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {sessions.map((session) => {
          const state = visitState(session);
          return (
            <TableRow key={session.id} className="cursor-pointer" onClick={() => onOpen(session)}>
              {showInvestor && (
                <TableCell>
                  {session.preview ? (
                    <span className="text-sm text-gray-700">Preview · {session.previewBy}</span>
                  ) : (
                    <>
                      <p className="text-sm font-medium text-gray-900">{session.investorName ?? "—"}</p>
                      {session.firm && <p className="text-muted-foreground text-xs">{session.firm}</p>}
                    </>
                  )}
                </TableCell>
              )}
              <TableCell className="text-sm text-gray-700">
                <span className="break-all">{session.email ?? "—"}</span>
                {session.internal && (
                  <Badge variant="muted" className="ml-1" title="One of the team's own visits: not counted, nobody told">
                    Internal
                  </Badge>
                )}
              </TableCell>
              <TableCell className="font-mono text-xs whitespace-nowrap text-gray-700">{session.ip ?? "—"}</TableCell>
              <TableCell className="text-sm whitespace-nowrap text-gray-700">
                {session.openedAt
                  ? formatDistanceToNow(new Date(session.openedAt), { addSuffix: true })
                  : "—"}
              </TableCell>
              <TableCell className="text-sm tabular-nums">{formatSeconds(session.durationSeconds)}</TableCell>
              <TableCell className="text-sm text-gray-700">{topSlide(session.slideSeconds) ?? "—"}</TableCell>
              <TableCell className="text-sm text-gray-700">
                {[session.device, session.country].filter(Boolean).join(" · ") || "—"}
                {session.automated && (
                  <Badge variant="warning" className="ml-1">
                    Automated
                  </Badge>
                )}
              </TableCell>
              <TableCell>
                <Badge variant={state.variant}>{state.label}</Badge>
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap gap-1">
                  <NoticeBadge label="Open" outcome={session.openNotice?.outcome} />
                  <NoticeBadge label="Summary" outcome={session.summaryNotice?.outcome} />
                </div>
              </TableCell>
              <TableCell>
                {/* The row is clickable too; this is the way in from the keyboard. */}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Open visit"
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpen(session);
                  }}
                  className="cursor-pointer"
                >
                  <Eye className="h-4 w-4" />
                </Button>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
