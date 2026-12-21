"use client";

import { useState } from "react";
import { Activity, Loader2 } from "lucide-react";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { SessionDetail } from "@/components/investor-room/session-detail";
import { VisitsTable } from "@/components/investor-room/visits-table";
import { useInvestorSessions } from "@/hooks/use-investor-room";
import type { InvestorRoomSession } from "@/types/investor-room";

const VISITS_SHOWN = 200;

/**
 * Every visit, newest first, across all investors. Previews, automated
 * browsers (link scanners) and the team's own visits are left out unless
 * asked for: a preview is the way to check a new upload's events arrive.
 */
export function VisitsTab() {
  const [includePreviews, setIncludePreviews] = useState(false);
  const [includeAutomated, setIncludeAutomated] = useState(false);
  const [includeInternal, setIncludeInternal] = useState(false);
  const [open, setOpen] = useState<InvestorRoomSession | null>(null);
  const { data: sessions, isLoading, error } = useInvestorSessions({
    includePreviews,
    includeAutomated,
    includeInternal,
    limit: VISITS_SHOWN,
  });

  return (
    <>
      <Card>
        <CardHeader>
          <div className="space-y-1">
            <CardTitle className="text-base">Visits</CardTitle>
            <CardDescription>
              The latest {VISITS_SHOWN} visits. A visit ends when the page is closed, or after the quiet time
              set in Settings.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-6">
            <div className="flex items-center gap-2">
              <Switch
                id="ir-previews"
                checked={includePreviews}
                onCheckedChange={setIncludePreviews}
                aria-label="Include previews"
              />
              <Label htmlFor="ir-previews" className="text-sm text-gray-600">
                Include previews
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="ir-automated"
                checked={includeAutomated}
                onCheckedChange={setIncludeAutomated}
                aria-label="Include automated browsers"
              />
              <Label htmlFor="ir-automated" className="text-sm text-gray-600">
                Include automated browsers
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Switch
                id="ir-internal"
                checked={includeInternal}
                onCheckedChange={setIncludeInternal}
                aria-label="Include our own visits"
              />
              <Label htmlFor="ir-internal" className="text-sm text-gray-600">
                Include our own visits
              </Label>
            </div>
          </div>
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            </div>
          ) : error ? (
            <p className="text-sm text-red-600">Failed to load the visits.</p>
          ) : !sessions?.length ? (
            <div className="text-muted-foreground flex flex-col items-center gap-2 py-12 text-sm">
              <Activity className="h-10 w-10 text-gray-300" />
              No visits yet.
            </div>
          ) : (
            <VisitsTable sessions={sessions} showInvestor onOpen={setOpen} />
          )}
        </CardContent>
      </Card>

      <Sheet open={!!open} onOpenChange={(next) => !next && setOpen(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
          <SheetHeader>
            <SheetTitle>
              {open?.preview
                ? "Preview visit"
                : `${open?.investorName ?? "Visit"}${open?.firm ? ` · ${open.firm}` : ""}`}
            </SheetTitle>
            <SheetDescription>One visit, as it was recorded.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">
            {open && <SessionDetail sessionId={open.id} />}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
