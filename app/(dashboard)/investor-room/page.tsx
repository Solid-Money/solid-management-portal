"use client";

import { Suspense, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { Activity, FileStack, Loader2, Presentation, Settings2, Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ContentTab } from "@/components/investor-room/content-tab";
import { LinkSheet } from "@/components/investor-room/link-sheet";
import { LinksTab } from "@/components/investor-room/links-tab";
import { SettingsTab } from "@/components/investor-room/settings-tab";
import { VisitsTab } from "@/components/investor-room/visits-tab";
import { useInvestorRoom } from "@/hooks/use-investor-room";
import { useUrlTab } from "@/hooks/use-url-tab";

const TABS = ["investors", "visits", "content", "settings"] as const;

/**
 * Growth → Investor room: the deck and data page on investors.solid.xyz,
 * where each investor gets their own link and the team sees who opened it
 * and how long they spent on each slide. It replaces DocSend.
 *
 * Every team member can use it. Nothing here is hardcoded: the page itself is
 * uploaded in Content, and who is told about visits, and how, is in Settings.
 * `?link=<id>` (the Slack and email "Open in admin" button) opens that
 * investor's visits.
 */
export default function InvestorRoomPage() {
  return (
    <Suspense fallback={null}>
      <InvestorRoomScreen />
    </Suspense>
  );
}

function InvestorRoomScreen() {
  const { data: overview, isLoading, error, refetch } = useInvestorRoom();
  const [tab, setTab] = useUrlTab(TABS, "investors");
  const searchParams = useSearchParams();
  const linkId = searchParams.get("link");

  const setLink = useCallback((id: string | null) => {
    const params = new URLSearchParams(window.location.search);
    if (id) params.set("link", id);
    else params.delete("link");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  }, []);

  const slideCount = overview?.activeVersion?.slideCount ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
          <Presentation className="h-5 w-5 text-gray-400" />
          Investor room
        </h1>
        <p className="mt-1 max-w-3xl text-sm text-gray-500">
          The deck and traction data on our own domain. Each investor gets a personal link, and the team
          hears in Slack and by email when they open it, with the seconds spent on every slide when they
          leave.
        </p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        </div>
      ) : !overview ? (
        <p className="text-sm text-red-600">Failed to load the investor room.</p>
      ) : (
        <>
          {/* A refresh that failed keeps what was loaded (and any edit in progress) on screen. */}
          {error && (
            <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              Couldn&apos;t refresh just now; showing what was loaded last. It retries on its own.
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="space-y-1">
                <p className="text-muted-foreground text-xs">Room</p>
                <div className="flex items-center gap-2">
                  <Badge variant={overview.settings.enabled ? "success" : "danger"}>
                    {overview.settings.enabled ? "Open" : "Closed"}
                  </Badge>
                  {!overview.activeVersion && <Badge variant="warning">Nothing published</Badge>}
                </div>
                <p className="flex items-center gap-1 truncate text-xs text-gray-600">
                  {overview.roomUrl}
                  <CopyButton value={overview.roomUrl} label="Room address" />
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-1">
                <p className="text-muted-foreground text-xs">Active links</p>
                <p className="text-2xl font-semibold text-gray-900 tabular-nums">
                  {overview.counts.activeLinks}
                </p>
                <p className="text-muted-foreground text-xs">{overview.counts.links} created in all</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-1">
                <p className="text-muted-foreground text-xs">Visits, last 7 days</p>
                <p className="text-2xl font-semibold text-gray-900 tabular-nums">
                  {overview.counts.visitsLast7Days}
                </p>
                <p className="text-muted-foreground text-xs">Previews and scanners not counted</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="space-y-1">
                <p className="text-muted-foreground text-xs">In the room now</p>
                <p className="text-2xl font-semibold text-gray-900 tabular-nums">{overview.counts.liveNow}</p>
                <p className="text-muted-foreground text-xs">Heard from in the last {overview.settings.idleMinutes} min</p>
              </CardContent>
            </Card>
          </div>

          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="investors" className="cursor-pointer">
                <Users className="h-4 w-4" />
                Investors
              </TabsTrigger>
              <TabsTrigger value="visits" className="cursor-pointer">
                <Activity className="h-4 w-4" />
                Visits
              </TabsTrigger>
              <TabsTrigger value="content" className="cursor-pointer">
                <FileStack className="h-4 w-4" />
                Content
              </TabsTrigger>
              <TabsTrigger value="settings" className="cursor-pointer">
                <Settings2 className="h-4 w-4" />
                Settings
              </TabsTrigger>
            </TabsList>
            <TabsContent value="investors" className="mt-4">
              <LinksTab onOpen={(link) => setLink(link.id)} />
            </TabsContent>
            <TabsContent value="visits" className="mt-4">
              <VisitsTab />
            </TabsContent>
            <TabsContent value="content" className="mt-4">
              <ContentTab overview={overview} />
            </TabsContent>
            <TabsContent value="settings" className="mt-4">
              <SettingsTab overview={overview} onReload={() => void refetch()} />
            </TabsContent>
          </Tabs>

          <LinkSheet linkId={linkId} slideCount={slideCount} onClose={() => setLink(null)} />
        </>
      )}
    </div>
  );
}
