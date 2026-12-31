"use client";

import { useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyableValue } from "@/components/ui/copy-button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { SessionDetail } from "@/components/investor-room/session-detail";
import { VisitBreakdown } from "@/components/investor-room/visit-breakdown";
import { VisitsTable } from "@/components/investor-room/visits-table";
import { VisitorTallies } from "@/components/investor-room/visitor-list";
import { useInvestorLink } from "@/hooks/use-investor-room";
import { LINK_STATUS_LABEL, LINK_STATUS_VARIANT, formatSeconds } from "@/lib/investor-room";
import { formatDateTime } from "@/lib/utils";

/**
 * One investor: their link, every visit, the time per slide over all of
 * them, and each visit's own breakdown and event log.
 */
export function LinkSheet({
  linkId,
  slideCount,
  onClose,
}: {
  linkId: string | null;
  slideCount: number;
  onClose: () => void;
}) {
  const { data: link, isLoading, error } = useInvestorLink(linkId);
  // A visit is opened within one investor: it only shows while that investor's sheet is.
  const [selected, setSelected] = useState<{ linkId: string; sessionId: string } | null>(null);
  const sessionId = selected && selected.linkId === linkId ? selected.sessionId : null;
  const setSessionId = (id: string | null) =>
    setSelected(id && linkId ? { linkId, sessionId: id } : null);

  return (
    <Sheet
      open={!!linkId}
      onOpenChange={(open) => {
        if (!open) {
          setSessionId(null);
          onClose();
        }
      }}
    >
      <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
        <SheetHeader>
          <SheetTitle>
            {link ? `${link.investorName}${link.firm ? ` · ${link.firm}` : ""}` : "Investor"}
          </SheetTitle>
          <SheetDescription>
            {sessionId ? "One visit, as it was recorded." : "Every visit through this investor's link."}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 px-4 pb-6">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            </div>
          ) : error || !link ? (
            <p className="text-sm text-red-600">Failed to load this investor.</p>
          ) : sessionId ? (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSessionId(null)}
                className="cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                All visits
              </Button>
              <SessionDetail sessionId={sessionId} />
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={LINK_STATUS_VARIANT[link.status]}>{LINK_STATUS_LABEL[link.status]}</Badge>
                {link.muted && <Badge variant="muted">Notifications muted</Badge>}
                {link.stats.live && <Badge variant="info">Live now</Badge>}
                {link.stats.places > 1 && (
                  <Badge variant="warning" title="Opened from more than one network: it may have been forwarded">
                    {link.stats.places} networks
                  </Badge>
                )}
              </div>
              <CopyableValue value={link.url} label="Link" />
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <dt className="text-muted-foreground text-xs">Visits</dt>
                  <dd className="text-sm font-medium">{link.stats.visits}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">Total time</dt>
                  <dd className="text-sm font-medium">{formatSeconds(link.stats.totalSeconds)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">Last opened</dt>
                  <dd className="text-sm font-medium">
                    {link.stats.lastOpenedAt ? formatDateTime(link.stats.lastOpenedAt) : "Not yet"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">Countries</dt>
                  <dd className="text-sm font-medium">{link.stats.countries.join(", ") || "—"}</dd>
                </div>
              </dl>
              {(link.email || link.note || link.expiresAt) && (
                <div className="space-y-1 rounded-md border border-gray-200 bg-gray-50 p-3 text-sm text-gray-700">
                  {link.email && <p>Email: {link.email}</p>}
                  {link.expiresAt && <p>Stops working after {formatDateTime(link.expiresAt)}</p>}
                  {link.note && <p className="whitespace-pre-wrap">{link.note}</p>}
                </div>
              )}
              <VisitBreakdown
                slideSeconds={link.stats.slideSeconds}
                sectionSeconds={link.stats.sectionSeconds}
                slideCount={slideCount}
              />
              <div className="grid gap-6 lg:grid-cols-2">
                <VisitorTallies
                  title="Emails"
                  column="Email"
                  tallies={link.stats.emails}
                  linkEmail={link.email}
                  empty="None given yet."
                />
                <VisitorTallies
                  title="IP addresses"
                  column="IP"
                  tallies={link.stats.ips}
                  mono
                  empty="None recorded yet."
                />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-gray-900">Visits</h3>
                {link.sessions.length === 0 ? (
                  <p className="text-muted-foreground mt-1 text-sm">Not opened yet.</p>
                ) : (
                  <VisitsTable
                    sessions={link.sessions}
                    showInvestor={false}
                    onOpen={(session) => setSessionId(session.id)}
                  />
                )}
              </div>
              <p className="text-muted-foreground text-xs">
                Created by {link.createdBy.name ?? link.createdBy.email} on {formatDateTime(link.createdAt)}
                {link.revokedAt &&
                  ` · revoked by ${link.revokedBy?.name ?? link.revokedBy?.email ?? "—"} on ${formatDateTime(link.revokedAt)}`}
              </p>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
